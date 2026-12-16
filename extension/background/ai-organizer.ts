import { requestAiJson } from "../shared/ai-category-runtime.js";
import {
  REVIEW_FOLDER_KEY,
  applyAiOrganizerPlan,
  buildAiOrganizerClassificationPrompt,
  buildAiOrganizerTaxonomyPrompt,
  normalizeAiOrganizerAssignments,
  normalizeAiOrganizerConfig,
  normalizeAiOrganizerTaxonomy,
  resolveAiOrganizerFolderNames,
  undoAiOrganizerPlan,
} from "../shared/ai-organizer.js";
import type { AiOrganizerTaxonomyItem } from "../shared/ai-organizer.js";
import { normalizeAiProviderBaseUrl } from "../shared/ai-provider-settings.js";
import {
  AI_ORGANIZER_ALARM,
  AI_ORGANIZER_BATCH_DELAY_MS,
  AI_ORGANIZER_MAX_RETRY_ATTEMPTS,
  AI_ORGANIZER_REQUEST_TIMEOUT_MS,
  AI_ORGANIZER_SNAPSHOT_PREFIX,
  AI_ORGANIZER_TASK_KEY,
  AI_ORGANIZER_WATCHDOG_GRACE_MS,
} from "./constants.ts";
import { ensureAiMeta, validateAiSettings } from "./ai-settings.ts";
import {
  normalizeKey,
  normalizeText,
  now,
  paginate,
  sleep,
  toInt,
  toIntOrNull,
} from "./helpers.ts";
import { listActiveFoldersWithCounts } from "./library-index.ts";
import {
  cloneStoredValue,
  deleteStoredValue,
  readState,
  readStoredValue,
  withState,
  writeStateAndStoredValue,
  writeStoredValues,
} from "./state.ts";
import type {
  AiMeta,
  AiOrganizerApplySummary,
  AiOrganizerSnapshotRecord,
  AiOrganizerStage,
  AiOrganizerTaskRecord,
  AiOrganizerUndoRecord,
  LocalState,
} from "./types.ts";
import type { AiOrganizerConfig } from "../shared/ai-organizer.js";

let aiOrganizerTask: Promise<void> | null = null;
let aiOrganizerRequestAbortController: AbortController | null = null;
let aiOrganizerStartPending = false;
let aiOrganizerApplyPending = false;
let aiOrganizerQueue: Promise<void> = Promise.resolve();
let cachedAiOrganizerTask: AiOrganizerTaskRecord | null | undefined;

export function setCachedAiOrganizerTaskForWrite(
  task: AiOrganizerTaskRecord | null | undefined,
) {
  cachedAiOrganizerTask = task;
}

export function clearCachedAiOrganizerTask() {
  cachedAiOrganizerTask = undefined;
}

export function isAiOrganizerBusy() {
  return aiOrganizerStartPending || aiOrganizerApplyPending;
}

export function sameAiOrganizerSettings(
  meta: AiMeta,
  task: AiOrganizerTaskRecord,
) {
  const normalizeUrl = (provider: string, value: string) =>
    normalizeAiProviderBaseUrl(provider, value)
      .replace(/\/+$/, "")
      .toLowerCase();
  return (
    normalizeKey(meta.provider) === normalizeKey(task.provider) &&
    normalizeKey(meta.model) === normalizeKey(task.model) &&
    normalizeUrl(meta.provider, meta.baseUrl) ===
      normalizeUrl(task.provider, task.baseUrl)
  );
}

export function normalizeAiOrganizerTask(
  raw: unknown,
): AiOrganizerTaskRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Partial<AiOrganizerTaskRecord>;
  const id = normalizeText(source.id);
  if (!id) return null;
  const validStages = new Set<AiOrganizerStage>([
    "planning",
    "classifying",
    "ready",
    "failed",
    "cancelled",
    "completed",
    "undone",
  ]);
  const stage = validStages.has(source.stage as AiOrganizerStage)
    ? (source.stage as AiOrganizerStage)
    : "failed";
  const timestamp = now();
  return {
    version: 1,
    id,
    stage,
    paused: Boolean(source.paused),
    config: normalizeAiOrganizerConfig(source.config),
    sourceHash: normalizeText(source.sourceHash),
    sourceVideoIds: Array.isArray(source.sourceVideoIds)
      ? source.sourceVideoIds
          .map((item) => toInt(item))
          .filter((item) => item > 0)
      : [],
    sourceFolderName: normalizeText(source.sourceFolderName) || null,
    total: Math.max(0, toInt(source.total)),
    skippedInvalid: Math.max(0, toInt(source.skippedInvalid)),
    previousAiRelationCount: Math.max(0, toInt(source.previousAiRelationCount)),
    cursor: Math.max(0, toInt(source.cursor)),
    taxonomy: Array.isArray(source.taxonomy) ? source.taxonomy : [],
    reviewFolderName: normalizeText(source.reviewFolderName) || "待确认",
    assignments: Array.isArray(source.assignments) ? source.assignments : [],
    invalidResults: Math.max(0, toInt(source.invalidResults)),
    provider: normalizeText(source.provider),
    model: normalizeText(source.model),
    baseUrl: normalizeText(source.baseUrl),
    retryAttempt: Math.max(0, toInt(source.retryAttempt)),
    nextRunAt: toIntOrNull(source.nextRunAt),
    startedAt: Math.max(0, toInt(source.startedAt, timestamp)),
    updatedAt: Math.max(0, toInt(source.updatedAt, timestamp)),
    finishedAt: toIntOrNull(source.finishedAt),
    appliedAt: toIntOrNull(source.appliedAt),
    undoneAt: toIntOrNull(source.undoneAt),
    lastError: normalizeText(source.lastError) || null,
    snapshotKey:
      normalizeText(source.snapshotKey) ||
      `${AI_ORGANIZER_SNAPSHOT_PREFIX}${id}`,
    applySummary: source.applySummary ?? null,
    undo: source.undo ?? null,
  };
}

