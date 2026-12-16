import {
  resolveFavoritesFailurePolicy,
  resolveSuccessfulRetryAttempt,
} from "../shared/favorites-sync-throttle.js";
import {
  ensureSystemTagByName,
  ensureTagEnrichmentMeta,
  fetchArchiveTagNames,
  formatBiliRequestError,
  getVideoIdSetWithSystemTags,
  isBiliRequestError,
} from "./bili-client.ts";
import {
  TAG_ENRICH_ALARM,
  TAG_ENRICH_BATCH_DELAY_JITTER_MS,
  TAG_ENRICH_BATCH_SIZE_DEFAULT,
  TAG_ENRICH_BATCH_SIZE_MAX,
  TAG_ENRICH_BATCH_SIZE_MIN,
  TAG_ENRICH_INTERVAL_SECONDS_DEFAULT,
  TAG_ENRICH_INTERVAL_SECONDS_MAX,
  TAG_ENRICH_INTERVAL_SECONDS_MIN,
  TAG_ENRICH_RESTORE_DELAY_MS,
  TAG_SYNC_ENABLED,
} from "./constants.ts";
import {
  defaultTagEnrichmentMeta,
  normalizePositiveIntList,
  normalizeText,
  now,
  sleep,
  toInt,
} from "./helpers.ts";
import { readState, withState, writeState } from "./state.ts";
import { syncRuntime } from "./sync-runtime.ts";
import type {
  LocalState,
  TagEnrichmentErrorItem,
  TagEnrichmentMeta,
} from "./types.ts";

export type StartTagEnrichmentOptions = {
  reset?: boolean;
  immediate?: boolean;
  force?: boolean;
  selectedFolderIds?: number[];
};

export function collectMissingSystemTagCandidates(
  state: LocalState,
  limit: number,
  cursorAfterVideoId = 0,
  meta = ensureTagEnrichmentMeta(state),
) {
  const scopeVideoIds = getTagEnrichmentScopeVideoIds(
    state,
    meta.selectedFolderIds,
  );
  const hasSystemTagVideoIds = getVideoIdSetWithSystemTags(state);
  const terminalVideoIds = new Set([
    ...meta.checkedEmptyVideoIds,
    ...meta.skippedVideoIds,
  ]);
  const missingVideos = state.videos
    .filter(
      (video) =>
        video.deletedAt === null &&
        scopeVideoIds.has(video.id) &&
        !hasSystemTagVideoIds.has(video.id) &&
        !terminalVideoIds.has(video.id),
    )
    .sort((a, b) => a.id - b.id);
  const threshold = Math.max(0, cursorAfterVideoId);
  const preferred = missingVideos.filter((video) => video.id > threshold);
  const chosen = (preferred.length > 0 ? preferred : missingVideos).slice(
    0,
    Math.max(1, limit),
  );
  return {
    total: missingVideos.length,
    items: chosen,
  };
}

function collectMissingSystemTagCandidateDtos(
  state: LocalState,
  limit: number,
  cursorAfterVideoId = 0,
  meta = ensureTagEnrichmentMeta(state),
) {
  const batch = collectMissingSystemTagCandidates(
    state,
    limit,
    cursorAfterVideoId,
    meta,
  );
  return {
    total: batch.total,
    items: batch.items.map((video) => ({ id: video.id, bvid: video.bvid })),
  };
}

function countMissingSystemTagVideos(
  state: LocalState,
  meta = ensureTagEnrichmentMeta(state),
) {
  return collectMissingSystemTagCandidates(
    state,
    Number.MAX_SAFE_INTEGER,
    0,
    meta,
  ).total;
}

function bindSystemTagsToVideo(
  state: LocalState,
  videoId: number,
  tagNames: string[],
) {
  let boundCount = 0;
  for (const tagName of tagNames) {
    const tag = ensureSystemTagByName(state, tagName);
    if (!tag) continue;
    const exists = state.videoTags.some(
      (relation) => relation.videoId === videoId && relation.tagId === tag.id,
    );
    if (exists) continue;
    state.videoTags.push({
      id: state.counters.videoTag++,
      videoId,
      tagId: tag.id,
    });
    boundCount += 1;
  }
  return boundCount;
}

