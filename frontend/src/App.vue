<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import { Button } from "./components/ui/button";
import { Progress } from "./components/ui/progress";
import ConfirmActionDialog from "./components/dialogs/ConfirmActionDialog.vue";
import ManageTagsDialog from "./components/dialogs/ManageTagsDialog.vue";
import RenameTagDialog from "./components/dialogs/RenameTagDialog.vue";
import SyncImportDialog from "./components/dialogs/SyncImportDialog.vue";
import PushToBilibiliDialog from "./components/dialogs/PushToBilibiliDialog.vue";
import AutoInitSetupDialog from "./components/dialogs/AutoInitSetupDialog.vue";
import AiOrganizerDialog from "./components/dialogs/AiOrganizerDialog.vue";
import AiSettingsDialog from "./components/dialogs/AiSettingsDialog.vue";
import WebDavBackupDialog from "./components/dialogs/WebDavBackupDialog.vue";
import VideoDetailDialog from "./components/dialogs/VideoDetailDialog.vue";
import FollowingUpImportDialog from "./components/dialogs/FollowingUpImportDialog.vue";
import AiCategoryBrowser from "./components/AiCategoryBrowser.vue";
import AiOrganizerStatusBar from "./components/AiOrganizerStatusBar.vue";
import TagEnrichmentStatusBar from "./components/sync/TagEnrichmentStatusBar.vue";
import FavoritesSyncStatusBar from "./components/sync/FavoritesSyncStatusBar.vue";
import ManagerFolderNavigation from "./components/layout/ManagerFolderNavigation.vue";
import ManagerHeader from "./components/layout/ManagerHeader.vue";
import ManagerPanel from "./components/panels/ManagerPanel.vue";
import CommentsPanel from "./components/panels/CommentsPanel.vue";
import FavoriteArticlesPanel from "./components/panels/FavoriteArticlesPanel.vue";
import FollowingUpPanel from "./components/panels/FollowingUpPanel.vue";
import TrashPanel from "./components/panels/TrashPanel.vue";
import {
  PAGE_SIZE_OPTIONS,
  TRASH_CONTENT_PAGE_SIZE_OPTIONS,
  TRASH_FOLDER_PAGE_SIZE_OPTIONS,
  TRASH_VIDEO_PAGE_SIZE_OPTIONS,
  useLibraryStore,
} from "./stores/library";
import { useAppUiStore } from "./stores/app-ui";
import { parseKeyword as parseKeywordFromUtils } from "./lib/search-keyword";
import { MANAGER_I18N } from "./lib/manager-i18n";
import { useAppToast } from "./composables/use-app-toast";
import { useAiManager } from "./composables/use-ai-manager";
import { formatSeconds, useAutoInitSync } from "./composables/use-auto-init-sync";
import { useConfirmDialog } from "./composables/use-confirm-dialog";
import { useFavoritesSync } from "./composables/use-favorites-sync";
import { useLibraryBackupAndUpdate } from "./composables/use-library-backup-and-update";
import { useLoadingProgress } from "./composables/use-loading-progress";
import { useManageTagsDialog } from "./composables/use-manage-tags-dialog";
import { useManagerActions } from "./composables/use-manager-actions";
import { useManagerFilterActions } from "./composables/use-manager-filter-actions";
import { useManagerHeaderState } from "./composables/use-manager-header-state";
import { useManagerPaginationActions } from "./composables/use-manager-pagination-actions";
import { useManagerRouteSync } from "./composables/use-manager-route-sync";
import { useRenameTagDialog } from "./composables/use-rename-tag-dialog";
import { useSecondaryViews } from "./composables/use-secondary-views";
import { useTagEnrichment } from "./composables/use-tag-enrichment";
import { useVideoDetail } from "./composables/use-video-detail";
import {
  isExtensionLocalApiRuntime,
  startFolderPlaybackSession,
  updateVideo,
  type HistoryModelSyncStatus,
} from "./lib/api";
import type { Folder, Tag, VideoFilter } from "./types";

const uiStore = useAppUiStore();
const pushToBiliDialogOpen = ref(false);
const {
  locale,
  isDark,
  videoCardWidth,
  commentCardWidth,
  articleCardWidth,
} = storeToRefs(uiStore);
const router = useRouter();
const route = useRoute();

function t(key: string, vars: Record<string, string | number> = {}) {
  const entry = MANAGER_I18N[key];
  const template = entry ? entry[locale.value] : key;
  return template.replace(/{(w+)}/g, (_, token: string) =>
    String(vars[token] ?? ""),
  );
}

const {
  confirmDialogOpen,
  confirmDialogTitle,
  confirmDialogDescription,
  confirmDialogConfirmText,
  confirmDialogVariant,
  openConfirmDialog,
  resolveConfirmDialog,
  setConfirmDialogOpen,
} = useConfirmDialog(
  () => t("dialog.confirm.title"),
  () => t("common.confirm"),
);
const {
  renameTagDialogOpen,
  renameTagValue,
  renameTagTarget,
  openRenameTagDialog: openRenameCustomTagDialog,
  setRenameDialogOpen,
} = useRenameTagDialog<Tag>();

const libraryStore = useLibraryStore();
const {
  folders,
  tags,
  videos,
  trashFolders,
  trashVideos,
  trashComments,
  trashArticles,
  keyword,
  selectedFolderId,
  selectedVideoIds,
  selectedTrashFolderIds,
  selectedTrashVideoIds,
  selectedTrashCommentIds,
  selectedTrashArticleIds,
  batchTargetFolderId,
  batchPanelOpen,
  fromDate,
  toDate,
  newCustomTagName,
  manageCustomTagSearch,
  manageCustomTagSort,
  manageCustomTagFilteredTotal,
  manageCustomTagPage,
  videoPage,
  videoPageSize,
  trashFolderPage,
  trashFolderPageSize,
  trashVideoPage,
  trashVideoPageSize,
  trashCommentPage,
  trashCommentPageSize,
  trashArticlePage,
  trashArticlePageSize,
  loading,
  total,
  trashVideoTotal,
  trashCommentTotal,
  trashArticleTotal,
  customTags,
  manageCustomTagTotalPages,
  pagedManageCustomTags,
  hasSelection,
  canMoveFromCurrentFolder,
  videoTotalPages,
  trashVideoTotalPages,
  trashFolderTotalPages,
  trashCommentTotalPages,
  trashArticleTotalPages,
  pagedTrashFolders,
} = storeToRefs(libraryStore);

const {
  refreshFolders: refreshFoldersData,
  refreshTags: refreshTagsData,
  refreshVideos: refreshVideosData,
  refreshTrash: refreshTrashData,
  resetForViewSwitch,
} = libraryStore;

const toolsOpen = ref(false);
const trashMode = computed(() => route.name === "trash");
const followingUpsMode = computed(() => route.name === "following-ups");
const commentsMode = computed(() => route.name === "comments");
const articlesMode = computed(() => route.name === "articles");
const syncingImport = ref(false);
const exportingLibrary = ref(false);
const importingLibrary = ref(false);
const syncDialogOpen = ref(false);
const syncHistoryStatus = shallowRef<HistoryModelSyncStatus | null>(null);
const autoInitRunning = ref(false);
const tickNow = ref(Date.now());
let tickTimer: number | null = null;

