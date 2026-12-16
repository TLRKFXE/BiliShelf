import { createDefaultAiState } from "../shared/ai-state.js";
import {
  BILI_ORIGIN,
  DEFAULT_COVER,
  EXTENSION_UPDATE_REQUEST_TIMEOUT_MS,
  REMOTE_FAVORITE_ORDER_FALLBACK_BASE_MS,
  STAGE3_RECONCILE_DEFAULT_INTERVAL_MINUTES,
  TAG_ENRICH_BATCH_SIZE_DEFAULT,
  TAG_ENRICH_BATCH_SIZE_MAX,
  TAG_ENRICH_BATCH_SIZE_MIN,
  TAG_ENRICH_INTERVAL_SECONDS_DEFAULT,
  TAG_ENRICH_INTERVAL_SECONDS_MAX,
  TAG_ENRICH_INTERVAL_SECONDS_MIN,
} from "./constants.ts";
import type {
  BidirectionalSyncMeta,
  BiliFolderMediaListData,
  FavoritesSyncIncompleteFolder,
  FavoritesSyncJob,
  FavoritesSyncJobMeta,
  FavoritesSyncJobPhase,
  FavoritesSyncRetryState,
  FavoritesSyncStatus,
  FavoritesSyncSummaryStatus,
  FavoritesSyncUnavailableFolder,
  FavoritesSyncUnresolvedItem,
  FollowingUpImportStatus,
  InvalidVideoRecoveryStatus,
  LocalState,
  Stage3ReconcileMeta,
  TagEnrichmentErrorItem,
  TagEnrichmentMeta,
  TagEnrichmentPhase,
  WebDavMeta,
} from "./types.ts";

export function now() {
  return Date.now();
}

export function normalizeText(value: unknown) {
  return String(value ?? "")
    .replace(/^\uFEFF/, "")
    .trim();
}

export function normalizeKey(value: unknown) {
  return normalizeText(value).toLocaleLowerCase();
}

// BV IDs are case-sensitive. Keep the shared text normalization for folder,
// tag, and search fields, but never fold the case of a video identifier.
export function normalizeBvidKey(value: unknown) {
  return normalizeOutputBvid(normalizeText(value));
}

export function normalizeOutputBvid(value: string) {
  const copyMarker = "__copy__";
  const markerIndex = value.indexOf(copyMarker);
  if (markerIndex < 0) return value;
  return value.slice(0, markerIndex);
}

export function toInt(value: unknown, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

export function toIntOrNull(value: unknown) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

export function toAid(value: unknown) {
  const parsed = toInt(value, 0);
  return parsed > 0 ? parsed : 0;
}

export function parseListParam(params: URLSearchParams, key: string) {
  const raw = params.get(key) || "";
  return raw
    .split(",")
    .map((item) => normalizeText(item))
    .filter(Boolean);
}

export function includesIgnoreCase(source: string, keyword: string) {
  if (!keyword) return true;
  return source.toLocaleLowerCase().includes(keyword.toLocaleLowerCase());
}

export function paginate<T>(
  items: T[],
  pageRaw: string | null,
  pageSizeRaw: string | null,
) {
  const page = Math.max(1, toInt(pageRaw, 1));
  const pageSize = Math.max(1, toInt(pageSizeRaw, 30));
  const total = items.length;
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    pagination: {
      page,
      pageSize,
      total,
    },
  };
}

