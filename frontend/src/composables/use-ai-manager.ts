import { computed, ref, watch, type ComputedRef, type Ref } from "vue";
import {
  applyAiOrganizer,
  cancelAiOrganizer,
  clearFolderAiCategories,
  downloadAiOrganizerBackup,
  fetchAiOrganizerPreview,
  fetchAiOrganizerStatus,
  fetchAiSettings,
  fetchBidirectionalSyncSettings,
  fetchFolderAiCategories,
  fetchVideos,
  pauseAiOrganizer,
  resumeAiOrganizer,
  runFolderAiCategories,
  startAiOrganizer,
  testAiSettings,
  undoAiOrganizer,
  updateAiOrganizerAssignment,
  updateAiSettings,
  updateBidirectionalSyncSettings,
  type BidirectionalSyncSettings,
} from "../lib/api";
import {
  canOpenAiCategoryBrowser,
  loadAllAiBrowserVideos,
} from "../lib/ai-category-browser.js";
import type {
  AiCategoryKey,
  AiOrganizerConfig,
  AiOrganizerPreviewItem,
  AiOrganizerStatus,
  AiSettings,
  Folder,
  FolderAiCategories,
  Pagination,
  Video,
} from "../types";
import type { Locale } from "../stores/app-ui";
import {
  downloadTextFile,
  type FeatureFlags,
  type NotifyErrorFn,
  type NotifySuccessFn,
  type OpenConfirmDialogFn,
  type RouteFlags,
  type SettingsSection,
  type TranslateFn,
} from "./shared-types";

type UseAiManagerParams = {
  t: TranslateFn;
  locale: Ref<Locale>;
  notifySuccess: NotifySuccessFn;
  notifyError: NotifyErrorFn;
  openConfirmDialog: OpenConfirmDialogFn;
  flags: FeatureFlags;
  routes: RouteFlags;
  selectedFolderId: Ref<number | null>;
  activeFolder: ComputedRef<Folder | null>;
  refreshFoldersAndVideos: (options?: { silent?: boolean }) => Promise<void>;
  refreshExtensionUpdateState: () => Promise<void>;
  refreshTagEnrichmentState: () => Promise<void>;
};