const AI_CATEGORIES_ENABLED = false;
const EXTENSION_LOCAL_API_RUNTIME = isExtensionLocalApiRuntime();
const AI_ORGANIZER_ENABLED = EXTENSION_LOCAL_API_RUNTIME;
const TAG_SYNC_ENABLED = EXTENSION_LOCAL_API_RUNTIME;
const BILIBILI_LISTENER_SETTINGS_ENABLED = EXTENSION_LOCAL_API_RUNTIME;

const { notifySuccess, notifyError } = useAppToast(t);
const { detailOpen, detailLoading, detailVideo, openVideoDetail } =
  useVideoDetail(t, notifyError);
const detailSaving = ref(false);
const isBusy = computed(() => loading.value || detailLoading.value);
const progressValue = useLoadingProgress(isBusy);
const activeFolder = computed<Folder | null>(() => {
  const folderId = selectedFolderId.value;
  if (folderId === null) return null;
  return folders.value.find((item) => item.id === folderId) ?? null;
});

const {
  routeReady,
  syncingFromRoute,
  syncingToRoute,
  buildManagerQuery,
  applyManagerQuery,
  syncManagerQueryToRoute,
} = useManagerRouteSync({
  route,
  router,
  trashMode,
  keyword,
  selectedFolderId,
  fromDate,
  toDate,
  videoPage,
  videoPageSize,
});

const { prevManageCustomTagPage, nextManageCustomTagPage } =
  useManageTagsDialog({
    toolsOpen,
    manageCustomTagPage,
    manageCustomTagTotalPages,
    manageCustomTagSearch,
  });

async function refreshFolders() {
  try {
    await refreshFoldersData();
    if (
      selectedFolderId.value !== null &&
      !folders.value.some((folder) => folder.id === selectedFolderId.value)
    ) {
      selectedFolderId.value = null;
    }
  } catch (error) {
    console.error(error);
    notifyError(t("toast.loadFoldersFail"), error);
  }
}

async function refreshTags() {
  try {
    await refreshTagsData();
  } catch (error) {
    console.error(error);
    notifyError(t("toast.loadTagsFail"), error);
  }
}

async function refreshVideos(options: { silent?: boolean } = {}) {
  if (trashMode.value) return;
  try {
    const { extracted, globalKeyword } = parseKeywordFromUtils(keyword.value);
    await refreshVideosData({
      extracted,
      globalKeyword,
      silent: options.silent === true,
    });
  } catch (error) {
    console.error(error);
    notifyError(t("toast.loadVideosFail"), error);
  }
}

async function refreshTrash() {
  try {
    await refreshTrashData();
  } catch (error) {
    console.error(error);
    notifyError(t("toast.loadTrashFail"), error);
  }
}

async function refreshFoldersAndVideos(options: { silent?: boolean } = {}) {
  await Promise.all([refreshFolders(), refreshVideos(options)]);
}

async function refreshTagsAndVideos(options: { silent?: boolean } = {}) {
  await Promise.all([refreshTags(), refreshVideos(options)]);
}

async function refreshFoldersVideosAndTags(options: { silent?: boolean } = {}) {
  await Promise.all([refreshFolders(), refreshVideos(options), refreshTags()]);
}

async function refreshTrashAndVideos() {
  await Promise.all([refreshTrash(), refreshVideos()]);
}

async function refreshTrashFoldersAndVideos() {
  await Promise.all([refreshTrash(), refreshFolders(), refreshVideos()]);
}

const {
  tagEnrichmentStatus,
  tagEnrichmentLoading,
  tagSelectedFolderIds,
  tagEnrichmentStatusVisible,
  tagEnrichmentSettings,
  refreshTagEnrichmentState,
  pauseTagEnrichmentFromUi,
  resumeTagEnrichmentFromUi,
  runTagEnrichmentNowFromUi,
  dismissTagEnrichmentFromUi,
  saveTagEnrichmentSettingsFromUi,
  startTagEnrichmentPolling,
  stopTagEnrichmentPolling,
  toggleTagFolder,
  selectAllTagFolders,
  clearTagFolders,
} = useTagEnrichment({
  t,
  notifySuccess,
  notifyError,
  tagSyncEnabled: TAG_SYNC_ENABLED,
  folders,
  syncDialogOpen,
  syncHistoryStatus,
  refreshTagsAndVideos,
});

const {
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
} = useAiManager({
  t,
  locale,
  notifySuccess,
  notifyError,
  openConfirmDialog,
  flags: {
    aiCategoriesEnabled: AI_CATEGORIES_ENABLED,
    extensionLocalApiRuntime: EXTENSION_LOCAL_API_RUNTIME,
    aiOrganizerEnabled: AI_ORGANIZER_ENABLED,
    tagSyncEnabled: TAG_SYNC_ENABLED,
    bilibiliListenerSettingsEnabled: BILIBILI_LISTENER_SETTINGS_ENABLED,
  },
  routes: { trashMode, followingUpsMode, commentsMode, articlesMode },
  selectedFolderId,
  activeFolder,
  refreshFoldersAndVideos,
  refreshExtensionUpdateState: () => refreshExtensionUpdateState(),
  refreshTagEnrichmentState,
});

const {
  handleCreateFolder,
  handleUpdateFolder,
  handleRemoveFolder,
  handleReorderFolders,
  handleCreateCustomTag,
  submitRenameCustomTag,
  handleDeleteCustomTag,
  handleBatchMoveOrCopy,
  handleBatchDelete,
  handleQuickAction,
  handleAnalyzeFolder,
  handleClearFolderAi,
  batchRestoreTrashFolders,
  batchPurgeTrashFolders,
  batchRestoreTrashVideos,
  batchPurgeTrashVideos,
  handleRestoreFolderFromTrash,
  handlePurgeFolderFromTrash,
  handleRestoreVideoFromTrash,
  handlePurgeVideoFromTrash,
  batchRestoreTrashComments,
  batchPurgeTrashComments,
  handleRestoreCommentFromTrash,
  handlePurgeCommentFromTrash,
  batchRestoreTrashArticles,
  batchPurgeTrashArticles,
  handleRestoreArticleFromTrash,
  handlePurgeArticleFromTrash,
} = useManagerActions({
  t,
  notifySuccess,
  notifyError,
  openConfirmDialog,
  selectedFolderId,
  selectedVideoIds,
  selectedTrashFolderIds,
  selectedTrashVideoIds,
  selectedTrashCommentIds,
  selectedTrashArticleIds,
  batchTargetFolderId,
  batchPanelOpen,
  hasSelection,
  newCustomTagName,
  renameTagTarget,
  renameTagValue,
  setRenameDialogOpen,
  refreshFolders,
  refreshTagsAndVideos,
  refreshFoldersAndVideos,
  refreshFoldersVideosAndTags,
  refreshTrash,
  refreshTrashAndVideos,
  refreshTrashFoldersAndVideos,
  openVideoDetail,
  performFolderAiAnalysis: performFolderAiCategories,
  performClearFolderAiAnalysis: performClearFolderAiCategories,
});