function getTagEnrichmentScopeVideoIds(
  state: LocalState,
  selectedFolderIds: number[],
) {
  const activeVideoIds = new Set(
    state.videos
      .filter((video) => video.deletedAt === null)
      .map((video) => video.id),
  );
  const normalizedFolderIds = normalizePositiveIntList(selectedFolderIds);
  // Empty scope is retained only for active tasks created by older versions.
  if (normalizedFolderIds.length === 0) return activeVideoIds;

  const activeFolderIds = new Set(
    state.folders
      .filter(
        (folder) =>
          folder.deletedAt === null && normalizedFolderIds.includes(folder.id),
      )
      .map((folder) => folder.id),
  );
  return new Set(
    state.folderItems
      .filter(
        (relation) =>
          activeFolderIds.has(relation.folderId) &&
          activeVideoIds.has(relation.videoId),
      )
      .map((relation) => relation.videoId),
  );
}

function countTagEnrichmentScopeVideos(
  state: LocalState,
  meta = ensureTagEnrichmentMeta(state),
) {
  if (meta.selectedFolderIds.length === 0 && meta.phase === "idle") return 0;
  return getTagEnrichmentScopeVideoIds(state, meta.selectedFolderIds).size;
}

export function resolveTagEnrichmentBatchNextRunAt(
  detectedAt = now(),
  random: () => number = Math.random,
  intervalSeconds = TAG_ENRICH_INTERVAL_SECONDS_DEFAULT,
) {
  const sampled = Math.min(1, Math.max(0, Number(random()) || 0));
  const intervalMs =
    Math.min(
      TAG_ENRICH_INTERVAL_SECONDS_MAX,
      Math.max(
        TAG_ENRICH_INTERVAL_SECONDS_MIN,
        toInt(intervalSeconds, TAG_ENRICH_INTERVAL_SECONDS_DEFAULT),
      ),
    ) * 1000;
  return (
    detectedAt +
    intervalMs +
    Math.round(sampled * TAG_ENRICH_BATCH_DELAY_JITTER_MS)
  );
}

export function scheduleTagEnrichment(meta: TagEnrichmentMeta | null) {
  if (
    !meta ||
    meta.paused ||
    meta.phase !== "waiting" ||
    !meta.nextRunAt ||
    !chrome.alarms?.create
  ) {
    if (chrome.alarms?.clear) chrome.alarms.clear(TAG_ENRICH_ALARM);
    return;
  }
  chrome.alarms.create(TAG_ENRICH_ALARM, {
    when: Math.max(now() + 1000, meta.nextRunAt),
  });
}

function toTagEnrichmentErrorItem(
  candidate: { id: number; bvid: string },
  message: string,
  occurredAt = now(),
): TagEnrichmentErrorItem {
  return {
    videoId: candidate.id,
    bvid: normalizeText(candidate.bvid),
    message: normalizeText(message) || "Tag enrichment request failed",
    occurredAt,
  };
}

function applyTagEnrichmentFailurePolicy(
  meta: TagEnrichmentMeta,
  error: unknown,
  message: string,
) {
  return resolveFavoritesFailurePolicy({
    status: isBiliRequestError(error) ? error.status : 0,
    message,
    attempt: meta.retryAttempt + 1,
    detectedAt: now(),
    retryAfterMs: isBiliRequestError(error) ? error.retryAfterMs : null,
    previousRiskCount: meta.riskCount,
    random: Math.random,
  });
}

async function mutateTagEnrichmentState<T>(
  mutate: (state: LocalState) => T,
): Promise<T> {
  const workingState = syncRuntime.favoritesSyncWorkingState;
  if (!workingState) return withState(mutate, true);

  // Favorites sync owns the serialized queue for its entire run. Tag controls
  // mutate that same live snapshot so queued work is visible immediately.
  const result = mutate(workingState);
  await writeState(workingState);
  return result;
}

