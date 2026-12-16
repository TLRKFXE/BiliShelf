import { ref, type ComputedRef, type Ref } from "vue";
import {
  acknowledgeExtensionUpdateNotice,
  checkExtensionUpdate,
  clearDismissedExtensionUpdate,
  dismissExtensionUpdate,
  downloadWebDavBackup,
  exportLibrary,
  fetchExtensionUpdateStatus,
  fetchWebDavSettings,
  importLibrary,
  markBackupReminderBackupCompleted,
  markBackupReminderShown,
  restoreWebDavBackup,
  testWebDavConnection,
  updateExtensionUpdateSettings,
  updateWebDavSettings,
  uploadWebDavBackup,
  type ExtensionUpdateStatus,
  type WebDavSettings,
} from "../lib/api";
import {
  BACKUP_REMINDER_CHECK_INTERVAL_MS,
  formatLocalDay,
  shouldShowBackupReminder,
} from "../lib/backup-reminder.js";
import {
  downloadTextFile,
  type NotifyErrorFn,
  type NotifySuccessFn,
  type TranslateFn,
} from "./shared-types";

const LAST_EXPORT_AT_KEY = "bilishelf-last-export-at";
const LAST_EXPORT_REMINDER_DAY_KEY = "bilishelf-last-export-reminder-day";

type UseLibraryBackupAndUpdateParams = {
  t: TranslateFn;
  notifySuccess: NotifySuccessFn;
  notifyError: NotifyErrorFn;
  extensionLocalApiRuntime: boolean;
  syncingImport: Ref<boolean>;
  exportingLibrary: Ref<boolean>;
  importingLibrary: Ref<boolean>;
  total: Ref<number>;
  favoriteCommentTotal: ComputedRef<number>;
  favoriteArticleTotal: ComputedRef<number>;
  commentsMode: ComputedRef<boolean>;
  articlesMode: ComputedRef<boolean>;
  refreshFoldersVideosAndTags: () => Promise<void>;
  refreshTrash: () => Promise<void>;
  loadFavoriteCommentCount: () => Promise<void>;
  loadFavoriteComments: () => Promise<void>;
  loadFavoriteArticleCount: () => Promise<void>;
  loadFavoriteArticles: () => Promise<void>;
  refreshArticleFolders: () => Promise<void>;
  onManagerVisible?: () => void;
};

function detectImportFormat(fileName: string, content: string): "json" | "csv" | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".csv")) return "csv";

  const trimmed = content.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return "json";
  if (trimmed.includes(",") && trimmed.includes("\n")) return "csv";
  return null;
}