const {
  followingUps,
  followingUpKeyword,
  followingUpLoading,
  followingUpImportStatus,
  followingUpImportDialogOpen,
  favoriteComments,
  favoriteCommentKeyword,
  favoriteCommentLoading,
  favoriteCommentPagination,
  favoriteArticles,
  articleFolders,
  favoriteArticleKeyword,
  favoriteArticleLoading,
  favoriteArticlePagination,
  loadFollowingUps,
  refreshFollowingUpImportStatus,
  handleStartFollowingUpImport,
  stopFollowingUpImportPolling,
  openFollowingUpSpace,
  refreshArticleFolders,
  loadFavoriteCommentCount,
  loadFavoriteArticleCount,
  loadFavoriteComments,
  searchFavoriteComments,
  changeFavoriteCommentPage,
  changeFavoriteCommentPageSize,
  removeFavoriteComment,
  loadFavoriteArticles,
  handleCreateArticleFolder,
  handleUpdateArticleFolder,
  handleRemoveArticleFolder,
  handleReorderArticleFolders,
  removeFolderFromManager,
  searchFavoriteArticles,
  changeFavoriteArticlePage,
  changeFavoriteArticlePageSize,
  removeFavoriteArticle,
} = useSecondaryViews({
  t,
  notifySuccess,
  notifyError,
  openConfirmDialog,
  articlesMode,
  selectedFolderId,
  maybeNotifyExportReminder: () => maybeNotifyExportReminder(),
  handleRemoveFolder,
});

const navigationFolders = computed(() =>
  articlesMode.value ? articleFolders.value : folders.value,
);
const navigationActiveFolder = computed(
  () =>
    navigationFolders.value.find((folder) => folder.id === selectedFolderId.value) ??
    null,
);

const {
  currentViewLabel: headerCurrentViewLabel,
  currentScopeLabel: headerCurrentScopeLabel,
  batchPanelClasses: headerBatchPanelClasses,
  batchOutlineButtonClasses: headerBatchOutlineButtonClasses,
  batchSecondaryButtonClasses: headerBatchSecondaryButtonClasses,
  batchSelectTriggerClasses: headerBatchSelectTriggerClasses,
  batchSelectedTextClasses: headerBatchSelectedTextClasses,
} = useManagerHeaderState({
  t,
  locale,
  isDark,
  trashMode,
  followingUpsMode,
  commentsMode,
  articlesMode,
  selectedFolderId,
  folders: navigationFolders,
});

const {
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
} = useFavoritesSync({
  t,
  notifySuccess,
  notifyError,
  tagSyncEnabled: TAG_SYNC_ENABLED,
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
});

const {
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
} = useAutoInitSync({
  t,
  notifySuccess,
  notifyError,
  tagSyncEnabled: TAG_SYNC_ENABLED,
  trashMode,
  folders,
  total,
  tickNow,
  syncingImport,
  syncDialogOpen,
  autoInitRunning,
  refreshTagEnrichmentState,
  runFavoritesSyncLikeHistory,
});

const {
  importFileInput,
  webdavDialogOpen,
  webdavSettings,
  webdavBusy,
  extensionUpdateStatus,
  extensionUpdateLoading,
  maybeNotifyExportReminder,
  startExportReminderChecks,
  stopExportReminderChecks,
  migrateBackupReminderState,
  refreshWebDavSettings,
  openWebDavDialog,
  saveWebDavSettings,
  testWebDavFromUi,
  uploadWebDavFromUi,
  downloadWebDavFromUi,
  restoreWebDavFromUi,
  refreshExtensionUpdateState,
  dismissExtensionUpdateFromUi,
  clearDismissedExtensionUpdateFromUi,
  updateExtensionUpdateAutoCheckFromUi,
  checkExtensionUpdateFromUi,
  handleExport,
  openImportFileDialog,
  handleImportFilePicked,
} = useLibraryBackupAndUpdate({
  t,
  notifySuccess,
  notifyError,
  extensionLocalApiRuntime: EXTENSION_LOCAL_API_RUNTIME,
  syncingImport,
  exportingLibrary,
  importingLibrary,
  total,
  favoriteCommentTotal: computed(() => favoriteCommentPagination.value.total),
  favoriteArticleTotal: computed(() => favoriteArticlePagination.value.total),
  commentsMode,
  articlesMode,
  refreshFoldersVideosAndTags,
  refreshTrash,
  loadFavoriteCommentCount,
  loadFavoriteComments,
  loadFavoriteArticleCount,
  loadFavoriteArticles,
  refreshArticleFolders,
  onManagerVisible: () => {
    if (route.name !== "manager") return;
    void refreshHistoryModelSyncStatus();
    if (TAG_SYNC_ENABLED) void refreshTagEnrichmentState();
    if (favoritesSyncActive.value) scheduleSyncLibraryRefresh();
  },
});

const {
  goToVideoPage,
  prevVideoPage,
  nextVideoPage,
  handleVideoPageSizeChange,
  prevTrashFolderPage,
  nextTrashFolderPage,
  handleTrashFolderPageSizeChange,
  prevTrashVideoPage,
  nextTrashVideoPage,
  handleTrashVideoPageSizeChange,
  goToTrashCommentPage,
  handleTrashCommentPageSizeChange,
  goToTrashArticlePage,
  handleTrashArticlePageSizeChange,
} = useManagerPaginationActions({
  videoPage,
  videoTotalPages,
  videoPageSize,
  selectedVideoIds,
  batchPanelOpen,
  syncManagerQueryToRoute,
  refreshVideos,
  trashFolderPage,
  trashFolderTotalPages,
  selectedTrashFolderIds,
  trashFolderPageSize,
  trashVideoPage,
  trashVideoTotalPages,
  selectedTrashVideoIds,
  trashVideoPageSize,
  trashCommentPage,
  trashCommentTotalPages,
  selectedTrashCommentIds,
  trashCommentPageSize,
  trashArticlePage,
  trashArticleTotalPages,
  selectedTrashArticleIds,
  trashArticlePageSize,
  refreshTrash,
});

const {
  handleSearchSubmit,
  applyDateFilter,
  clearDateFilter,
  handleSelectFolder,
  clearSearch,
  handleAppendFieldToken,
} = useManagerFilterActions({
  trashMode,
  keyword,
  fromDate,
  toDate,
  selectedFolderId,
  selectedVideoIds,
  batchPanelOpen,
  videoPage,
  syncManagerQueryToRoute,
  refreshVideos,
  locale,
});

function setVideoSelection(id: number, checked: boolean) {
  if (checked && !selectedVideoIds.value.includes(id)) {
    libraryStore.setVideoSelection(id, true);
    batchPanelOpen.value = true;
    return;
  }
  libraryStore.setVideoSelection(id, checked);
}

function clearVideoSelection() {
  libraryStore.clearVideoSelection();
}

function selectAllVisible() {
  libraryStore.selectAllVisible();
}

