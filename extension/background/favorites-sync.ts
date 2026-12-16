import { normalizeVideoPartition } from "../shared/export-video-metadata.js";
import {
  createFavoritesSyncThrottleState,
  resolveFavoritesCooldownPolicy,
  resolveFavoritesFailurePolicy,
  resolveFavoritesFolderGapMs,
  resolveFavoritesPageGapMs,
  resolveSuccessfulRetryAttempt,
  updateFavoritesSyncThrottleState,
  type FavoritesSyncThrottleState,
} from "../shared/favorites-sync-throttle.js";
import {
  isFavoriteMediaInvalid,
  normalizeBiliSpaceUrl,
} from "../shared/library-export.js";
import { reconcileRemoteFolderSortOrder } from "../shared/remote-folder-order.js";
import {
  ensureBidirectionalSyncMeta,
  ensureTagEnrichmentMeta,
  fetchBiliJson,
  fetchRemoteFoldersFromBilibili,
  formatBiliRequestError,
  isBiliRequestError,
  resolveFavoriteMediaBvid,
  upsertVideoFromRemoteDetail,
  type RemoteFolder,
} from "./bili-client.ts";
import {
  BILI_FOLDER_VIDEOS_API,
  BILI_FOLDERS_API,
  BILI_NAV_API,
  BILI_VIEW_API,
  FAVORITES_SYNC_RETRY_ALARM,
  STAGE3_RECONCILE_ALARM,
  STAGE3_RECONCILE_DEFAULT_INTERVAL_MINUTES,
  STAGE3_RECONCILE_RETRY_DELAY_MINUTES,
  STAGE3_RECONCILE_RISK_DELAY_MINUTES,
  TAG_SYNC_ENABLED,
} from "./constants.ts";
import {
  completeFavoritesSyncJob,
  defaultFavoritesSyncJobMeta,
  defaultFavoritesSyncStatus,
  defaultStage3ReconcileMeta,
  defaultState,
  emptyFavoritesSyncSummary,
  isRiskControlError,
  normalizeBiliVideoUrl,
  normalizeBvidKey,
  normalizeCoverUrl,
  normalizeOutputBvid,
  normalizeText,
  now,
  prepareFavoritesSyncJob,
  resolveFolderHasMore,
  resolveRemoteFavoriteAddedAt,
  sleep,
  statusFromFavoritesSyncJob,
  toAid,
  toInt,
  toMillis,
} from "./helpers.ts";
import { markOrphanVideosDeleted } from "./library-index.ts";
import {
  ensureLocalFolderByRemoteId,
  isFavoriteFolderFlagged,
} from "./library-mutations.ts";
import { readState, withState, writeState } from "./state.ts";
import { syncRuntime } from "./sync-runtime.ts";
import { scheduleTagEnrichment, triggerTagEnrichment } from "./tag-enrichment.ts";
import type {
  BiliFolderMediaListData,
  FavoritesSyncIncompleteFolder,
  FavoritesSyncJob,
  FavoritesSyncProgress,
  FavoritesSyncUnavailableFolder,
  FavoritesSyncUnresolvedItem,
  LocalState,
  Stage3ReconcileMeta,
  VideoRecord,
} from "./types.ts";

type SyncSummary = {
  foldersDetected: number;
  foldersSynced: number;
  videosProcessed: number;
  videosUpserted: number;
  skippedMissingBvid: number;
  unresolvedMissingBvid: number;
  unavailableRemoteVideos: number;
  incompleteFolders: number;
  folderLinksAdded: number;
  folderLinksRemoved: number;
  tagsBound: number;
  errorCount: number;
};

export function ensureStage3ReconcileMeta(state: LocalState) {
  if (!state.syncMeta) {
    state.syncMeta = defaultState().syncMeta;
  }
  if (!state.syncMeta.stage3Reconcile) {
    state.syncMeta.stage3Reconcile = defaultStage3ReconcileMeta();
  }
  const meta = state.syncMeta.stage3Reconcile;
  meta.intervalMinutes = Math.max(
    5,
    toInt(meta.intervalMinutes, STAGE3_RECONCILE_DEFAULT_INTERVAL_MINUTES),
  );
  if (meta.enabled === undefined || meta.enabled === null) {
    meta.enabled = true;
  }
  if (!meta.lastSummary) {
    meta.lastSummary = emptyFavoritesSyncSummary();
  }
  return meta;
}

export function getStage3ReconcileStatus(state: LocalState) {
  const meta = ensureStage3ReconcileMeta(state);
  return {
    enabled: meta.enabled,
    intervalMinutes: meta.intervalMinutes,
    cursorAfterRemoteMediaId: meta.cursorAfterRemoteMediaId,
    nextRunAt: meta.nextRunAt,
    running: meta.running || Boolean(syncRuntime.stage3ReconcileTask),
    lastRunAt: meta.lastRunAt,
    lastError: meta.lastError,
    lastRemoteMediaId: meta.lastRemoteMediaId,
    lastSummary: { ...meta.lastSummary },
  };
}

function scheduleStage3Reconcile(minutes: number) {
  if (!chrome.alarms?.create) return;
  const delay = Math.max(1, Math.ceil(minutes));
  chrome.alarms.create(STAGE3_RECONCILE_ALARM, {
    delayInMinutes: delay,
  });
}

function collectMappedRemoteMediaIds(state: LocalState) {
  return Array.from(
    new Set(
      state.folders
        .filter((folder) => folder.deletedAt === null)
        .map((folder) => toInt(folder.remoteMediaId, 0))
        .filter((remoteMediaId) => remoteMediaId > 0),
    ),
  ).sort((a, b) => a - b);
}

function pickNextRemoteMediaIdForStage3(
  meta: Stage3ReconcileMeta,
  mappedRemoteMediaIds: number[],
) {
  if (mappedRemoteMediaIds.length === 0) return 0;
  const cursor = Math.max(0, toInt(meta.cursorAfterRemoteMediaId, 0));
  const next =
    mappedRemoteMediaIds.find((id) => id > cursor) ?? mappedRemoteMediaIds[0];
  meta.cursorAfterRemoteMediaId = next;
  return next;
}