export async function runTagEnrichmentBatch() {
  if (syncRuntime.favoritesSyncTask || syncRuntime.favoritesSyncStartPending) {
    const deferred = await mutateTagEnrichmentState((state) => {
      const meta = ensureTagEnrichmentMeta(state);
      if (
        !meta.paused &&
        (meta.phase === "running" || meta.phase === "waiting")
      ) {
        meta.phase = "waiting";
        meta.waitingForVideoSync = true;
        meta.nextRunAt = null;
        meta.updatedAt = now();
      }
      return { ...meta };
    });
    scheduleTagEnrichment(deferred);
    return;
  }

  const plan = await withState((state) => {
    const meta = ensureTagEnrichmentMeta(state);
    meta.waitingForVideoSync = false;
    const activeVideoIds = new Set(
      state.videos
        .filter((video) => video.deletedAt === null)
        .map((video) => video.id),
    );
    meta.checkedEmptyVideoIds = meta.checkedEmptyVideoIds.filter((id) =>
      activeVideoIds.has(id),
    );
    meta.skippedVideoIds = meta.skippedVideoIds.filter((id) =>
      activeVideoIds.has(id),
    );
    const batch = collectMissingSystemTagCandidateDtos(
      state,
      meta.batchSize,
      meta.cursorAfterVideoId,
      meta,
    );
    meta.totalMissing = batch.total;
    meta.total = Math.max(meta.total, meta.processed + batch.total);
    meta.lastBatchProcessed = 0;
    meta.lastBatchSucceeded = 0;
    meta.lastBatchEmpty = 0;
    meta.lastBatchFailed = 0;
    meta.lastBatchBound = 0;
    meta.updatedAt = now();
    if (meta.paused || meta.phase === "paused") {
      return {
        paused: true as const,
        candidates: [] as Array<{ id: number; bvid: string }>,
        cursorAfterVideoId: meta.cursorAfterVideoId,
        totalMissing: batch.total,
      };
    }
    if (batch.items.length > 0) {
      meta.phase = "running";
      meta.nextRunAt = null;
    } else {
      meta.phase = "completed";
      meta.finishedAt = now();
      meta.nextRunAt = null;
      meta.lastError = null;
    }
    return {
      paused: false as const,
      candidates: batch.items,
      cursorAfterVideoId: meta.cursorAfterVideoId,
      totalMissing: batch.total,
    };
  }, true);

  if (plan.paused) return;
  if (plan.candidates.length === 0) {
    if (chrome.alarms?.clear) chrome.alarms.clear(TAG_ENRICH_ALARM);
    return;
  }

  const fetchedTagMap = new Map<number, string[]>();
  const emptyVideoIds = new Set<number>();
  const skippedVideoIds = new Set<number>();
  const batchErrors: TagEnrichmentErrorItem[] = [];
  let failure: ReturnType<typeof resolveFavoritesFailurePolicy> | null = null;
  let lastProcessedVideoId = plan.cursorAfterVideoId;
  let attempted = 0;
  for (const candidate of plan.candidates) {
    if (syncRuntime.tagEnrichmentStopRequested) break;
    attempted += 1;
    lastProcessedVideoId = candidate.id;
    const bvid = normalizeText(candidate.bvid);
    if (!bvid) {
      skippedVideoIds.add(candidate.id);
      batchErrors.push(
        toTagEnrichmentErrorItem(candidate, "Video has no BV id"),
      );
      continue;
    }
    try {
      const names = await fetchArchiveTagNames(bvid);
      if (names.length > 0) {
        fetchedTagMap.set(candidate.id, names);
      } else {
        emptyVideoIds.add(candidate.id);
      }
    } catch (error) {
      const message = isBiliRequestError(error)
        ? formatBiliRequestError(error)
        : error instanceof Error
          ? error.message
          : String(error);
      batchErrors.push(toTagEnrichmentErrorItem(candidate, message));
      const current = await readState();
      const meta = ensureTagEnrichmentMeta(current);
      failure = applyTagEnrichmentFailurePolicy(meta, error, message);
      if (failure.phase === "failed") {
        skippedVideoIds.add(candidate.id);
      } else {
        lastProcessedVideoId = plan.cursorAfterVideoId;
        break;
      }
    }
    if (!syncRuntime.tagEnrichmentStopRequested) {
      await sleep(1600 + Math.floor(Math.random() * 900));
    }
  }

  const result = await withState((state) => {
    const meta = ensureTagEnrichmentMeta(state);
    let bound = 0;
    if (fetchedTagMap.size > 0) {
      for (const [videoId, tagNames] of fetchedTagMap) {
        const video = state.videos.find(
          (item) => item.id === videoId && item.deletedAt === null,
        );
        if (!video) continue;
        bound += bindSystemTagsToVideo(state, video.id, tagNames);
      }
    }

    meta.checkedEmptyVideoIds = normalizePositiveIntList([
      ...meta.checkedEmptyVideoIds,
      ...emptyVideoIds,
    ]);
    meta.skippedVideoIds = normalizePositiveIntList([
      ...meta.skippedVideoIds,
      ...skippedVideoIds,
    ]);
    meta.errors = [...meta.errors, ...batchErrors].slice(-100);
    const terminalCount =
      fetchedTagMap.size + emptyVideoIds.size + skippedVideoIds.size;
    const timestamp = now();
    meta.lastRunAt = timestamp;
    meta.updatedAt = timestamp;
    meta.lastBatchProcessed = attempted;
    meta.lastBatchSucceeded = fetchedTagMap.size;
    meta.lastBatchEmpty = emptyVideoIds.size;
    meta.lastBatchFailed = batchErrors.length;
    meta.lastBatchBound = bound;
    meta.processed += terminalCount;
    meta.succeeded += fetchedTagMap.size;
    meta.empty += emptyVideoIds.size;
    meta.failed += batchErrors.length;
    meta.tagsBound += bound;
    if (terminalCount > 0) meta.cursorAfterVideoId = lastProcessedVideoId;
    meta.totalMissing = countMissingSystemTagVideos(state, meta);
    meta.total = Math.max(meta.total, meta.processed + meta.totalMissing);

    if (meta.paused || syncRuntime.tagEnrichmentStopRequested) {
      meta.phase = "paused";
      meta.paused = true;
      meta.waitingForVideoSync = false;
      meta.nextRunAt = null;
    } else if (failure && failure.phase !== "failed") {
      meta.phase = failure.phase;
      meta.paused = failure.phase === "paused";
      meta.nextRunAt = failure.nextRetryAt;
      meta.retryAttempt = failure.attempt;
      meta.riskCount = failure.riskCount;
      meta.lastError = batchErrors.at(-1)?.message ?? "Tag enrichment failed";
    } else if (meta.totalMissing > 0) {
      meta.phase = "waiting";
      meta.paused = false;
      meta.waitingForVideoSync = false;
      meta.nextRunAt = resolveTagEnrichmentBatchNextRunAt(
        timestamp,
        Math.random,
        meta.intervalSeconds,
      );
      meta.retryAttempt = resolveSuccessfulRetryAttempt(meta.retryAttempt);
      meta.riskCount = Math.max(0, meta.riskCount - 1);
      meta.lastError =
        batchErrors.length > 0 ? (batchErrors.at(-1)?.message ?? null) : null;
    } else {
      meta.phase = "completed";
      meta.paused = false;
      meta.waitingForVideoSync = false;
      meta.finishedAt = timestamp;
      meta.nextRunAt = null;
      meta.retryAttempt = 0;
      meta.riskCount = 0;
      meta.lastError = null;
      meta.cursorAfterVideoId = 0;
    }
    if (meta.totalMissing <= 0) {
      meta.cursorAfterVideoId = 0;
    }

    return { ...meta };
  }, true);

  scheduleTagEnrichment(result);
}