async function handleSelectFolderWithAiBrowser(id: number | null) {
  if (articlesMode.value) {
    closeAiCategoryBrowser();
    selectedFolderId.value = id;
    favoriteArticlePagination.value.page = 1;
    await loadFavoriteArticles();
    return;
  }
  closeAiCategoryBrowser();
  await handleSelectFolder(id);
}

function handleBatchPanelToggle() {
  if (batchPanelOpen.value) {
    batchPanelOpen.value = false;
    clearVideoSelection();
    batchTargetFolderId.value = null;
    return;
  }
  batchPanelOpen.value = true;
}

async function handleStartFolderPlayback(folderId: number) {
  if (!EXTENSION_LOCAL_API_RUNTIME) {
    notifyError(t("toast.playbackStartFail"), "Extension runtime is unavailable");
    return;
  }
  if (trashMode.value || selectedFolderId.value !== folderId) {
    notifyError(
      t("toast.playbackStartFail"),
      "Please start playback from the active folder.",
    );
    return;
  }

  const { extracted, globalKeyword } = parseKeywordFromUtils(keyword.value);
  const filters: VideoFilter = {};
  if (fromDate.value.trim()) {
    const from = new Date(fromDate.value).getTime();
    if (!Number.isNaN(from)) filters.from = from;
  }
  if (toDate.value.trim()) {
    const to = new Date(toDate.value).getTime();
    if (!Number.isNaN(to)) filters.to = to;
  }
  if (extracted.title) filters.title = extracted.title;
  if (extracted.uploader) filters.uploader = extracted.uploader;
  if (extracted.description) filters.description = extracted.description;
  if (extracted.systemTag) filters.systemTag = extracted.systemTag;
  if (extracted.customTag) filters.customTag = extracted.customTag;

  try {
    const result = await startFolderPlaybackSession({
      folderId,
      q: globalKeyword || undefined,
      filters,
      openTab: true,
    });
    if (!result.firstItem?.url) {
      throw new Error("No playable videos in the current folder scope.");
    }
    if (!result.opened) {
      throw new Error("The browser could not open the playback tab.");
    }
    notifySuccess(
      t("toast.playbackStarted"),
      t("toast.playbackStartedDesc", { count: result.playable }),
    );
    if (result.skippedInvalid > 0) {
      notifySuccess(
        t("toast.playbackSkippedInvalid"),
        t("toast.playbackSkippedInvalidDesc", {
          count: result.skippedInvalid,
        }),
      );
    }
    if (result.truncated) {
      notifySuccess(
        t("toast.playbackTruncated"),
        t("toast.playbackTruncatedDesc", { count: result.playable }),
      );
    }
  } catch (error) {
    notifyError(t("toast.playbackStartFail"), error);
  }
}

async function handleSaveVideoDetail(payload: {
  id: number;
  data: {
    title?: string;
    uploader?: string;
    uploaderSpaceUrl?: string | null;
    description?: string;
    publishAt?: number | null;
    bvidUrl?: string;
    customTags?: string[];
    systemTags?: string[];
  };
}) {
  if (detailSaving.value) return;
  detailSaving.value = true;
  try {
    await updateVideo(payload.id, payload.data);
    await Promise.all([refreshVideos(), refreshTrash()]);
    await openVideoDetail(payload.id);
    notifySuccess(t("toast.detailUpdated"));
  } catch (error) {
    notifyError(t("toast.detailUpdateFail"), error);
  } finally {
    detailSaving.value = false;
  }
}

function setTrashFolderSelection(id: number, checked: boolean) {
  libraryStore.setTrashFolderSelection(id, checked);
}
function setTrashVideoSelection(id: number, checked: boolean) {
  libraryStore.setTrashVideoSelection(id, checked);
}
function selectAllTrashFolders() {
  libraryStore.selectAllTrashFolders();
}
function clearTrashFolderSelection() {
  libraryStore.clearTrashFolderSelection();
}
function selectAllTrashVideos() {
  libraryStore.selectAllTrashVideos();
}
function clearTrashVideoSelection() {
  libraryStore.clearTrashVideoSelection();
}
function setTrashCommentSelection(id: number, checked: boolean) {
  libraryStore.setTrashCommentSelection(id, checked);
}
function selectAllTrashComments() {
  libraryStore.selectAllTrashComments();
}
function clearTrashCommentSelection() {
  libraryStore.clearTrashCommentSelection();
}
function setTrashArticleSelection(id: number, checked: boolean) {
  libraryStore.setTrashArticleSelection(id, checked);
}
function selectAllTrashArticles() {
  libraryStore.selectAllTrashArticles();
}
function clearTrashArticleSelection() {
  libraryStore.clearTrashArticleSelection();
}
function isTrashFolderSelected(id: number) {
  return libraryStore.isTrashFolderSelected(id);
}
function isTrashVideoSelected(id: number) {
  return libraryStore.isTrashVideoSelected(id);
}
function isTrashCommentSelected(id: number) {
  return libraryStore.isTrashCommentSelected(id);
}
function isTrashArticleSelected(id: number) {
  return libraryStore.isTrashArticleSelected(id);
}

async function applyViewMode(nextName: unknown) {
  resetForViewSwitch();
  if (nextName === "trash") {
    trashFolderPage.value = 1;
    trashVideoPage.value = 1;
    trashCommentPage.value = 1;
    trashArticlePage.value = 1;
    await refreshTrash();
  } else if (nextName === "manager") {
    applyManagerQuery(route.query);
    await refreshFoldersAndVideos();
  }
}

async function toggleSecondaryRoute(
  secondaryName: "trash" | "following-ups" | "comments" | "articles",
  next: boolean,
) {
  const targetName = next ? secondaryName : "manager";
  if (route.name === targetName) return;
  if (next) {
    await router.push({ name: targetName });
    return;
  }
  await router.push({ name: targetName, query: buildManagerQuery() });
}

const toggleTrashMode = (next: boolean) => toggleSecondaryRoute("trash", next);
const toggleFollowingUpsMode = (next: boolean) =>
  toggleSecondaryRoute("following-ups", next);
const toggleCommentsMode = (next: boolean) =>
  toggleSecondaryRoute("comments", next);
const toggleArticlesMode = (next: boolean) =>
  toggleSecondaryRoute("articles", next);

watch(
  () => route.name,
  async (nextName, previousName) => {
    if (!routeReady.value) return;
    if (nextName === previousName) return;
    try {
      await applyViewMode(nextName);
      if (nextName === "manager") {
        startTagEnrichmentPolling();
        maybePromptAutoInitSetupDialog();
      } else if (nextName === "following-ups") {
        stopTagEnrichmentPolling();
        await loadFollowingUps();
        await refreshFollowingUpImportStatus();
      } else if (nextName === "comments") {
        stopTagEnrichmentPolling();
        await loadFavoriteComments();
      } else if (nextName === "articles") {
        stopTagEnrichmentPolling();
        await Promise.all([refreshArticleFolders(), loadFavoriteArticles()]);
      } else {
        stopTagEnrichmentPolling();
      }
    } catch (error) {
      console.error("[route] view switch failed:", error);
      notifyError(t("toast.appLoadFail"), error);
    }
  },
);