/** Manages local export/import, backup reminders, WebDAV sync, and extension update checks. */
export function useLibraryBackupAndUpdate(
  params: UseLibraryBackupAndUpdateParams,
) {
  const {
    t,
    notifySuccess,
    notifyError,
    extensionLocalApiRuntime,
    syncingImport,
    exportingLibrary,
    importingLibrary,
    total,
    favoriteCommentTotal,
    favoriteArticleTotal,
    commentsMode,
    articlesMode,
    refreshFoldersVideosAndTags,
    refreshTrash,
    loadFavoriteCommentCount,
    loadFavoriteComments,
    loadFavoriteArticleCount,
    loadFavoriteArticles,
    refreshArticleFolders,
    onManagerVisible,
  } = params;

  const importFileInput = ref<HTMLInputElement | null>(null);
  const webdavDialogOpen = ref(false);
  const webdavSettings = ref<WebDavSettings | null>(null);
  const webdavBusy = ref(false);
  const extensionUpdateStatus = ref<ExtensionUpdateStatus | null>(null);
  const extensionUpdateLoading = ref(false);
  let extensionUpdateToastShown = false;
  let exportReminderTimer: number | null = null;

  function markExportFinishedAt(timestamp = Date.now()) {
    try {
      window.localStorage.setItem(LAST_EXPORT_AT_KEY, String(timestamp));
    } catch {}
    if (extensionLocalApiRuntime) {
      void markBackupReminderBackupCompleted(timestamp).catch((error) => {
        console.warn("[backup-reminder] failed to persist backup time:", error);
      });
    }
  }

  function maybeNotifyExportReminder() {
    if (extensionLocalApiRuntime) return;
    const hasData =
      (total.value ?? 0) > 0 ||
      favoriteCommentTotal.value > 0 ||
      favoriteArticleTotal.value > 0;
    const now = Date.now();
    const dayLabel = formatLocalDay(now);
    try {
      const lastReminderDay =
        window.localStorage.getItem(LAST_EXPORT_REMINDER_DAY_KEY) ?? "";
      const lastExportAtRaw = Number(
        window.localStorage.getItem(LAST_EXPORT_AT_KEY) ?? 0,
      );
      const lastExportAt = Number.isFinite(lastExportAtRaw) ? lastExportAtRaw : 0;
      if (
        !shouldShowBackupReminder({
          hasData,
          now,
          lastBackupAt: lastExportAt,
          lastReminderDay,
        })
      ) {
        return;
      }

      window.localStorage.setItem(LAST_EXPORT_REMINDER_DAY_KEY, dayLabel);
      if (extensionLocalApiRuntime) {
        void markBackupReminderShown().catch((error) => {
          console.warn("[backup-reminder] failed to persist reminder day:", error);
        });
      }
      notifyError(t("toast.exportReminderTitle"), t("toast.exportReminderDesc"));
    } catch {}
  }

  function handleExportReminderVisibility() {
    if (document.visibilityState !== "visible") return;
    maybeNotifyExportReminder();
    onManagerVisible?.();
  }

  function startExportReminderChecks() {
    if (exportReminderTimer !== null) window.clearInterval(exportReminderTimer);
    exportReminderTimer = window.setInterval(
      maybeNotifyExportReminder,
      BACKUP_REMINDER_CHECK_INTERVAL_MS,
    );
    document.addEventListener("visibilitychange", handleExportReminderVisibility);
  }

  function stopExportReminderChecks() {
    document.removeEventListener(
      "visibilitychange",
      handleExportReminderVisibility,
    );
    if (exportReminderTimer !== null) {
      window.clearInterval(exportReminderTimer);
      exportReminderTimer = null;
    }
  }

  function migrateBackupReminderState() {
    if (!extensionLocalApiRuntime) return;
    try {
      const lastExportAt = Number(
        window.localStorage.getItem(LAST_EXPORT_AT_KEY) ?? 0,
      );
      if (Number.isFinite(lastExportAt) && lastExportAt > 0) {
        void markBackupReminderBackupCompleted(lastExportAt, {
          migration: true,
        }).catch((error) => {
          console.warn("[backup-reminder] migration failed:", error);
        });
      }
    } catch {}
  }

  async function refreshWebDavSettings() {
    try {
      webdavSettings.value = await fetchWebDavSettings();
    } catch (error) {
      notifyError(t("toast.webdavSettingsLoadFail"), error);
    }
  }

  function openWebDavDialog() {
    webdavDialogOpen.value = true;
    void refreshWebDavSettings();
  }

  async function saveWebDavSettings(payload: {
    enabled: boolean;
    baseUrl: string;
    username: string;
    password?: string;
    remotePath: string;
  }) {
    if (webdavBusy.value) return;
    webdavBusy.value = true;
    try {
      webdavSettings.value = await updateWebDavSettings(payload);
      notifySuccess(t("toast.webdavSettingsSaved"));
    } catch (error) {
      notifyError(t("toast.webdavSettingsSaveFail"), error);
    } finally {
      webdavBusy.value = false;
    }
  }

  async function testWebDavFromUi(payload?: {
    enabled: boolean;
    baseUrl: string;
    username: string;
    password?: string;
    remotePath: string;
  }) {
    if (webdavBusy.value) return;
    webdavBusy.value = true;
    try {
      if (payload) {
        webdavSettings.value = await updateWebDavSettings(payload);
      }
      webdavSettings.value = await testWebDavConnection();
      notifySuccess(t("toast.webdavTestDone"));
    } catch (error) {
      notifyError(t("toast.webdavTestFail"), error);
    } finally {
      webdavBusy.value = false;
    }
  }

  async function uploadWebDavFromUi() {
    if (webdavBusy.value || syncingImport.value || importingLibrary.value) return;
    webdavBusy.value = true;
    try {
      const result = await uploadWebDavBackup();
      webdavSettings.value = result;
      markExportFinishedAt();
      notifySuccess(
        t("toast.webdavUploadDone"),
        t("toast.webdavUploadSummary", {
          videos: result.summary.videos,
          followedUps: result.summary.followedUps,
          tags: result.summary.tags,
          comments: result.summary.comments,
          articles: result.summary.articles,
        }),
      );
    } catch (error) {
      notifyError(t("toast.webdavUploadFail"), error);
    } finally {
      webdavBusy.value = false;
    }
  }

  async function downloadWebDavFromUi() {
    if (webdavBusy.value || syncingImport.value || importingLibrary.value) return;
    webdavBusy.value = true;
    try {
      const result = await downloadWebDavBackup();
      downloadTextFile(result.fileName, result.content, result.mimeType);
      notifySuccess(t("toast.webdavDownloadDone"));
      await refreshWebDavSettings();
    } catch (error) {
      notifyError(t("toast.webdavDownloadFail"), error);
    } finally {
      webdavBusy.value = false;
    }
  }

  async function restoreWebDavFromUi() {
    if (webdavBusy.value || syncingImport.value || importingLibrary.value) return;
    webdavBusy.value = true;
    try {
      const result = await restoreWebDavBackup();
      webdavSettings.value = result.webdav;
      await refreshFoldersVideosAndTags();
      await refreshTrash();
      await loadFavoriteCommentCount();
      if (articlesMode.value) await loadFavoriteArticles();
      else await loadFavoriteArticleCount();
      notifySuccess(
        t("toast.webdavRestoreDone"),
        t("toast.webdavRestoreSummary", {
          videos: result.summary.videosUpserted,
          followedUps: result.summary.followedUpsUpserted,
          links: result.summary.folderLinksAdded,
          tags: result.summary.tagsBound,
          comments: result.summary.commentsUpserted,
          articles: result.summary.articlesUpserted,
        }),
      );
    } catch (error) {
      notifyError(t("toast.webdavRestoreFail"), error);
    } finally {
      webdavBusy.value = false;
    }
  }

  async function refreshExtensionUpdateState(
    options: { force?: boolean; announce?: boolean } = {},
  ) {
    if (!extensionLocalApiRuntime) return;
    try {
      const status = options.force
        ? await checkExtensionUpdate()
        : await fetchExtensionUpdateStatus();
      extensionUpdateStatus.value = status;
      if (options.announce && status.notice) {
        notifySuccess(
          t("toast.extensionUpdated", { version: status.notice.currentVersion }),
          t("toast.extensionUpdatedDesc", {
            previous: status.notice.previousVersion,
          }),
        );
        extensionUpdateStatus.value = await acknowledgeExtensionUpdateNotice();
      } else if (
        options.announce &&
        status.hasActionableUpdate &&
        !extensionUpdateToastShown
      ) {
        extensionUpdateToastShown = true;
        notifySuccess(
          t("toast.extensionUpdateAvailable", { version: status.latestLabel }),
        );
      }
    } catch (error) {
      if (options.force) notifyError(t("toast.extensionUpdateCheckFail"), error);
      else console.warn("[extension-update] status failed:", error);
    }
  }

  async function runExtensionUpdateAction(
    action: () => Promise<ExtensionUpdateStatus>,
  ) {
    if (!extensionLocalApiRuntime || extensionUpdateLoading.value) return;
    extensionUpdateLoading.value = true;
    try {
      extensionUpdateStatus.value = await action();
    } catch (error) {
      notifyError(t("toast.extensionUpdateCheckFail"), error);
    } finally {
      extensionUpdateLoading.value = false;
    }
  }

  async function dismissExtensionUpdateFromUi() {
    await runExtensionUpdateAction(() =>
      dismissExtensionUpdate(extensionUpdateStatus.value?.latestVersion),
    );
  }

  async function clearDismissedExtensionUpdateFromUi() {
    await runExtensionUpdateAction(clearDismissedExtensionUpdate);
  }

  async function updateExtensionUpdateAutoCheckFromUi(enabled: boolean) {
    await runExtensionUpdateAction(() =>
      updateExtensionUpdateSettings({ autoCheckEnabled: enabled }),
    );
  }

  async function checkExtensionUpdateFromUi() {
    if (!extensionLocalApiRuntime || extensionUpdateLoading.value) return;
    extensionUpdateLoading.value = true;
    try {
      const status = await checkExtensionUpdate();
      extensionUpdateStatus.value = status;
      if (status.lastError) {
        notifyError(t("toast.extensionUpdateCheckFail"), status.lastError);
      } else if (status.updateAvailable) {
        notifySuccess(
          t("toast.extensionUpdateAvailable", { version: status.latestLabel }),
        );
      } else {
        notifySuccess(t("toast.extensionUpToDate"));
      }
    } catch (error) {
      notifyError(t("toast.extensionUpdateCheckFail"), error);
    } finally {
      extensionUpdateLoading.value = false;
    }
  }

  async function handleExport(format: "json" | "csv") {
    if (syncingImport.value || exportingLibrary.value || importingLibrary.value) {
      return;
    }
    exportingLibrary.value = true;
    try {
      const payload = await exportLibrary(format);
      if (!payload.content || payload.content.trim().length === 0) {
        throw new Error("Export content is empty");
      }
      downloadTextFile(payload.filename, payload.content, payload.mimeType);
      if (format === "json") markExportFinishedAt();
      notifySuccess(
        t("toast.exportDone"),
        t("toast.exportSummary", {
          videos: payload.summary.videos,
          followedUps: payload.summary.followedUps,
          tags: payload.summary.tags,
          comments: payload.summary.comments,
          articles: payload.summary.articles,
        }),
      );
    } catch (error) {
      console.error(error);
      notifyError(t("toast.exportFail"), error);
    } finally {
      exportingLibrary.value = false;
    }
  }

  function openImportFileDialog() {
    if (syncingImport.value || exportingLibrary.value || importingLibrary.value) {
      return;
    }
    importFileInput.value?.click();
  }

  async function handleImportFilePicked(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (syncingImport.value || exportingLibrary.value || importingLibrary.value) {
      return;
    }

    importingLibrary.value = true;
    try {
      const content = await file.text();
      const format = detectImportFormat(file.name, content);
      if (!format) {
        throw new Error("Unsupported import file type, use JSON or CSV");
      }

      const result = await importLibrary({
        format,
        content,
      });
      await refreshFoldersVideosAndTags();
      await refreshTrash();
      if (commentsMode.value) {
        await loadFavoriteComments();
      } else {
        await loadFavoriteCommentCount();
      }
      if (articlesMode.value) {
        await Promise.all([refreshArticleFolders(), loadFavoriteArticles()]);
      } else {
        await loadFavoriteArticleCount();
      }

      notifySuccess(
        t("toast.importDone"),
        t("toast.importSummary", {
          videos: result.summary.videosUpserted,
          followedUps: result.summary.followedUpsUpserted,
          links: result.summary.folderLinksAdded,
          tags: result.summary.tagsBound,
          comments: result.summary.commentsUpserted,
          articles: result.summary.articlesUpserted,
        }),
      );
    } catch (error) {
      console.error(error);
      notifyError(t("toast.importFail"), error);
    } finally {
      importingLibrary.value = false;
    }
  }

  return {
    importFileInput,
    webdavDialogOpen,
    webdavSettings,
    webdavBusy,
    extensionUpdateStatus,
    extensionUpdateLoading,
    markExportFinishedAt,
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
  };
}