export function triggerTagEnrichment() {
  if (syncRuntime.tagEnrichmentTask) return syncRuntime.tagEnrichmentTask;
  syncRuntime.tagEnrichmentStopRequested = false;
  syncRuntime.tagEnrichmentTask = runTagEnrichmentBatch()
    .catch(async (error) => {
      console.warn("[tag-enrich] failed:", error);
      const message = error instanceof Error ? error.message : String(error);
      const meta = await withState((state) => {
        const current = ensureTagEnrichmentMeta(state);
        if (current.paused) return { ...current };
        const failure = applyTagEnrichmentFailurePolicy(
          current,
          error,
          message,
        );
        current.phase = failure.phase;
        current.paused = failure.phase === "paused";
        current.nextRunAt = failure.nextRetryAt;
        current.retryAttempt = failure.attempt;
        current.riskCount = failure.riskCount;
        current.lastError = message;
        current.updatedAt = now();
        return { ...current };
      }, true);
      scheduleTagEnrichment(meta);
    })
    .finally(() => {
      syncRuntime.tagEnrichmentTask = null;
    });
  return syncRuntime.tagEnrichmentTask;
}

export async function startTagEnrichmentTask(
  options: StartTagEnrichmentOptions = {},
) {
  if (!TAG_SYNC_ENABLED) return false;
  syncRuntime.tagEnrichmentStopRequested = false;
  const meta = await mutateTagEnrichmentState((state) => {
    const current = ensureTagEnrichmentMeta(state);
    const hasSelectedFolderIds = Object.prototype.hasOwnProperty.call(
      options,
      "selectedFolderIds",
    );
    const requestedFolderIds = normalizePositiveIntList(
      options.selectedFolderIds,
    );
    if (hasSelectedFolderIds && requestedFolderIds.length === 0) {
      throw new Error("Select at least one folder for tag enrichment");
    }
    const activeFolderIds = new Set(
      state.folders
        .filter((folder) => folder.deletedAt === null)
        .map((folder) => folder.id),
    );
    const validRequestedFolderIds = requestedFolderIds.filter((folderId) =>
      activeFolderIds.has(folderId),
    );
    if (
      hasSelectedFolderIds &&
      validRequestedFolderIds.length !== requestedFolderIds.length
    ) {
      throw new Error("One or more selected folders no longer exist");
    }
    if (
      current.phase === "paused" &&
      current.nextRunAt &&
      current.nextRunAt > now() &&
      current.riskCount > 0
    ) {
      return { ...current };
    }
    if (current.paused && !options.force && !options.reset) {
      return { ...current };
    }
    if (options.reset) {
      const fresh = defaultTagEnrichmentMeta();
      fresh.batchSize = current.batchSize;
      fresh.intervalSeconds = current.intervalSeconds;
      state.syncMeta.tagEnrichment = fresh;
    }
    const next = ensureTagEnrichmentMeta(state);
    const startsNewRun =
      next.phase === "idle" ||
      next.phase === "completed" ||
      next.phase === "failed" ||
      Boolean(options.reset);
    if (hasSelectedFolderIds && startsNewRun) {
      next.selectedFolderIds = validRequestedFolderIds;
    }
    if (startsNewRun && next.selectedFolderIds.length === 0) {
      throw new Error("Select at least one folder for tag enrichment");
    }
    next.dismissedAt = null;
    const pending = countMissingSystemTagVideos(state, next);
    if (startsNewRun) {
      next.total = pending;
      next.processed = 0;
      next.succeeded = 0;
      next.empty = 0;
      next.failed = 0;
      next.tagsBound = 0;
      next.errors = [];
      next.startedAt = now();
      next.finishedAt = null;
      next.cursorAfterVideoId = 0;
    } else if (!next.startedAt) {
      next.startedAt = now();
    }
    next.totalMissing = pending;
    next.total = Math.max(next.total, next.processed + pending);
    next.paused = false;
    next.waitingForVideoSync = false;
    next.lastError = null;
    next.updatedAt = now();
    if (pending <= 0) {
      next.phase = "completed";
      next.finishedAt = now();
      next.nextRunAt = null;
    } else {
      next.phase = "waiting";
      next.finishedAt = null;
      if (
        syncRuntime.favoritesSyncWorkingState ||
        syncRuntime.favoritesSyncTask ||
        syncRuntime.favoritesSyncStartPending
      ) {
        next.waitingForVideoSync = true;
        next.nextRunAt = null;
      } else {
        next.nextRunAt =
          options.immediate === false
            ? resolveTagEnrichmentBatchNextRunAt(
                now(),
                Math.random,
                next.intervalSeconds,
              )
            : now() + 1000;
      }
    }
    return { ...next };
  });

  scheduleTagEnrichment(meta);
  if (
    meta.phase === "waiting" &&
    !meta.waitingForVideoSync &&
    options.immediate !== false
  ) {
    void triggerTagEnrichment();
  }
  return meta.totalMissing > 0;
}