watch(
  () => route.query,
  async (nextQuery) => {
    if (!routeReady.value) return;
    if (route.name !== "manager") return;
    if (syncingToRoute.value) return;

    syncingFromRoute.value = true;
    try {
      applyManagerQuery(nextQuery);
      selectedVideoIds.value = [];
      batchPanelOpen.value = false;
      await refreshVideos();
    } finally {
      syncingFromRoute.value = false;
    }
  },
  { deep: true },
);

watch(
  [
    () => total.value,
    () => favoriteCommentPagination.value.total,
    () => favoriteArticlePagination.value.total,
  ],
  () => {
    maybeNotifyExportReminder();
  },
);

onMounted(async () => {
  initAutoInitSync();
  initFavoritesSync();
  tickNow.value = Date.now();
  if (tickTimer !== null) window.clearInterval(tickTimer);
  tickTimer = window.setInterval(() => {
    tickNow.value = Date.now();
  }, 1000);
  startExportReminderChecks();
  migrateBackupReminderState();
  await uiStore.initFromStorage();
  // Update checks are intentionally out of the library bootstrap path: a
  // temporary network failure must never prevent the manager from loading.
  void refreshExtensionUpdateState({ announce: true });
  if (route.name === "manager") {
    applyManagerQuery(route.query);
  }
  loading.value = true;
  try {
    await libraryStore.ensureBootstrapped();
    if (route.name === "manager") {
      await refreshHistoryModelSyncStatus();
    }
    if (BILIBILI_LISTENER_SETTINGS_ENABLED) {
      await refreshBidirectionalSyncSettings();
    }
    if (AI_ORGANIZER_ENABLED) {
      await refreshAiOrganizerState(true);
    }
    if (
      selectedFolderId.value !== null &&
      !folders.value.some((folder) => folder.id === selectedFolderId.value)
    ) {
      selectedFolderId.value = null;
    }
    if (route.name === "trash") {
      await refreshTrash();
    } else if (route.name === "following-ups") {
      await loadFollowingUps();
      await refreshFollowingUpImportStatus();
    } else if (route.name === "comments") {
      await loadFavoriteComments();
    } else if (route.name === "articles") {
      await Promise.all([refreshArticleFolders(), loadFavoriteArticles()]);
    } else {
      await refreshVideos();
      if (TAG_SYNC_ENABLED) {
        await refreshTagEnrichmentState();
        startTagEnrichmentPolling();
      }
    }
    if (route.name !== "comments" && route.name !== "articles") {
      await loadFavoriteCommentCount();
      await loadFavoriteArticleCount();
    } else if (route.name === "comments") {
      await loadFavoriteArticleCount();
    } else {
      await loadFavoriteCommentCount();
    }
    maybeNotifyExportReminder();
    routeReady.value = true;
    if (route.name === "manager") {
      maybePromptAutoInitSetupDialog();
    }
  } catch (error) {
    console.error("[manager] mount failed:", error);
    notifyError(t("toast.appLoadFail"), error);
  } finally {
    loading.value = false;
  }
});

onBeforeUnmount(() => {
  stopExportReminderChecks();
  if (tickTimer !== null) {
    window.clearInterval(tickTimer);
    tickTimer = null;
  }
  stopFollowingUpImportPolling();
  stopTagEnrichmentPolling();
  stopAiOrganizerPolling();
  cleanupFavoritesSync();
  cleanupAutoInitSync();
});
</script>

