import { computed, ref, type ComputedRef, type Ref } from "vue";
import { useRoute } from "vue-router";
import { fetchBilibiliSyncFolders, type SyncRemoteFolder } from "../lib/api";
import {
  clearFolderSelection,
  estimateSelectedVideoCount,
  orderSelectedFolderIds,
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
import {
  looksLikeRiskControlError,
  type FolderSyncRunResult,
} from "./use-favorites-sync";

export type AutoInitStatus =
  | "idle"
  | "running"
  | "cooldown"
  | "completed"
  | "failed";

export type AutoInitState = {
  status: AutoInitStatus;
  folderIds: number[];
  folderIndex: number;
  riskStreak: number;
  nextRetryAt: number | null;
  startedAt: number;
  updatedAt: number;
  phase1Imported: number;
  phase1Scanned: number;
  targetVideosEstimate: number;
  unavailableVideos: number;
  lastError: string;
};

const AUTO_INIT_STATE_KEY = "bilishelf-auto-init-v3";
const AUTO_INIT_LOCK_KEY = "bilishelf-auto-init-v3.lock";
const AUTO_INIT_PROBE_SCHEDULE_MS = [
  30_000, 45_000, 60_000, 90_000, 120_000, 180_000, 300_000,
];
const AUTO_INIT_STATE_TIMEOUT_MS = 6 * 60 * 1000;

export function formatSeconds(totalMs: number) {
  const totalSec = Math.max(0, Math.ceil(totalMs / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min <= 0) return `${sec}s`;
  return `${min}m ${sec}s`;
}

function getAutoInitCooldownMs(riskStreak: number) {
  const index = Math.max(0, Math.trunc(riskStreak) - 1);
  return AUTO_INIT_PROBE_SCHEDULE_MS[
    Math.min(index, AUTO_INIT_PROBE_SCHEDULE_MS.length - 1)
  ];
}

function getDefaultAutoInitState(): AutoInitState {
  const ts = Date.now();
  return {
    status: "idle",
    folderIds: [],
    folderIndex: 0,
    riskStreak: 0,
    nextRetryAt: null,
    startedAt: ts,
    updatedAt: ts,
    phase1Imported: 0,
    phase1Scanned: 0,
    targetVideosEstimate: 0,
    unavailableVideos: 0,
    lastError: "",
  };
}

function readAutoInitState(): AutoInitState {
  try {
    const raw = window.localStorage.getItem(AUTO_INIT_STATE_KEY);
    if (!raw) return getDefaultAutoInitState();
    const parsed = JSON.parse(raw) as Partial<AutoInitState>;
    const base = getDefaultAutoInitState();
    return {
      status: (
        ["idle", "running", "cooldown", "completed", "failed"] as AutoInitStatus[]
      ).includes(parsed.status as AutoInitStatus)
        ? (parsed.status as AutoInitStatus)
        : base.status,
      folderIds: Array.isArray(parsed.folderIds)
        ? parsed.folderIds
            .map((id) => Number(id))
            .filter((id) => Number.isFinite(id) && id > 0)
        : [],
      folderIndex: Math.max(0, Math.trunc(Number(parsed.folderIndex ?? 0))),
      riskStreak: Math.max(0, Math.trunc(Number(parsed.riskStreak ?? 0))),
      nextRetryAt:
        parsed.nextRetryAt && Number.isFinite(Number(parsed.nextRetryAt))
          ? Number(parsed.nextRetryAt)
          : null,
      startedAt:
        parsed.startedAt && Number.isFinite(Number(parsed.startedAt))
          ? Number(parsed.startedAt)
          : base.startedAt,
      updatedAt:
        parsed.updatedAt && Number.isFinite(Number(parsed.updatedAt))
          ? Number(parsed.updatedAt)
          : base.updatedAt,
      phase1Imported: Math.max(0, Math.trunc(Number(parsed.phase1Imported ?? 0))),
      phase1Scanned: Math.max(0, Math.trunc(Number(parsed.phase1Scanned ?? 0))),
      targetVideosEstimate: Math.max(
        0,
        Math.trunc(Number(parsed.targetVideosEstimate ?? 0)),
      ),
      unavailableVideos: Math.max(
        0,
        Math.trunc(Number(parsed.unavailableVideos ?? 0)),
      ),
      lastError: String(parsed.lastError ?? ""),
    };
  } catch {
    return getDefaultAutoInitState();
  }
}

type UseAutoInitSyncParams = {
  t: TranslateFn;
  notifySuccess: NotifySuccessFn;
  notifyError: NotifyErrorFn;
  tagSyncEnabled: boolean;
  trashMode: ComputedRef<boolean>;
  folders: Ref<Folder[]>;
  total: Ref<number>;
  tickNow: Ref<number>;
  syncingImport: Ref<boolean>;
  syncDialogOpen: Ref<boolean>;
  autoInitRunning: Ref<boolean>;
  refreshTagEnrichmentState: () => Promise<void>;
  runFavoritesSyncLikeHistory: (
    selectedRemoteFolderIds: number[],
    options: {
      notify: boolean;
      closeDialogOnSuccess: boolean;
      resumePageByFolder?: Record<string, number>;
      restart?: boolean;
    },
  ) => Promise<FolderSyncRunResult>;
};

/** Manages first-time library auto-init wizard, risk-control cooldown, and sequential folder sync. */
export function useAutoInitSync(params: UseAutoInitSyncParams) {
  const {
    t,
    notifySuccess,
    notifyError,
    tagSyncEnabled,
    trashMode,
    folders,
    total,
    tickNow,
    syncingImport,
    syncDialogOpen,
    autoInitRunning,
    refreshTagEnrichmentState,
    runFavoritesSyncLikeHistory,
  } = params;
  const route = useRoute();

  const autoInitDialogOpen = ref(false);
  const autoInitFetchingFolders = ref(false);
  const autoInitFolders = ref<SyncRemoteFolder[]>([]);
  const autoInitSelectedFolderIds = ref<number[]>([]);
  const autoInitSubmitting = ref(false);
  const autoInitState = ref<AutoInitState>(readAutoInitState());
  const autoInitOwnerId = `tab-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;

  let autoInitHeartbeatTimer: number | null = null;
  let autoInitRetryTimer: number | null = null;

  const autoInitPhase1Progress = computed(() => {
    const target = Math.max(0, autoInitState.value.targetVideosEstimate);
    const imported = Math.max(0, autoInitState.value.phase1Imported);
    if (autoInitState.value.status === "completed") return 100;
    if (target <= 0) {
      return imported > 0 ? Math.min(95, imported % 100) : 0;
    }
    return Math.max(0, Math.min(100, (imported / target) * 100));
  });

  const autoInitCooldownRemainMs = computed(() => {
    if (
      autoInitState.value.status !== "cooldown" ||
      !autoInitState.value.nextRetryAt
    ) {
      return 0;
    }
    return Math.max(0, autoInitState.value.nextRetryAt - tickNow.value);
  });

  const autoInitStatusText = computed(() => {
    const status = autoInitState.value.status;
    if (status === "running") return t("autoInit.statusRunning");
    if (status === "cooldown") return t("autoInit.statusCooldown");
    if (status === "failed") return t("autoInit.statusFailed");
    if (status === "completed") {
      return autoInitState.value.unavailableVideos > 0
        ? t("autoInit.statusCompletedWithUnavailable", {
            count: autoInitState.value.unavailableVideos,
          })
        : t("autoInit.statusCompleted");
    }
    return t("autoInit.statusIdle");
  });

  const showAutoInitProgressPanel = computed(() => {
    if (trashMode.value) return false;
    return (
      autoInitState.value.status !== "idle" ||
      autoInitState.value.folderIds.length > 0
    );
  });

  function writeAutoInitState(
    patch: Partial<AutoInitState> | ((current: AutoInitState) => AutoInitState),
  ) {
    const current = readAutoInitState();
    const next =
      typeof patch === "function"
        ? patch(current)
        : {
            ...current,
            ...patch,
          };
    next.updatedAt = Date.now();
    window.localStorage.setItem(AUTO_INIT_STATE_KEY, JSON.stringify(next));
    autoInitState.value = next;
    return next;
  }

  function handleAutoInitStorage(event: StorageEvent) {
    if (event.key === AUTO_INIT_STATE_KEY) {
      autoInitState.value = readAutoInitState();
    }
  }

  function readAutoInitLock() {
    try {
      const raw = window.localStorage.getItem(AUTO_INIT_LOCK_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { owner: string; expiresAt: number };
      if (
        !parsed ||
        typeof parsed.owner !== "string" ||
        !Number.isFinite(parsed.expiresAt)
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function releaseAutoInitLock() {
    const current = readAutoInitLock();
    if (current?.owner === autoInitOwnerId) {
      window.localStorage.removeItem(AUTO_INIT_LOCK_KEY);
    }
  }

  function stopAutoInitLockHeartbeat() {
    if (autoInitHeartbeatTimer !== null) {
      window.clearInterval(autoInitHeartbeatTimer);
      autoInitHeartbeatTimer = null;
    }
  }

  async function probeBilibiliRiskRecovery() {
    try {
      await fetchBilibiliSyncFolders({ forceRefresh: true });
      return {
        ready: true as const,
        riskBlocked: false,
        message: "",
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ready: false as const,
        riskBlocked: looksLikeRiskControlError(message),
        message,
      };
    }
  }

  async function loadAutoInitFolderOptions(force = false) {
    if (autoInitFetchingFolders.value) return;
    if (!force && autoInitFolders.value.length > 0) return;
    autoInitFetchingFolders.value = true;
    try {
      const result = await fetchBilibiliSyncFolders();
      autoInitFolders.value = (result.items ?? []).filter(
        (folder) => folder.mediaCount > 0,
      );
      const available = new Set(
        autoInitFolders.value.map((item) => item.remoteId),
      );
      autoInitSelectedFolderIds.value = autoInitSelectedFolderIds.value.filter(
        (id) => available.has(id),
      );
    } catch (error) {
      console.error(error);
      notifyError(t("toast.syncLoadFoldersFail"), error);
    } finally {
      autoInitFetchingFolders.value = false;
    }
  }

  function openAutoInitDialog() {
    autoInitDialogOpen.value = true;
    void loadAutoInitFolderOptions();
  }

  function maybePromptAutoInitSetupDialog() {
    if (route.name !== "manager") return;
    if (trashMode.value) return;
    if (autoInitDialogOpen.value || autoInitFetchingFolders.value) return;
    const state = readAutoInitState();
    autoInitState.value = state;
    const isFreshLibrary = total.value === 0 && folders.value.length === 0;
    if (
      state.status === "idle" &&
      state.folderIds.length === 0 &&
      isFreshLibrary
    ) {
      openAutoInitDialog();
    }
  }

  function toggleAutoInitFolder(remoteId: number, checked: boolean) {
    autoInitSelectedFolderIds.value = toggleFolderSelection(
      autoInitSelectedFolderIds.value,
      remoteId,
      checked,
    );
  }

  function selectAllAutoInitFolders() {
    autoInitSelectedFolderIds.value = selectAllFolderIds(autoInitFolders.value);
  }

  function clearAutoInitFolders() {
    autoInitSelectedFolderIds.value = clearFolderSelection(
      autoInitSelectedFolderIds.value,
    );
  }

  function startUnifiedFavoritesSync(
    folderIds: number[],
    targetVideosEstimate: number,
    candidates: SyncRemoteFolder[],
  ) {
    const normalizedIds = orderSelectedFolderIds(folderIds, candidates);
    writeAutoInitState({
      status: "running",
      folderIds: normalizedIds,
      folderIndex: 0,
      nextRetryAt: null,
      riskStreak: 0,
      phase1Imported: 0,
      phase1Scanned: 0,
      targetVideosEstimate: Math.max(0, Math.trunc(targetVideosEstimate)),
      lastError: "",
    });
    autoInitDialogOpen.value = false;
    syncDialogOpen.value = false;
    void safeMaybeStartAutoInitSync({ force: true });
  }

  async function confirmAutoInitSetup() {
    if (autoInitSubmitting.value) return;
    if (autoInitSelectedFolderIds.value.length === 0) {
      notifyError(t("toast.autoInitPickFolder"));
      return;
    }
    const targetVideosEstimate = estimateSelectedVideoCount(
      autoInitSelectedFolderIds.value,
      autoInitFolders.value,
    );
    autoInitSubmitting.value = true;
    try {
      startUnifiedFavoritesSync(
        autoInitSelectedFolderIds.value,
        targetVideosEstimate,
        autoInitFolders.value,
      );
    } finally {
      autoInitSubmitting.value = false;
    }
  }

  async function maybeStartAutoInitSync(options: { force?: boolean } = {}) {
    const force = options.force === true;
    if (trashMode.value) return;
    if (autoInitRunning.value || syncingImport.value) return;
    if (autoInitRetryTimer !== null) {
      window.clearTimeout(autoInitRetryTimer);
      autoInitRetryTimer = null;
    }

    const state = readAutoInitState();
    autoInitState.value = state;
    let normalizedIds = state.folderIds.filter(
      (id) => Number.isFinite(id) && id > 0,
    );
    const staleCompletedState =
      state.status === "completed" &&
      normalizedIds.length > 0 &&
      total.value === 0 &&
      folders.value.length === 0;
    if (staleCompletedState) {
      writeAutoInitState(getDefaultAutoInitState());
      normalizedIds = [];
    }
    if (state.status === "completed") return;
    if (
      state.status === "cooldown" &&
      state.nextRetryAt &&
      Date.now() < state.nextRetryAt
    ) {
      return;
    }
    if (state.status === "cooldown") {
      const probe = await probeBilibiliRiskRecovery();
      if (!probe.ready) {
        if (probe.riskBlocked) {
          const nextRiskStreak = Math.max(1, (state.riskStreak || 0) + 1);
          const cooldownMs = getAutoInitCooldownMs(nextRiskStreak);
          writeAutoInitState({
            status: "cooldown",
            folderIds: normalizedIds,
            folderIndex: state.folderIndex,
            riskStreak: nextRiskStreak,
            nextRetryAt: Date.now() + cooldownMs,
            phase1Imported: Math.max(0, state.phase1Imported || 0),
            phase1Scanned: Math.max(0, state.phase1Scanned || 0),
            targetVideosEstimate: Math.max(0, state.targetVideosEstimate || 0),
            lastError:
              probe.message ||
              "Risk-control is still active. Waiting for next probe.",
          });
          return;
        }
        if (!force) return;
        writeAutoInitState({
          status: "failed",
          folderIds: normalizedIds,
          folderIndex: state.folderIndex,
          riskStreak: Math.max(0, state.riskStreak || 0),
          nextRetryAt: null,
          phase1Imported: Math.max(0, state.phase1Imported || 0),
          phase1Scanned: Math.max(0, state.phase1Scanned || 0),
          targetVideosEstimate: Math.max(0, state.targetVideosEstimate || 0),
          lastError: probe.message || "Probe failed before sync resume.",
        });
        return;
      }
    }
    if (normalizedIds.length === 0) {
      if (force) openAutoInitDialog();
      return;
    }

    if (state.status === "idle") {
      if (force) {
        writeAutoInitState({
          status: "running",
          folderIds: normalizedIds,
          folderIndex: Math.max(
            0,
            Math.min(state.folderIndex, normalizedIds.length),
          ),
          nextRetryAt: null,
          lastError: "",
        });
      } else {
        return;
      }
    }

    if (
      !force &&
      state.status === "running" &&
      Date.now() - state.updatedAt < AUTO_INIT_STATE_TIMEOUT_MS
    ) {
      return;
    }

    autoInitRunning.value = true;
    try {
      const latestState = readAutoInitState();
      const startIndex = Math.max(
        0,
        Math.min(latestState.folderIndex, normalizedIds.length),
      );
      writeAutoInitState({
        status: "running",
        folderIds: normalizedIds,
        folderIndex: startIndex,
        nextRetryAt: null,
        lastError: "",
      });

      let totalImported = Math.max(0, state.phase1Imported);
      let totalScanned = Math.max(0, state.phase1Scanned);
      let totalUnavailable = Math.max(0, state.unavailableVideos);
      for (let index = startIndex; index < normalizedIds.length; index += 1) {
        const folderId = normalizedIds[index];
        const result = await runFavoritesSyncLikeHistory([folderId], {
          notify: false,
          closeDialogOnSuccess: false,
        });
        totalImported += result.videosImported;
        totalScanned += result.videosScanned;
        totalUnavailable +=
          result.unavailableRemoteVideos + result.invalidVideosDetected;

        if (result.riskBlocked) {
          const latest = readAutoInitState();
          const nextRiskStreak = (latest.riskStreak || 0) + 1;
          const cooldownMs = getAutoInitCooldownMs(nextRiskStreak);
          writeAutoInitState({
            status: "cooldown",
            folderIds: normalizedIds,
            folderIndex: index,
            riskStreak: nextRiskStreak,
            nextRetryAt: Date.now() + cooldownMs,
            phase1Imported: totalImported,
            phase1Scanned: totalScanned,
            targetVideosEstimate: Math.max(0, latest.targetVideosEstimate || 0),
            unavailableVideos: totalUnavailable,
            lastError: result.errors[0]?.message || "risk-control (412)",
          });
          notifyError(t("toast.autoInitCooling"), t("toast.autoInitCoolingDesc"));
          return;
        }

        if (!result.completed) {
          const latest = readAutoInitState();
          writeAutoInitState({
            status: "failed",
            folderIds: normalizedIds,
            folderIndex: index,
            riskStreak: latest.riskStreak || 0,
            nextRetryAt: null,
            phase1Imported: totalImported,
            phase1Scanned: totalScanned,
            targetVideosEstimate: Math.max(0, latest.targetVideosEstimate || 0),
            unavailableVideos: totalUnavailable,
            lastError: result.errors[0]?.message || "sync failed",
          });
          notifyError(
            t("toast.autoInitFail"),
            result.errors[0]?.message || t("common.requestFailed"),
          );
          return;
        }

        const latest = readAutoInitState();
        writeAutoInitState({
          status: "running",
          folderIds: normalizedIds,
          folderIndex: index + 1,
          riskStreak: latest.riskStreak || 0,
          nextRetryAt: null,
          phase1Imported: totalImported,
          phase1Scanned: totalScanned,
          targetVideosEstimate: Math.max(0, latest.targetVideosEstimate || 0),
          unavailableVideos: totalUnavailable,
          lastError: "",
        });
        await sleepMs(640 + Math.floor(Math.random() * 260));
      }

      const latest = readAutoInitState();
      writeAutoInitState({
        status: "completed",
        folderIds: normalizedIds,
        folderIndex: normalizedIds.length,
        riskStreak: 0,
        nextRetryAt: null,
        phase1Imported: totalImported,
        phase1Scanned: totalScanned,
        targetVideosEstimate: Math.max(0, latest.targetVideosEstimate || 0),
        unavailableVideos: totalUnavailable,
        lastError: "",
      });
      if (tagSyncEnabled) {
        await refreshTagEnrichmentState();
      }
      notifySuccess(
        t("toast.autoInitDone"),
        t("toast.autoInitDoneDesc", { videos: totalImported }),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      writeAutoInitState((current) => ({
        ...current,
        status: "failed",
        nextRetryAt: null,
        lastError: message,
      }));
      notifyError(t("toast.autoInitFail"), message);
      console.error("[auto-init] failed:", error);
    } finally {
      autoInitRunning.value = false;
    }
  }

  async function safeMaybeStartAutoInitSync(
    options: { force?: boolean } = {},
  ) {
    try {
      await maybeStartAutoInitSync(options);
    } catch (error) {
      console.error("[auto-init] unexpected error:", error);
      notifyError(t("toast.autoInitFail"), error);
      autoInitRunning.value = false;
    }
  }

  async function resumeAutoInitFromUi() {
    if (autoInitRunning.value || syncingImport.value) return;
    const state = readAutoInitState();
    if (!state.folderIds.length) {
      openAutoInitDialog();
      return;
    }
    void safeMaybeStartAutoInitSync({ force: true });
  }

  function reopenAutoInitSetupFromUi() {
    openAutoInitDialog();
  }

  function initAutoInitSync() {
    autoInitState.value = readAutoInitState();
    window.addEventListener("storage", handleAutoInitStorage);
  }

  function cleanupAutoInitSync() {
    window.removeEventListener("storage", handleAutoInitStorage);
    if (autoInitRetryTimer !== null) {
      window.clearTimeout(autoInitRetryTimer);
      autoInitRetryTimer = null;
    }
    stopAutoInitLockHeartbeat();
    releaseAutoInitLock();
  }

  return {
    autoInitDialogOpen,
    autoInitFetchingFolders,
    autoInitFolders,
    autoInitSelectedFolderIds,
    autoInitSubmitting,
    autoInitState,
    autoInitPhase1Progress,
    autoInitCooldownRemainMs,
    autoInitStatusText,
    showAutoInitProgressPanel,
    loadAutoInitFolderOptions,
    maybePromptAutoInitSetupDialog,
    toggleAutoInitFolder,
    selectAllAutoInitFolders,
    clearAutoInitFolders,
    confirmAutoInitSetup,
    resumeAutoInitFromUi,
    reopenAutoInitSetupFromUi,
    initAutoInitSync,
    cleanupAutoInitSync,
  };
}