export async function runStage3Reconcile(
  trigger: "manual" | "alarm" | "startup",
) {
  const decision = await withState(async (state) => {
    const meta = ensureStage3ReconcileMeta(state);
    meta.running = true;

    if (!meta.enabled && trigger !== "manual") {
      meta.running = false;
      meta.nextRunAt = null;
      return { delayMinutes: null as number | null };
    }

    if (syncRuntime.favoritesSyncTask) {
      meta.running = false;
      const delayMinutes = STAGE3_RECONCILE_RETRY_DELAY_MINUTES;
      meta.lastError = "Skipped: primary sync is running";
      meta.nextRunAt = now() + delayMinutes * 60 * 1000;
      return { delayMinutes };
    }

    const mappedRemoteMediaIds = collectMappedRemoteMediaIds(state);
    if (mappedRemoteMediaIds.length === 0) {
      meta.running = false;
      meta.lastRunAt = now();
      meta.lastError = null;
      meta.lastRemoteMediaId = null;
      meta.lastSummary = emptyFavoritesSyncSummary();
      if (meta.enabled) {
        meta.nextRunAt = now() + meta.intervalMinutes * 60 * 1000;
        return { delayMinutes: meta.intervalMinutes };
      }
      meta.nextRunAt = null;
      return { delayMinutes: null };
    }

    const selectedRemoteMediaId = pickNextRemoteMediaIdForStage3(
      meta,
      mappedRemoteMediaIds,
    );
    if (selectedRemoteMediaId <= 0) {
      meta.running = false;
      const delayMinutes = meta.intervalMinutes;
      meta.nextRunAt = now() + delayMinutes * 60 * 1000;
      return { delayMinutes };
    }

    try {
      const result = await syncFromBilibiliToState(state, {
        selectedRemoteFolderIds: [selectedRemoteMediaId],
      });
      const baseDelay = meta.intervalMinutes;
      const delayMinutes = result.riskBlocked
        ? STAGE3_RECONCILE_RISK_DELAY_MINUTES
        : baseDelay;
      meta.running = false;
      meta.lastRunAt = now();
      meta.lastRemoteMediaId = selectedRemoteMediaId;
      meta.lastSummary = result.summary;
      meta.lastError = result.riskBlocked
        ? "Risk-control blocked (412) during stage3 reconcile"
        : result.errors[0]?.message || null;
      meta.nextRunAt = meta.enabled ? now() + delayMinutes * 60 * 1000 : null;
      return { delayMinutes: meta.enabled ? delayMinutes : null };
    } catch (error) {
      const message = isBiliRequestError(error)
        ? formatBiliRequestError(error)
        : error instanceof Error
          ? error.message
          : String(error);
      const isRisk = isBiliRequestError(error)
        ? error.status === 412 || isRiskControlError(message)
        : isRiskControlError(message);
      const delayMinutes = isRisk
        ? STAGE3_RECONCILE_RISK_DELAY_MINUTES
        : STAGE3_RECONCILE_RETRY_DELAY_MINUTES;
      meta.running = false;
      meta.lastRunAt = now();
      meta.lastRemoteMediaId = selectedRemoteMediaId;
      meta.lastError = message;
      meta.nextRunAt = meta.enabled ? now() + delayMinutes * 60 * 1000 : null;
      return { delayMinutes: meta.enabled ? delayMinutes : null };
    }
  }, true);

  if (decision.delayMinutes !== null) {
    scheduleStage3Reconcile(decision.delayMinutes);
  } else if (chrome.alarms?.clear) {
    chrome.alarms.clear(STAGE3_RECONCILE_ALARM);
  }
}

export function triggerStage3Reconcile(
  trigger: "manual" | "alarm" | "startup",
) {
  if (syncRuntime.stage3ReconcileTask) return syncRuntime.stage3ReconcileTask;
  syncRuntime.stage3ReconcileTask = runStage3Reconcile(trigger)
    .catch((error) => {
      console.warn("[stage3-reconcile] failed:", error);
      scheduleStage3Reconcile(STAGE3_RECONCILE_RETRY_DELAY_MINUTES);
    })
    .finally(() => {
      syncRuntime.stage3ReconcileTask = null;
    });
  return syncRuntime.stage3ReconcileTask;
}

export async function pullSingleFavoriteVideoFromBiliToLocal(
  state: LocalState,
  options: { bvid?: unknown; aid?: unknown },
) {
  const requestedBvid = normalizeOutputBvid(normalizeText(options.bvid));
  const requestedAid = toAid(options.aid);
  if (!requestedBvid && requestedAid <= 0) {
    throw new Error("bvid or aid is required for favorite action sync");
  }

  const detail = await fetchBiliJson<Record<string, unknown>>(
    requestedBvid
      ? `${BILI_VIEW_API}?bvid=${encodeURIComponent(requestedBvid)}`
      : `${BILI_VIEW_API}?aid=${requestedAid}`,
    "folderVideos",
  );
  const video = upsertVideoFromRemoteDetail(state, detail);
  if (!video) {
    throw new Error("Failed to parse video detail from Bilibili");
  }

  const resolvedAid = toAid(detail?.aid) || requestedAid;
  const targetFolderIdSet = new Set<number>();
  const reconciledRemoteFolderIdSet = new Set<number>(
    state.folders
      .filter(
        (folder) =>
          folder.deletedAt === null && toInt(folder.remoteMediaId, 0) > 0,
      )
      .map((folder) => folder.id),
  );
  if (resolvedAid > 0) {
    const nav = await fetchBiliJson<{ isLogin?: boolean; mid?: number }>(
      BILI_NAV_API,
      "nav",
    );
    const mid = toInt(nav.mid ?? 0, 0);
    if (!nav.isLogin || mid <= 0) {
      throw new Error("Please login to Bilibili in current browser first");
    }
    const folderResp = await fetchBiliJson<{
      list?: Array<Record<string, unknown>>;
    }>(
      `${BILI_FOLDERS_API}?up_mid=${mid}&type=2&rid=${resolvedAid}`,
      "folders",
    );
    const rows = folderResp.list ?? [];
    if (rows.length > 0) {
      const cachedRemoteFolders = await fetchRemoteFoldersFromBilibili();
      const remoteFolderMap = new Map(
        cachedRemoteFolders.map((item) => [item.remoteId, item]),
      );
      for (const row of rows) {
        const remoteId = toInt(row.id ?? row.media_id ?? 0, 0);
        if (remoteId <= 0) continue;
        const remoteFolder =
          remoteFolderMap.get(remoteId) ??
          ({
            remoteId,
            title: normalizeText(row.title) || `Bilibili Favorite ${remoteId}`,
            mediaCount: toInt(row.media_count ?? row.mediaCount, 0),
          } as RemoteFolder);
        const localFolder = ensureLocalFolderByRemoteId(state, remoteFolder);
        reconciledRemoteFolderIdSet.add(localFolder.id);
        if (isFavoriteFolderFlagged(row)) {
          targetFolderIdSet.add(localFolder.id);
        }
      }
    }
  }

  const timestamp = now();
  let folderLinksAdded = 0;
  for (const folderId of targetFolderIdSet) {
    const existingLink = state.folderItems.find(
      (item) => item.folderId === folderId && item.videoId === video.id,
    );
    if (!existingLink) {
      state.folderItems.push({
        id: state.counters.folderItem++,
        folderId,
        videoId: video.id,
        addedAt: timestamp,
      });
      folderLinksAdded += 1;
      continue;
    }
  }
  const deleteSyncEnabled =
    ensureBidirectionalSyncMeta(state).biliDeleteToLocalEnabled;
  let folderLinksRemoved = 0;
  if (deleteSyncEnabled && reconciledRemoteFolderIdSet.size > 0) {
    state.folderItems = state.folderItems.filter((item) => {
      if (item.videoId !== video.id) return true;
      if (!reconciledRemoteFolderIdSet.has(item.folderId)) return true;
      if (targetFolderIdSet.has(item.folderId)) return true;
      folderLinksRemoved += 1;
      return false;
    });
    if (folderLinksRemoved > 0) {
      markOrphanVideosDeleted(state);
    }
  }
  video.updatedAt = now();

  return {
    videoId: video.id,
    bvid: video.bvid,
    folderLinksAdded,
    folderLinksRemoved,
    mappedFolders: targetFolderIdSet.size,
  };
}