export async function pauseTagEnrichmentTask() {
  syncRuntime.tagEnrichmentStopRequested = true;
  const meta = await mutateTagEnrichmentState((state) => {
    const current = ensureTagEnrichmentMeta(state);
    current.phase = "paused";
    current.paused = true;
    current.waitingForVideoSync = false;
    current.nextRunAt = null;
    current.updatedAt = now();
    return { ...current };
  });
  scheduleTagEnrichment(null);
  return meta;
}

export async function dismissTagEnrichmentStatus() {
  syncRuntime.tagEnrichmentStopRequested = true;
  scheduleTagEnrichment(null);
  const runningTask = syncRuntime.tagEnrichmentTask;
  if (runningTask) await runningTask;

  await mutateTagEnrichmentState((state) => {
    const current = ensureTagEnrichmentMeta(state);
    const timestamp = now();
    current.phase = "idle";
    current.paused = false;
    current.waitingForVideoSync = false;
    current.dismissedAt = timestamp;
    current.nextRunAt = null;
    current.retryAttempt = 0;
    current.riskCount = 0;
    current.lastError = null;
    current.updatedAt = timestamp;
  });
  return getTagEnrichmentStatus(await readState());
}

export async function restoreTagEnrichmentTask() {
  const meta = await withState((state) => {
    const current = ensureTagEnrichmentMeta(state);
    if (current.paused || current.phase === "paused") return { ...current };
    if (current.phase === "running") {
      current.phase = "waiting";
      current.waitingForVideoSync = false;
      current.nextRunAt = now() + TAG_ENRICH_RESTORE_DELAY_MS;
      current.updatedAt = now();
    } else if (current.phase === "waiting" && !current.nextRunAt) {
      current.waitingForVideoSync = false;
      current.nextRunAt = now() + TAG_ENRICH_RESTORE_DELAY_MS;
      current.updatedAt = now();
    }
    return { ...current };
  }, true);
  scheduleTagEnrichment(meta);
}

