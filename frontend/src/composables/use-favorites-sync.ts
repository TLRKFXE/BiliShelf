import { computed, ref, type ComputedRef, type Ref, type ShallowRef } from "vue";
import { useRoute } from "vue-router";
import {
  dismissHistoryModelSyncStatus,
  fetchBilibiliSyncFolders,
  fetchHistoryModelSyncStatus,
  startHistoryModelSync,
  stopHistoryModelSync,
  type HistoryModelSyncStatus,
  type SyncRemoteFolder,
  type TagEnrichmentStatus,
} from "../lib/api";
import {
  clearFolderSelection,
  selectAllFolderIds,
  toggleFolderSelection,
} from "../lib/sync-folder-selection.js";
import type { Folder } from "../types";
import {
  sleepMs,
  type NotifyErrorFn,
  type NotifySuccessFn,
  type TranslateFn,
} from "./shared-types";

export type FolderSyncRunResult = {
  completed: boolean;
  foldersSynced: number;
  videosImported: number;
  videosScanned: number;
  unavailableRemoteVideos: number;
  invalidVideosDetected: number;
  riskBlocked: boolean;
  noProgress: boolean;
  hasMorePage: boolean;
  nextPage: number | null;
  errors: Array<{ folder: string; message: string }>;
  errorsOmittedTotal: number;
};

const SYNC_CURSOR_STORAGE_KEY = "bilishelf-sync-cursors-v1";

export function looksLikeRiskControlError(message: string) {
  const text = String(message || "").toLowerCase();
  return (
    text.includes("(412)") ||
    text.includes(" 412") ||
    text.includes("risk-control")
  );
}

function readSyncCursorMap() {
  try {
    const raw = window.localStorage.getItem(SYNC_CURSOR_STORAGE_KEY);
    if (!raw) return {} as Record<string, number>;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const normalized: Record<string, number> = {};
    for (const [folderId, pageRaw] of Object.entries(parsed || {})) {
      const page = Number(pageRaw);
      if (Number.isFinite(page) && page > 1) {
        normalized[folderId] = Math.trunc(page);
      }
    }
    return normalized;
  } catch {
    return {} as Record<string, number>;
  }
}