function ensureFavoritesSyncJobMeta(state: LocalState) {
  if (!state.syncMeta) {
    state.syncMeta = defaultState().syncMeta;
  }
  if (!state.syncMeta.favoritesJob) {
    state.syncMeta.favoritesJob = defaultFavoritesSyncJobMeta();
  }
  return state.syncMeta.favoritesJob;
}

function applyFavoritesSyncFailurePolicy(
  job: FavoritesSyncJob,
  error: unknown,
  message: string,
) {
  const policy = resolveFavoritesFailurePolicy({
    status: isBiliRequestError(error) ? error.status : 0,
    message,
    attempt: job.retry.attempt + 1,
    detectedAt: now(),
    retryAfterMs: isBiliRequestError(error) ? error.retryAfterMs : null,
    previousRiskCount: job.retry.riskCount,
    random: Math.random,
  });
  job.phase = policy.phase;
  job.retry = {
    attempt: policy.attempt,
    nextRetryAt: policy.nextRetryAt,
    automatic: policy.automatic,
    reason: policy.reason,
    riskCount: policy.riskCount,
  };
  if (policy.phase === "paused") job.riskBlocked = true;
  return policy;
}

export function scheduleFavoritesSyncRetry(job: FavoritesSyncJob | null) {
  if (
    !job ||
    !job.retry.automatic ||
    !job.retry.nextRetryAt ||
    !chrome.alarms?.create
  ) {
    if (chrome.alarms?.clear) chrome.alarms.clear(FAVORITES_SYNC_RETRY_ALARM);
    return;
  }
  chrome.alarms.create(FAVORITES_SYNC_RETRY_ALARM, {
    when: Math.max(now() + 1000, job.retry.nextRetryAt),
  });
}