export function normalizeCoverUrl(input: unknown) {
  const value = normalizeText(input);
  if (!value) return DEFAULT_COVER;
  if (value.startsWith("//")) return `https:${value}`;
  if (value.startsWith("http://")) {
    return value.replace(/^http:\/\//i, "https://");
  }
  return value;
}

export function normalizeBiliVideoUrl(input: unknown, bvidFallback?: unknown) {
  const value = normalizeText(input);
  const fallbackBvid = normalizeText(bvidFallback);
  const fallback = fallbackBvid ? `${BILI_ORIGIN}/video/${fallbackBvid}/` : "";

  if (!value) return fallback;

  const appSchemeMatch = value.match(/^bilibili:\/\/video\/([^/?#]+)/i);
  if (appSchemeMatch) {
    const token = normalizeText(appSchemeMatch[1]);
    if (/^BV[0-9A-Za-z]+$/i.test(token)) {
      return `${BILI_ORIGIN}/video/${token}/`;
    }
    if (fallback) return fallback;
    if (/^\d+$/.test(token)) return `${BILI_ORIGIN}/video/av${token}/`;
    return `${BILI_ORIGIN}/video/${token}/`;
  }

  if (value.startsWith("//")) return `https:${value}`;
  if (value.startsWith("/video/")) return `${BILI_ORIGIN}${value}`;
  if (/^video\//i.test(value)) return `${BILI_ORIGIN}/${value}`;
  if (/^BV[0-9A-Za-z]+$/i.test(value)) return `${BILI_ORIGIN}/video/${value}/`;
  if (/^av\d+$/i.test(value)) return `${BILI_ORIGIN}/video/${value}/`;
  if (/^\d+$/.test(value)) {
    return fallback || `${BILI_ORIGIN}/video/av${value}/`;
  }
  if (/^http:\/\//i.test(value)) {
    return value.replace(/^http:\/\//i, "https://");
  }
  if (/^https?:\/\//i.test(value)) return value;

  return fallback || value;
}

export function parseTimestampInput(value: unknown) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1e12 ? Math.trunc(value) : Math.trunc(value * 1000);
  }
  const text = normalizeText(value);
  if (!text) return null;

  const numeric = Number(text);
  if (Number.isFinite(numeric)) {
    return numeric > 1e12 ? Math.trunc(numeric) : Math.trunc(numeric * 1000);
  }
  const normalizedDateText =
    text.includes(" ") && !text.includes("T") ? text.replace(" ", "T") : text;
  const parsed = Date.parse(normalizedDateText);
  if (Number.isFinite(parsed)) return Math.trunc(parsed);
  return null;
}

export function formatTimestamp(value: number | null | undefined) {
  if (!Number.isFinite(value ?? NaN) || !value) return "";
  const date = new Date(Number(value));
  if (Number.isNaN(date.getTime())) return "";
  const pad = (num: number) => String(num).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function toMillis(value: unknown, fallback: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  if (parsed > 1e12) return Math.trunc(parsed);
  return Math.trunc(parsed * 1000);
}

export function resolveRemoteFavoriteAddedAt(
  rawFavTime: unknown,
  page: number,
  pageSize: number,
  indexInPage: number,
) {
  const parsed = Number(rawFavTime);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed > 1e12 ? Math.trunc(parsed) : Math.trunc(parsed * 1000);
  }

  const remoteIndex = Math.max(
    0,
    (Math.max(1, page) - 1) * pageSize + indexInPage,
  );
  return REMOTE_FAVORITE_ORDER_FALLBACK_BASE_MS - remoteIndex;
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  timeoutLabel = "Bilibili API request",
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (
      (typeof DOMException !== "undefined" &&
        error instanceof DOMException &&
        error.name === "AbortError") ||
      (error &&
        typeof error === "object" &&
        "name" in error &&
        (error as { name?: unknown }).name === "AbortError")
    ) {
      throw new Error(`${timeoutLabel} timeout (${timeoutMs}ms)`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchFromUpdateMirrors(
  urls: string[],
  init: RequestInit,
  timeoutLabel: string,
) {
  const attempts = urls.map(async (url) => {
    const response = await fetchWithTimeout(
      url,
      init,
      EXTENSION_UPDATE_REQUEST_TIMEOUT_MS,
      timeoutLabel,
    );
    if (!response.ok) {
      throw new Error(`${timeoutLabel} failed (${response.status})`);
    }
    return response;
  });

  try {
    return await Promise.any(attempts);
  } catch (error) {
    if (error instanceof AggregateError) {
      const messages = error.errors
        .map((item) => (item instanceof Error ? item.message : String(item)))
        .filter(Boolean);
      throw new Error(messages.join("; ") || `${timeoutLabel} failed`);
    }
    throw error;
  }
}

export function isRetryableStatus(status: number) {
  return status === 408 || status === 429 || status >= 500;
}

export function parseRetryAfterMs(value: unknown, referenceTime = now()) {
  const text = normalizeText(value);
  if (!text) return null;
  const seconds = Number(text);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const target = Date.parse(text);
  if (!Number.isFinite(target)) return null;
  return Math.max(0, target - referenceTime);
}

export function isRiskControlError(message: string) {
  const text = normalizeText(message);
  return text.includes("(412)") || text.includes(" 412");
}

export function resolveFolderHasMore(
  payload: BiliFolderMediaListData,
  page: number,
  pageSize: number,
  pageMediaCount: number,
) {
  if (typeof payload.has_more === "boolean") return payload.has_more;
  const total = Number(payload.info?.media_count ?? 0);
  if (Number.isFinite(total) && total > 0) {
    return page * pageSize < total;
  }
  return pageMediaCount >= pageSize;
}

export function uniqueTextList(items: unknown[]) {
  const seen = new Set<string>();
  const values: string[] = [];
  for (const item of items) {
    const text = normalizeText(item);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    values.push(text);
  }
  return values;
}

export function parsePipeList(raw: unknown) {
  return uniqueTextList(
    String(raw ?? "")
      .split("|")
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

export function csvEscape(value: unknown) {
  const text = String(value ?? "");
  if (text.includes('"') || text.includes(",") || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export const defaultTagEnrichmentMeta = (): TagEnrichmentMeta => ({
  phase: "idle",
  paused: false,
  dismissedAt: null,
  selectedFolderIds: [],
  waitingForVideoSync: false,
  batchSize: TAG_ENRICH_BATCH_SIZE_DEFAULT,
  intervalSeconds: TAG_ENRICH_INTERVAL_SECONDS_DEFAULT,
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
  updatedAt: now(),
  lastError: null,
  checkedEmptyVideoIds: [],
  skippedVideoIds: [],
  errors: [],
});

export function normalizeTagEnrichmentPhase(
  value: unknown,
  paused: boolean,
): TagEnrichmentPhase {
  const phase = normalizeText(value) as TagEnrichmentPhase;
  if (
    phase === "idle" ||
    phase === "running" ||
    phase === "waiting" ||
    phase === "paused" ||
    phase === "completed" ||
    phase === "failed"
  ) {
    return paused ? "paused" : phase;
  }
  return paused ? "paused" : "idle";
}

export function normalizePositiveIntList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(value.map((item) => toInt(item)).filter((item) => item > 0)),
  ).sort((left, right) => left - right);
}

export function normalizeTagEnrichmentMeta(raw: unknown): TagEnrichmentMeta {
  const source =
    raw && typeof raw === "object" ? (raw as Partial<TagEnrichmentMeta>) : {};
  const paused = Boolean(source.paused) || source.phase === "paused";
  const processed = Math.max(0, toInt(source.processed));
  const totalMissing = Math.max(0, toInt(source.totalMissing));
  const errors = Array.isArray(source.errors)
    ? source.errors
        .map((item) => {
          const candidate =
            item && typeof item === "object"
              ? (item as Partial<TagEnrichmentErrorItem>)
              : {};
          const videoId = Math.max(0, toInt(candidate.videoId));
          const message = normalizeText(candidate.message);
          if (!videoId || !message) return null;
          return {
            videoId,
            bvid: normalizeText(candidate.bvid),
            message,
            occurredAt: Math.max(0, toInt(candidate.occurredAt)),
          };
        })
        .filter((item): item is TagEnrichmentErrorItem => Boolean(item))
        .slice(-100)
    : [];

  return {
    phase: normalizeTagEnrichmentPhase(source.phase, paused),
    paused,
    dismissedAt: toIntOrNull(source.dismissedAt),
    selectedFolderIds: normalizePositiveIntList(source.selectedFolderIds),
    waitingForVideoSync: Boolean(source.waitingForVideoSync),
    batchSize: Math.min(
      TAG_ENRICH_BATCH_SIZE_MAX,
      Math.max(
        TAG_ENRICH_BATCH_SIZE_MIN,
        toInt(source.batchSize, TAG_ENRICH_BATCH_SIZE_DEFAULT),
      ),
    ),
    intervalSeconds: Math.min(
      TAG_ENRICH_INTERVAL_SECONDS_MAX,
      Math.max(
        TAG_ENRICH_INTERVAL_SECONDS_MIN,
        toInt(source.intervalSeconds, TAG_ENRICH_INTERVAL_SECONDS_DEFAULT),
      ),
    ),
    cursorAfterVideoId: Math.max(0, toInt(source.cursorAfterVideoId)),
    total: Math.max(processed + totalMissing, Math.max(0, toInt(source.total))),
    totalMissing,
    processed,
    succeeded: Math.max(0, toInt(source.succeeded)),
    empty: Math.max(0, toInt(source.empty)),
    failed: Math.max(0, toInt(source.failed)),
    tagsBound: Math.max(0, toInt(source.tagsBound)),
    lastBatchProcessed: Math.max(0, toInt(source.lastBatchProcessed)),
    lastBatchSucceeded: Math.max(0, toInt(source.lastBatchSucceeded)),
    lastBatchEmpty: Math.max(0, toInt(source.lastBatchEmpty)),
    lastBatchFailed: Math.max(0, toInt(source.lastBatchFailed)),
    lastBatchBound: Math.max(0, toInt(source.lastBatchBound)),
    startedAt: toIntOrNull(source.startedAt),
    finishedAt: toIntOrNull(source.finishedAt),
    nextRunAt: toIntOrNull(source.nextRunAt),
    retryAttempt: Math.max(0, toInt(source.retryAttempt)),
    riskCount: Math.max(0, toInt(source.riskCount)),
    lastRunAt: toIntOrNull(source.lastRunAt),
    updatedAt: Math.max(0, toInt(source.updatedAt, now())),
    lastError: normalizeText(source.lastError) || null,
    checkedEmptyVideoIds: normalizePositiveIntList(source.checkedEmptyVideoIds),
    skippedVideoIds: normalizePositiveIntList(source.skippedVideoIds),
    errors,
  };
}

export function normalizeBiliToLocalEnabled(value: unknown) {
  return typeof value === "boolean" ? value : true;
}

export function normalizeBiliDeleteToLocalEnabled(value: unknown) {
  return typeof value === "boolean" ? value : true;
}

export function defaultBidirectionalSyncMeta(): BidirectionalSyncMeta {
  return {
    biliToLocalEnabled: true,
    biliDeleteToLocalEnabled: true,
    localToBiliEnabled: false,
    updatedAt: now(),
  };
}

export const defaultWebDavMeta = (): WebDavMeta => ({
  enabled: false,
  baseUrl: "",
  username: "",
  password: "",
  remotePath: "bilishelf",
  lastTestAt: null,
  lastTestOk: false,
  lastError: null,
  lastBackupAt: null,
  lastBackupFile: null,
  lastRestoreAt: null,
  updatedAt: now(),
});

export const defaultStage3ReconcileMeta = (): Stage3ReconcileMeta => ({
  enabled: true,
  intervalMinutes: STAGE3_RECONCILE_DEFAULT_INTERVAL_MINUTES,
  cursorAfterRemoteMediaId: 0,
  nextRunAt: null,
  running: false,
  lastRunAt: null,
  lastError: null,
  lastRemoteMediaId: null,
  lastSummary: {
    foldersDetected: 0,
    foldersSynced: 0,
    videosProcessed: 0,
    videosUpserted: 0,
    skippedMissingBvid: 0,
    unresolvedMissingBvid: 0,
    unavailableRemoteVideos: 0,
    incompleteFolders: 0,
    folderLinksAdded: 0,
    folderLinksRemoved: 0,
    tagsBound: 0,
    errorCount: 0,
  },
});

export const defaultState = (): LocalState => ({
  counters: {
    folder: 1,
    articleFolder: 1,
    video: 1,
    folderItem: 1,
    tag: 1,
    videoTag: 1,
    comment: 1,
    article: 1,
  },
  folders: [],
  articleFolders: [],
  videos: [],
  folderItems: [],
  tags: [],
  videoTags: [],
  followedUps: [],
  comments: [],
  articles: [],
  syncMeta: {
    tagEnrichment: defaultTagEnrichmentMeta(),
    bidirectionalSync: defaultBidirectionalSyncMeta(),
    webdav: defaultWebDavMeta(),
    stage3Reconcile: defaultStage3ReconcileMeta(),
    favoritesJob: defaultFavoritesSyncJobMeta(),
  },
  ai: createDefaultAiState(now()),
});

export const emptyFavoritesSyncSummary = (): FavoritesSyncSummaryStatus => ({
  foldersDetected: 0,
  foldersSynced: 0,
  videosProcessed: 0,
  videosUpserted: 0,
  skippedMissingBvid: 0,
  unresolvedMissingBvid: 0,
  unavailableRemoteVideos: 0,
  incompleteFolders: 0,
  folderLinksAdded: 0,
  folderLinksRemoved: 0,
  tagsBound: 0,
  errorCount: 0,
});

export const defaultFavoritesSyncStatus = (): FavoritesSyncStatus => ({
  running: false,
  startedAt: null,
  finishedAt: null,
  total: 0,
  current: 0,
  folderTitle: "",
  folderIndex: 0,
  folderTotal: 0,
  message: "",
  lastError: null,
  riskBlocked: false,
  phase: "idle",
  nextRetryAt: null,
  retryAutomatic: false,
  retryReason: null,
  retryAttempt: 0,
  riskCount: 0,
  selectedRemoteFolderIds: [],
  completedRemoteFolderIds: [],
  currentFolderRemoteId: null,
  currentPage: 1,
  resumePageByFolder: {},
  invalidVideosDetected: 0,
  invalidVideoIds: [],
  summary: emptyFavoritesSyncSummary(),
  errors: [],
  unresolvedItems: [],
  incompleteFolders: [],
  unavailableFolders: [],
});

export function normalizeFavoritesSyncSummary(
  value: unknown,
): FavoritesSyncSummaryStatus {
  const raw =
    value && typeof value === "object"
      ? (value as Partial<FavoritesSyncSummaryStatus>)
      : {};
  return {
    foldersDetected: Math.max(0, toInt(raw.foldersDetected, 0)),
    foldersSynced: Math.max(0, toInt(raw.foldersSynced, 0)),
    videosProcessed: Math.max(0, toInt(raw.videosProcessed, 0)),
    videosUpserted: Math.max(0, toInt(raw.videosUpserted, 0)),
    skippedMissingBvid: Math.max(0, toInt(raw.skippedMissingBvid, 0)),
    unresolvedMissingBvid: Math.max(0, toInt(raw.unresolvedMissingBvid, 0)),
    unavailableRemoteVideos: Math.max(0, toInt(raw.unavailableRemoteVideos, 0)),
    incompleteFolders: Math.max(0, toInt(raw.incompleteFolders, 0)),
    folderLinksAdded: Math.max(0, toInt(raw.folderLinksAdded, 0)),
    folderLinksRemoved: Math.max(0, toInt(raw.folderLinksRemoved, 0)),
    tagsBound: Math.max(0, toInt(raw.tagsBound, 0)),
    errorCount: Math.max(0, toInt(raw.errorCount, 0)),
  };
}

export function normalizeFavoritesSyncErrors(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const raw = item as { folder?: unknown; message?: unknown };
      const message = normalizeText(raw.message);
      if (!message) return null;
      return {
        folder: normalizeText(raw.folder) || "__sync__",
        message,
      };
    })
    .filter((item): item is { folder: string; message: string } =>
      Boolean(item),
    )
    .slice(-100);
}

export function normalizeFavoritesSyncUnresolvedItems(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const raw = item as Partial<FavoritesSyncUnresolvedItem>;
      const remoteFolderId = toInt(raw.remoteFolderId);
      const reason = normalizeText(raw.reason);
      if (remoteFolderId <= 0 || !reason) return null;
      return {
        remoteFolderId,
        folder:
          normalizeText(raw.folder) || `Bilibili Favorite ${remoteFolderId}`,
        aid: toAid(raw.aid) || null,
        title: normalizeText(raw.title),
        reason,
      };
    })
    .filter((item): item is FavoritesSyncUnresolvedItem => Boolean(item))
    .slice(-100);
}

export function normalizeFavoritesSyncIncompleteFolders(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const raw = item as Partial<FavoritesSyncIncompleteFolder>;
      const remoteFolderId = toInt(raw.remoteFolderId);
      const reason = normalizeText(raw.reason);
      if (remoteFolderId <= 0 || !reason) return null;
      return {
        remoteFolderId,
        folder:
          normalizeText(raw.folder) || `Bilibili Favorite ${remoteFolderId}`,
        expected: Math.max(0, toInt(raw.expected, 0)),
        observed: Math.max(0, toInt(raw.observed, 0)),
        reason,
      };
    })
    .filter((item): item is FavoritesSyncIncompleteFolder => Boolean(item))
    .slice(-100);
}

export function normalizeFavoritesSyncUnavailableFolders(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const raw = item as Partial<FavoritesSyncUnavailableFolder>;
      const remoteFolderId = toInt(raw.remoteFolderId);
      const expected = Math.max(0, toInt(raw.expected, 0));
      const observed = Math.max(0, toInt(raw.observed, 0));
      const unavailable = Math.max(
        0,
        toInt(raw.unavailable, Math.max(0, expected - observed)),
      );
      if (remoteFolderId <= 0 || unavailable <= 0) return null;
      return {
        remoteFolderId,
        folder:
          normalizeText(raw.folder) || `Bilibili Favorite ${remoteFolderId}`,
        expected,
        observed,
        unavailable,
        reason:
          normalizeText(raw.reason) ||
          "Bilibili did not return these unavailable videos",
      };
    })
    .filter((item): item is FavoritesSyncUnavailableFolder => Boolean(item))
    .slice(-100);
}

export function normalizeBvidKeysByFolder(value: unknown) {
  const normalized: Record<string, string[]> = {};
  if (!value || typeof value !== "object") return normalized;
  for (const [remoteIdRaw, keysRaw] of Object.entries(value)) {
    const remoteId = toInt(remoteIdRaw);
    if (remoteId <= 0 || !Array.isArray(keysRaw)) continue;
    normalized[String(remoteId)] = Array.from(
      new Set(keysRaw.map((item) => normalizeBvidKey(item)).filter(Boolean)),
    ).sort();
  }
  return normalized;
}

export function normalizeCountByFolder(value: unknown) {
  const normalized: Record<string, number> = {};
  if (!value || typeof value !== "object") return normalized;
  for (const [remoteIdRaw, countRaw] of Object.entries(value)) {
    const remoteId = toInt(remoteIdRaw);
    if (remoteId <= 0) continue;
    normalized[String(remoteId)] = Math.max(0, toInt(countRaw, 0));
  }
  return normalized;
}

export function normalizeFavoritesSyncStatus(
  value: unknown,
): FavoritesSyncStatus {
  const raw =
    value && typeof value === "object"
      ? (value as Partial<FavoritesSyncStatus>)
      : {};
  const resumePageByFolder: Record<string, number> = {};
  const rawResume =
    raw.resumePageByFolder && typeof raw.resumePageByFolder === "object"
      ? raw.resumePageByFolder
      : {};
  for (const [remoteIdRaw, pageRaw] of Object.entries(rawResume)) {
    const remoteId = toInt(remoteIdRaw);
    const page = toInt(pageRaw);
    if (remoteId > 0 && page > 1) resumePageByFolder[String(remoteId)] = page;
  }
  const invalidVideoIds = Array.isArray(raw.invalidVideoIds)
    ? Array.from(
        new Set(
          raw.invalidVideoIds.map((id) => toInt(id)).filter((id) => id > 0),
        ),
      )
    : [];
  return {
    running: false,
    startedAt: toIntOrNull(raw.startedAt),
    finishedAt: toIntOrNull(raw.finishedAt),
    total: Math.max(0, toInt(raw.total, 0)),
    current: Math.max(0, toInt(raw.current, 0)),
    folderTitle: normalizeText(raw.folderTitle),
    folderIndex: Math.max(0, toInt(raw.folderIndex, 0)),
    folderTotal: Math.max(0, toInt(raw.folderTotal, 0)),
    message: normalizeText(raw.message),
    lastError: normalizeText(raw.lastError) || null,
    riskBlocked: Boolean(raw.riskBlocked),
    phase:
      raw.phase === "running" ||
      raw.phase === "paused" ||
      raw.phase === "waiting" ||
      raw.phase === "failed" ||
      raw.phase === "completed"
        ? raw.phase
        : "idle",
    nextRetryAt: toIntOrNull(raw.nextRetryAt),
    retryAutomatic: Boolean(raw.retryAutomatic),
    retryReason: normalizeText(raw.retryReason) || null,
    retryAttempt: Math.max(0, toInt(raw.retryAttempt, 0)),
    riskCount: Math.max(0, toInt(raw.riskCount, 0)),
    selectedRemoteFolderIds: normalizeSelectedRemoteFolderIds(
      raw.selectedRemoteFolderIds,
    ),
    completedRemoteFolderIds: normalizeSelectedRemoteFolderIds(
      raw.completedRemoteFolderIds,
    ),
    currentFolderRemoteId: toIntOrNull(raw.currentFolderRemoteId),
    currentPage: Math.max(1, toInt(raw.currentPage, 1)),
    resumePageByFolder,
    invalidVideosDetected: Math.max(
      invalidVideoIds.length,
      toInt(raw.invalidVideosDetected, 0),
    ),
    invalidVideoIds,
    summary: normalizeFavoritesSyncSummary(raw.summary),
    errors: normalizeFavoritesSyncErrors(raw.errors),
    unresolvedItems: normalizeFavoritesSyncUnresolvedItems(raw.unresolvedItems),
    incompleteFolders: normalizeFavoritesSyncIncompleteFolders(
      raw.incompleteFolders,
    ),
    unavailableFolders: normalizeFavoritesSyncUnavailableFolders(
      raw.unavailableFolders,
    ),
  };
}

export function normalizeSelectedRemoteFolderIds(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(value.map((id) => toInt(id)).filter((id) => id > 0)),
  ).sort((left, right) => left - right);
}

export function normalizeFavoritesSyncJobMeta(
  value: unknown = null,
): FavoritesSyncJobMeta {
  const raw =
    value && typeof value === "object"
      ? (value as {
          active?: unknown;
          lastStatus?: unknown;
          deletionCandidatesByFolder?: unknown;
        })
      : {};
  const lastStatus = normalizeFavoritesSyncStatus(raw.lastStatus);
  const deletionCandidatesByFolder = normalizeBvidKeysByFolder(
    raw.deletionCandidatesByFolder,
  );
  if (!raw.active || typeof raw.active !== "object") {
    return { active: null, lastStatus, deletionCandidatesByFolder };
  }

  const activeRaw = raw.active as Partial<FavoritesSyncJob>;
  const id = normalizeText(activeRaw.id);
  if (!id) return { active: null, lastStatus, deletionCandidatesByFolder };

  const currentFolderRemoteId = toIntOrNull(activeRaw.currentFolderRemoteId);
  const nextPageRaw = Math.max(1, toInt(activeRaw.nextPage, 1));
  const rawSeen =
    activeRaw.seenBvidKeysByFolder &&
    typeof activeRaw.seenBvidKeysByFolder === "object"
      ? (activeRaw.seenBvidKeysByFolder as Record<string, unknown>)
      : {};
  const seenBvidKeysByFolder = normalizeBvidKeysByFolder(rawSeen);

  let nextPage =
    currentFolderRemoteId && currentFolderRemoteId > 0 ? nextPageRaw : 1;
  if (
    currentFolderRemoteId &&
    nextPage > 1 &&
    !Array.isArray(rawSeen[String(currentFolderRemoteId)])
  ) {
    nextPage = 1;
    seenBvidKeysByFolder[String(currentFolderRemoteId)] = [];
  }

  const phase: FavoritesSyncJobPhase =
    activeRaw.phase === "running" ||
    activeRaw.phase === "failed" ||
    activeRaw.phase === "waiting" ||
    activeRaw.phase === "paused"
      ? activeRaw.phase
      : "paused";
  const invalidVideoIds = Array.isArray(activeRaw.invalidVideoIds)
    ? Array.from(
        new Set(
          activeRaw.invalidVideoIds
            .map((id) => toInt(id))
            .filter((id) => id > 0),
        ),
      )
    : [];
  const retryRaw =
    activeRaw.retry && typeof activeRaw.retry === "object"
      ? (activeRaw.retry as Partial<FavoritesSyncRetryState>)
      : {};
  const active: FavoritesSyncJob = {
    id,
    phase: phase === "running" ? "paused" : phase,
    selectedRemoteFolderIds: normalizeSelectedRemoteFolderIds(
      activeRaw.selectedRemoteFolderIds,
    ),
    currentFolderRemoteId:
      currentFolderRemoteId && currentFolderRemoteId > 0
        ? currentFolderRemoteId
        : null,
    currentFolderTitle: normalizeText(activeRaw.currentFolderTitle),
    currentFolderIndex: Math.max(0, toInt(activeRaw.currentFolderIndex, 0)),
    folderTotal: Math.max(0, toInt(activeRaw.folderTotal, 0)),
    nextPage,
    seenBvidKeysByFolder,
    observedRowCountByFolder: normalizeCountByFolder(
      activeRaw.observedRowCountByFolder,
    ),
    deletionCandidatesByFolder: normalizeBvidKeysByFolder(
      activeRaw.deletionCandidatesByFolder,
    ),
    completedRemoteFolderIds: normalizeSelectedRemoteFolderIds(
      activeRaw.completedRemoteFolderIds,
    ),
    startedAt: Math.max(0, toInt(activeRaw.startedAt, 0)),
    updatedAt: Math.max(0, toInt(activeRaw.updatedAt, 0)),
    total: Math.max(0, toInt(activeRaw.total, 0)),
    current: Math.max(0, toInt(activeRaw.current, 0)),
    summary: normalizeFavoritesSyncSummary(activeRaw.summary),
    invalidVideoIds,
    errors: normalizeFavoritesSyncErrors(activeRaw.errors),
    unresolvedItems: normalizeFavoritesSyncUnresolvedItems(
      activeRaw.unresolvedItems,
    ),
    incompleteFolders: normalizeFavoritesSyncIncompleteFolders(
      activeRaw.incompleteFolders,
    ),
    unavailableFolders: normalizeFavoritesSyncUnavailableFolders(
      activeRaw.unavailableFolders,
    ),
    riskBlocked: Boolean(activeRaw.riskBlocked),
    lastError: normalizeText(activeRaw.lastError) || null,
    retry: {
      attempt: Math.max(0, toInt(retryRaw.attempt, 0)),
      nextRetryAt: toIntOrNull(retryRaw.nextRetryAt),
      automatic: Boolean(retryRaw.automatic),
      reason: normalizeText(retryRaw.reason) || null,
      riskCount: Math.max(0, toInt(retryRaw.riskCount, 0)),
    },
  };
  if (Object.keys(active.deletionCandidatesByFolder).length === 0) {
    active.deletionCandidatesByFolder = normalizeBvidKeysByFolder(
      deletionCandidatesByFolder,
    );
  }
  return { active, lastStatus, deletionCandidatesByFolder };
}

export function defaultFavoritesSyncJobMeta(): FavoritesSyncJobMeta {
  return normalizeFavoritesSyncJobMeta();
}

export function createFavoritesSyncJob(
  selectedRemoteFolderIds: number[],
  startedAt = now(),
): FavoritesSyncJob {
  const selected = normalizeSelectedRemoteFolderIds(selectedRemoteFolderIds);
  const stamp = Math.max(0, toInt(startedAt, now()));
  return {
    id: `favorites-${stamp}-${selected.join("-") || "all"}`,
    phase: "running",
    selectedRemoteFolderIds: selected,
    currentFolderRemoteId: null,
    currentFolderTitle: "",
    currentFolderIndex: 0,
    folderTotal: 0,
    nextPage: 1,
    seenBvidKeysByFolder: {},
    observedRowCountByFolder: {},
    deletionCandidatesByFolder: {},
    completedRemoteFolderIds: [],
    startedAt: stamp,
    updatedAt: stamp,
    total: 0,
    current: 0,
    summary: emptyFavoritesSyncSummary(),
    invalidVideoIds: [],
    errors: [],
    unresolvedItems: [],
    incompleteFolders: [],
    unavailableFolders: [],
    riskBlocked: false,
    lastError: null,
    retry: {
      attempt: 0,
      nextRetryAt: null,
      automatic: false,
      reason: null,
      riskCount: 0,
    },
  };
}

export function equalRemoteFolderSelection(left: number[], right: number[]) {
  const normalizedLeft = normalizeSelectedRemoteFolderIds(left);
  const normalizedRight = normalizeSelectedRemoteFolderIds(right);
  return (
    normalizedLeft.length === normalizedRight.length &&
    normalizedLeft.every((id, index) => id === normalizedRight[index])
  );
}

export function prepareFavoritesSyncJob(
  meta: FavoritesSyncJobMeta,
  selectedRemoteFolderIds: number[],
  startedAt = now(),
) {
  const selected = normalizeSelectedRemoteFolderIds(selectedRemoteFolderIds);
  if (
    meta.active &&
    equalRemoteFolderSelection(meta.active.selectedRemoteFolderIds, selected)
  ) {
    meta.active.phase = "running";
    meta.active.updatedAt = Math.max(0, toInt(startedAt, now()));
    meta.active.riskBlocked = false;
    meta.active.retry.automatic = false;
    meta.active.retry.nextRetryAt = null;
    return meta.active;
  }
  meta.active = createFavoritesSyncJob(selected, startedAt);
  meta.active.deletionCandidatesByFolder = normalizeBvidKeysByFolder(
    meta.deletionCandidatesByFolder,
  );
  return meta.active;
}

export function statusFromFavoritesSyncJob(
  job: FavoritesSyncJob,
  running = false,
  finishedAt: number | null = null,
): FavoritesSyncStatus {
  const phase = running
    ? "running"
    : job.phase === "running"
      ? "paused"
      : job.phase;
  const resumePageByFolder: Record<string, number> = {};
  if (job.currentFolderRemoteId && job.nextPage > 1) {
    resumePageByFolder[String(job.currentFolderRemoteId)] = job.nextPage;
  }
  return {
    running,
    startedAt: job.startedAt || null,
    finishedAt,
    total: job.total,
    current: job.current,
    folderTitle: job.currentFolderTitle,
    folderIndex: job.currentFolderIndex,
    folderTotal: job.folderTotal,
    message:
      phase === "running"
        ? job.currentFolderTitle
          ? `Syncing: ${job.currentFolderTitle}`
          : "Starting favorites sync..."
        : job.riskBlocked
          ? "Favorites sync paused"
          : phase === "waiting"
            ? "Favorites sync waiting to retry"
            : phase === "failed"
              ? "Favorites sync failed"
              : "Favorites sync paused",
    lastError: job.lastError,
    riskBlocked: job.riskBlocked,
    phase,
    nextRetryAt: job.retry.nextRetryAt,
    retryAutomatic: job.retry.automatic,
    retryReason: job.retry.reason,
    retryAttempt: job.retry.attempt,
    riskCount: job.retry.riskCount,
    selectedRemoteFolderIds: [...job.selectedRemoteFolderIds],
    completedRemoteFolderIds: [...job.completedRemoteFolderIds],
    currentFolderRemoteId: job.currentFolderRemoteId,
    currentPage: Math.max(1, job.nextPage),
    resumePageByFolder,
    invalidVideosDetected: job.invalidVideoIds.length,
    invalidVideoIds: [...job.invalidVideoIds],
    summary: { ...job.summary },
    errors: job.errors.slice(-30),
    unresolvedItems: job.unresolvedItems.slice(-100),
    incompleteFolders: job.incompleteFolders.slice(-100),
    unavailableFolders: job.unavailableFolders.slice(-100),
  };
}

export function completeFavoritesSyncJob(
  meta: FavoritesSyncJobMeta,
  job: FavoritesSyncJob,
  finishedAt = now(),
) {
  meta.deletionCandidatesByFolder = normalizeBvidKeysByFolder(
    job.deletionCandidatesByFolder,
  );
  job.retry = {
    attempt: 0,
    nextRetryAt: null,
    automatic: false,
    reason: null,
    riskCount: 0,
  };
  meta.lastStatus = {
    ...statusFromFavoritesSyncJob(job, false, finishedAt),
    message:
      job.summary.unavailableRemoteVideos > 0 || job.invalidVideoIds.length > 0
        ? "Favorites sync completed with warnings"
        : "Favorites sync completed",
    phase: "completed",
    nextRetryAt: null,
    retryAutomatic: false,
  };
  meta.active = null;
  return meta.lastStatus;
}

export const defaultInvalidVideoRecoveryStatus =
  (): InvalidVideoRecoveryStatus => ({
    running: false,
    total: 0,
    current: 0,
    recovered: 0,
    notFound: 0,
    failed: 0,
    lastError: null,
  });

export function defaultFollowingUpImportStatus(): FollowingUpImportStatus {
  return {
    running: false,
    total: 0,
    current: 0,
    created: 0,
    updated: 0,
    failed: 0,
    lastError: null,
  };
}