function writeSyncCursorMap(map: Record<string, number>) {
  try {
    window.localStorage.setItem(SYNC_CURSOR_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

function historySyncDataSignature(status: HistoryModelSyncStatus | null) {
  if (!status) return "";
  const summary = status.summary;
  return [
    status.phase,
    status.current,
    status.folderIndex,
    status.currentPage,
    summary.foldersSynced,
    summary.videosProcessed,
    summary.videosUpserted,
    summary.folderLinksAdded,
    summary.folderLinksRemoved,
    summary.unavailableRemoteVideos,
  ].join(":");
}

export function isHistoryModelSyncActive(status: HistoryModelSyncStatus | null) {
  return Boolean(
    status?.running ||
      (status?.phase === "waiting" && status.retryAutomatic),
  );
}

type UseFavoritesSyncParams = {
  t: TranslateFn;
  notifySuccess: NotifySuccessFn;
  notifyError: NotifyErrorFn;
  tagSyncEnabled: boolean;
  trashMode: ComputedRef<boolean>;
  followingUpsMode: ComputedRef<boolean>;
  commentsMode: ComputedRef<boolean>;
  articlesMode: ComputedRef<boolean>;
  folders: Ref<Folder[]>;
  selectedFolderId: Ref<number | null>;
  keyword: Ref<string>;
  fromDate: Ref<string>;
  toDate: Ref<string>;
  videoPage: Ref<number>;
  syncingImport: Ref<boolean>;
  exportingLibrary: Ref<boolean>;
  syncDialogOpen: Ref<boolean>;
  syncHistoryStatus: ShallowRef<HistoryModelSyncStatus | null>;
  autoInitRunning: Ref<boolean>;
  tagEnrichmentStatus: Ref<TagEnrichmentStatus | null>;
  tagSelectedFolderIds: Ref<number[]>;
  refreshFoldersAndVideos: (options?: { silent?: boolean }) => Promise<void>;
  refreshFoldersVideosAndTags: (options?: { silent?: boolean }) => Promise<void>;
  refreshTagEnrichmentState: () => Promise<void>;
  syncManagerQueryToRoute: () => Promise<void>;
};

/** Manages manual favorites sync, history-model sync polling, and sync cursors. */
export function useFavoritesSync(params: UseFavoritesSyncParams) {
  const {
    t,
    notifySuccess,
    notifyError,
    tagSyncEnabled,
    trashMode,
    followingUpsMode,
    commentsMode,
    articlesMode,
    folders,
    selectedFolderId,
    keyword,
    fromDate,
    toDate,
    videoPage,
    syncingImport,
    exportingLibrary,
    syncDialogOpen,
    syncHistoryStatus,
    autoInitRunning,
    tagEnrichmentStatus,
    tagSelectedFolderIds,
    refreshFoldersAndVideos,
    refreshFoldersVideosAndTags,
    refreshTagEnrichmentState,
    syncManagerQueryToRoute,
  } = params;
  const route = useRoute();

  const syncStopping = ref(false);
  const syncFetchingFolders = ref(false);
  const syncFolders = ref<SyncRemoteFolder[]>([]);
  const syncSelectedFolderIds = ref<number[]>([]);
  const syncCursorMap = ref<Record<string, number>>(readSyncCursorMap());

  let syncHistoryPollTimer: number | null = null;
  let syncLiveRefreshTimer: number | null = null;
  let syncLiveRefreshRunning = false;
  let syncLiveRefreshPending = false;

  const favoritesSyncActive = computed(
    () => syncingImport.value || isHistoryModelSyncActive(syncHistoryStatus.value),
  );
  const favoritesSyncStatusVisible = computed(
    () =>
      !trashMode.value &&
      !followingUpsMode.value &&
      !commentsMode.value &&
      !articlesMode.value &&
      Boolean(syncHistoryStatus.value && syncHistoryStatus.value.phase !== "idle"),
  );
  const syncResumePage = computed(() => {
    if (syncSelectedFolderIds.value.length !== 1) return 1;
    return getSyncResumePage(syncSelectedFolderIds.value[0]);
  });

  function getSyncResumePage(folderId: number) {
    const page = Number(syncCursorMap.value[String(folderId)] || 1);
    return Number.isFinite(page) && page > 1 ? Math.trunc(page) : 1;
  }

  function setSyncResumePage(folderId: number, page: number | null) {
    const key = String(folderId);
    if (page && Number.isFinite(page) && page > 1) {
      syncCursorMap.value = {
        ...syncCursorMap.value,
        [key]: Math.trunc(page),
      };
    } else if (Object.prototype.hasOwnProperty.call(syncCursorMap.value, key)) {
      const next = { ...syncCursorMap.value };
      delete next[key];
      syncCursorMap.value = next;
    }
    writeSyncCursorMap(syncCursorMap.value);
  }

  function buildResumePageByFolder(folderIds: number[]) {
    const map: Record<string, number> = {};
    for (const folderId of folderIds) {
      const page = getSyncResumePage(folderId);
      if (page > 1) {
        map[String(folderId)] = page;
      }
    }
    return map;
  }

  function handleSyncCursorStorage(event: StorageEvent) {
    if (event.key === SYNC_CURSOR_STORAGE_KEY) {
      syncCursorMap.value = readSyncCursorMap();
    }
  }

  function stopHistoryModelSyncPolling() {
    if (syncHistoryPollTimer !== null) {
      window.clearTimeout(syncHistoryPollTimer);
      syncHistoryPollTimer = null;
    }
  }

  function scheduleSyncLibraryRefresh() {
    syncLiveRefreshPending = true;
    if (syncLiveRefreshTimer !== null || syncLiveRefreshRunning) return;
    syncLiveRefreshTimer = window.setTimeout(async () => {
      syncLiveRefreshTimer = null;
      if (!syncLiveRefreshPending || route.name !== "manager") return;
      syncLiveRefreshPending = false;
      syncLiveRefreshRunning = true;
      try {
        await refreshFoldersAndVideos({ silent: true });
      } finally {
        syncLiveRefreshRunning = false;
        if (syncLiveRefreshPending) scheduleSyncLibraryRefresh();
      }
    }, 250);
  }

  function applyHistoryModelSyncStatus(
    status: HistoryModelSyncStatus,
    options: { refreshLibrary?: boolean } = {},
  ) {
    const previousSignature = historySyncDataSignature(syncHistoryStatus.value);
    syncHistoryStatus.value = status;
    const nextSignature = historySyncDataSignature(status);
    if (
      options.refreshLibrary !== false &&
      previousSignature &&
      previousSignature !== nextSignature
    ) {
      scheduleSyncLibraryRefresh();
    }
    ensureHistoryModelSyncPolling();
    return status;
  }

  function ensureHistoryModelSyncPolling() {
    const shouldPoll =
      !syncingImport.value && isHistoryModelSyncActive(syncHistoryStatus.value);
    if (!shouldPoll) {
      stopHistoryModelSyncPolling();
      return;
    }
    if (syncHistoryPollTimer !== null) return;
    syncHistoryPollTimer = window.setTimeout(async () => {
      syncHistoryPollTimer = null;
      await refreshHistoryModelSyncStatus();
    }, 1000);
  }

  async function refreshHistoryModelSyncStatus() {
    try {
      const status = await fetchHistoryModelSyncStatus();
      applyHistoryModelSyncStatus(status);
      if (status.selectedRemoteFolderIds.length > 0) {
        const available = new Set(syncFolders.value.map((item) => item.remoteId));
        syncSelectedFolderIds.value =
          available.size > 0
            ? status.selectedRemoteFolderIds.filter((id) => available.has(id))
            : [...status.selectedRemoteFolderIds];
      }
      return status;
    } catch (error) {
      console.error(error);
      stopHistoryModelSyncPolling();
      return null;
    }
  }

  async function loadSyncFolderOptions(force = false) {
    if (syncFetchingFolders.value) return;
    if (!force && syncFolders.value.length > 0) return;
    syncFetchingFolders.value = true;
    try {
      const result = await fetchBilibiliSyncFolders();
      syncFolders.value = result.items ?? [];
      const available = new Set(syncFolders.value.map((item) => item.remoteId));
      syncSelectedFolderIds.value = syncSelectedFolderIds.value.filter((id) =>
        available.has(id),
      );
    } catch (error) {
      console.error(error);
      notifyError(t("toast.syncLoadFoldersFail"), error);
    } finally {
      syncFetchingFolders.value = false;
    }
  }

  async function openSyncImportDialog() {
    syncDialogOpen.value = true;
    const status = await refreshHistoryModelSyncStatus();
    const tasks: Promise<unknown>[] = [];
    if (!isHistoryModelSyncActive(status)) {
      tasks.push(loadSyncFolderOptions());
    }
    if (tagSyncEnabled) tasks.push(refreshTagEnrichmentState());
    await Promise.all(tasks);
    const activeFolderIds = new Set(folders.value.map((folder) => folder.id));
    const persistedTagFolderIds =
      tagEnrichmentStatus.value?.selectedFolderIds.filter((folderId) =>
        activeFolderIds.has(folderId),
      ) ?? [];
    if (persistedTagFolderIds.length > 0) {
      tagSelectedFolderIds.value = persistedTagFolderIds;
    } else if (
      selectedFolderId.value !== null &&
      activeFolderIds.has(selectedFolderId.value)
    ) {
      tagSelectedFolderIds.value = [selectedFolderId.value];
    } else {
      tagSelectedFolderIds.value = folders.value.map((folder) => folder.id);
    }
  }

  function toggleSyncFolder(remoteId: number, checked: boolean) {
    syncSelectedFolderIds.value = toggleFolderSelection(
      syncSelectedFolderIds.value,
      remoteId,
      checked,
    );
  }

  function selectAllSyncFolders() {
    syncSelectedFolderIds.value = selectAllFolderIds(syncFolders.value);
  }

  function clearSyncFolders() {
    syncSelectedFolderIds.value = clearFolderSelection(
      syncSelectedFolderIds.value,
    );
  }

  async function submitSyncImport() {
    if (syncingImport.value || exportingLibrary.value || autoInitRunning.value) {
      return;
    }
    if (syncSelectedFolderIds.value.length === 0) {
      notifyError(t("toast.autoInitPickFolder"));
      return;
    }
    void runFavoritesSyncLikeHistory(syncSelectedFolderIds.value, {
      notify: true,
      closeDialogOnSuccess: false,
    });
  }

  async function resumeHistoryModelSyncFromUi() {
    if (syncingImport.value) return;
    const folderIds = syncHistoryStatus.value?.selectedRemoteFolderIds.length
      ? syncHistoryStatus.value.selectedRemoteFolderIds
      : syncSelectedFolderIds.value;
    await runFavoritesSyncLikeHistory(folderIds, {
      notify: true,
      closeDialogOnSuccess: false,
    });
  }

  async function stopHistoryModelSyncFromUi() {
    if (syncStopping.value) return;
    syncStopping.value = true;
    try {
      const result = await stopHistoryModelSync();
      applyHistoryModelSyncStatus(result.status);
    } catch (error) {
      notifyError(t("toast.syncStopFail"), error);
    } finally {
      syncStopping.value = false;
    }
  }

  async function dismissHistoryModelSyncFromUi() {
    if (syncStopping.value || favoritesSyncActive.value) return;
    syncStopping.value = true;
    try {
      const result = await dismissHistoryModelSyncStatus();
      applyHistoryModelSyncStatus(result.status, { refreshLibrary: false });
      stopHistoryModelSyncPolling();
    } catch (error) {
      notifyError(t("toast.syncDismissFail"), error);
    } finally {
      syncStopping.value = false;
    }
  }

  async function restartHistoryModelSyncFromUi() {
    if (syncingImport.value || syncSelectedFolderIds.value.length === 0) return;
    await runFavoritesSyncLikeHistory(syncSelectedFolderIds.value, {
      notify: true,
      closeDialogOnSuccess: false,
      restart: true,
    });
  }

  async function runFavoritesSyncLikeHistory(
    selectedRemoteFolderIds: number[],
    options: {
      notify: boolean;
      closeDialogOnSuccess: boolean;
      resumePageByFolder?: Record<string, number>;
      restart?: boolean;
    },
  ): Promise<FolderSyncRunResult> {
    syncingImport.value = true;
    try {
      const uniqueFolderIds = [
        ...new Set(selectedRemoteFolderIds.filter((id) => id > 0)),
      ];
      const resumePageByFolder =
        options.resumePageByFolder ?? buildResumePageByFolder(uniqueFolderIds);
      let startResult = await startHistoryModelSync({
        selectedRemoteFolderIds: uniqueFolderIds,
        resumePageByFolder,
        restart: options.restart,
      });
      applyHistoryModelSyncStatus(startResult.status);
      if (!startResult.started && !startResult.status.running) {
        await sleepMs(180);
        startResult = await startHistoryModelSync({
          selectedRemoteFolderIds: uniqueFolderIds,
          resumePageByFolder,
          restart: options.restart,
        });
        applyHistoryModelSyncStatus(startResult.status);
      }
      if (
        !startResult.started &&
        !startResult.status.running &&
        startResult.status.phase !== "paused" &&
        startResult.status.phase !== "waiting" &&
        startResult.status.phase !== "failed"
      ) {
        throw new Error("Sync task did not start, please retry");
      }

      let status: HistoryModelSyncStatus | null = startResult.status;
      const pollStartedAt = Date.now();
      while (true) {
        status = await fetchHistoryModelSyncStatus();
        applyHistoryModelSyncStatus(status);
        const waitingForAutomaticRetry =
          status.phase === "waiting" && status.retryAutomatic;
        if (!status.running && !waitingForAutomaticRetry) break;
        if (Date.now() - pollStartedAt > 2 * 60 * 60 * 1000) {
          throw new Error("Sync polling exceeded 2 hours timeout");
        }
        await sleepMs(850);
      }
      if (!status) {
        throw new Error("Sync status is unavailable");
      }

      const foldersSynced = Math.max(0, status.summary.foldersSynced);
      const videosImported = Math.max(0, status.summary.videosUpserted);
      const videosScanned = Math.max(0, status.summary.videosProcessed);
      const riskBlocked = Boolean(status.riskBlocked);
      const resumeMapRaw = status.resumePageByFolder ?? {};
      const resumeMap: Record<string, number> = {};
      for (const [folderId, pageRaw] of Object.entries(resumeMapRaw)) {
        const page = Number(pageRaw);
        if (Number.isFinite(page) && page > 1) {
          resumeMap[String(folderId)] = Math.trunc(page);
        }
      }
      for (const folderId of uniqueFolderIds) {
        const nextPage = resumeMap[String(folderId)] ?? null;
        setSyncResumePage(folderId, nextPage);
      }
      const singleFolderId =
        uniqueFolderIds.length === 1 ? uniqueFolderIds[0] : null;
      const singleFolderNextPage =
        singleFolderId !== null
          ? (resumeMap[String(singleFolderId)] ?? null)
          : null;
      const unavailableRemoteVideos = Math.max(
        0,
        Number(status.summary.unavailableRemoteVideos || 0),
      );
      const invalidVideosDetected = Math.max(
        0,
        Number(status.invalidVideosDetected || 0),
      );
      const errorsOmittedTotal = 0;
      const allErrors = status.errors ?? [];
      if (status.lastError && allErrors.length === 0) {
        allErrors.push({ folder: "__sync__", message: status.lastError });
      }

      if (videosImported > 0) {
        selectedFolderId.value = null;
        keyword.value = "";
        fromDate.value = "";
        toDate.value = "";
        videoPage.value = 1;
        if (!trashMode.value) {
          await syncManagerQueryToRoute();
        }
      }

      await refreshFoldersVideosAndTags();
      if (tagSyncEnabled) {
        await refreshTagEnrichmentState();
      }

      const visibleErrors = Array.from(
        new Set(
          allErrors
            .filter((item) => item.folder !== "__sync__")
            .map((item) => `${item.folder}: ${item.message}`),
        ),
      )
        .slice(0, 3)
        .join(" | ");
      const hiddenCount = Math.max(
        0,
        allErrors.filter((item) => item.folder !== "__sync__").length - 3,
      );
      const systemError = allErrors.find((item) => item.folder === "__sync__");
      const errorDesc = [
        visibleErrors,
        errorsOmittedTotal > 0
          ? t("toast.syncHiddenErrors", { count: errorsOmittedTotal })
          : "",
        hiddenCount > 0
          ? t("toast.syncHiddenErrors", { count: hiddenCount })
          : "",
        systemError?.message || "",
      ]
        .filter(Boolean)
        .join(" | ");

      const completed = status.phase === "completed";
      const fullyFailed = !completed && videosImported === 0 && allErrors.length > 0;
      const noProgress = videosImported === 0 && videosScanned === 0;
      if (options.notify) {
        if (fullyFailed) {
          notifyError(
            t("toast.syncFail"),
            errorDesc || t("common.requestFailed"),
          );
        } else if (completed) {
          if (options.closeDialogOnSuccess) {
            syncDialogOpen.value = false;
          }
          const summaryMessage = t("toast.syncSummary", {
            folders: foldersSynced,
            videos: videosImported,
          });
          const warningMessages = [
            unavailableRemoteVideos > 0
              ? t("toast.syncUnavailable", { count: unavailableRemoteVideos })
              : "",
            invalidVideosDetected > 0
              ? t("toast.syncInvalidDetected", { count: invalidVideosDetected })
              : "",
          ].filter(Boolean);
          notifySuccess(
            t("toast.syncDone"),
            [summaryMessage, ...warningMessages].join(" | "),
          );
        } else if (allErrors.length > 0) {
          notifyError(
            t("toast.syncPartial"),
            errorDesc || t("common.requestFailed"),
          );
        }
      }

      return {
        completed,
        foldersSynced,
        videosImported,
        videosScanned,
        unavailableRemoteVideos,
        invalidVideosDetected,
        riskBlocked,
        noProgress,
        hasMorePage:
          Number.isFinite(Number(singleFolderNextPage)) &&
          Number(singleFolderNextPage) > 1,
        nextPage:
          Number.isFinite(Number(singleFolderNextPage)) &&
          Number(singleFolderNextPage) > 1
            ? Math.trunc(Number(singleFolderNextPage))
            : null,
        errors: allErrors,
        errorsOmittedTotal,
      };
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : String(error);
      const riskBlocked = looksLikeRiskControlError(message);
      if (options.notify) notifyError(t("toast.syncFail"), error);
      return {
        completed: false,
        foldersSynced: 0,
        videosImported: 0,
        videosScanned: 0,
        unavailableRemoteVideos: 0,
        invalidVideosDetected: 0,
        riskBlocked,
        noProgress: true,
        hasMorePage: false,
        nextPage: null,
        errors: [{ folder: "__sync__", message }],
        errorsOmittedTotal: 0,
      };
    } finally {
      syncingImport.value = false;
      ensureHistoryModelSyncPolling();
    }
  }

  function initFavoritesSync() {
    window.addEventListener("storage", handleSyncCursorStorage);
  }

  function cleanupFavoritesSync() {
    window.removeEventListener("storage", handleSyncCursorStorage);
    stopHistoryModelSyncPolling();
    if (syncLiveRefreshTimer !== null) {
      window.clearTimeout(syncLiveRefreshTimer);
      syncLiveRefreshTimer = null;
    }
  }

  return {
    syncStopping,
    favoritesSyncActive,
    favoritesSyncStatusVisible,
    syncFetchingFolders,
    syncFolders,
    syncSelectedFolderIds,
    syncResumePage,
    scheduleSyncLibraryRefresh,
    refreshHistoryModelSyncStatus,
    loadSyncFolderOptions,
    openSyncImportDialog,
    toggleSyncFolder,
    selectAllSyncFolders,
    clearSyncFolders,
    submitSyncImport,
    resumeHistoryModelSyncFromUi,
    stopHistoryModelSyncFromUi,
    dismissHistoryModelSyncFromUi,
    restartHistoryModelSyncFromUi,
    runFavoritesSyncLikeHistory,
    initFavoritesSync,
    cleanupFavoritesSync,
  };
}