export function getTagEnrichmentStatus(state: LocalState) {
  if (!TAG_SYNC_ENABLED) {
    return {
      phase: "paused" as const,
      paused: true,
      running: false,
      dismissedAt: null,
      selectedFolderIds: [],
      scopeVideoCount: 0,
      waitingForVideoSync: false,
      batchSize: TAG_ENRICH_BATCH_SIZE_DEFAULT,
      intervalSeconds: TAG_ENRICH_INTERVAL_SECONDS_DEFAULT,
      batchSizeMin: TAG_ENRICH_BATCH_SIZE_MIN,
      batchSizeMax: TAG_ENRICH_BATCH_SIZE_MAX,
      intervalSecondsMin: TAG_ENRICH_INTERVAL_SECONDS_MIN,
      intervalSecondsMax: TAG_ENRICH_INTERVAL_SECONDS_MAX,
      cursorAfterVideoId: 0,
      total: 0,
      totalMissing: 0,
      processed: 0,
      succeeded: 0,
      empty: 0,
      failed: 0,
      tagsBound: 0,
      lastBatchProcessed: 0,
      lastBatchSucceeded: 0,
      lastBatchEmpty: 0,
      lastBatchFailed: 0,
      lastBatchBound: 0,
      startedAt: null,
      finishedAt: null,
      nextRunAt: null,
      retryAttempt: 0,
      riskCount: 0,
      lastRunAt: null,
      updatedAt: 0,
      lastError: "Tag sync is disabled",
      errors: [],
    };
  }
  const meta = ensureTagEnrichmentMeta(state);
  const totalMissing = countMissingSystemTagVideos(state, meta);
  return {
    phase: meta.phase,
    paused: meta.paused,
    running:
      Boolean(syncRuntime.tagEnrichmentTask) || meta.phase === "running",
    dismissedAt: meta.dismissedAt,
    selectedFolderIds: [...meta.selectedFolderIds],
    scopeVideoCount: countTagEnrichmentScopeVideos(state, meta),
    waitingForVideoSync:
      meta.waitingForVideoSync &&
      !meta.paused &&
      (meta.phase === "running" || meta.phase === "waiting"),
    batchSize: meta.batchSize,
    intervalSeconds: meta.intervalSeconds,
    batchSizeMin: TAG_ENRICH_BATCH_SIZE_MIN,
    batchSizeMax: TAG_ENRICH_BATCH_SIZE_MAX,
    intervalSecondsMin: TAG_ENRICH_INTERVAL_SECONDS_MIN,
    intervalSecondsMax: TAG_ENRICH_INTERVAL_SECONDS_MAX,
    cursorAfterVideoId: meta.cursorAfterVideoId,
    total: Math.max(meta.total, meta.processed + totalMissing),
    totalMissing,
    processed: meta.processed,
    succeeded: meta.succeeded,
    empty: meta.empty,
    failed: meta.failed,
    tagsBound: meta.tagsBound,
    lastBatchProcessed: meta.lastBatchProcessed,
    lastBatchSucceeded: meta.lastBatchSucceeded,
    lastBatchEmpty: meta.lastBatchEmpty,
    lastBatchFailed: meta.lastBatchFailed,
    lastBatchBound: meta.lastBatchBound,
    startedAt: meta.startedAt,
    finishedAt: meta.finishedAt,
    nextRunAt: meta.nextRunAt,
    retryAttempt: meta.retryAttempt,
    riskCount: meta.riskCount,
    lastRunAt: meta.lastRunAt,
    updatedAt: meta.updatedAt,
    lastError: meta.lastError,
    errors: meta.errors.slice(-20),
  };
}

export async function updateTagEnrichmentSettings(
  payload: Record<string, unknown>,
) {
  const meta = await mutateTagEnrichmentState((state) => {
    const current = ensureTagEnrichmentMeta(state);
    current.batchSize = Math.min(
      TAG_ENRICH_BATCH_SIZE_MAX,
      Math.max(
        TAG_ENRICH_BATCH_SIZE_MIN,
        toInt(payload.batchSize, current.batchSize),
      ),
    );
    current.intervalSeconds = Math.min(
      TAG_ENRICH_INTERVAL_SECONDS_MAX,
      Math.max(
        TAG_ENRICH_INTERVAL_SECONDS_MIN,
        toInt(payload.intervalSeconds, current.intervalSeconds),
      ),
    );
    if (current.phase === "waiting" && !current.paused) {
      current.nextRunAt = resolveTagEnrichmentBatchNextRunAt(
        now(),
        Math.random,
        current.intervalSeconds,
      );
    }
    current.updatedAt = now();
    return { ...current };
  });
  scheduleTagEnrichment(meta);
  return getTagEnrichmentStatus(await readState());
}