export async function syncFromBilibiliToState(
  state: LocalState,
  options: {
    selectedRemoteFolderIds?: number[];
    resumePageByFolder?: Record<string, number>;
    onProgress?: (progress: FavoritesSyncProgress) => void;
    job?: FavoritesSyncJob;
    onCheckpoint?: (
      state: LocalState,
      job: FavoritesSyncJob,
    ) => Promise<void> | void;
    shouldStop?: () => boolean;
  },
) {
  const favoritesJobMeta = ensureFavoritesSyncJobMeta(state);
  const job = options.job ?? null;
  const deletionCandidatesByFolder = job
    ? job.deletionCandidatesByFolder
    : favoritesJobMeta.deletionCandidatesByFolder;
  const selectedIdSet = new Set(
    (options.selectedRemoteFolderIds ?? job?.selectedRemoteFolderIds ?? [])
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id) && id > 0),
  );
  const remoteFolders = await fetchRemoteFoldersFromBilibili();
  reconcileRemoteFolderSortOrder(state.folders, remoteFolders);
  const foldersToSync =
    selectedIdSet.size > 0
      ? Array.from(selectedIdSet)
          .map((remoteId) => {
            const remoteFolder = remoteFolders.find(
              (item) => item.remoteId === remoteId,
            );
            if (remoteFolder) return remoteFolder;
            const localFolder = state.folders.find(
              (folder) =>
                folder.deletedAt === null && folder.remoteMediaId === remoteId,
            );
            return {
              remoteId,
              title: localFolder?.name || `Bilibili Favorite ${remoteId}`,
              mediaCount: 0,
            } as RemoteFolder;
          })
          .filter((item) => item.remoteId > 0)
      : remoteFolders;
  const totalEstimate = foldersToSync.reduce(
    (sum, folder) => sum + Math.max(0, Number(folder.mediaCount || 0)),
    0,
  );

  let foldersSynced = job?.summary.foldersSynced ?? 0;
  let videosProcessed = job?.summary.videosProcessed ?? 0;
  let videosUpserted = job?.summary.videosUpserted ?? 0;
  let skippedMissingBvid = job?.summary.skippedMissingBvid ?? 0;
  let unresolvedMissingBvid = job?.summary.unresolvedMissingBvid ?? 0;
  let unavailableRemoteVideos = job?.summary.unavailableRemoteVideos ?? 0;
  let incompleteFolderCount = job?.summary.incompleteFolders ?? 0;
  let folderLinksAdded = job?.summary.folderLinksAdded ?? 0;
  let folderLinksRemoved = job?.summary.folderLinksRemoved ?? 0;
  const tagsBound = job?.summary.tagsBound ?? 0;
  let riskBlocked = false;
  const invalidVideoIdSet = new Set<number>(job?.invalidVideoIds ?? []);
  const errors: Array<{ folder: string; message: string }> =
    job?.errors.slice() ?? [];
  const unresolvedItems: FavoritesSyncUnresolvedItem[] =
    job?.unresolvedItems.slice() ?? [];
  const incompleteFolders: FavoritesSyncIncompleteFolder[] =
    job?.incompleteFolders.slice() ?? [];
  const unavailableFolders: FavoritesSyncUnavailableFolder[] =
    job?.unavailableFolders.slice() ?? [];
  let progressCurrent = job?.current ?? 0;
  let videosSinceCooldown = 0;
  let stopped = false;
  const resumePageByFolder: Record<string, number> = {};
  for (const [remoteIdRaw, pageRaw] of Object.entries(
    options.resumePageByFolder ?? {},
  )) {
    const remoteId = toInt(remoteIdRaw);
    const page = toInt(pageRaw);
    if (remoteId > 0 && page > 1) {
      resumePageByFolder[String(remoteId)] = page;
    }
  }
  if (job?.currentFolderRemoteId && job.nextPage > 1) {
    resumePageByFolder[String(job.currentFolderRemoteId)] = job.nextPage;
  }
  if (job) {
    job.phase = "running";
    job.folderTotal = foldersToSync.length;
    job.total = totalEstimate;
    job.summary.foldersDetected = foldersToSync.length;
    job.updatedAt = now();
  }
  const checkpointJob = async () => {
    if (!job) return;
    job.current = progressCurrent;
    job.summary = {
      foldersDetected: foldersToSync.length,
      foldersSynced,
      videosProcessed,
      videosUpserted,
      skippedMissingBvid,
      unresolvedMissingBvid,
      unavailableRemoteVideos,
      incompleteFolders: incompleteFolderCount,
      folderLinksAdded,
      folderLinksRemoved,
      tagsBound,
      errorCount: errors.length,
    };
    job.invalidVideoIds = Array.from(invalidVideoIdSet).sort((a, b) => a - b);
    job.errors = errors.slice(-100);
    job.unresolvedItems = unresolvedItems.slice(-100);
    job.incompleteFolders = incompleteFolders.slice(-100);
    job.unavailableFolders = unavailableFolders.slice(-100);
    job.lastError = errors.at(-1)?.message ?? null;
    job.riskBlocked = riskBlocked;
    job.updatedAt = now();
    await options.onCheckpoint?.(state, job);
  };
  const stopIfRequested = async () => {
    if (stopped || !options.shouldStop?.()) return stopped;
    stopped = true;
    if (job) {
      job.phase = "paused";
      job.retry = {
        attempt: job.retry.attempt,
        nextRetryAt: null,
        automatic: false,
        reason: "user-stopped",
        riskCount: job.retry.riskCount,
      };
      job.lastError = null;
      await checkpointJob();
    }
    return true;
  };
  const emitProgress = (
    progress: Omit<FavoritesSyncProgress, "total" | "current">,
  ) => {
    options.onProgress?.({
      total: totalEstimate,
      current: progressCurrent,
      ...progress,
    });
  };

  folderLoop: for (const [
    folderOffset,
    remoteFolder,
  ] of foldersToSync.entries()) {
    if (await stopIfRequested()) break;
    if (job?.completedRemoteFolderIds.includes(remoteFolder.remoteId)) continue;
    const folderPosition = folderOffset + 1;
    try {
      let throttleState: FavoritesSyncThrottleState =
        createFavoritesSyncThrottleState({
          folderMediaCount: Number(remoteFolder.mediaCount || 0),
          totalVideosProcessed: videosProcessed,
        });
      if (folderOffset > 0) {
        await sleep(resolveFavoritesFolderGapMs(throttleState));
      }
      const localFolder = ensureLocalFolderByRemoteId(state, remoteFolder);
      const isResumingCurrentFolder =
        job?.currentFolderRemoteId === remoteFolder.remoteId;
      if (!isResumingCurrentFolder) foldersSynced += 1;
      if (job) {
        job.currentFolderRemoteId = remoteFolder.remoteId;
        job.currentFolderTitle = remoteFolder.title;
        job.currentFolderIndex = folderPosition;
        job.folderTotal = foldersToSync.length;
        job.seenBvidKeysByFolder[String(remoteFolder.remoteId)] ??= [];
      }
      emitProgress({
        folderTitle: remoteFolder.title,
        folderIndex: folderPosition,
        folderTotal: foldersToSync.length,
        message: `Syncing: ${remoteFolder.title}`,
      });
      const pageSize = 20;
      let page = Math.max(
        1,
        toInt(
          isResumingCurrentFolder
            ? job?.nextPage
            : resumePageByFolder[String(remoteFolder.remoteId)] || 1,
        ),
      );
      if (page > 1) {
        emitProgress({
          folderTitle: remoteFolder.title,
          folderIndex: folderPosition,
          folderTotal: foldersToSync.length,
          message: `Resuming from page ${page}: ${remoteFolder.title}`,
        });
      }
      let folderFailed = false;
      let folderIncompleteReason = "";
      let folderUnavailableCount = 0;
      const remoteBvidKeys = new Set<string>(
        job?.seenBvidKeysByFolder[String(remoteFolder.remoteId)] ?? [],
      );
      let observedRowCount =
        job?.observedRowCountByFolder[String(remoteFolder.remoteId)] ?? 0;
      let expectedRemoteCount = Math.max(0, toInt(remoteFolder.mediaCount, 0));
      for (let index = incompleteFolders.length - 1; index >= 0; index -= 1) {
        if (
          incompleteFolders[index]?.remoteFolderId === remoteFolder.remoteId
        ) {
          incompleteFolders.splice(index, 1);
        }
      }
      incompleteFolderCount = incompleteFolders.length;
      for (let index = unavailableFolders.length - 1; index >= 0; index -= 1) {
        if (
          unavailableFolders[index]?.remoteFolderId !== remoteFolder.remoteId
        ) {
          continue;
        }
        unavailableRemoteVideos = Math.max(
          0,
          unavailableRemoteVideos - unavailableFolders[index].unavailable,
        );
        unavailableFolders.splice(index, 1);
      }
      if (page === 1) {
        for (let index = unresolvedItems.length - 1; index >= 0; index -= 1) {
          if (
            unresolvedItems[index]?.remoteFolderId === remoteFolder.remoteId
          ) {
            unresolvedItems.splice(index, 1);
          }
        }
        unresolvedMissingBvid = unresolvedItems.length;
      }
      let folderHasUnresolved = unresolvedItems.some(
        (item) => item.remoteFolderId === remoteFolder.remoteId,
      );
      if (page > 1 && remoteBvidKeys.size === 0) {
        for (const item of state.folderItems) {
          if (item.folderId !== localFolder.id) continue;
          const video = state.videos.find(
            (candidate) => candidate.id === item.videoId,
          );
          const key = normalizeBvidKey(video?.bvid);
          if (key) remoteBvidKeys.add(key);
        }
        if (!job) {
          observedRowCount = Math.max(observedRowCount, remoteBvidKeys.size);
        }
      }
      if (job) {
        job.nextPage = page;
        job.seenBvidKeysByFolder[String(remoteFolder.remoteId)] =
          Array.from(remoteBvidKeys).sort();
        job.observedRowCountByFolder[String(remoteFolder.remoteId)] =
          observedRowCount;
      }
      while (true) {
        if (await stopIfRequested()) break folderLoop;
        const query = new URLSearchParams({
          media_id: String(remoteFolder.remoteId),
          pn: String(page),
          ps: String(pageSize),
          keyword: "",
          order: "mtime",
          type: "0",
          tid: "0",
          platform: "web",
        });

        let folderMediaData: BiliFolderMediaListData;
        const pageFetchStartedAt = now();
        try {
          folderMediaData = await fetchBiliJson<BiliFolderMediaListData>(
            `${BILI_FOLDER_VIDEOS_API}?${query.toString()}`,
            "folderVideos",
          );
        } catch (error) {
          const message = isBiliRequestError(error)
            ? formatBiliRequestError(error)
            : error instanceof Error
              ? error.message
              : String(error);
          errors.push({
            folder: remoteFolder.title,
            message,
          });
          const isRisk = isBiliRequestError(error)
            ? error.status === 412 || isRiskControlError(message)
            : isRiskControlError(message);
          if (isRisk) {
            riskBlocked = true;
          }
          folderFailed = true;
          resumePageByFolder[String(remoteFolder.remoteId)] = page;
          if (job) {
            applyFavoritesSyncFailurePolicy(job, error, message);
            job.nextPage = page;
            job.seenBvidKeysByFolder[String(remoteFolder.remoteId)] =
              Array.from(remoteBvidKeys).sort();
            await checkpointJob();
          }
          break;
        }

        const medias = Array.isArray(folderMediaData.medias)
          ? folderMediaData.medias
          : [];
        const responseTotal = Number(folderMediaData.info?.media_count);
        if (Number.isFinite(responseTotal) && responseTotal >= 0) {
          expectedRemoteCount = Math.trunc(responseTotal);
        }
        if (medias.length === 0) {
          if (folderMediaData.has_more === true) {
            folderIncompleteReason =
              "Remote response reported more pages but returned an empty page";
          } else if (observedRowCount < expectedRemoteCount) {
            folderUnavailableCount = expectedRemoteCount - observedRowCount;
          }
          break;
        }
        const responseMs = Math.max(0, now() - pageFetchStartedAt);

        let pageAbortedByRisk = false;
        for (const [mediaIndex, media] of medias.entries()) {
          if (options.shouldStop?.()) {
            await stopIfRequested();
            break;
          }
          const resolvedIdentity = await resolveFavoriteMediaBvid(media);
          const bvid = resolvedIdentity.bvid;
          if (!bvid) {
            if (resolvedIdentity.riskBlocked) {
              riskBlocked = true;
              folderFailed = true;
              pageAbortedByRisk = true;
              errors.push({
                folder: remoteFolder.title,
                message:
                  resolvedIdentity.reason ||
                  "Bilibili risk-control blocked BV resolution",
              });
              if (job) {
                applyFavoritesSyncFailurePolicy(
                  job,
                  resolvedIdentity.error,
                  resolvedIdentity.reason ||
                    "Bilibili risk-control blocked BV resolution",
                );
              }
              break;
            }
            skippedMissingBvid += 1;
            folderHasUnresolved = true;
            const unresolved: FavoritesSyncUnresolvedItem = {
              remoteFolderId: remoteFolder.remoteId,
              folder: remoteFolder.title,
              aid: resolvedIdentity.aid,
              title: normalizeText(media.title),
              reason: resolvedIdentity.reason || "BV id could not be resolved",
            };
            const exists = unresolvedItems.some(
              (item) =>
                item.remoteFolderId === unresolved.remoteFolderId &&
                item.aid === unresolved.aid &&
                item.title === unresolved.title,
            );
            if (!exists) {
              unresolvedItems.push(unresolved);
              unresolvedMissingBvid += 1;
            }
            continue;
          }
          remoteBvidKeys.add(normalizeBvidKey(bvid));
          videosProcessed += 1;
          videosSinceCooldown += 1;
          const timestamp = now();
          const publishAt = toMillis(media.pubtime ?? media.ctime, timestamp);
          const favAt = resolveRemoteFavoriteAddedAt(
            media.fav_time,
            page,
            pageSize,
            mediaIndex,
          );
          const existing = state.videos.find(
            (video) => normalizeBvidKey(video.bvid) === normalizeBvidKey(bvid),
          );
          const basePayload = {
            bvid,
            title: normalizeText(media.title) || bvid,
            coverUrl: normalizeCoverUrl(media.cover),
            uploader:
              normalizeText(
                (media.upper as { name?: string } | undefined)?.name,
              ) || "Unknown uploader",
            uploaderSpaceUrl: normalizeBiliSpaceUrl(
              (media.upper as { space?: string; mid?: number } | undefined)
                ?.space,
              (media.upper as { mid?: number } | undefined)?.mid,
            ),
            description: normalizeText(media.intro),
            partition: normalizeVideoPartition(media.tname),
            publishAt,
            bvidUrl: normalizeBiliVideoUrl(media.link, bvid),
            isInvalid: isFavoriteMediaInvalid(media),
          };

          const video: VideoRecord = existing || {
            id: state.counters.video++,
            ...basePayload,
            deletedAt: null,
            createdAt: timestamp,
            updatedAt: timestamp,
          };

          video.bvid = basePayload.bvid;
          video.title = basePayload.title;
          video.coverUrl = basePayload.coverUrl;
          video.uploader = basePayload.uploader;
          video.uploaderSpaceUrl = basePayload.uploaderSpaceUrl;
          video.description = basePayload.description;
          video.partition = basePayload.partition;
          video.publishAt = basePayload.publishAt;
          video.bvidUrl = basePayload.bvidUrl;
          video.isInvalid = basePayload.isInvalid;
          video.deletedAt = null;
          video.updatedAt = timestamp;

          if (basePayload.isInvalid) {
            invalidVideoIdSet.add(video.id);
          }

          if (!existing) {
            state.videos.push(video);
          }
          videosUpserted += 1;

          const existingLink = state.folderItems.find(
            (item) =>
              item.folderId === localFolder.id && item.videoId === video.id,
          );
          if (!existingLink) {
            state.folderItems.push({
              id: state.counters.folderItem++,
              folderId: localFolder.id,
              videoId: video.id,
              addedAt: favAt,
            });
            folderLinksAdded += 1;
          }
        }
        if (stopped) break folderLoop;
        if (pageAbortedByRisk) {
          resumePageByFolder[String(remoteFolder.remoteId)] = page;
          if (job) {
            job.nextPage = page;
            job.seenBvidKeysByFolder[String(remoteFolder.remoteId)] =
              Array.from(remoteBvidKeys).sort();
            job.observedRowCountByFolder[String(remoteFolder.remoteId)] =
              observedRowCount;
            await checkpointJob();
          }
          break;
        }
        observedRowCount += medias.length;
        if (job && job.retry.attempt > 0) {
          const nextAttempt = resolveSuccessfulRetryAttempt(job.retry.attempt);
          job.retry = {
            attempt: nextAttempt,
            nextRetryAt: null,
            automatic: false,
            reason: nextAttempt > 0 ? "recovering" : null,
            riskCount: Math.max(0, job.retry.riskCount - 1),
          };
        }
        progressCurrent += medias.length;
        emitProgress({
          folderTitle: remoteFolder.title,
          folderIndex: folderPosition,
          folderTotal: foldersToSync.length,
          message: `Syncing page ${page}: ${remoteFolder.title}`,
        });
        throttleState = updateFavoritesSyncThrottleState(throttleState, {
          responseMs,
          pageMediaCount: medias.length,
          totalVideosProcessed: videosProcessed,
        });

        const remoteHasMore = resolveFolderHasMore(
          folderMediaData,
          page,
          pageSize,
          medias.length,
        );
        if (!remoteHasMore && observedRowCount < expectedRemoteCount) {
          folderUnavailableCount = expectedRemoteCount - observedRowCount;
        } else if (!remoteHasMore && observedRowCount > expectedRemoteCount) {
          folderIncompleteReason =
            "Remote response returned more rows than its reported total";
        }
        if (remoteHasMore) {
          page += 1;
          resumePageByFolder[String(remoteFolder.remoteId)] = page;
          if (job) {
            job.nextPage = page;
            job.seenBvidKeysByFolder[String(remoteFolder.remoteId)] =
              Array.from(remoteBvidKeys).sort();
            job.observedRowCountByFolder[String(remoteFolder.remoteId)] =
              observedRowCount;
            await checkpointJob();
          }
        }
        const cooldownPolicy = resolveFavoritesCooldownPolicy(throttleState);
        if (
          videosSinceCooldown >= cooldownPolicy.thresholdVideos &&
          (remoteHasMore || foldersSynced < foldersToSync.length)
        ) {
          videosSinceCooldown = 0;
          await sleep(cooldownPolicy.delayMs);
        }
        if (!remoteHasMore) {
          delete resumePageByFolder[String(remoteFolder.remoteId)];
          break;
        }
        await sleep(resolveFavoritesPageGapMs(throttleState));
      }

      const incompleteReason = folderFailed
        ? riskBlocked
          ? "Bilibili risk-control interrupted the folder scan"
          : "A remote request failed before the folder scan completed"
        : folderHasUnresolved
          ? "One or more remote rows could not be resolved to a BV id"
          : folderIncompleteReason;

      if (incompleteReason) {
        incompleteFolders.push({
          remoteFolderId: remoteFolder.remoteId,
          folder: remoteFolder.title,
          expected: expectedRemoteCount,
          observed: observedRowCount,
          reason: incompleteReason,
        });
        incompleteFolderCount = incompleteFolders.length;
        if (job) {
          if (!folderFailed) {
            job.nextPage = 1;
            job.seenBvidKeysByFolder[String(remoteFolder.remoteId)] = [];
            job.observedRowCountByFolder[String(remoteFolder.remoteId)] = 0;
          }
          await checkpointJob();
        }
      } else if (folderUnavailableCount > 0) {
        unavailableRemoteVideos += folderUnavailableCount;
        unavailableFolders.push({
          remoteFolderId: remoteFolder.remoteId,
          folder: remoteFolder.title,
          expected: expectedRemoteCount,
          observed: observedRowCount,
          unavailable: folderUnavailableCount,
          reason:
            "Bilibili did not return these entries; they are usually invalid, private, or otherwise unavailable",
        });
        if (job) {
          job.completedRemoteFolderIds = Array.from(
            new Set([...job.completedRemoteFolderIds, remoteFolder.remoteId]),
          ).sort((left, right) => left - right);
          delete job.seenBvidKeysByFolder[String(remoteFolder.remoteId)];
          delete job.observedRowCountByFolder[String(remoteFolder.remoteId)];
          job.currentFolderRemoteId = null;
          job.currentFolderTitle = remoteFolder.title;
          job.currentFolderIndex = folderPosition;
          job.nextPage = 1;
          await checkpointJob();
        }
      } else {
        const existingLocalKeys = new Set<string>();
        for (const item of state.folderItems) {
          if (item.folderId !== localFolder.id) continue;
          const video = state.videos.find(
            (candidate) => candidate.id === item.videoId,
          );
          const key = normalizeBvidKey(video?.bvid);
          if (key) existingLocalKeys.add(key);
        }
        const omittedKeys = Array.from(existingLocalKeys)
          .filter((key) => !remoteBvidKeys.has(key))
          .sort();
        const priorCandidates = new Set(
          deletionCandidatesByFolder[String(remoteFolder.remoteId)] ?? [],
        );
        const confirmedRemovalKeys = new Set(
          omittedKeys.filter((key) => priorCandidates.has(key)),
        );
        const deleteSyncEnabled =
          ensureBidirectionalSyncMeta(state).biliDeleteToLocalEnabled;
        if (deleteSyncEnabled && confirmedRemovalKeys.size > 0) {
          state.folderItems = state.folderItems.filter((item) => {
            if (item.folderId !== localFolder.id) return true;
            const video = state.videos.find(
              (candidate) => candidate.id === item.videoId,
            );
            if (!confirmedRemovalKeys.has(normalizeBvidKey(video?.bvid))) {
              return true;
            }
            folderLinksRemoved += 1;
            return false;
          });
          markOrphanVideosDeleted(state);
        }
        deletionCandidatesByFolder[String(remoteFolder.remoteId)] =
          deleteSyncEnabled ? omittedKeys : [];
        if (job) {
          job.completedRemoteFolderIds = Array.from(
            new Set([...job.completedRemoteFolderIds, remoteFolder.remoteId]),
          ).sort((left, right) => left - right);
          delete job.seenBvidKeysByFolder[String(remoteFolder.remoteId)];
          delete job.observedRowCountByFolder[String(remoteFolder.remoteId)];
          job.currentFolderRemoteId = null;
          job.currentFolderTitle = remoteFolder.title;
          job.currentFolderIndex = folderPosition;
          job.nextPage = 1;
          await checkpointJob();
        }
      }

      if (riskBlocked) {
        errors.push({
          folder: "__sync__",
          message:
            "Bilibili risk-control (412) detected. Stop and retry later.",
        });
        if (job) await checkpointJob();
        break;
      }
    } catch (error) {
      const message = isBiliRequestError(error)
        ? formatBiliRequestError(error)
        : error instanceof Error
          ? error.message
          : String(error);
      errors.push({
        folder: remoteFolder.title,
        message,
      });
      const isRiskBlocked = isBiliRequestError(error)
        ? error.status === 412 || isRiskControlError(message)
        : isRiskControlError(message);
      if (job) applyFavoritesSyncFailurePolicy(job, error, message);
      if (isRiskBlocked) {
        riskBlocked = true;
        errors.push({
          folder: "__sync__",
          message:
            "Bilibili risk-control (412) detected. Stop and retry later.",
        });
        if (job) {
          await checkpointJob();
        }
        break;
      }
      if (job) {
        await checkpointJob();
      }
    }
  }

  const summary: SyncSummary = {
    foldersDetected: foldersToSync.length,
    foldersSynced,
    videosProcessed,
    videosUpserted,
    skippedMissingBvid,
    unresolvedMissingBvid,
    unavailableRemoteVideos,
    incompleteFolders: incompleteFolderCount,
    folderLinksAdded,
    folderLinksRemoved,
    tagsBound,
    errorCount: errors.length,
  };

  const MAX_RETURN_ERRORS = 20;
  const returnedErrors = errors.slice(0, MAX_RETURN_ERRORS);
  const errorsOmitted = Math.max(0, errors.length - returnedErrors.length);
  const invalidVideoIds = Array.from(invalidVideoIdSet).sort((a, b) => a - b);

  if (job) {
    job.summary = { ...summary };
    job.invalidVideoIds = invalidVideoIds;
    job.errors = errors.slice(-100);
    job.unresolvedItems = unresolvedItems.slice(-100);
    job.incompleteFolders = incompleteFolders.slice(-100);
    job.unavailableFolders = unavailableFolders.slice(-100);
    job.riskBlocked = riskBlocked;
    job.lastError = returnedErrors.at(-1)?.message ?? null;
    job.current = videosProcessed;
    job.updatedAt = now();
    if (riskBlocked || stopped) job.phase = "paused";
  }

  return {
    ok: true,
    summary,
    stopped,
    completed: job
      ? !stopped &&
        foldersToSync.every((folder) =>
          job.completedRemoteFolderIds.includes(folder.remoteId),
        )
      : !riskBlocked &&
        incompleteFolders.length === 0 &&
        Object.keys(resumePageByFolder).length === 0,
    hasMore: false,
    nextOffset: null,
    hasMorePage: false,
    nextPage: null,
    riskBlocked,
    resumePageByFolder,
    invalidVideosDetected: invalidVideoIds.length,
    invalidVideoIds,
    unresolvedItems: unresolvedItems.slice(-100),
    incompleteFolders: incompleteFolders.slice(-100),
    unavailableFolders: unavailableFolders.slice(-100),
    errors: returnedErrors,
    errorsOmitted,
    syncedAt: now(),
  };
}