<template>
  <main
    class="mx-auto grid min-h-screen w-full max-w-[1840px] grid-cols-1 gap-5 px-4 py-5 lg:h-[100dvh] lg:min-h-0 lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden lg:px-6 lg:py-7"
    :class="followingUpsMode || commentsMode ? '' : 'lg:grid-cols-[320px_1fr]'"
  >
    <ManagerFolderNavigation
      v-if="!followingUpsMode && !commentsMode"
      :t="t"
      :folders="navigationFolders"
      :active-folder="navigationActiveFolder"
      :active-folder-id="selectedFolderId"
      :result-count="articlesMode ? favoriteArticlePagination.total : total"
      :collection-label="articlesMode ? t('articles.allFolders') : ''"
      :folder-heading="articlesMode ? t('articles.folders') : ''"
      :folder-item-count-label="articlesMode ? t('articles.folderCountTemplate') : ''"
      :show-playback-actions="EXTENSION_LOCAL_API_RUNTIME && !trashMode && !articlesMode"
      :has-selected-folder-ai-record="selectedFolderHasAiRecord"
      :can-open-selected-folder-ai-browser="selectedFolderCanOpenAiBrowser"
      :ai-running-folder-id="aiRunningFolderId"
      :show-ai-actions="AI_CATEGORIES_ENABLED && EXTENSION_LOCAL_API_RUNTIME && !trashMode && !articlesMode"
      :locale="locale"
      @select="handleSelectFolderWithAiBrowser"
      @create="articlesMode ? handleCreateArticleFolder($event) : handleCreateFolder($event)"
      @update="articlesMode ? handleUpdateArticleFolder($event) : handleUpdateFolder($event)"
      @remove="articlesMode ? handleRemoveArticleFolder($event) : removeFolderFromManager($event)"
      @reorder="articlesMode ? handleReorderArticleFolders($event) : handleReorderFolders($event)"
      @start-playback="handleStartFolderPlayback"
      @analyze="handleAnalyzeFolder"
      @clear-ai="handleClearFolderAi"
      @open-ai-browser="openAiCategoryBrowser"
    />

    <section class="min-w-0 space-y-4 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-2">
      <ManagerHeader
        :t="t"
        :trash-mode="trashMode"
        :following-ups-mode="followingUpsMode"
        :comments-mode="commentsMode"
        :articles-mode="articlesMode"
        :show-ai-organizer="AI_ORGANIZER_ENABLED"
        :current-view-label="headerCurrentViewLabel"
        :current-scope-label="headerCurrentScopeLabel"
        :progress-value="progressValue"
        :syncing="favoritesSyncActive"
        :exporting="exportingLibrary"
        :importing="importingLibrary"
        :has-update-badge="Boolean(extensionUpdateStatus?.hasActionableUpdate)"
        @open-settings="openSettingsDialog()"
        @open-tags="toolsOpen = true"
        @open-ai-organizer="openAiOrganizerDialog"
        @open-webdav-settings="openWebDavDialog"
        @sync-import="openSyncImportDialog"
        @push-to-bili="pushToBiliDialogOpen = true"
        @import-file="openImportFileDialog"
        @export-json="handleExport('json')"
        @export-csv="handleExport('csv')"
        @toggle-trash="toggleTrashMode(!trashMode)"
        @open-following-ups="toggleFollowingUpsMode(!followingUpsMode)"
        @open-comments="toggleCommentsMode(!commentsMode)"
        @open-articles="toggleArticlesMode(!articlesMode)"
      />

      <section
        v-if="showAutoInitProgressPanel && !trashMode && !followingUpsMode && !commentsMode && !articlesMode"
        class="panel-surface space-y-3 rounded-lg border p-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-sm font-semibold">
              {{ t("autoInit.progressTitle") }}
            </p>
            <p class="text-xs text-muted-foreground">
              {{ autoInitStatusText }}
              <span
                v-if="
                  autoInitState.status === 'cooldown' &&
                  autoInitCooldownRemainMs > 0
                "
              >
                ·
                {{
                  t("autoInit.cooldownRemain", {
                    time: formatSeconds(autoInitCooldownRemainMs),
                  })
                }}
              </span>
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              :disabled="autoInitRunning || syncingImport"
              @click="reopenAutoInitSetupFromUi"
            >
              {{ t("autoInit.openPicker") }}
            </Button>
            <Button
              size="sm"
              :disabled="
                autoInitRunning ||
                syncingImport ||
                (autoInitState.status === 'cooldown' &&
                  autoInitCooldownRemainMs > 0)
              "
              @click="resumeAutoInitFromUi"
            >
              {{ t("autoInit.resume") }}
            </Button>
          </div>
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs">
            <span class="text-muted-foreground">{{
              t("autoInit.phase1Title")
            }}</span>
            <span>
              {{
                t("autoInit.phase1Summary", {
                  imported: autoInitState.phase1Imported,
                  scanned: autoInitState.phase1Scanned,
                  target: autoInitState.targetVideosEstimate,
                })
              }}
            </span>
          </div>
          <Progress :model-value="autoInitPhase1Progress" />
        </div>

        <p
          v-if="autoInitState.lastError"
          class="text-xs text-amber-600 dark:text-amber-400 whitespace-pre-wrap"
        >
          {{ autoInitState.lastError }}
        </p>
      </section>

      <FavoritesSyncStatusBar
        v-if="favoritesSyncStatusVisible && syncHistoryStatus"
        :status="syncHistoryStatus"
        :stopping="syncStopping"
        :t="t"
        @open="openSyncImportDialog"
        @stop="stopHistoryModelSyncFromUi"
        @dismiss="dismissHistoryModelSyncFromUi"
      />

      <TagEnrichmentStatusBar
        v-if="
          TAG_SYNC_ENABLED &&
          tagEnrichmentStatus &&
          tagEnrichmentStatusVisible &&
          !trashMode &&
          !followingUpsMode &&
          !commentsMode &&
          !articlesMode
        "
        :status="tagEnrichmentStatus"
        :loading="tagEnrichmentLoading"
        :start-disabled="false"
        :now-ms="tickNow"
        :t="t"
        @refresh="refreshTagEnrichmentState"
        @start="resumeTagEnrichmentFromUi"
        @stop="pauseTagEnrichmentFromUi"
        @run="runTagEnrichmentNowFromUi"
        @dismiss="dismissTagEnrichmentFromUi"
        @interrupt="dismissTagEnrichmentFromUi"
      />

      <AiOrganizerStatusBar
        v-if="aiOrganizerStatusBarVisible && aiOrganizerStatus"
        :status="aiOrganizerStatus"
        :busy="aiOrganizerBusy"
        :now-ms="tickNow"
        :t="t"
        @open="openAiOrganizerDialog"
        @pause="pauseAiOrganizerFromUi"
        @resume="resumeAiOrganizerFromUi"
        @stop="cancelAiOrganizerFromUi"
      />

      <AiCategoryBrowser
        v-if="AI_CATEGORIES_ENABLED && !trashMode && !commentsMode && !articlesMode && aiCategoryBrowserOpen"
        :t="t"
        :locale="locale"
        :folder="activeFolder"
        :result="selectedFolderAiCategories"
        :videos="aiCategoryBrowserVideos"
        :videos-loading="aiCategoryBrowserVideosLoading"
        :initial-category="aiCategoryBrowserCategory"
        @back="closeAiCategoryBrowser"
        @open-category="openAiCategory"
      />

      <FollowingUpPanel
        v-else-if="followingUpsMode"
        :t="t"
        :records="followingUps"
        :keyword="followingUpKeyword"
        :loading="followingUpLoading"
        :status="followingUpImportStatus"
        @update:keyword="followingUpKeyword = $event"
        @import="followingUpImportDialogOpen = true"
        @refresh="loadFollowingUps"
        @open-space="openFollowingUpSpace"
      />

      <CommentsPanel
        v-else-if="commentsMode"
        :t="t"
        :locale="locale"
        :comments="favoriteComments"
        :keyword="favoriteCommentKeyword"
        :loading="favoriteCommentLoading"
        :pagination="favoriteCommentPagination"
        :card-width="commentCardWidth"
        @update:keyword="favoriteCommentKeyword = $event"
        @search="searchFavoriteComments"
        @refresh="loadFavoriteComments"
        @delete="removeFavoriteComment"
        @change-page="changeFavoriteCommentPage"
        @change-page-size="changeFavoriteCommentPageSize"
      />

      <FavoriteArticlesPanel
        v-else-if="articlesMode"
        :t="t"
        :locale="locale"
        :articles="favoriteArticles"
        :active-folder-id="selectedFolderId"
        :keyword="favoriteArticleKeyword"
        :loading="favoriteArticleLoading"
        :pagination="favoriteArticlePagination"
        :card-width="articleCardWidth"
        @update:keyword="favoriteArticleKeyword = $event"
        @search="searchFavoriteArticles"
        @refresh="loadFavoriteArticles"
        @delete="removeFavoriteArticle"
        @change-page="changeFavoriteArticlePage"
        @change-page-size="changeFavoriteArticlePageSize"
      />

      <ManagerPanel
        v-else-if="!trashMode"
        :t="t"
        :locale="locale"
        :keyword="keyword"
        :active-folder="activeFolder"
        :tags="tags"
        :from-date="fromDate"
        :to-date="toDate"
        :videos="videos"
        :loading="loading"
        :selected-video-ids="selectedVideoIds"
        :batch-panel-open="batchPanelOpen"
        :folders="folders"
        :batch-target-folder-id="batchTargetFolderId"
        :can-move-from-current-folder="canMoveFromCurrentFolder"
        :batch-panel-classes="headerBatchPanelClasses"
        :batch-outline-button-classes="headerBatchOutlineButtonClasses"
        :batch-secondary-button-classes="headerBatchSecondaryButtonClasses"
        :batch-select-trigger-classes="headerBatchSelectTriggerClasses"
        :batch-selected-text-classes="headerBatchSelectedTextClasses"
        :video-page="videoPage"
        :video-total-pages="videoTotalPages"
        :total="total"
        :video-page-size="videoPageSize"
        :page-size-options="PAGE_SIZE_OPTIONS"
        :video-card-width="videoCardWidth"
        @update:keyword="keyword = $event"
        @update:from-date="fromDate = $event"
        @update:to-date="toDate = $event"
        @update:batch-target-folder-id="batchTargetFolderId = $event"
        @append-field-token="handleAppendFieldToken"
        @search="handleSearchSubmit"
        @clear-search="clearSearch"
        @apply-date-filter="applyDateFilter"
        @clear-date-filter="clearDateFilter"
        @toggle-batch-panel="handleBatchPanelToggle"
        @set-selection="setVideoSelection($event.id, $event.checked)"
        @select-all-visible="selectAllVisible"
        @clear-video-selection="clearVideoSelection"
        @quick-action="handleQuickAction"
        @detail="openVideoDetail"
        @prev-video-page="prevVideoPage"
        @next-video-page="nextVideoPage"
        @jump-video-page="goToVideoPage($event)"
        @video-page-size-change="handleVideoPageSizeChange($event)"
        @batch-copy="handleBatchMoveOrCopy('copy')"
        @batch-move="handleBatchMoveOrCopy('move')"
        @batch-delete="handleBatchDelete('global')"
      />

      <TrashPanel
        v-else
        :t="t"
        :loading="loading"
        :trash-folders="trashFolders"
        :paged-trash-folders="pagedTrashFolders"
        :trash-videos="trashVideos"
        :trash-comments="trashComments"
        :trash-articles="trashArticles"
        :trash-video-total="trashVideoTotal"
        :trash-comment-total="trashCommentTotal"
        :trash-article-total="trashArticleTotal"
        :selected-trash-folder-ids="selectedTrashFolderIds"
        :selected-trash-video-ids="selectedTrashVideoIds"
        :selected-trash-comment-ids="selectedTrashCommentIds"
        :selected-trash-article-ids="selectedTrashArticleIds"
        :trash-folder-page="trashFolderPage"
        :trash-folder-total-pages="trashFolderTotalPages"
        :trash-folder-page-size="trashFolderPageSize"
        :trash-folder-page-size-options="TRASH_FOLDER_PAGE_SIZE_OPTIONS"
        :trash-video-page="trashVideoPage"
        :trash-video-total-pages="trashVideoTotalPages"
        :trash-video-page-size="trashVideoPageSize"
        :trash-video-page-size-options="TRASH_VIDEO_PAGE_SIZE_OPTIONS"
        :trash-comment-page="trashCommentPage"
        :trash-comment-total-pages="trashCommentTotalPages"
        :trash-comment-page-size="trashCommentPageSize"
        :trash-comment-page-size-options="TRASH_CONTENT_PAGE_SIZE_OPTIONS"
        :trash-article-page="trashArticlePage"
        :trash-article-total-pages="trashArticleTotalPages"
        :trash-article-page-size="trashArticlePageSize"
        :trash-article-page-size-options="TRASH_CONTENT_PAGE_SIZE_OPTIONS"
        :is-trash-folder-selected="isTrashFolderSelected"
        :is-trash-video-selected="isTrashVideoSelected"
        :is-trash-comment-selected="isTrashCommentSelected"
        :is-trash-article-selected="isTrashArticleSelected"
        @select-all-trash-folders="selectAllTrashFolders"
        @clear-trash-folder-selection="clearTrashFolderSelection"
        @batch-restore-trash-folders="batchRestoreTrashFolders"
        @batch-purge-trash-folders="batchPurgeTrashFolders"
        @set-trash-folder-selection="
          setTrashFolderSelection($event.id, $event.checked)
        "
        @prev-trash-folder-page="prevTrashFolderPage"
        @next-trash-folder-page="nextTrashFolderPage"
        @trash-folder-page-size-change="handleTrashFolderPageSizeChange($event)"
        @restore-folder-from-trash="handleRestoreFolderFromTrash"
        @purge-folder-from-trash="handlePurgeFolderFromTrash"
        @select-all-trash-videos="selectAllTrashVideos"
        @clear-trash-video-selection="clearTrashVideoSelection"
        @batch-restore-trash-videos="batchRestoreTrashVideos"
        @batch-purge-trash-videos="batchPurgeTrashVideos"
        @set-trash-video-selection="
          setTrashVideoSelection($event.id, $event.checked)
        "
        @prev-trash-video-page="prevTrashVideoPage"
        @next-trash-video-page="nextTrashVideoPage"
        @trash-video-page-size-change="handleTrashVideoPageSizeChange($event)"
        @restore-video-from-trash="handleRestoreVideoFromTrash"
        @purge-video-from-trash="handlePurgeVideoFromTrash"
        @select-all-trash-comments="selectAllTrashComments"
        @clear-trash-comment-selection="clearTrashCommentSelection"
        @batch-restore-trash-comments="batchRestoreTrashComments"
        @batch-purge-trash-comments="batchPurgeTrashComments"
        @set-trash-comment-selection="setTrashCommentSelection($event.id, $event.checked)"
        @prev-trash-comment-page="goToTrashCommentPage(trashCommentPage - 1)"
        @next-trash-comment-page="goToTrashCommentPage(trashCommentPage + 1)"
        @trash-comment-page-size-change="handleTrashCommentPageSizeChange($event)"
        @restore-comment-from-trash="handleRestoreCommentFromTrash"
        @purge-comment-from-trash="handlePurgeCommentFromTrash"
        @select-all-trash-articles="selectAllTrashArticles"
        @clear-trash-article-selection="clearTrashArticleSelection"
        @batch-restore-trash-articles="batchRestoreTrashArticles"
        @batch-purge-trash-articles="batchPurgeTrashArticles"
        @set-trash-article-selection="setTrashArticleSelection($event.id, $event.checked)"
        @prev-trash-article-page="goToTrashArticlePage(trashArticlePage - 1)"
        @next-trash-article-page="goToTrashArticlePage(trashArticlePage + 1)"
        @trash-article-page-size-change="handleTrashArticlePageSizeChange($event)"
        @restore-article-from-trash="handleRestoreArticleFromTrash"
        @purge-article-from-trash="handlePurgeArticleFromTrash"
      />
    </section>

    <ManageTagsDialog
      :open="toolsOpen"
      :t="t"
      :custom-tags="customTags"
      :paged-custom-tags="pagedManageCustomTags"
      :page="manageCustomTagPage"
      :total-pages="manageCustomTagTotalPages"
      :new-tag-name="newCustomTagName"
      :search="manageCustomTagSearch"
      :sort="manageCustomTagSort"
      :filtered-total="manageCustomTagFilteredTotal"
      @update:open="toolsOpen = $event"
      @update:new-tag-name="newCustomTagName = $event"
      @update:search="manageCustomTagSearch = $event"
      @update:sort="manageCustomTagSort = $event"
      @create-tag="handleCreateCustomTag()"
      @rename-tag="openRenameCustomTagDialog"
      @delete-tag="handleDeleteCustomTag"
      @prev-page="prevManageCustomTagPage"
      @next-page="nextManageCustomTagPage"
    />

    <AutoInitSetupDialog
      :open="autoInitDialogOpen"
      :t="t"
      :loading="autoInitSubmitting || autoInitRunning"
      :fetching-folders="autoInitFetchingFolders"
      :folders="autoInitFolders"
      :selected-folder-ids="autoInitSelectedFolderIds"
      @update:open="autoInitDialogOpen = $event"
      @reload="loadAutoInitFolderOptions(true)"
      @select-all="selectAllAutoInitFolders"
      @clear-selection="clearAutoInitFolders"
      @toggle-folder="
        (remoteId, checked) => toggleAutoInitFolder(remoteId, checked)
      "
      @start="confirmAutoInitSetup"
    />

    <AiSettingsDialog
      :open="aiSettingsDialogOpen"
      :t="t"
      :loading="aiSettingsBusy"
      :settings="aiSettings"
      :section="settingsSection"
      :listener-loading="bidirectionalSyncSaving"
      :listener-settings="bidirectionalSyncSettings"
      :tag-enrichment-loading="tagEnrichmentLoading"
      :tag-enrichment-settings="tagEnrichmentSettings"
      :show-ai="AI_ORGANIZER_ENABLED || AI_CATEGORIES_ENABLED"
      :show-listener="BILIBILI_LISTENER_SETTINGS_ENABLED"
      :show-tag-enrichment="TAG_SYNC_ENABLED"
      :locale="locale"
      :is-dark="isDark"
      :video-card-width="videoCardWidth"
      :comment-card-width="commentCardWidth"
      :article-card-width="articleCardWidth"
      :update-status="extensionUpdateStatus"
      :update-loading="extensionUpdateLoading"
      @update:open="handleAiSettingsDialogOpen"
      @update:section="settingsSection = $event"
      @reload="refreshAiSettings"
      @save="saveAiSettings"
      @test="testAiSettingsFromUi"
      @reload-listener="refreshBidirectionalSyncSettings"
      @save-listener="saveBidirectionalSyncSettings"
      @save-tag-enrichment="saveTagEnrichmentSettingsFromUi"
      @set-locale="uiStore.setLocale($event)"
      @set-theme="uiStore.setTheme($event)"
      @set-video-card-width="uiStore.setVideoCardWidth($event)"
      @set-comment-card-width="uiStore.setCommentCardWidth($event)"
      @set-article-card-width="uiStore.setArticleCardWidth($event)"
      @check-update="checkExtensionUpdateFromUi"
      @dismiss-update="dismissExtensionUpdateFromUi"
      @clear-dismiss-update="clearDismissedExtensionUpdateFromUi"
      @set-auto-check-update="updateExtensionUpdateAutoCheckFromUi"
    />

    <AiOrganizerDialog
      v-if="AI_ORGANIZER_ENABLED"
      :open="aiOrganizerDialogOpen"
      :t="t"
      :status="aiOrganizerStatus"
      :settings="aiSettings"
      :current-folder="activeFolder"
      :busy="aiOrganizerBusy"
      :preview-items="aiOrganizerPreviewItems"
      :preview-pagination="aiOrganizerPreviewPagination"
      :preview-low-only="aiOrganizerPreviewLowOnly"
      @update:open="aiOrganizerDialogOpen = $event"
      @settings="openAiSettingsDialog"
      @refresh="refreshAiOrganizerState()"
      @start="startAiOrganizerFromUi"
      @pause="pauseAiOrganizerFromUi"
      @resume="resumeAiOrganizerFromUi"
      @cancel="cancelAiOrganizerFromUi"
      @apply="applyAiOrganizerFromUi"
      @undo="undoAiOrganizerFromUi"
      @backup="downloadAiOrganizerBackupFromUi"
      @preview-page="loadAiOrganizerPreview"
      @update:preview-low-only="setAiOrganizerPreviewLowOnly"
      @update-assignment="updateAiOrganizerAssignmentFromUi"
    />

    <WebDavBackupDialog
      :open="webdavDialogOpen"
      :t="t"
      :loading="webdavBusy"
      :settings="webdavSettings"
      @update:open="webdavDialogOpen = $event"
      @reload="refreshWebDavSettings"
      @save="saveWebDavSettings"
      @test="testWebDavFromUi"
      @upload="uploadWebDavFromUi"
      @download="downloadWebDavFromUi"
      @restore="restoreWebDavFromUi"
    />

    <PushToBilibiliDialog
      :open="pushToBiliDialogOpen"
      @update:open="pushToBiliDialogOpen = $event"
      @completed="refreshFoldersData()"
    />

    <SyncImportDialog
      :open="syncDialogOpen"
      :t="t"
      :loading="syncingImport"
      :fetching-folders="syncFetchingFolders"
      :folders="syncFolders"
      :selected-folder-ids="syncSelectedFolderIds"
      :resume-page="syncResumePage"
      :status="syncHistoryStatus"
      :now-ms="tickNow"
      :stopping="syncStopping"
      :tag-enrichment-status="tagEnrichmentStatus"
      :tag-enrichment-loading="tagEnrichmentLoading"
      :tag-folders="folders"
      :selected-tag-folder-ids="tagSelectedFolderIds"
      @update:open="syncDialogOpen = $event"
      @reload="loadSyncFolderOptions(true)"
      @select-all="selectAllSyncFolders"
      @clear-selection="clearSyncFolders"
      @toggle-tag-folder="toggleTagFolder"
      @select-all-tag-folders="selectAllTagFolders"
      @clear-tag-folder-selection="clearTagFolders"
      @toggle-folder="
        (remoteId, checked) => toggleSyncFolder(remoteId, checked)
      "
      @submit="submitSyncImport"
      @resume="resumeHistoryModelSyncFromUi"
      @restart="restartHistoryModelSyncFromUi"
      @stop="stopHistoryModelSyncFromUi"
      @dismiss="dismissHistoryModelSyncFromUi"
      @refresh-tag-enrichment="refreshTagEnrichmentState"
      @start-tag-enrichment="resumeTagEnrichmentFromUi"
      @stop-tag-enrichment="pauseTagEnrichmentFromUi"
      @run-tag-enrichment="runTagEnrichmentNowFromUi"
      @dismiss-tag-enrichment="dismissTagEnrichmentFromUi"
      @interrupt-tag-enrichment="dismissTagEnrichmentFromUi"
    />

    <ConfirmActionDialog
      :open="confirmDialogOpen"
      :cancel-text="t('common.cancel')"
      :title="confirmDialogTitle"
      :description="confirmDialogDescription"
      :confirm-text="confirmDialogConfirmText"
      :variant="confirmDialogVariant"
      @update:open="setConfirmDialogOpen($event)"
      @cancel="resolveConfirmDialog(false)"
      @confirm="resolveConfirmDialog(true)"
    />

    <RenameTagDialog
      :open="renameTagDialogOpen"
      :t="t"
      :value="renameTagValue"
      @update:open="setRenameDialogOpen($event)"
      @update:value="renameTagValue = $event"
      @submit="submitRenameCustomTag"
    />

    <VideoDetailDialog
      :open="detailOpen"
      :t="t"
      :loading="detailLoading"
      :saving="detailSaving"
      :detail-video="detailVideo"
      @update:open="detailOpen = $event"
      @save="handleSaveVideoDetail"
    />
    <FollowingUpImportDialog
      :open="followingUpImportDialogOpen"
      :t="t"
      :loading="followingUpLoading"
      :status="followingUpImportStatus"
      @update:open="followingUpImportDialogOpen = $event"
      @confirm="handleStartFollowingUpImport"
    />
    <input
      ref="importFileInput"
      class="sr-only"
      type="file"
      accept=".json,.csv,application/json,text/csv"
      @change="handleImportFilePicked"
    />
  </main>
</template>