/** Manages AI settings, Bilibili listener settings, AI organizer jobs, and folder category browsing. */
export function useAiManager(params: UseAiManagerParams) {
  const {
    t,
    locale,
    notifySuccess,
    notifyError,
    openConfirmDialog,
    flags,
    routes,
    selectedFolderId,
    activeFolder,
    refreshFoldersAndVideos,
    refreshExtensionUpdateState,
    refreshTagEnrichmentState,
  } = params;
  const { trashMode, followingUpsMode, commentsMode, articlesMode } = routes;

  const AI_CATEGORIES_ENABLED = flags.aiCategoriesEnabled;
  const EXTENSION_LOCAL_API_RUNTIME = flags.extensionLocalApiRuntime;
  const AI_ORGANIZER_ENABLED = flags.aiOrganizerEnabled;
  const TAG_SYNC_ENABLED = flags.tagSyncEnabled;
  const BILIBILI_LISTENER_SETTINGS_ENABLED =
    flags.bilibiliListenerSettingsEnabled;

  const aiSettingsDialogOpen = ref(false);
  const settingsSection = ref<SettingsSection>("ai");
  const reopenAiOrganizerAfterSettings = ref(false);
  const aiSettings = ref<AiSettings | null>(null);
  const aiSettingsBusy = ref(false);

  const aiOrganizerDialogOpen = ref(false);
  const aiOrganizerStatus = ref<AiOrganizerStatus | null>(null);
  const aiOrganizerBusy = ref(false);
  const aiOrganizerPreviewItems = ref<AiOrganizerPreviewItem[]>([]);
  const aiOrganizerPreviewPagination = ref<Pagination | null>(null);
  const aiOrganizerPreviewLowOnly = ref(false);
  let aiOrganizerPollTimer: number | null = null;

  const selectedFolderAiCategories = ref<FolderAiCategories | null>(null);
  const folderAiCategoriesCache = ref<Record<number, FolderAiCategories>>({});
  const aiRunningFolderId = ref<number | null>(null);
  const aiCategoryBrowserOpen = ref(false);
  const aiCategoryBrowserCategory = ref<AiCategoryKey | null>(null);
  const aiBrowserFolderVideos = ref<Record<number, Video[]>>({});
  const aiBrowserFolderVideosLoading = ref<Record<number, boolean>>({});
  let folderAiFetchToken = 0;

  const bidirectionalSyncSettings = ref<BidirectionalSyncSettings | null>(null);
  const bidirectionalSyncSaving = ref(false);

  const aiOrganizerStatusBarVisible = computed(() => {
    const phase = aiOrganizerStatus.value?.phase;
    return (
      Boolean(aiOrganizerStatus.value?.id) &&
      !trashMode.value &&
      !followingUpsMode.value &&
      !commentsMode.value &&
      !articlesMode.value &&
      ["planning", "classifying", "waiting", "paused", "ready", "failed"].includes(
        phase ?? "idle",
      )
    );
  });

  const selectedFolderHasAiRecord = computed(
    () => AI_CATEGORIES_ENABLED && selectedFolderAiCategories.value !== null,
  );
  const selectedFolderCanOpenAiBrowser = computed(() => {
    if (!AI_CATEGORIES_ENABLED || trashMode.value || selectedFolderId.value === null) {
      return false;
    }
    return canOpenAiCategoryBrowser(selectedFolderAiCategories.value);
  });
  const aiCategoryBrowserVideos = computed(() => {
    const folderId = activeFolder.value?.id;
    if (!folderId) return [] as Video[];
    return aiBrowserFolderVideos.value[folderId] ?? [];
  });
  const aiCategoryBrowserVideosLoading = computed(() => {
    const folderId = activeFolder.value?.id;
    if (!folderId) return false;
    return Boolean(aiBrowserFolderVideosLoading.value[folderId]);
  });

  async function refreshBidirectionalSyncSettings() {
    if (!BILIBILI_LISTENER_SETTINGS_ENABLED) {
      bidirectionalSyncSettings.value = null;
      return;
    }
    try {
      bidirectionalSyncSettings.value = await fetchBidirectionalSyncSettings();
    } catch (error) {
      notifyError(t("toast.syncSettingsLoadFail"), error);
    }
  }

  async function refreshAiSettings() {
    if (!EXTENSION_LOCAL_API_RUNTIME) {
      aiSettings.value = null;
      return;
    }
    try {
      aiSettings.value = await fetchAiSettings();
    } catch (error) {
      notifyError(t("toast.aiSettingsLoadFail"), error);
    }
  }

  function setFolderAiCategoryCache(
    folderId: number,
    categories: FolderAiCategories | null,
  ) {
    const next = { ...folderAiCategoriesCache.value };
    if (categories) {
      next[folderId] = categories;
    } else {
      delete next[folderId];
    }
    folderAiCategoriesCache.value = next;
  }

  function clearAiBrowserFolderVideosCache(folderId: number) {
    const nextVideos = { ...aiBrowserFolderVideos.value };
    const nextLoading = { ...aiBrowserFolderVideosLoading.value };
    delete nextVideos[folderId];
    delete nextLoading[folderId];
    aiBrowserFolderVideos.value = nextVideos;
    aiBrowserFolderVideosLoading.value = nextLoading;
  }

  async function ensureAiBrowserFolderVideos(folderId: number) {
    if (!EXTENSION_LOCAL_API_RUNTIME) return;
    if (aiBrowserFolderVideos.value[folderId]) return;
    if (aiBrowserFolderVideosLoading.value[folderId]) return;

    aiBrowserFolderVideosLoading.value = {
      ...aiBrowserFolderVideosLoading.value,
      [folderId]: true,
    };

    try {
      const loaded = await loadAllAiBrowserVideos({
        folderId,
        pageSize: 100,
        fetchPage: fetchVideos,
      });

      aiBrowserFolderVideos.value = {
        ...aiBrowserFolderVideos.value,
        [folderId]: loaded,
      };
    } catch (error) {
      notifyError(t("toast.folderAiBrowserVideosLoadFail"), error);
    } finally {
      aiBrowserFolderVideosLoading.value = {
        ...aiBrowserFolderVideosLoading.value,
        [folderId]: false,
      };
    }
  }

  async function openAiCategoryBrowser() {
    const folderId = selectedFolderId.value;
    if (
      !AI_CATEGORIES_ENABLED ||
      !EXTENSION_LOCAL_API_RUNTIME ||
      trashMode.value ||
      folderId === null
    ) {
      return;
    }

    if (!selectedFolderAiCategories.value) {
      selectedFolderAiCategories.value =
        folderAiCategoriesCache.value[folderId] ?? null;
    }
    if (!canOpenAiCategoryBrowser(selectedFolderAiCategories.value)) return;

    aiCategoryBrowserCategory.value = null;
    aiCategoryBrowserOpen.value = true;
    void ensureAiBrowserFolderVideos(folderId);
  }

  function closeAiCategoryBrowser() {
    aiCategoryBrowserOpen.value = false;
    aiCategoryBrowserCategory.value = null;
  }

  function openAiCategory(category: AiCategoryKey) {
    aiCategoryBrowserCategory.value = category;
  }

  async function refreshSelectedFolderAiCategories(folderId: number | null) {
    const requestToken = ++folderAiFetchToken;
    if (
      !AI_CATEGORIES_ENABLED ||
      !EXTENSION_LOCAL_API_RUNTIME ||
      trashMode.value ||
      folderId === null
    ) {
      selectedFolderAiCategories.value = null;
      return;
    }

    try {
      const categories = await fetchFolderAiCategories(folderId);
      if (requestToken !== folderAiFetchToken) return;
      if (selectedFolderId.value !== folderId || trashMode.value) return;
      selectedFolderAiCategories.value = categories;
      setFolderAiCategoryCache(folderId, categories);
    } catch (error) {
      if (requestToken !== folderAiFetchToken) return;
      selectedFolderAiCategories.value = null;
      notifyError(t("toast.folderAiLoadFail"), error);
    }
  }

  async function performFolderAiCategories(folderId: number) {
    if (!AI_CATEGORIES_ENABLED || !EXTENSION_LOCAL_API_RUNTIME) {
      throw new Error("AI categorization is unavailable in this runtime.");
    }
    if (selectedFolderId.value !== folderId || trashMode.value) {
      throw new Error("Please categorize the active folder.");
    }
    if (aiRunningFolderId.value !== null) {
      throw new Error("AI categorization is already running.");
    }

    aiRunningFolderId.value = folderId;
    try {
      const categories = await runFolderAiCategories(folderId);
      if (selectedFolderId.value === folderId && !trashMode.value) {
        selectedFolderAiCategories.value = categories;
        setFolderAiCategoryCache(folderId, categories);
        if (canOpenAiCategoryBrowser(categories)) {
          aiCategoryBrowserCategory.value = null;
          aiCategoryBrowserOpen.value = true;
          void ensureAiBrowserFolderVideos(folderId);
        }
      }
    } catch (error) {
      if (selectedFolderId.value === folderId && !trashMode.value) {
        await refreshSelectedFolderAiCategories(folderId);
      }
      throw error;
    } finally {
      if (aiRunningFolderId.value === folderId) {
        aiRunningFolderId.value = null;
      }
    }
  }

  async function performClearFolderAiCategories(folderId: number) {
    if (!AI_CATEGORIES_ENABLED || !EXTENSION_LOCAL_API_RUNTIME) {
      throw new Error("AI categorization is unavailable in this runtime.");
    }

    await clearFolderAiCategories(folderId);
    setFolderAiCategoryCache(folderId, null);
    clearAiBrowserFolderVideosCache(folderId);
    if (selectedFolderId.value === folderId) {
      selectedFolderAiCategories.value = null;
      closeAiCategoryBrowser();
    }
  }

  function openSettingsDialog(section: SettingsSection = "ai") {
    settingsSection.value = EXTENSION_LOCAL_API_RUNTIME ? section : "language";
    reopenAiOrganizerAfterSettings.value = aiOrganizerDialogOpen.value;
    aiOrganizerDialogOpen.value = false;
    aiSettingsDialogOpen.value = true;
    if (EXTENSION_LOCAL_API_RUNTIME) {
      void refreshExtensionUpdateState();
      void refreshAiSettings();
      void refreshBidirectionalSyncSettings();
      if (TAG_SYNC_ENABLED) void refreshTagEnrichmentState();
    }
  }

  function openAiSettingsDialog() {
    openSettingsDialog("ai");
  }

  function handleAiSettingsDialogOpen(value: boolean) {
    aiSettingsDialogOpen.value = value;
    if (value || !reopenAiOrganizerAfterSettings.value) return;
    reopenAiOrganizerAfterSettings.value = false;
    void openAiOrganizerDialog();
  }

  async function saveAiSettings(payload: {
    provider?: AiSettings["provider"];
    customProviderName?: string;
    baseUrl?: string;
    apiKey?: string;
    model?: string;
    enabled?: boolean;
  }) {
    if (!EXTENSION_LOCAL_API_RUNTIME || aiSettingsBusy.value) return;
    const organizerActive =
      aiOrganizerStatus.value?.phase === "planning" ||
      aiOrganizerStatus.value?.phase === "classifying" ||
      aiOrganizerStatus.value?.phase === "waiting" ||
      aiOrganizerStatus.value?.phase === "paused";
    const providerChanging =
      organizerActive &&
      aiSettings.value &&
      ((payload.provider && payload.provider !== aiSettings.value.provider) ||
        (payload.model && payload.model !== aiSettings.value.model));
    if (providerChanging) {
      const confirmed = await openConfirmDialog({
        title: t("ai.organizer.settingsChangeTitle"),
        description: t("ai.organizer.settingsChangeDesc"),
        confirmText: t("common.confirm"),
        variant: "default",
      });
      if (!confirmed) return;
    }
    aiSettingsBusy.value = true;
    try {
      aiSettings.value = await updateAiSettings(payload);
      notifySuccess(t("toast.aiSettingsSaved"));
    } catch (error) {
      notifyError(t("toast.aiSettingsSaveFail"), error);
    } finally {
      aiSettingsBusy.value = false;
    }
  }

  async function testAiSettingsFromUi(payload: {
    provider?: AiSettings["provider"];
    customProviderName?: string;
    baseUrl?: string;
    apiKey?: string;
    model?: string;
    enabled?: boolean;
  }) {
    if (!EXTENSION_LOCAL_API_RUNTIME || aiSettingsBusy.value) return;
    aiSettingsBusy.value = true;
    try {
      aiSettings.value = await testAiSettings(payload);
      notifySuccess(t("toast.aiSettingsTestDone"));
    } catch (error) {
      notifyError(t("toast.aiSettingsTestFail"), error);
    } finally {
      aiSettingsBusy.value = false;
    }
  }

  async function saveBidirectionalSyncSettings(payload: {
    biliToLocalEnabled: boolean;
    biliDeleteToLocalEnabled: boolean;
  }) {
    if (!BILIBILI_LISTENER_SETTINGS_ENABLED || bidirectionalSyncSaving.value) {
      return;
    }
    bidirectionalSyncSaving.value = true;
    try {
      bidirectionalSyncSettings.value =
        await updateBidirectionalSyncSettings(payload);
      notifySuccess(t("toast.syncSettingsSaved"));
    } catch (error) {
      notifyError(t("toast.syncSettingsSaveFail"), error);
    } finally {
      bidirectionalSyncSaving.value = false;
    }
  }

  function stopAiOrganizerPolling() {
    if (aiOrganizerPollTimer !== null) {
      window.clearInterval(aiOrganizerPollTimer);
      aiOrganizerPollTimer = null;
    }
  }

  function ensureAiOrganizerPolling() {
    const phase = aiOrganizerStatus.value?.phase;
    const shouldPoll =
      phase === "planning" || phase === "classifying" || phase === "waiting";
    if (!shouldPoll) {
      stopAiOrganizerPolling();
      return;
    }
    if (aiOrganizerPollTimer !== null) return;
    aiOrganizerPollTimer = window.setInterval(() => {
      void refreshAiOrganizerState(true);
    }, 2_500);
  }

  async function loadAiOrganizerPreview(page = 1) {
    if (!AI_ORGANIZER_ENABLED || !aiOrganizerStatus.value?.id) {
      aiOrganizerPreviewItems.value = [];
      aiOrganizerPreviewPagination.value = null;
      return;
    }
    const result = await fetchAiOrganizerPreview({
      page,
      pageSize: 30,
      lowConfidence: aiOrganizerPreviewLowOnly.value,
    });
    aiOrganizerPreviewItems.value = result.items;
    aiOrganizerPreviewPagination.value = result.pagination;
  }

  async function refreshAiOrganizerState(silent = false) {
    if (!AI_ORGANIZER_ENABLED) return;
    try {
      const previousPhase = aiOrganizerStatus.value?.phase;
      aiOrganizerStatus.value = await fetchAiOrganizerStatus();
      ensureAiOrganizerPolling();
      const phase = aiOrganizerStatus.value.phase;
      if (
        aiOrganizerDialogOpen.value &&
        (phase === "ready" || phase === "completed") &&
        (previousPhase !== phase || aiOrganizerPreviewItems.value.length === 0)
      ) {
        await loadAiOrganizerPreview(1);
      }
    } catch (error) {
      if (!silent) notifyError(t("toast.aiOrganizerLoadFail"), error);
    }
  }

  async function openAiOrganizerDialog() {
    if (!AI_ORGANIZER_ENABLED) return;
    aiOrganizerDialogOpen.value = true;
    await Promise.all([refreshAiSettings(), refreshAiOrganizerState()]);
    if ((aiOrganizerStatus.value?.processed ?? 0) > 0) {
      await loadAiOrganizerPreview(1).catch((error) =>
        notifyError(t("toast.aiOrganizerPreviewFail"), error),
      );
    }
  }

  async function startAiOrganizerFromUi(config: Partial<AiOrganizerConfig>) {
    if (aiOrganizerBusy.value) return;
    let replaceExisting = false;
    if (aiOrganizerStatus.value?.id && aiOrganizerStatus.value.phase !== "idle") {
      const confirmed = await openConfirmDialog({
        title: t("ai.organizer.replaceTitle"),
        description: t("ai.organizer.replaceDesc"),
        confirmText: t("ai.organizer.start"),
        variant: "default",
      });
      if (!confirmed) return;
      replaceExisting = true;
    }
    aiOrganizerBusy.value = true;
    try {
      aiOrganizerPreviewItems.value = [];
      aiOrganizerPreviewPagination.value = null;
      aiOrganizerStatus.value = await startAiOrganizer({
        ...config,
        locale: locale.value,
        replaceExisting,
      });
      ensureAiOrganizerPolling();
      notifySuccess(t("toast.aiOrganizerStarted"));
    } catch (error) {
      notifyError(t("toast.aiOrganizerStartFail"), error);
    } finally {
      aiOrganizerBusy.value = false;
    }
  }

  async function runAiOrganizerMutation(
    errorKey: string,
    action: () => Promise<AiOrganizerStatus>,
    onDone?: () => Promise<void> | void,
  ) {
    if (aiOrganizerBusy.value) return;
    aiOrganizerBusy.value = true;
    try {
      aiOrganizerStatus.value = await action();
      await onDone?.();
    } catch (error) {
      notifyError(t(errorKey), error);
    } finally {
      aiOrganizerBusy.value = false;
    }
  }

  async function pauseAiOrganizerFromUi() {
    await runAiOrganizerMutation("toast.aiOrganizerPauseFail", pauseAiOrganizer, () => {
      ensureAiOrganizerPolling();
    });
  }

  async function resumeAiOrganizerFromUi() {
    await runAiOrganizerMutation("toast.aiOrganizerResumeFail", resumeAiOrganizer, () => {
      ensureAiOrganizerPolling();
    });
  }

  async function cancelAiOrganizerFromUi() {
    if (aiOrganizerBusy.value) return;
    const confirmed = await openConfirmDialog({
      title: t("ai.organizer.cancelTitle"),
      description: t("ai.organizer.cancelDesc"),
      confirmText: t("ai.organizer.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;
    await runAiOrganizerMutation("toast.aiOrganizerCancelFail", cancelAiOrganizer, () => {
      ensureAiOrganizerPolling();
    });
  }

  async function applyAiOrganizerFromUi() {
    if (aiOrganizerBusy.value || !aiOrganizerStatus.value?.canApply) return;
    const confirmed = await openConfirmDialog({
      title: t("ai.organizer.applyTitle"),
      description: t("ai.organizer.applyDesc", {
        folders: aiOrganizerStatus.value.taxonomy.length,
        videos: aiOrganizerStatus.value.total,
      }),
      confirmText: t("ai.organizer.apply"),
      variant: "default",
    });
    if (!confirmed) return;
    await runAiOrganizerMutation("toast.aiOrganizerApplyFail", applyAiOrganizer, async () => {
      await refreshFoldersAndVideos();
      notifySuccess(t("toast.aiOrganizerApplied"));
    });
  }

  async function undoAiOrganizerFromUi() {
    if (aiOrganizerBusy.value || !aiOrganizerStatus.value?.canUndo) return;
    const confirmed = await openConfirmDialog({
      title: t("ai.organizer.undoTitle"),
      description: t("ai.organizer.undoDesc"),
      confirmText: t("ai.organizer.undo"),
      variant: "default",
    });
    if (!confirmed) return;
    await runAiOrganizerMutation("toast.aiOrganizerUndoFail", undoAiOrganizer, async () => {
      await refreshFoldersAndVideos();
      notifySuccess(t("toast.aiOrganizerUndone"));
    });
  }

  async function downloadAiOrganizerBackupFromUi() {
    if (aiOrganizerBusy.value) return;
    aiOrganizerBusy.value = true;
    try {
      const payload = await downloadAiOrganizerBackup();
      downloadTextFile(payload.filename, payload.content, payload.mimeType);
    } catch (error) {
      notifyError(t("toast.aiOrganizerBackupFail"), error);
    } finally {
      aiOrganizerBusy.value = false;
    }
  }

  async function setAiOrganizerPreviewLowOnly(value: boolean) {
    aiOrganizerPreviewLowOnly.value = value;
    try {
      await loadAiOrganizerPreview(1);
    } catch (error) {
      notifyError(t("toast.aiOrganizerPreviewFail"), error);
    }
  }

  async function updateAiOrganizerAssignmentFromUi(
    videoId: number,
    folderKey: string,
  ) {
    await runAiOrganizerMutation(
      "toast.aiOrganizerEditFail",
      () => updateAiOrganizerAssignment({ videoId, folderKey }),
      () => loadAiOrganizerPreview(aiOrganizerPreviewPagination.value?.page ?? 1),
    );
  }

  watch(
    [selectedFolderId, trashMode],
    ([folderId, isTrash], [previousFolderId, wasTrash] = [null, false]) => {
      if (!AI_CATEGORIES_ENABLED || isTrash || folderId === null) {
        folderAiFetchToken += 1;
        selectedFolderAiCategories.value = null;
        closeAiCategoryBrowser();
        return;
      }
      if (wasTrash || previousFolderId !== folderId) {
        closeAiCategoryBrowser();
      }
      selectedFolderAiCategories.value =
        folderAiCategoriesCache.value[folderId] ?? null;
      void refreshSelectedFolderAiCategories(folderId);
    },
    { immediate: true },
  );

  return {
    aiSettingsDialogOpen,
    settingsSection,
    aiSettings,
    aiSettingsBusy,
    aiOrganizerDialogOpen,
    aiOrganizerStatus,
    aiOrganizerBusy,
    aiOrganizerPreviewItems,
    aiOrganizerPreviewPagination,
    aiOrganizerPreviewLowOnly,
    aiOrganizerStatusBarVisible,
    selectedFolderAiCategories,
    aiRunningFolderId,
    aiCategoryBrowserOpen,
    aiCategoryBrowserCategory,
    selectedFolderHasAiRecord,
    selectedFolderCanOpenAiBrowser,
    aiCategoryBrowserVideos,
    aiCategoryBrowserVideosLoading,
    bidirectionalSyncSettings,
    bidirectionalSyncSaving,
    refreshBidirectionalSyncSettings,
    refreshAiSettings,
    openAiCategoryBrowser,
    closeAiCategoryBrowser,
    openAiCategory,
    performFolderAiCategories,
    performClearFolderAiCategories,
    openSettingsDialog,
    openAiSettingsDialog,
    handleAiSettingsDialogOpen,
    saveAiSettings,
    testAiSettingsFromUi,
    saveBidirectionalSyncSettings,
    stopAiOrganizerPolling,
    loadAiOrganizerPreview,
    refreshAiOrganizerState,
    openAiOrganizerDialog,
    startAiOrganizerFromUi,
    pauseAiOrganizerFromUi,
    resumeAiOrganizerFromUi,
    cancelAiOrganizerFromUi,
    applyAiOrganizerFromUi,
    undoAiOrganizerFromUi,
    downloadAiOrganizerBackupFromUi,
    setAiOrganizerPreviewLowOnly,
    updateAiOrganizerAssignmentFromUi,
  };
}