export function getFavoritesSyncStatus(state: LocalState) {
  const meta = state.syncMeta.favoritesJob;
  const status = meta.active
    ? statusFromFavoritesSyncJob(
        meta.active,
        Boolean(syncRuntime.favoritesSyncTask) && meta.active.phase === "running",
      )
    : meta.lastStatus;
  return {
    ...status,
    resumePageByFolder: { ...status.resumePageByFolder },
    invalidVideoIds: [...status.invalidVideoIds],
    summary: { ...status.summary },
    errors: status.errors.slice(-30),
    unresolvedItems: status.unresolvedItems.slice(-100),
    incompleteFolders: status.incompleteFolders.slice(-100),
    unavailableFolders: status.unavailableFolders.slice(-100),
  };
}

export function isWriteRequestBlockedByFavoritesSync(
  method: string,
  path: string,
) {
  if (!syncRuntime.favoritesSyncTask) return false;
  if (method === "GET") return false;
  // Keep sync control and probe endpoints callable while sync is running.
  if (path.startsWith("/sync/bilibili/history-model/")) return false;
  if (path === "/sync/bilibili/history-model/status") return false;
  if (path === "/sync/bilibili/folders") return false;
  if (path.startsWith("/sync/bilibili/tag-enrichment/")) return false;
  if (path === "/sync/bilibili/bidirectional/settings") return false;
  if (path === "/ai/settings") return false;
  if (path === "/ai/settings/test") return false;
  if (path === "/ai/settings/models") return false;
  if (path === "/backup/webdav/settings") return false;
  if (path === "/backup/webdav/test") return false;
  if (path === "/backup/webdav/upload") return false;
  if (path === "/backup/webdav/download") return false;
  return true;
}

