import { invokeExtensionApi } from "../shared/extension-storage.js";
import {
  clearAiOrganizerAlarm,
  readAiOrganizerTask,
  scheduleAiOrganizerAlarm,
  triggerAiOrganizerWorker,
} from "../background/ai-organizer.ts";
import { ensureTagEnrichmentMeta } from "../background/bili-client.ts";
import {
  AI_ORGANIZER_ALARM,
  BACKUP_REMINDER_ALARM,
  BACKUP_REMINDER_NOTIFICATION_ID,
  EXTENSION_UPDATE_ALARM,
  EXTENSION_UPDATE_NOTIFICATION_ID,
  FAVORITES_SYNC_RETRY_ALARM,
  MESSAGE_TYPE,
  TAG_ENRICH_ALARM,
} from "../background/constants.ts";
import {
  buildExtensionUpdateStatus,
  checkExtensionUpdate,
  readExtensionUpdateState,
  recordExtensionUpdate,
  scheduleExtensionUpdateCheckAlarm,
} from "../background/extension-update.ts";
import {
  scheduleFavoritesSyncRetry,
  startFavoritesSyncTask,
} from "../background/favorites-sync.ts";
import { now } from "../background/helpers.ts";
import { handleApi } from "../background/router.ts";
import { fail, readState } from "../background/state.ts";
import {
  restoreTagEnrichmentTask,
  scheduleTagEnrichment,
  triggerTagEnrichment,
} from "../background/tag-enrichment.ts";
import type { LocalApiRequest } from "../background/types.ts";
import {
  checkAndNotifyBackupReminder,
  scheduleBackupReminderAlarm,
} from "../background/webdav-and-backup.ts";

export * from "../background/ai-organizer.ts";
export * from "../background/ai-settings.ts";
export * from "../background/background-imports.ts";
export * from "../background/bili-client.ts";
export * from "../background/constants.ts";
export * from "../background/extension-update.ts";
export * from "../background/favorites-sync.ts";
export * from "../background/helpers.ts";
export * from "../background/import-export.ts";
export * from "../background/library-index.ts";
export * from "../background/library-mutations.ts";
export * from "../background/router.ts";
export * from "../background/routes-library.ts";
export * from "../background/routes-readonly.ts";
export * from "../background/routes-sync-ai.ts";
export * from "../background/state.ts";
export * from "../background/sync-runtime.ts";
export * from "../background/tag-enrichment.ts";
export type * from "../background/types.ts";
export * from "../background/webdav-and-backup.ts";

export default defineBackground(() => {
  void readExtensionUpdateState()
    .then(async (state) => {
      if (state.autoCheckEnabled) {
        scheduleExtensionUpdateCheckAlarm();
      }
      await checkExtensionUpdate(false, {
        respectAutoSetting: true,
        notify: true,
      });
    })
    .catch((error) => {
      console.warn("[extension-update] initial check failed:", error);
    });
  void scheduleBackupReminderAlarm().catch((error) => {
    console.warn("[backup-reminder] alarm setup failed:", error);
  });
  void checkAndNotifyBackupReminder().catch((error) => {
    console.warn("[backup-reminder] initial check failed:", error);
  });
  void readState()
    .then((state) =>
      scheduleFavoritesSyncRetry(state.syncMeta.favoritesJob.active),
    )
    .catch(() => undefined);
  void restoreTagEnrichmentTask().catch((error) => {
    console.warn("[tag-enrich] restore failed:", error);
  });
  void readAiOrganizerTask()
    .then((task) => {
      if (
        task &&
        !task.paused &&
        (task.stage === "planning" || task.stage === "classifying")
      ) {
        scheduleAiOrganizerAlarm(task);
        void triggerAiOrganizerWorker();
      }
    })
    .catch((error) => {
      console.warn("[ai-organizer] restore failed:", error);
    });

  if (chrome.alarms?.onAlarm) {
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === EXTENSION_UPDATE_ALARM) {
        void checkExtensionUpdate(false, {
          respectAutoSetting: true,
          notify: true,
        }).catch((error) => {
          console.warn("[extension-update] scheduled check failed:", error);
        });
        return;
      }
      if (alarm.name === BACKUP_REMINDER_ALARM) {
        void checkAndNotifyBackupReminder().catch((error) => {
          console.warn("[backup-reminder] alarm failed:", error);
        });
        return;
      }
      if (alarm.name === AI_ORGANIZER_ALARM) {
        clearAiOrganizerAlarm();
        void triggerAiOrganizerWorker().catch((error) => {
          console.warn("[ai-organizer] alarm failed:", error);
        });
        return;
      }
      if (alarm.name === TAG_ENRICH_ALARM) {
        if (chrome.alarms?.clear) chrome.alarms.clear(TAG_ENRICH_ALARM);
        void (async () => {
          const state = await readState();
          const meta = ensureTagEnrichmentMeta(state);
          if (meta.paused || meta.phase !== "waiting") return;
          if (meta.nextRunAt && meta.nextRunAt > now()) {
            scheduleTagEnrichment(meta);
            return;
          }
          await triggerTagEnrichment();
        })().catch((error) => {
          console.warn("[tag-enrich] alarm failed:", error);
        });
        return;
      }
      if (alarm.name === FAVORITES_SYNC_RETRY_ALARM) {
        if (chrome.alarms?.clear)
          chrome.alarms.clear(FAVORITES_SYNC_RETRY_ALARM);
        void (async () => {
          const state = await readState();
          const job = state.syncMeta.favoritesJob.active;
          if (!job?.retry.automatic || !job.retry.nextRetryAt) return;
          if (job.retry.nextRetryAt > now()) {
            scheduleFavoritesSyncRetry(job);
            return;
          }
          await startFavoritesSyncTask({
            selectedRemoteFolderIds: job.selectedRemoteFolderIds,
          });
        })().catch(() => undefined);
        return;
      }
    });
  }

  chrome.notifications?.onClicked?.addListener((notificationId) => {
    if (notificationId === EXTENSION_UPDATE_NOTIFICATION_ID) {
      chrome.notifications?.clear?.(notificationId);
      void readExtensionUpdateState()
        .then(async (state) => {
          const status = buildExtensionUpdateStatus(state);
          const url = status.preferredUrl || status.releasesUrl;
          if (url && typeof chrome.tabs?.create === "function") {
            await invokeExtensionApi(chrome.tabs, "create", [{ url }]);
          }
        })
        .catch(() => undefined);
      return;
    }
    if (notificationId !== BACKUP_REMINDER_NOTIFICATION_ID) return;
    chrome.notifications?.clear?.(notificationId);
    chrome.runtime.openOptionsPage?.();
  });

  chrome.runtime.onInstalled?.addListener((details) => {
    if (details.reason !== "update") return;
    void recordExtensionUpdate(details.previousVersion).catch((error) => {
      console.warn("[extension-update] update notice failed:", error);
    });
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.type !== MESSAGE_TYPE) return false;

    const request = (message.request || {}) as LocalApiRequest;
    handleApi(request)
      .then(sendResponse)
      .catch((error) => {
        sendResponse(
          fail(
            500,
            error instanceof Error ? error.message : "Internal server error",
          ),
        );
      });
    return true;
  });
});
