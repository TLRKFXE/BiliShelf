import type { HistoryModelSyncStatus } from "../../types";
import { request } from "./client";

export type { HistoryModelSyncStatus } from "../../types";

export type SyncFromBilibiliPayload = {
  cookie?: string;
  selectedRemoteFolderIds?: number[];
  offset?: number;
  startPage?: number;
  includeTagEnrichment?: boolean;
  maxFolders?: number;
  maxPagesPerFolder?: number;
  maxVideosPerFolder?: number;
};

export type SyncFromBilibiliResult = {
  ok: boolean;
  summary: {
    foldersDetected: number;
    foldersSynced: number;
    videosProcessed: number;
    videosUpserted: number;
    skippedMissingBvid: number;
    unresolvedMissingBvid: number;
    incompleteFolders: number;
    folderLinksAdded: number;
    folderLinksRemoved: number;
    tagsBound: number;
    errorCount: number;
  };
  hasMore?: boolean;
  nextOffset?: number | null;
  hasMorePage?: boolean;
  nextPage?: number | null;
  riskBlocked?: boolean;
  invalidVideosDetected?: number;
  invalidVideoIds?: number[];
  unresolvedItems: Array<{
    remoteFolderId: number;
    folder: string;
    aid: number | null;
    title: string;
    reason: string;
  }>;
  incompleteFolders: Array<{
    remoteFolderId: number;
    folder: string;
    expected: number;
    observed: number;
    reason: string;
  }>;
  errors: Array<{ folder: string; message: string }>;
  errorsOmitted?: number;
  syncedAt: number;
};

export type InvalidVideoRecoveryStatus = {
  running: boolean;
  total: number;
  current: number;
  recovered: number;
  notFound: number;
  failed: number;
  lastError: string | null;
};

export type SyncRemoteFolder = {
  remoteId: number;
  title: string;
  mediaCount: number;
};

export type TagEnrichmentStatus = {
  phase: "idle" | "running" | "waiting" | "paused" | "completed" | "failed";
  paused: boolean;
  running: boolean;
  dismissedAt: number | null;
  selectedFolderIds: number[];
  scopeVideoCount: number;
  waitingForVideoSync: boolean;
  batchSize: number;
  intervalSeconds: number;
  batchSizeMin: number;
  batchSizeMax: number;
  intervalSecondsMin: number;
  intervalSecondsMax: number;
  cursorAfterVideoId: number;
  total: number;
  totalMissing: number;
  processed: number;
  succeeded: number;
  empty: number;
  failed: number;
  tagsBound: number;
  lastBatchProcessed: number;
  lastBatchSucceeded: number;
  lastBatchEmpty: number;
  lastBatchFailed: number;
  lastBatchBound: number;
  startedAt: number | null;
  finishedAt: number | null;
  nextRunAt: number | null;
  retryAttempt: number;
  riskCount: number;
  lastRunAt: number | null;
  updatedAt: number;
  lastError: string | null;
  errors: Array<{
    videoId: number;
    bvid: string;
    message: string;
    occurredAt: number;
  }>;
};

export type TagEnrichmentSettings = Pick<
  TagEnrichmentStatus,
  | "batchSize"
  | "intervalSeconds"
  | "batchSizeMin"
  | "batchSizeMax"
  | "intervalSecondsMin"
  | "intervalSecondsMax"
>;

export type BidirectionalSyncSettings = {
  biliToLocalEnabled: boolean;
  biliDeleteToLocalEnabled: boolean;
  localToBiliEnabled: boolean;
  updatedAt: number;
};

export async function startInvalidVideoRecovery(videoIds: number[]) {
  return request<{
    ok: true;
    started: boolean;
    status: InvalidVideoRecoveryStatus;
  }>("/sync/bilibili/invalid-video-recovery/start", {
    method: "POST",
    body: JSON.stringify({ videoIds }),
  });
}

export async function fetchInvalidVideoRecoveryStatus() {
  return request<InvalidVideoRecoveryStatus>(
    "/sync/bilibili/invalid-video-recovery/status",
  );
}

export async function syncFromBilibili(payload: SyncFromBilibiliPayload = {}) {
  return request<SyncFromBilibiliResult>("/sync/bilibili", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchBilibiliSyncFolders(payload?: {
  cookie?: string;
  forceRefresh?: boolean;
}) {
  return request<{ ok: true; items: SyncRemoteFolder[]; total: number }>(
    "/sync/bilibili/folders",
    {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    },
  );
}

export async function startHistoryModelSync(payload?: {
  selectedRemoteFolderIds?: number[];
  resumePageByFolder?: Record<string, number>;
  restart?: boolean;
}) {
  return request<{
    ok: true;
    started: boolean;
    status: HistoryModelSyncStatus;
  }>("/sync/bilibili/history-model/start", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export async function fetchHistoryModelSyncStatus() {
  return request<HistoryModelSyncStatus>("/sync/bilibili/history-model/status");
}

export async function stopHistoryModelSync() {
  return request<{ ok: true; status: HistoryModelSyncStatus }>(
    "/sync/bilibili/history-model/stop",
    { method: "POST" },
  );
}

export async function dismissHistoryModelSyncStatus() {
  return request<{ ok: true; status: HistoryModelSyncStatus }>(
    "/sync/bilibili/history-model/dismiss",
    { method: "POST" },
  );
}

export async function fetchTagEnrichmentStatus() {
  return request<TagEnrichmentStatus>("/sync/bilibili/tag-enrichment/status");
}

export async function fetchTagEnrichmentSettings() {
  return request<TagEnrichmentStatus>("/sync/bilibili/tag-enrichment/settings");
}

export async function updateTagEnrichmentSettings(payload: {
  batchSize: number;
  intervalSeconds: number;
}) {
  return request<TagEnrichmentStatus>("/sync/bilibili/tag-enrichment/settings", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function pauseTagEnrichment() {
  return request<TagEnrichmentStatus>("/sync/bilibili/tag-enrichment/stop", {
    method: "POST",
  });
}

export async function dismissTagEnrichmentStatus() {
  return request<TagEnrichmentStatus>("/sync/bilibili/tag-enrichment/dismiss", {
    method: "POST",
  });
}

export async function resumeTagEnrichment(payload?: {
  selectedFolderIds?: number[];
}) {
  return request<TagEnrichmentStatus>("/sync/bilibili/tag-enrichment/start", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export async function runTagEnrichmentNow() {
  return request<TagEnrichmentStatus>("/sync/bilibili/tag-enrichment/run", {
    method: "POST",
  });
}

export async function restartTagEnrichment(payload?: {
  selectedFolderIds?: number[];
}) {
  return request<TagEnrichmentStatus>("/sync/bilibili/tag-enrichment/restart", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export async function fetchBidirectionalSyncSettings() {
  return request<BidirectionalSyncSettings>(
    "/sync/bilibili/bidirectional/settings",
  );
}

export async function updateBidirectionalSyncSettings(payload: {
  biliToLocalEnabled?: boolean;
  biliDeleteToLocalEnabled?: boolean;
  localToBiliEnabled?: boolean;
}) {
  return request<BidirectionalSyncSettings>(
    "/sync/bilibili/bidirectional/settings",
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}