export async function readAiOrganizerTask() {
  if (cachedAiOrganizerTask !== undefined) {
    return cachedAiOrganizerTask
      ? cloneStoredValue(cachedAiOrganizerTask)
      : null;
  }
  cachedAiOrganizerTask = normalizeAiOrganizerTask(
    await readStoredValue<AiOrganizerTaskRecord>(AI_ORGANIZER_TASK_KEY),
  );
  return cachedAiOrganizerTask ? cloneStoredValue(cachedAiOrganizerTask) : null;
}

function withAiOrganizerQueue<T>(work: () => Promise<T>) {
  const task = aiOrganizerQueue.then(work);
  aiOrganizerQueue = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

export async function updateAiOrganizerTask(
  runId: string,
  mutate: (task: AiOrganizerTaskRecord) => AiOrganizerTaskRecord,
) {
  return withAiOrganizerQueue(async () => {
    const current = await readAiOrganizerTask();
    if (!current || current.id !== runId) return null;
    const next = normalizeAiOrganizerTask(mutate(cloneStoredValue(current)));
    if (!next) throw new Error("AI organizer task became invalid");
    await writeStoredValues([{ key: AI_ORGANIZER_TASK_KEY, value: next }]);
    cachedAiOrganizerTask = next;
    return cloneStoredValue(next);
  });
}

export function clearAiOrganizerAlarm() {
  if (chrome.alarms?.clear) chrome.alarms.clear(AI_ORGANIZER_ALARM);
}

export function scheduleAiOrganizerAlarm(task: AiOrganizerTaskRecord | null) {
  if (!chrome.alarms?.create || !task) return;
  if (
    task.paused ||
    (task.stage !== "planning" && task.stage !== "classifying")
  ) {
    clearAiOrganizerAlarm();
    return;
  }
  const when = Math.max(now() + 1_000, task.nextRunAt ?? now() + 1_000);
  chrome.alarms.create(AI_ORGANIZER_ALARM, { when });
}

function scheduleAiOrganizerRequestWatchdog() {
  if (!chrome.alarms?.create) return;
  chrome.alarms.create(AI_ORGANIZER_ALARM, {
    when:
      now() + AI_ORGANIZER_REQUEST_TIMEOUT_MS + AI_ORGANIZER_WATCHDOG_GRACE_MS,
  });
}

function buildAiOrganizerHashPayload(
  state: LocalState,
  sourceVideoIds: number[],
) {
  const sourceIds = new Set(sourceVideoIds);
  const aiFolderIds = new Set(
    state.folders
      .filter((folder) => folder.origin === "ai")
      .map((folder) => folder.id),
  );
  return JSON.stringify({
    sourceVideoIds,
    videos: state.videos
      .filter((video) => sourceIds.has(video.id))
      .map((video) => [video.id, video.bvid, video.deletedAt]),
    aiFolders: state.folders
      .filter((folder) => aiFolderIds.has(folder.id))
      .map((folder) => [
        folder.id,
        folder.name,
        folder.deletedAt,
        folder.organizerId,
        folder.taxonomyKey,
      ]),
    aiFolderItems: state.folderItems
      .filter(
        (item) =>
          sourceIds.has(item.videoId) &&
          (item.origin === "ai" || aiFolderIds.has(item.folderId)),
      )
      .map((item) => [
        item.id,
        item.folderId,
        item.videoId,
        item.origin,
        item.organizerId,
      ]),
  });
}

export async function computeAiOrganizerSourceHash(
  state: LocalState,
  sourceVideoIds: number[],
) {
  const payload = buildAiOrganizerHashPayload(state, sourceVideoIds);
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(payload),
    );
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  }
  let hash = 2166136261;
  for (let index = 0; index < payload.length; index += 1) {
    hash ^= payload.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function buildAiOrganizerSourceSelection(
  state: LocalState,
  config: AiOrganizerConfig,
) {
  const activeVideos = state.videos.filter((video) => video.deletedAt === null);
  const scopedIds =
    config.scope === "folder" && config.folderId
      ? new Set(
          state.folderItems
            .filter((item) => item.folderId === config.folderId)
            .map((item) => item.videoId),
        )
      : null;
  const scopedVideos = scopedIds
    ? activeVideos.filter((video) => scopedIds.has(video.id))
    : activeVideos;
  const sourceVideoIds = scopedVideos
    .filter((video) => !video.isInvalid)
    .map((video) => video.id)
    .sort((left, right) => left - right);
  const sourceVideoIdSet = new Set(sourceVideoIds);
  const sourceFolder =
    config.scope === "folder"
      ? (state.folders.find(
          (folder) =>
            folder.id === config.folderId && folder.deletedAt === null,
        ) ?? null)
      : null;
  if (config.scope === "folder" && !sourceFolder) {
    throw new Error("Selected folder no longer exists");
  }
  if (sourceVideoIds.length === 0) {
    throw new Error("No valid videos are available for AI organization");
  }
  return {
    sourceVideoIds,
    sourceFolderName: sourceFolder?.name ?? null,
    skippedInvalid: scopedVideos.length - sourceVideoIds.length,
    previousAiRelationCount: state.folderItems.filter(
      (item) => item.origin === "ai" && sourceVideoIdSet.has(item.videoId),
    ).length,
  };
}

function buildAiOrganizerVideoContext(
  state: LocalState,
  sourceVideoIds: number[],
  startIndex = 0,
  limit = sourceVideoIds.length,
) {
  const videoById = new Map(state.videos.map((video) => [video.id, video]));
  const folderById = new Map(
    state.folders
      .filter((folder) => folder.deletedAt === null)
      .map((folder) => [folder.id, folder]),
  );
  const tagById = new Map(
    state.tags
      .filter((tag) => tag.archivedAt === null)
      .map((tag) => [tag.id, tag]),
  );
  const folderNamesByVideoId = new Map<number, string[]>();
  for (const item of state.folderItems) {
    const folder = folderById.get(item.folderId);
    if (!folder) continue;
    const bucket = folderNamesByVideoId.get(item.videoId) ?? [];
    if (!bucket.includes(folder.name)) bucket.push(folder.name);
    folderNamesByVideoId.set(item.videoId, bucket);
  }
  const tagsByVideoId = new Map<number, string[]>();
  for (const item of state.videoTags) {
    const tag = tagById.get(item.tagId);
    if (!tag) continue;
    const bucket = tagsByVideoId.get(item.videoId) ?? [];
    if (!bucket.includes(tag.name)) bucket.push(tag.name);
    tagsByVideoId.set(item.videoId, bucket);
  }

  return sourceVideoIds
    .slice(startIndex, startIndex + limit)
    .map((videoId, offset) => {
      const video = videoById.get(videoId);
      if (!video) throw new Error(`Snapshot video ${videoId} is missing`);
      return {
        itemKey: `item-${String(startIndex + offset + 1).padStart(6, "0")}`,
        videoId,
        title: video.title,
        uploader: video.uploader,
        description: video.description,
        partition: video.partition,
        tags: tagsByVideoId.get(videoId) ?? [],
        currentFolders: folderNamesByVideoId.get(videoId) ?? [],
      };
    });
}

function buildAiOrganizerTaxonomyInput(
  state: LocalState,
  task: AiOrganizerTaskRecord,
) {
  const allItems = buildAiOrganizerVideoContext(
    state,
    task.sourceVideoIds,
    0,
    task.sourceVideoIds.length,
  );
  const sampleCount = Math.min(120, allItems.length);
  const samples = Array.from({ length: sampleCount }, (_, index) => {
    const sourceIndex = Math.min(
      allItems.length - 1,
      Math.floor((index * allItems.length) / sampleCount),
    );
    const item = allItems[sourceIndex];
    return {
      title: item.title,
      uploader: item.uploader,
      description: normalizeText(item.description).slice(0, 280),
      partition: item.partition,
      tags: item.tags.slice(0, 12),
      currentFolders: item.currentFolders.slice(0, 8),
    };
  });
  const partitionCounts: Record<string, number> = {};
  const tagCounts: Record<string, number> = {};
  for (const item of allItems) {
    const partition = normalizeText(item.partition) || "未知";
    partitionCounts[partition] = (partitionCounts[partition] ?? 0) + 1;
    for (const tag of item.tags) tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
  }
  const existingFolders = listActiveFoldersWithCounts(state).map((folder) => ({
    name: folder.name,
    description: folder.description,
    itemCount: folder.itemCount,
  }));
  return {
    config: task.config,
    totalVideos: task.total,
    existingFolders,
    partitionCounts,
    tagCounts: Object.fromEntries(
      Object.entries(tagCounts)
        .sort((left, right) => right[1] - left[1])
        .slice(0, 80),
    ),
    samples,
  };
}

export async function readAiOrganizerSnapshot(task: AiOrganizerTaskRecord) {
  const snapshot = await readStoredValue<AiOrganizerSnapshotRecord>(
    task.snapshotKey,
  );
  if (!snapshot || snapshot.runId !== task.id || !snapshot.state) {
    throw new Error("AI organizer source snapshot is missing");
  }
  return snapshot;
}

async function requestAiOrganizerJson(
  aiMeta: AiMeta,
  prompt: string,
  options: { maxTokens: number; temperature: number },
) {
  const controller = new AbortController();
  let timedOut = false;
  aiOrganizerRequestAbortController = controller;
  scheduleAiOrganizerRequestWatchdog();
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, AI_ORGANIZER_REQUEST_TIMEOUT_MS);
  try {
    return await requestAiJson(aiMeta, prompt, {
      ...options,
      signal: controller.signal,
    });
  } catch (error) {
    if (timedOut) {
      throw new Error("AI provider request timed out after 90 seconds");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    if (aiOrganizerRequestAbortController === controller) {
      aiOrganizerRequestAbortController = null;
    }
  }
}

export function buildAiOrganizerStatus(task: AiOrganizerTaskRecord | null) {
  if (!task) {
    return {
      phase: "idle",
      running: false,
      paused: false,
      total: 0,
      processed: 0,
      progress: 0,
      taxonomy: [],
      lowConfidence: 0,
      invalidResults: 0,
      canApply: false,
      canUndo: false,
      lastError: null,
    };
  }
  const waiting =
    !task.paused &&
    (task.stage === "planning" || task.stage === "classifying") &&
    Boolean(task.lastError && task.nextRunAt && task.nextRunAt > now());
  const phase = task.paused ? "paused" : waiting ? "waiting" : task.stage;
  const counts = new Map<string, number>();
  let lowConfidence = 0;
  for (const assignment of task.assignments) {
    const key = assignment.lowConfidence
      ? REVIEW_FOLDER_KEY
      : assignment.folderKey;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (assignment.lowConfidence) lowConfidence += 1;
  }
  const taxonomy = task.taxonomy.map((folder) => ({
    ...folder,
    count: counts.get(folder.key) ?? 0,
  }));
  if (lowConfidence > 0) {
    taxonomy.push({
      key: REVIEW_FOLDER_KEY,
      name: task.reviewFolderName,
      description: "AI 置信度不足或返回不完整的视频",
      include: "",
      exclude: "",
      count: lowConfidence,
    });
  }
  return {
    id: task.id,
    phase,
    stage: task.stage,
    running:
      !task.paused &&
      (task.stage === "planning" || task.stage === "classifying"),
    paused: task.paused,
    config: task.config,
    sourceFolderName: task.sourceFolderName,
    total: task.total,
    processed: task.assignments.length,
    progress:
      task.total > 0
        ? Math.min(
            100,
            Math.round((task.assignments.length / task.total) * 100),
          )
        : 0,
    skippedInvalid: task.skippedInvalid,
    estimatedFolderLinksAdded: task.total,
    estimatedFolderLinksRemoved: task.previousAiRelationCount,
    taxonomy,
    lowConfidence,
    invalidResults: task.invalidResults,
    provider: task.provider,
    model: task.model,
    retryAttempt: task.retryAttempt,
    nextRunAt: task.nextRunAt,
    startedAt: task.startedAt,
    updatedAt: task.updatedAt,
    finishedAt: task.finishedAt,
    appliedAt: task.appliedAt,
    undoneAt: task.undoneAt,
    canApply: task.stage === "ready" && !task.paused,
    canUndo: task.stage === "completed" && Boolean(task.undo) && !task.undoneAt,
    lastError: task.lastError,
    applySummary: task.applySummary,
  };
}

export async function processAiOrganizerPlanning(task: AiOrganizerTaskRecord) {
  const snapshot = await readAiOrganizerSnapshot(task);
  const liveState = await readState();
  const aiMeta = ensureAiMeta(liveState);
  if (!aiMeta.enabled) {
    throw new Error("AI organization is disabled in settings");
  }
  validateAiSettings(aiMeta);
  if (!sameAiOrganizerSettings(aiMeta, task)) {
    throw new Error(
      "AI provider or model changed. Restore the original setting or start a new task",
    );
  }
  const prompt = buildAiOrganizerTaxonomyPrompt(
    buildAiOrganizerTaxonomyInput(snapshot.state, task),
  );
  let normalizedTaxonomy: AiOrganizerTaxonomyItem[];
  try {
    const payload = await requestAiOrganizerJson(aiMeta, prompt, {
      maxTokens: 8192,
      temperature: 0.15,
    });
    normalizedTaxonomy = normalizeAiOrganizerTaxonomy(
      payload,
      task.config.folderCount,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isFormatError =
      error instanceof SyntaxError ||
      message.includes("AI response did not contain JSON") ||
      message.includes("AI response was empty") ||
      message.includes("AI taxonomy response did not contain enough valid folders");
    if (!isFormatError) throw error;

    const retryPrompt = [
      prompt,
      "FORMAT_FIX_REMINDER",
      'Your previous response did not match the required JSON format. Output ONLY one raw JSON object (no markdown fences, no commentary) with at least 2 folders matching {"folders":[{"key":"short-ascii-key","name":"folder name","description":"scope"}]}.',
    ].join("\n");
    const retryPayload = await requestAiOrganizerJson(aiMeta, retryPrompt, {
      maxTokens: 8192,
      temperature: 0,
    });
    normalizedTaxonomy = normalizeAiOrganizerTaxonomy(
      retryPayload,
      task.config.folderCount,
    );
  }
  const resolvedNames = resolveAiOrganizerFolderNames(
    normalizedTaxonomy,
    snapshot.state.folders,
    task.config.locale === "en-US" ? "Needs review" : "待确认",
  );
  return updateAiOrganizerTask(task.id, (current) => {
    if (current.stage !== "planning" || current.paused) return current;
    return {
      ...current,
      stage: "classifying",
      taxonomy: resolvedNames.taxonomy,
      reviewFolderName: resolvedNames.reviewFolderName,
      retryAttempt: 0,
      nextRunAt: now() + AI_ORGANIZER_BATCH_DELAY_MS,
      updatedAt: now(),
      lastError: null,
    };
  });
}

async function processAiOrganizerBatch(task: AiOrganizerTaskRecord) {
  if (task.cursor >= task.sourceVideoIds.length) {
    return updateAiOrganizerTask(task.id, (current) => ({
      ...current,
      stage: "ready",
      nextRunAt: null,
      finishedAt: now(),
      updatedAt: now(),
      lastError: null,
    }));
  }
  const snapshot = await readAiOrganizerSnapshot(task);
  const liveState = await readState();
  const aiMeta = ensureAiMeta(liveState);
  if (!aiMeta.enabled) {
    throw new Error("AI organization is disabled in settings");
  }
  validateAiSettings(aiMeta);
  if (!sameAiOrganizerSettings(aiMeta, task)) {
    throw new Error(
      "AI provider or model changed. Restore the original setting or start a new task",
    );
  }
  const batch = buildAiOrganizerVideoContext(
    snapshot.state,
    task.sourceVideoIds,
    task.cursor,
    task.config.batchSize,
  );
  const prompt = buildAiOrganizerClassificationPrompt({
    taxonomy: task.taxonomy,
    items: batch,
    instructions: task.config.instructions,
  });
  const payload = await requestAiOrganizerJson(aiMeta, prompt, {
    maxTokens: 8192,
    temperature: 0.1,
  });
  const normalized = normalizeAiOrganizerAssignments(
    payload,
    batch.map((item) => ({ itemKey: item.itemKey, videoId: item.videoId })),
    task.taxonomy,
    task.config.confidenceThreshold,
  );
  return updateAiOrganizerTask(task.id, (current) => {
    if (
      current.stage !== "classifying" ||
      current.cursor !== task.cursor ||
      current.paused
    ) {
      return current;
    }
    const assignments = [...current.assignments, ...normalized.assignments];
    const cursor = Math.min(current.total, current.cursor + batch.length);
    const completed = cursor >= current.total;
    return {
      ...current,
      stage: completed ? "ready" : "classifying",
      cursor,
      assignments,
      invalidResults: current.invalidResults + normalized.invalid,
      retryAttempt: 0,
      nextRunAt: completed ? null : now() + AI_ORGANIZER_BATCH_DELAY_MS,
      finishedAt: completed ? now() : null,
      updatedAt: now(),
      lastError: null,
    };
  });
}

async function handleAiOrganizerStepFailure(
  task: AiOrganizerTaskRecord,
  error: unknown,
) {
  const message = error instanceof Error ? error.message : String(error);
  const updated = await updateAiOrganizerTask(task.id, (current) => {
    if (current.paused) return current;
    if (current.stage !== "planning" && current.stage !== "classifying") {
      return current;
    }
    const retryAttempt = current.retryAttempt + 1;
    const exhausted = retryAttempt >= AI_ORGANIZER_MAX_RETRY_ATTEMPTS;
    return {
      ...current,
      stage: exhausted ? "failed" : current.stage,
      retryAttempt,
      nextRunAt: exhausted
        ? null
        : now() + Math.min(60_000, 5_000 * 2 ** (retryAttempt - 1)),
      finishedAt: exhausted ? now() : current.finishedAt,
      updatedAt: now(),
      lastError: message,
    };
  });
  scheduleAiOrganizerAlarm(updated);
}

export function triggerAiOrganizerWorker() {
  if (aiOrganizerTask) return aiOrganizerTask;
  aiOrganizerTask = (async () => {
    while (true) {
      const task = await readAiOrganizerTask();
      if (
        !task ||
        task.paused ||
        (task.stage !== "planning" && task.stage !== "classifying")
      ) {
        scheduleAiOrganizerAlarm(task);
        return;
      }
      const wait = Math.max(0, (task.nextRunAt ?? 0) - now());
      if (wait > 2_000) {
        scheduleAiOrganizerAlarm(task);
        return;
      }
      if (wait > 0) await sleep(Math.max(0, wait));
      const latestTask = await readAiOrganizerTask();
      if (
        !latestTask ||
        latestTask.id !== task.id ||
        latestTask.paused ||
        (latestTask.stage !== "planning" && latestTask.stage !== "classifying")
      ) {
        scheduleAiOrganizerAlarm(latestTask);
        return;
      }
      try {
        const updated =
          latestTask.stage === "planning"
            ? await processAiOrganizerPlanning(latestTask)
            : await processAiOrganizerBatch(latestTask);
        if (!updated || updated.paused) return;
        scheduleAiOrganizerAlarm(updated);
      } catch (error) {
        await handleAiOrganizerStepFailure(latestTask, error);
        return;
      }
    }
  })().finally(() => {
    aiOrganizerTask = null;
  });
  return aiOrganizerTask;
}

export async function startAiOrganizerTask(rawConfig: unknown) {
  if (aiOrganizerStartPending) {
    throw new Error("AI organization is already starting");
  }
  if (aiOrganizerApplyPending) throw new Error("AI organization is busy");
  aiOrganizerStartPending = true;
  try {
    const existing = await readAiOrganizerTask();
    if (
      existing &&
      (existing.stage === "planning" || existing.stage === "classifying")
    ) {
      throw new Error("AI organization is already running");
    }
    if (
      existing &&
      (existing.stage === "ready" ||
        (existing.stage === "completed" &&
          existing.undo &&
          !existing.undoneAt)) &&
      !(rawConfig as { replaceExisting?: unknown })?.replaceExisting
    ) {
      throw new Error(
        "The current AI plan or undo record must be explicitly replaced",
      );
    }
    const config = normalizeAiOrganizerConfig(rawConfig);
    const prepared = await withState(async (state) => {
      const aiMeta = ensureAiMeta(state);
      if (!aiMeta.enabled) {
        throw new Error("Enable AI organization in AI settings first");
      }
      validateAiSettings(aiMeta);
      const selection = buildAiOrganizerSourceSelection(state, config);
      const sourceHash = await computeAiOrganizerSourceHash(
        state,
        selection.sourceVideoIds,
      );
      return {
        snapshotState: cloneStoredValue(state),
        sourceHash,
        selection,
        provider: aiMeta.provider,
        model: aiMeta.model,
        baseUrl: aiMeta.baseUrl,
      };
    }, false);
    prepared.snapshotState.ai.apiKey = "";
    prepared.snapshotState.syncMeta.webdav.password = "";
    const estimatedBytes = JSON.stringify(prepared.snapshotState).length * 2;
    if (navigator.storage?.estimate) {
      const estimate = await navigator.storage.estimate();
      const available = Math.max(
        0,
        (estimate.quota ?? 0) - (estimate.usage ?? 0),
      );
      if (estimate.quota && available < estimatedBytes * 2) {
        throw new Error(
          "Not enough browser storage is available for a safe AI rollback snapshot",
        );
      }
    }
    const timestamp = now();
    const id = `ai-${timestamp}-${Math.random().toString(36).slice(2, 10)}`;
    const snapshotKey = `${AI_ORGANIZER_SNAPSHOT_PREFIX}${id}`;
    const task: AiOrganizerTaskRecord = {
      version: 1,
      id,
      stage: "planning",
      paused: false,
      config,
      sourceHash: prepared.sourceHash,
      sourceVideoIds: prepared.selection.sourceVideoIds,
      sourceFolderName: prepared.selection.sourceFolderName,
      total: prepared.selection.sourceVideoIds.length,
      skippedInvalid: prepared.selection.skippedInvalid,
      previousAiRelationCount: prepared.selection.previousAiRelationCount,
      cursor: 0,
      taxonomy: [],
      reviewFolderName: "待确认",
      assignments: [],
      invalidResults: 0,
      provider: prepared.provider,
      model: prepared.model,
      baseUrl: prepared.baseUrl,
      retryAttempt: 0,
      nextRunAt: timestamp,
      startedAt: timestamp,
      updatedAt: timestamp,
      finishedAt: null,
      appliedAt: null,
      undoneAt: null,
      lastError: null,
      snapshotKey,
      applySummary: null,
      undo: null,
    };
    const snapshot: AiOrganizerSnapshotRecord = {
      version: 1,
      runId: id,
      createdAt: timestamp,
      state: prepared.snapshotState,
    };
    await writeStoredValues([
      { key: snapshotKey, value: snapshot },
      { key: AI_ORGANIZER_TASK_KEY, value: task },
    ]);
    cachedAiOrganizerTask = undefined;
    const [persistedSnapshot, persistedTask] = await Promise.all([
      readStoredValue<AiOrganizerSnapshotRecord>(snapshotKey),
      readStoredValue<AiOrganizerTaskRecord>(AI_ORGANIZER_TASK_KEY).then(
        normalizeAiOrganizerTask,
      ),
    ]);
    if (
      persistedSnapshot?.runId !== id ||
      !persistedSnapshot.state ||
      persistedTask?.id !== id ||
      persistedTask.snapshotKey !== snapshotKey
    ) {
      throw new Error(
        "AI organizer snapshot could not be verified after saving",
      );
    }
    cachedAiOrganizerTask = persistedTask;
    if (existing?.snapshotKey && existing.snapshotKey !== snapshotKey) {
      await deleteStoredValue(existing.snapshotKey).catch((error) => {
        console.warn("[ai-organizer] old snapshot cleanup failed:", error);
      });
    }
    scheduleAiOrganizerAlarm(task);
    void triggerAiOrganizerWorker();
    return task;
  } finally {
    aiOrganizerStartPending = false;
  }
}

export async function pauseAiOrganizerTask() {
  const task = await readAiOrganizerTask();
  if (!task) return null;
  const updated = await updateAiOrganizerTask(task.id, (current) => ({
    ...current,
    paused:
      current.stage === "planning" || current.stage === "classifying"
        ? true
        : current.paused,
    nextRunAt: null,
    updatedAt: now(),
  }));
  aiOrganizerRequestAbortController?.abort();
  clearAiOrganizerAlarm();
  return updated;
}

export async function resumeAiOrganizerTask() {
  const task = await readAiOrganizerTask();
  if (!task) throw new Error("No AI organization task is available");
  const updated = await updateAiOrganizerTask(task.id, (current) => {
    const resumableStage =
      current.taxonomy.length > 0 ? "classifying" : "planning";
    if (
      current.stage !== "planning" &&
      current.stage !== "classifying" &&
      current.stage !== "failed"
    ) {
      return current;
    }
    return {
      ...current,
      stage: current.stage === "failed" ? resumableStage : current.stage,
      paused: false,
      retryAttempt: 0,
      nextRunAt: now(),
      finishedAt: null,
      updatedAt: now(),
      lastError: null,
    };
  });
  scheduleAiOrganizerAlarm(updated);
  void triggerAiOrganizerWorker();
  return updated;
}

export async function cancelAiOrganizerTask() {
  const task = await readAiOrganizerTask();
  if (!task) return null;
  const updated = await updateAiOrganizerTask(task.id, (current) => ({
    ...current,
    stage:
      current.stage === "planning" || current.stage === "classifying"
        ? "cancelled"
        : current.stage,
    paused: false,
    nextRunAt: null,
    finishedAt:
      current.stage === "planning" || current.stage === "classifying"
        ? now()
        : current.finishedAt,
    updatedAt: now(),
  }));
  aiOrganizerRequestAbortController?.abort();
  clearAiOrganizerAlarm();
  return updated;
}

export async function applyReadyAiOrganizerTask() {
  if (aiOrganizerApplyPending) {
    throw new Error("AI organization is already being applied");
  }
  if (aiOrganizerStartPending) {
    throw new Error("AI organization is already starting");
  }
  aiOrganizerApplyPending = true;
  try {
    await aiOrganizerQueue;
    return await withState(async (state) => {
      const task = await readAiOrganizerTask();
      if (!task || task.stage !== "ready" || task.paused) {
        throw new Error("AI organization plan is not ready to apply");
      }
      const currentSelection = buildAiOrganizerSourceSelection(
        state,
        task.config,
      );
      if (
        currentSelection.sourceVideoIds.length !== task.sourceVideoIds.length ||
        currentSelection.sourceVideoIds.some(
          (videoId, index) => videoId !== task.sourceVideoIds[index],
        )
      ) {
        throw new Error(
          "Library scope changed after AI organization started. Start a new analysis to include the latest videos",
        );
      }
      const currentHash = await computeAiOrganizerSourceHash(
        state,
        task.sourceVideoIds,
      );
      if (currentHash !== task.sourceHash) {
        throw new Error(
          "Library changed after AI organization started. Start a new analysis to avoid overwriting newer data",
        );
      }
      const applied = applyAiOrganizerPlan(
        state,
        {
          runId: task.id,
          sourceVideoIds: task.sourceVideoIds,
          taxonomy: task.taxonomy,
          assignments: task.assignments,
          confidenceThreshold: task.config.confidenceThreshold,
          reviewFolderName: task.reviewFolderName,
        },
        now(),
      );
      const timestamp = now();
      const nextTask: AiOrganizerTaskRecord = {
        ...task,
        stage: "completed",
        paused: false,
        nextRunAt: null,
        updatedAt: timestamp,
        finishedAt: timestamp,
        appliedAt: timestamp,
        undoneAt: null,
        lastError: null,
        applySummary: applied.summary as AiOrganizerApplySummary,
        undo: applied.undo as AiOrganizerUndoRecord,
      };
      await writeStateAndStoredValue(
        applied.state as LocalState,
        AI_ORGANIZER_TASK_KEY,
        nextTask,
      );
      cachedAiOrganizerTask = nextTask;
      return nextTask;
    }, false);
  } finally {
    aiOrganizerApplyPending = false;
  }
}

export async function undoAppliedAiOrganizerTask() {
  if (aiOrganizerApplyPending) throw new Error("AI organization is busy");
  if (aiOrganizerStartPending) {
    throw new Error("AI organization is already starting");
  }
  aiOrganizerApplyPending = true;
  try {
    await aiOrganizerQueue;
    return await withState(async (state) => {
      const task = await readAiOrganizerTask();
      if (!task || task.stage !== "completed" || !task.undo || task.undoneAt) {
        throw new Error("No applied AI organization is available to undo");
      }
      const undone = undoAiOrganizerPlan(state, task.undo, now());
      const timestamp = now();
      const nextTask: AiOrganizerTaskRecord = {
        ...task,
        stage: "undone",
        updatedAt: timestamp,
        undoneAt: timestamp,
        lastError: null,
      };
      await writeStateAndStoredValue(
        undone.state as LocalState,
        AI_ORGANIZER_TASK_KEY,
        nextTask,
      );
      cachedAiOrganizerTask = nextTask;
      return nextTask;
    }, false);
  } finally {
    aiOrganizerApplyPending = false;
  }
}

export async function listAiOrganizerPreview(params: URLSearchParams) {
  const task = await readAiOrganizerTask();
  if (!task) return paginate([], params.get("page"), params.get("pageSize"));
  const snapshot = await readAiOrganizerSnapshot(task);
  const videoById = new Map(
    snapshot.state.videos.map((video) => [video.id, video]),
  );
  const folderById = new Map(
    snapshot.state.folders.map((folder) => [folder.id, folder]),
  );
  const currentFoldersByVideoId = new Map<number, string[]>();
  for (const item of snapshot.state.folderItems) {
    const folder = folderById.get(item.folderId);
    if (!folder || folder.deletedAt !== null) continue;
    const bucket = currentFoldersByVideoId.get(item.videoId) ?? [];
    if (!bucket.includes(folder.name)) bucket.push(folder.name);
    currentFoldersByVideoId.set(item.videoId, bucket);
  }
  const taxonomyByKey = new Map(
    task.taxonomy.map((folder) => [folder.key, folder]),
  );
  const lowOnly = params.get("lowConfidence") === "1";
  const items = task.assignments
    .filter((assignment) => !lowOnly || assignment.lowConfidence)
    .map((assignment) => {
      const video = videoById.get(assignment.videoId);
      const suggested = taxonomyByKey.get(assignment.folderKey);
      return {
        videoId: assignment.videoId,
        bvid: video?.bvid ?? "",
        title: video?.title ?? `#${assignment.videoId}`,
        uploader: video?.uploader ?? "",
        currentFolders: currentFoldersByVideoId.get(assignment.videoId) ?? [],
        suggestedFolderKey: assignment.folderKey,
        suggestedFolderName: suggested?.name ?? task.reviewFolderName,
        appliedFolderName: assignment.lowConfidence
          ? task.reviewFolderName
          : (suggested?.name ?? task.reviewFolderName),
        confidence: assignment.confidence,
        lowConfidence: assignment.lowConfidence,
        reason: assignment.reason,
      };
    })
    .sort(
      (left, right) =>
        Number(right.lowConfidence) - Number(left.lowConfidence) ||
        left.confidence - right.confidence ||
        left.videoId - right.videoId,
    );
  return paginate(items, params.get("page"), params.get("pageSize"));
}
