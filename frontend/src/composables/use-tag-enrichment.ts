import { computed, ref, type Ref } from "vue";
import { useRoute } from "vue-router";
import {
  dismissTagEnrichmentStatus,
  fetchTagEnrichmentStatus,
  pauseTagEnrichment,
  resumeTagEnrichment,
  runTagEnrichmentNow,
  updateTagEnrichmentSettings,
  type HistoryModelSyncStatus,
  type TagEnrichmentSettings,
  type TagEnrichmentStatus,
} from "../lib/api";
import type { Folder } from "../types";
import type {
  NotifyErrorFn,
  NotifySuccessFn,
  TranslateFn,
} from "./shared-types";

type UseTagEnrichmentParams = {
  t: TranslateFn;
  notifySuccess: NotifySuccessFn;
  notifyError: NotifyErrorFn;
  tagSyncEnabled: boolean;
  folders: Ref<Folder[]>;
  syncDialogOpen: Ref<boolean>;
  syncHistoryStatus: Ref<HistoryModelSyncStatus | null>;
  refreshTagsAndVideos: (options?: { silent?: boolean }) => Promise<void>;
};

/** Manages Stage 2 tag enrichment status, settings, polling, and folder scope. */
export function useTagEnrichment(params: UseTagEnrichmentParams) {
  const {
    t,
    notifySuccess,
    notifyError,
    tagSyncEnabled,
    folders,
    syncDialogOpen,
    syncHistoryStatus,
    refreshTagsAndVideos,
  } = params;
  const route = useRoute();

  const tagEnrichmentStatus = ref<TagEnrichmentStatus | null>(null);
  const tagEnrichmentLoading = ref(false);
  const tagSelectedFolderIds = ref<number[]>([]);
  let tagEnrichmentPollTimer: number | null = null;

  const tagEnrichmentStatusVisible = computed(() => {
    const status = tagEnrichmentStatus.value;
    if (!status) return false;
    if (status.phase !== "idle") return true;
    return (
      (syncHistoryStatus.value?.startedAt ?? 0) > (status.dismissedAt ?? 0)
    );
  });

  const tagEnrichmentSettings = computed<TagEnrichmentSettings | null>(() => {
    const status = tagEnrichmentStatus.value;
    if (!status) return null;
    return {
      batchSize: status.batchSize,
      intervalSeconds: status.intervalSeconds,
      batchSizeMin: status.batchSizeMin,
      batchSizeMax: status.batchSizeMax,
      intervalSecondsMin: status.intervalSecondsMin,
      intervalSecondsMax: status.intervalSecondsMax,
    };
  });

  function applyTagEnrichmentStatus(status: TagEnrichmentStatus) {
    const previous = tagEnrichmentStatus.value;
    tagEnrichmentStatus.value = status;
    if (
      !syncDialogOpen.value &&
      tagSelectedFolderIds.value.length === 0 &&
      status.selectedFolderIds.length > 0
    ) {
      const activeFolderIds = new Set(folders.value.map((folder) => folder.id));
      tagSelectedFolderIds.value = status.selectedFolderIds.filter((folderId) =>
        activeFolderIds.has(folderId),
      );
    }
    if (
      previous &&
      (previous.processed !== status.processed ||
        previous.tagsBound !== status.tagsBound ||
        previous.phase !== status.phase) &&
      route.name === "manager"
    ) {
      void refreshTagsAndVideos({ silent: true });
    }
    return status;
  }

  async function runTagEnrichmentAction(
    errorKey: string,
    action: () => Promise<TagEnrichmentStatus>,
    onSuccess?: (status: TagEnrichmentStatus) => void,
  ) {
    if (!tagSyncEnabled || tagEnrichmentLoading.value) return;
    tagEnrichmentLoading.value = true;
    try {
      const status = applyTagEnrichmentStatus(await action());
      onSuccess?.(status);
    } catch (error) {
      notifyError(t(errorKey), error);
    } finally {
      tagEnrichmentLoading.value = false;
    }
  }

  async function refreshTagEnrichmentState() {
    if (!tagSyncEnabled) {
      tagEnrichmentStatus.value = null;
      tagEnrichmentLoading.value = false;
      return;
    }
    tagEnrichmentLoading.value = true;
    try {
      applyTagEnrichmentStatus(await fetchTagEnrichmentStatus());
    } catch (error) {
      console.warn("[tag-enrichment] status failed:", error);
    } finally {
      tagEnrichmentLoading.value = false;
    }
  }

  async function pauseTagEnrichmentFromUi() {
    await runTagEnrichmentAction("toast.tagEnrichPauseFail", pauseTagEnrichment, () => {
      notifySuccess(t("toast.tagEnrichStopped"));
    });
  }

  async function resumeTagEnrichmentFromUi() {
    await runTagEnrichmentAction(
      "toast.tagEnrichResumeFail",
      () => {
        const currentPhase = tagEnrichmentStatus.value?.phase ?? "idle";
        const startsNewTask =
          currentPhase === "idle" ||
          currentPhase === "completed" ||
          currentPhase === "failed";
        return resumeTagEnrichment(
          startsNewTask
            ? { selectedFolderIds: tagSelectedFolderIds.value }
            : undefined,
        );
      },
      (status) => {
        notifySuccess(
          status.phase === "completed" && status.totalMissing === 0
            ? t("toast.tagEnrichNoPending")
            : t("toast.tagEnrichStarted"),
        );
      },
    );
  }

  async function runTagEnrichmentNowFromUi() {
    await runTagEnrichmentAction("toast.tagEnrichTriggerFail", runTagEnrichmentNow, () => {
      notifySuccess(t("toast.tagEnrichTriggered"));
    });
  }

  async function dismissTagEnrichmentFromUi() {
    await runTagEnrichmentAction("toast.tagEnrichDismissFail", dismissTagEnrichmentStatus);
  }

  async function saveTagEnrichmentSettingsFromUi(payload: {
    batchSize: number;
    intervalSeconds: number;
  }) {
    await runTagEnrichmentAction(
      "toast.tagEnrichSettingsSaveFail",
      () => updateTagEnrichmentSettings(payload),
      () => {
        notifySuccess(t("toast.tagEnrichSettingsSaved"));
      },
    );
  }

  function startTagEnrichmentPolling() {
    if (!tagSyncEnabled) return;
    if (tagEnrichmentPollTimer !== null) {
      window.clearInterval(tagEnrichmentPollTimer);
    }
    tagEnrichmentPollTimer = window.setInterval(() => {
      if (route.name !== "manager") return;
      void refreshTagEnrichmentState();
    }, 5_000);
  }

  function stopTagEnrichmentPolling() {
    if (tagEnrichmentPollTimer !== null) {
      window.clearInterval(tagEnrichmentPollTimer);
      tagEnrichmentPollTimer = null;
    }
  }

  function toggleTagFolder(folderId: number, checked: boolean) {
    const selected = new Set(tagSelectedFolderIds.value);
    if (checked) selected.add(folderId);
    else selected.delete(folderId);
    tagSelectedFolderIds.value = folders.value
      .map((folder) => folder.id)
      .filter((id) => selected.has(id));
  }

  function selectAllTagFolders() {
    tagSelectedFolderIds.value = folders.value.map((folder) => folder.id);
  }

  function clearTagFolders() {
    tagSelectedFolderIds.value = [];
  }

  return {
    tagEnrichmentStatus,
    tagEnrichmentLoading,
    tagSelectedFolderIds,
    tagEnrichmentStatusVisible,
    tagEnrichmentSettings,
    refreshTagEnrichmentState,
    applyTagEnrichmentStatus,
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
  };
}