export async function startFavoritesSyncTask(params: {
  selectedRemoteFolderIds: number[];
  resumePageByFolder?: Record<string, number>;
  restart?: boolean;
}) {
  if (syncRuntime.favoritesSyncTask || syncRuntime.favoritesSyncStartPending) {
    return false;
  }
  const existingState = await readState();
  const existingJob = existingState.syncMeta.favoritesJob.active;
  if (
    existingJob?.phase === "paused" &&
    !existingJob.retry.automatic &&
    existingJob.retry.nextRetryAt &&
    existingJob.retry.nextRetryAt > now()
  ) {
    return false;
  }
  syncRuntime.favoritesSyncStopRequested = false;
  syncRuntime.favoritesSyncStartPending = true;
  try {
    const jobId = await withState((state) => {
      if (params.restart) state.syncMeta.favoritesJob.active = null;
      const job = prepareFavoritesSyncJob(
        state.syncMeta.favoritesJob,
        params.selectedRemoteFolderIds,
        now(),
      );
      return job.id;
    }, true);

    syncRuntime.favoritesSyncTask = withState(async (state) => {
      const job = state.syncMeta.favoritesJob.active;
      if (!job || job.id !== jobId) {
        throw new Error("Favorites sync checkpoint is no longer active");
      }
      syncRuntime.favoritesSyncWorkingState = state;
      try {
        return await syncFromBilibiliToState(state, {
          selectedRemoteFolderIds: job.selectedRemoteFolderIds,
          job,
          shouldStop: () => syncRuntime.favoritesSyncStopRequested,
          onCheckpoint: async () => {
            await writeState(state);
          },
        });
      } finally {
        if (syncRuntime.favoritesSyncWorkingState === state) {
          syncRuntime.favoritesSyncWorkingState = null;
        }
      }
    }, false)
      .then(async (result) => {
        let retryJob: FavoritesSyncJob | null = null;
        await withState((state) => {
          const meta = state.syncMeta.favoritesJob;
          const active = meta.active;
          if (!active || active.id !== jobId) return;
          active.summary = { ...result.summary };
          active.invalidVideoIds = [...result.invalidVideoIds];
          active.errors = [...result.errors];
          active.unresolvedItems = [...result.unresolvedItems];
          active.incompleteFolders = [...result.incompleteFolders];
          active.unavailableFolders = [...result.unavailableFolders];
          active.riskBlocked = Boolean(result.riskBlocked);
          active.lastError = result.errors.at(-1)?.message ?? null;
          active.updatedAt = now();
          if (result.completed && !result.riskBlocked && !result.stopped) {
            completeFavoritesSyncJob(meta, active, now());
          } else if (result.stopped) {
            active.phase = "paused";
            active.retry = {
              attempt: active.retry.attempt,
              nextRetryAt: null,
              automatic: false,
              reason: "user-stopped",
              riskCount: active.retry.riskCount,
            };
            active.lastError = null;
          } else {
            active.phase = result.riskBlocked
              ? "paused"
              : active.retry.automatic
                ? "waiting"
                : "failed";
            retryJob = active;
          }
        }, true);
        scheduleFavoritesSyncRetry(retryJob);
      })
      .catch(async (error) => {
        const message = isBiliRequestError(error)
          ? formatBiliRequestError(error)
          : error instanceof Error
            ? error.message
            : String(error);
        let retryJob: FavoritesSyncJob | null = null;
        await withState((state) => {
          const active = state.syncMeta.favoritesJob.active;
          if (!active || active.id !== jobId) return;
          applyFavoritesSyncFailurePolicy(active, error, message);
          active.lastError = message;
          active.errors = [
            ...active.errors,
            { folder: "__sync__", message },
          ].slice(-100);
          active.summary.errorCount = active.errors.length;
          active.updatedAt = now();
          retryJob = active;
        }, true);
        scheduleFavoritesSyncRetry(retryJob);
      })
      .finally(async () => {
        syncRuntime.favoritesSyncWorkingState = null;
        syncRuntime.favoritesSyncTask = null;
        syncRuntime.favoritesSyncStopRequested = false;
        if (!TAG_SYNC_ENABLED) return;
        const queuedMeta = await withState((state) => {
          const current = ensureTagEnrichmentMeta(state);
          if (
            current.paused ||
            current.phase !== "waiting" ||
            !current.waitingForVideoSync
          ) {
            return null;
          }
          current.waitingForVideoSync = false;
          current.nextRunAt = now() + 1000;
          current.updatedAt = now();
          return { ...current };
        }, true);
        if (!queuedMeta) return;
        scheduleTagEnrichment(queuedMeta);
        void triggerTagEnrichment();
      });

    return true;
  } finally {
    syncRuntime.favoritesSyncStartPending = false;
  }
}

export async function stopFavoritesSyncTask() {
  syncRuntime.favoritesSyncStopRequested = true;
  if (chrome.alarms?.clear) chrome.alarms.clear(FAVORITES_SYNC_RETRY_ALARM);

  if (
    !syncRuntime.favoritesSyncTask &&
    !syncRuntime.favoritesSyncStartPending
  ) {
    await withState((state) => {
      const active = state.syncMeta.favoritesJob.active;
      if (!active) return;
      active.phase = "paused";
      active.retry = {
        attempt: active.retry.attempt,
        nextRetryAt: null,
        automatic: false,
        reason: "user-stopped",
        riskCount: active.retry.riskCount,
      };
      active.lastError = null;
      active.updatedAt = now();
    }, true);
  }

  const snapshot = await readState();
  return getFavoritesSyncStatus(snapshot);
}

export async function dismissFavoritesSyncStatus() {
  return withState((state) => {
    const meta = ensureFavoritesSyncJobMeta(state);
    meta.active = null;
    meta.lastStatus = defaultFavoritesSyncStatus();
    return getFavoritesSyncStatus(state);
  }, true);
}
