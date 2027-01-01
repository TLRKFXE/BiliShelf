import {
  applyFolderCategoryAttempt,
  matchFolderAiCategoriesPath,
} from "../shared/ai-analysis.js";
import { REVIEW_FOLDER_KEY } from "../shared/ai-organizer.js";
import {
  listAiProviderModels,
  normalizeAiProviderBaseUrl,
} from "../shared/ai-provider-settings.js";
import { normalizeAiProvider } from "../shared/ai-state.js";
import { invokeExtensionApi } from "../shared/extension-storage.js";
import { buildExportVideoMetadata } from "../shared/export-video-metadata.js";
import { markFolderPlaybackUrl } from "../shared/folder-playback-session.js";
import {
  LIBRARY_EXPORT_VIDEO_CSV_HEADER,
  normalizeBiliSpaceUrl,
} from "../shared/library-export.js";
import {
  applyReadyAiOrganizerTask,
  buildAiOrganizerStatus,
  cancelAiOrganizerTask,
  isAiOrganizerBusy,
  listAiOrganizerPreview,
  pauseAiOrganizerTask,
  readAiOrganizerSnapshot,
  readAiOrganizerTask,
  resumeAiOrganizerTask,
  startAiOrganizerTask,
  undoAppliedAiOrganizerTask,
  updateAiOrganizerTask,
} from "./ai-organizer.ts";
import {
  applyAiSettingsPatch,
  ensureAiMeta,
  getAiSettings,
  getFolderAiAnalysis,
  normalizeAiBaseUrl,
  runFolderAiCategoriesInState,
  testAiSettingsOutsideStateQueue,
  validateAiSettings,
  writeFolderAiAnalysis,
} from "./ai-settings.ts";
import {
  getFollowingUpImportStatus,
  getInvalidVideoRecoveryStatus,
  startFollowingUpImportTask,
  startInvalidVideoRecoveryTask,
} from "./background-imports.ts";
import {
  ensureBidirectionalSyncMeta,
  fetchRemoteFoldersFromBilibili,
  formatBiliRequestError,
  isBiliRequestError,
} from "./bili-client.ts";
import {
  AI_CATEGORIES_ENABLED,
  TAG_SYNC_ENABLED,
  WEBDAV_LATEST_FILE_NAME,
  WEBDAV_MAX_DOWNLOAD_SIZE,
} from "./constants.ts";
import {
  acknowledgeExtensionUpdateNotice,
  checkExtensionUpdate,
  clearDismissedExtensionUpdate,
  dismissExtensionUpdate,
  updateExtensionUpdateSettings,
} from "./extension-update.ts";
import {
  dismissFavoritesSyncStatus,
  getFavoritesSyncStatus,
  isWriteRequestBlockedByFavoritesSync,
  pullSingleFavoriteVideoFromBiliToLocal,
  startFavoritesSyncTask,
  stopFavoritesSyncTask,
  syncFromBilibiliToState,
} from "./favorites-sync.ts";
import {
  csvEscape,
  formatTimestamp,
  normalizeBiliDeleteToLocalEnabled,
  normalizePositiveIntList,
  normalizeText,
  now,
  toInt,
} from "./helpers.ts";
import {
  applyImportRowsToState,
  buildExportPayload,
  buildJsonExportResult,
  parseImportRows,
} from "./import-export.ts";
import {
  buildFolderPlaybackSessionFromState,
  clearStoredFolderPlaybackSession,
  getStoredFolderPlaybackSession,
  setStoredFolderPlaybackSession,
  updateStoredFolderPlaybackCurrent,
} from "./library-index.ts";
import {
  getPushToBilibiliStatus,
  previewPushToBilibili,
  startPushToBilibili,
  stopPushToBilibili,
} from "./push-to-bili.ts";
import { fail, ok, readState, withState } from "./state.ts";
import { syncRuntime } from "./sync-runtime.ts";
import {
  dismissTagEnrichmentStatus,
  getTagEnrichmentStatus,
  pauseTagEnrichmentTask,
  startTagEnrichmentTask,
  updateTagEnrichmentSettings,
} from "./tag-enrichment.ts";
import type {
  ApiResult,
  FolderPlaybackCursor,
  FolderPlaybackRequest,
  LocalState,
} from "./types.ts";
import {
  ensureWebDavMeta,
  ensureWebDavRemoteDirectory,
  formatLocalCalendarDay,
  getWebDavSettings,
  normalizeWebDavBaseUrl,
  normalizeWebDavRemotePath,
  patchBackupReminderRecord,
  readBackupReminderRecord,
  requestWebDav,
} from "./webdav-and-backup.ts";

/**
 * Handles update-check, AI organizer, sync status/control, backup reminder, and
 * playback queue routes that bypass the serialized state mutation queue.
 */
export async function handlePreStateSyncAiRoutes(
  method: string,
  path: string,
  params: URLSearchParams,
  body: Record<string, unknown>,
): Promise<ApiResult | null> {
  if (method === "GET" && path === "/app/update/status") {
    return ok(await checkExtensionUpdate(false, { respectAutoSetting: true }));
  }
  if (method === "POST" && path === "/app/update/check") {
    return ok(await checkExtensionUpdate(true));
  }
  if (method === "POST" && path === "/app/update/acknowledge") {
    return ok(await acknowledgeExtensionUpdateNotice());
  }
  if (method === "POST" && path === "/app/update/dismiss") {
    return ok(await dismissExtensionUpdate(body.version));
  }
  if (method === "POST" && path === "/app/update/clear-dismiss") {
    return ok(await clearDismissedExtensionUpdate());
  }
  if (method === "POST" && path === "/app/update/settings") {
    return ok(
      await updateExtensionUpdateSettings(body.autoCheckEnabled !== false),
    );
  }
  if (method === "GET" && path === "/ai/organizer/status") {
    return ok(buildAiOrganizerStatus(await readAiOrganizerTask()));
  }

  if (method === "POST" && path === "/ai/settings/test") {
    return await testAiSettingsOutsideStateQueue(body);
  }

  if (method === "GET" && path === "/ai/organizer/preview") {
    return ok(await listAiOrganizerPreview(params));
  }

  if (method === "PATCH" && path === "/ai/organizer/assignments") {
    if (isAiOrganizerBusy()) {
      return fail(423, "AI organization is busy");
    }
    const task = await readAiOrganizerTask();
    if (!task || task.stage !== "ready") {
      return fail(409, "AI organization plan is not ready to edit");
    }
    const videoId = toInt(body.videoId);
    const folderKey = normalizeText(body.folderKey);
    const allowedKeys = new Set(task.taxonomy.map((folder) => folder.key));
    if (!task.sourceVideoIds.includes(videoId)) {
      return fail(404, "Video is not part of the current AI organization plan");
    }
    if (folderKey !== REVIEW_FOLDER_KEY && !allowedKeys.has(folderKey)) {
      return fail(400, "Target AI folder is invalid");
    }
    const updated = await updateAiOrganizerTask(task.id, (current) => ({
      ...(current.stage === "ready"
        ? {
            ...current,
            assignments: current.assignments.map((assignment) =>
              assignment.videoId === videoId
                ? {
                    ...assignment,
                    folderKey,
                    confidence: 1,
                    lowConfidence: folderKey === REVIEW_FOLDER_KEY,
                    reason: "User adjusted this classification",
                  }
                : assignment,
            ),
            updatedAt: now(),
          }
        : current),
    }));
    return ok(buildAiOrganizerStatus(updated));
  }

  if (method === "GET" && path === "/ai/organizer/backup") {
    const task = await readAiOrganizerTask();
    if (!task) return fail(404, "No AI organizer snapshot is available");
    const snapshot = await readAiOrganizerSnapshot(task);
    return ok(buildJsonExportResult(snapshot.state));
  }

  if (method === "POST" && path === "/ai/organizer/start") {
    if (syncRuntime.favoritesSyncTask || syncRuntime.favoritesSyncStartPending) {
      return fail(
        423,
        "Favorites sync is running. Start AI organization after it finishes",
      );
    }
    try {
      const task = await startAiOrganizerTask(body);
      return ok(buildAiOrganizerStatus(task), 202);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail(message.includes("already") ? 409 : 400, message);
    }
  }

  if (method === "POST" && path === "/ai/organizer/pause") {
    return ok(buildAiOrganizerStatus(await pauseAiOrganizerTask()));
  }

  if (method === "POST" && path === "/ai/organizer/resume") {
    try {
      return ok(buildAiOrganizerStatus(await resumeAiOrganizerTask()));
    } catch (error) {
      return fail(400, error instanceof Error ? error.message : String(error));
    }
  }

  if (method === "POST" && path === "/ai/organizer/cancel") {
    return ok(buildAiOrganizerStatus(await cancelAiOrganizerTask()));
  }

  if (method === "POST" && path === "/ai/organizer/apply") {
    if (syncRuntime.favoritesSyncTask || syncRuntime.favoritesSyncStartPending) {
      return fail(
        423,
        "Favorites sync is running. Apply AI organization after it finishes",
      );
    }
    try {
      const task = await applyReadyAiOrganizerTask();
      return ok(buildAiOrganizerStatus(task));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail(message.includes("changed") ? 409 : 400, message);
    }
  }

  if (method === "POST" && path === "/ai/organizer/undo") {
    if (syncRuntime.favoritesSyncTask || syncRuntime.favoritesSyncStartPending) {
      return fail(
        423,
        "Favorites sync is running. Undo AI organization after it finishes",
      );
    }
    try {
      const task = await undoAppliedAiOrganizerTask();
      return ok(buildAiOrganizerStatus(task));
    } catch (error) {
      return fail(400, error instanceof Error ? error.message : String(error));
    }
  }

  if (
    method === "GET" &&
    path === "/sync/bilibili/invalid-video-recovery/status"
  ) {
    return ok(getInvalidVideoRecoveryStatus());
  }

  if (method === "GET" && path === "/sync/bilibili/history-model/status") {
    const snapshot = await readState();
    return ok(getFavoritesSyncStatus(snapshot));
  }

  if (method === "POST" && path === "/sync/bilibili/history-model/stop") {
    return ok({
      ok: true,
      status: await stopFavoritesSyncTask(),
    });
  }

  if (method === "POST" && path === "/sync/bilibili/history-model/dismiss") {
    if (syncRuntime.favoritesSyncTask || syncRuntime.favoritesSyncStartPending) {
      return fail(409, "Stop the active favorites sync before dismissing it");
    }
    return ok({
      ok: true,
      status: await dismissFavoritesSyncStatus(),
    });
  }

  if (method === "GET" && path === "/sync/bilibili/tag-enrichment/status") {
    const snapshot = await readState();
    return ok(getTagEnrichmentStatus(snapshot));
  }

  if (method === "GET" && path === "/sync/bilibili/tag-enrichment/settings") {
    const snapshot = await readState();
    return ok(getTagEnrichmentStatus(snapshot));
  }

  if (method === "GET" && path === "/sync/bilibili/following-ups/status") {
    return ok(getFollowingUpImportStatus());
  }

  if (method === "POST" && path === "/sync/bilibili/push/preview") {
    const selectedFolderIds = Array.isArray(body.selectedFolderIds)
      ? body.selectedFolderIds
          .map((item) => toInt(item))
          .filter((item) => item > 0)
      : undefined;
    try {
      return ok(
        await previewPushToBilibili({
          includeReview: Boolean(body.includeReview),
          selectedFolderIds,
        }),
      );
    } catch (error) {
      return fail(500, error instanceof Error ? error.message : String(error));
    }
  }

  if (method === "GET" && path === "/sync/bilibili/push/status") {
    return ok(getPushToBilibiliStatus());
  }

  if (method === "POST" && path === "/sync/bilibili/push/start") {
    const selectedFolderIds = Array.isArray(body.selectedFolderIds)
      ? body.selectedFolderIds
          .map((item) => toInt(item))
          .filter((item) => item > 0)
      : undefined;
    try {
      return ok(
        await startPushToBilibili({
          isPublic: Boolean(body.isPublic),
          includeReview: Boolean(body.includeReview),
          selectedFolderIds,
        }),
      );
    } catch (error) {
      return fail(500, error instanceof Error ? error.message : String(error));
    }
  }

  if (method === "POST" && path === "/sync/bilibili/push/stop") {
    return ok(stopPushToBilibili());
  }

  if (method === "GET" && path === "/following-ups") {
    const snapshot = await readState();
    return ok({
      items: [...snapshot.followedUps].sort(
        (left, right) =>
          left.sortOrder - right.sortOrder || left.uid - right.uid,
      ),
    });
  }

  if (method === "POST" && path === "/sync/bilibili/history-model/start") {
    const selectedRemoteFolderIds = Array.isArray(body.selectedRemoteFolderIds)
      ? body.selectedRemoteFolderIds
          .map((item) => toInt(item))
          .filter((item) => item > 0)
      : [];
    const resumePageByFolderRaw =
      body.resumePageByFolder && typeof body.resumePageByFolder === "object"
        ? (body.resumePageByFolder as Record<string, unknown>)
        : {};
    const resumePageByFolder: Record<string, number> = {};
    for (const [remoteIdRaw, pageRaw] of Object.entries(
      resumePageByFolderRaw,
    )) {
      const remoteId = toInt(remoteIdRaw);
      const page = toInt(pageRaw);
      if (remoteId > 0 && page > 1) {
        resumePageByFolder[String(remoteId)] = page;
      }
    }
    const started = await startFavoritesSyncTask({
      selectedRemoteFolderIds,
      resumePageByFolder,
      restart: Boolean(body.restart),
    });
    const snapshot = await readState();
    return ok({
      ok: true,
      started,
      status: getFavoritesSyncStatus(snapshot),
    });
  }

  if (method === "POST" && path === "/backup/reminder/backup-completed") {
    const timestamp = Math.max(1, toInt(body.timestamp, now()));
    const current = await readBackupReminderRecord();
    const record = await patchBackupReminderRecord({
      lastBackupAt: body.migration
        ? Math.max(current.lastBackupAt, timestamp)
        : timestamp,
      lastReminderDay: body.migration ? current.lastReminderDay : "",
    });
    return ok({ ok: true, ...record });
  }

  if (method === "POST" && path === "/backup/reminder/shown") {
    const record = await patchBackupReminderRecord({
      lastReminderDay: formatLocalCalendarDay(now()),
    });
    return ok({ ok: true, ...record });
  }

  if (method === "POST" && path.startsWith("/sync/bilibili/tag-enrichment/")) {
    if (!TAG_SYNC_ENABLED) {
      const snapshot = await readState();
      return ok(getTagEnrichmentStatus(snapshot));
    }
    if (
      path === "/sync/bilibili/tag-enrichment/stop" ||
      path === "/sync/bilibili/tag-enrichment/pause"
    ) {
      await pauseTagEnrichmentTask();
    } else if (path === "/sync/bilibili/tag-enrichment/dismiss") {
      await dismissTagEnrichmentStatus();
    } else if (path === "/sync/bilibili/tag-enrichment/restart") {
      await startTagEnrichmentTask({
        reset: true,
        immediate: true,
        force: true,
        ...(Array.isArray(body.selectedFolderIds)
          ? {
              selectedFolderIds: normalizePositiveIntList(
                body.selectedFolderIds,
              ),
            }
          : {}),
      });
    } else if (
      path === "/sync/bilibili/tag-enrichment/resume" ||
      path === "/sync/bilibili/tag-enrichment/run"
    ) {
      await startTagEnrichmentTask({ immediate: true, force: true });
    } else if (path === "/sync/bilibili/tag-enrichment/start") {
      await startTagEnrichmentTask({
        immediate: true,
        force: true,
        ...(Array.isArray(body.selectedFolderIds)
          ? {
              selectedFolderIds: normalizePositiveIntList(
                body.selectedFolderIds,
              ),
            }
          : {}),
      });
    } else {
      return fail(404, `Route not found: ${method} ${path}`);
    }
    const snapshot = await readState();
    return ok(getTagEnrichmentStatus(snapshot));
  }

  if (
    method === "PATCH" &&
    path === "/sync/bilibili/tag-enrichment/settings"
  ) {
    return ok(await updateTagEnrichmentSettings(body));
  }

  if (method === "POST" && path === "/sync/bilibili/following-ups/start") {
    const started = startFollowingUpImportTask();
    return ok({
      ok: true,
      started,
      status: getFollowingUpImportStatus(),
    });
  }

  if (method === "POST" && path === "/playback/folder-session") {
    try {
      const state = await readState();
      const request = body as FolderPlaybackRequest;
      const payload = buildFolderPlaybackSessionFromState(state, request);
      if (payload.session) {
        await setStoredFolderPlaybackSession(payload.session);
      } else {
        await clearStoredFolderPlaybackSession();
      }
      let opened = false;
      if (
        request.openTab === true &&
        payload.firstItem?.url &&
        typeof chrome.tabs?.create === "function"
      ) {
        try {
          await invokeExtensionApi(chrome.tabs, "create", [
            {
              url:
                markFolderPlaybackUrl(payload.firstItem.url) ||
                payload.firstItem.url,
            },
          ]);
          opened = true;
        } catch (error) {
          // The queue is already persisted; report the tab failure without
          // turning a valid playback session into a failed request.
          console.warn("[BiliShelf] failed to open playback tab", error);
        }
      }
      return ok({ ...payload, opened });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail(400, message);
    }
  }

  if (method === "GET" && path === "/playback/session") {
    return ok(await getStoredFolderPlaybackSession());
  }

  if (method === "PATCH" && path === "/playback/session/current") {
    try {
      const session = await updateStoredFolderPlaybackCurrent(
        body as FolderPlaybackCursor,
      );
      return ok(session);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail(400, message);
    }
  }

  if (method === "DELETE" && path === "/playback/session") {
    await clearStoredFolderPlaybackSession();
    return ok(undefined, 204);
  }

  if (isWriteRequestBlockedByFavoritesSync(method, path)) {
    return fail(
      423,
      "Favorites sync is running. Wait for completion (or stop sync) before modifying local folders/videos.",
    );
  }

  const folderAiCategoryMatch = matchFolderAiCategoriesPath(path);
  if (folderAiCategoryMatch && method === "POST") {
    if (!AI_CATEGORIES_ENABLED) {
      return fail(403, "AI categorization is temporarily disabled");
    }
    const folderId = toInt(folderAiCategoryMatch[1]);
    if (
      syncRuntime.folderAiCategoryTask ||
      syncRuntime.folderAiCategoryFolderId !== null
    ) {
      return fail(
        409,
        `AI categorization is already running for folder ${syncRuntime.folderAiCategoryFolderId ?? "unknown"}`,
      );
    }
    syncRuntime.folderAiCategoryFolderId = folderId;
    await withState((state) => {
      const aiMeta = ensureAiMeta(state);
      const currentAnalysis = getFolderAiAnalysis(state, folderId);
      const startedAt = now();
      writeFolderAiAnalysis(
        state,
        applyFolderCategoryAttempt(currentAnalysis, {
          folderId,
          status: "running",
          lastError: null,
          startedAt,
          finishedAt: null,
          updatedAt: startedAt,
          provider: aiMeta.provider,
          model: aiMeta.model,
          videos: [],
        }),
      );
    }, true);
    const task = withState(async (state) => {
      const data = await runFolderAiCategoriesInState(state, folderId);
      return ok(data);
    }, true);
    syncRuntime.folderAiCategoryTask = task.finally(() => {
      syncRuntime.folderAiCategoryTask = null;
      syncRuntime.folderAiCategoryFolderId = null;
    });
    try {
      return await task;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "AI categorization failed";
      await withState((state) => {
        const aiMeta = ensureAiMeta(state);
        const currentAnalysis = getFolderAiAnalysis(state, folderId);
        const finishedAt = now();
        writeFolderAiAnalysis(
          state,
          applyFolderCategoryAttempt(currentAnalysis, {
            folderId,
            status: "error",
            lastError: message,
            startedAt: currentAnalysis?.startedAt ?? finishedAt,
            finishedAt,
            updatedAt: finishedAt,
            provider: aiMeta.provider,
            model: aiMeta.model,
            videos: [],
          }),
        );
      }, true);
      return fail(400, message);
    }
  }

  return null;
}

/**
 * Handles sync, AI configuration, WebDAV backup, import, and export routes
 * executed inside the serialized state lock.
 */
export async function handleStateSyncAiRoutes(
  state: LocalState,
  method: string,
  path: string,
  params: URLSearchParams,
  body: Record<string, unknown>,
): Promise<ApiResult | null> {
  if (method === "GET" && path === "/sync/bilibili/bidirectional/settings") {
    const meta = ensureBidirectionalSyncMeta(state);
    return ok({
      biliToLocalEnabled: meta.biliToLocalEnabled,
      biliDeleteToLocalEnabled: normalizeBiliDeleteToLocalEnabled(
        meta.biliDeleteToLocalEnabled,
      ),
      localToBiliEnabled: false,
      updatedAt: meta.updatedAt,
    });
  }

  if (
    method === "POST" &&
    path === "/sync/bilibili/invalid-video-recovery/start"
  ) {
    const videoIds = Array.isArray(body.videoIds)
      ? body.videoIds.map((item) => toInt(item)).filter((id) => id > 0)
      : [];
    try {
      const started = await startInvalidVideoRecoveryTask(videoIds);
      return ok({
        ok: true,
        started,
        status: getInvalidVideoRecoveryStatus(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail(400, message);
    }
  }

  if (method === "PATCH" && path === "/ai/settings") {
    const meta = ensureAiMeta(state);
    applyAiSettingsPatch(meta, body);
    if (meta.enabled) {
      try {
        validateAiSettings(meta);
      } catch (error) {
        return fail(
          400,
          error instanceof Error ? error.message : "AI settings are invalid",
        );
      }
    }
    meta.updatedAt = now();
    return ok(getAiSettings(meta));
  }

  if (method === "POST" && path === "/ai/settings/models") {
    const current = ensureAiMeta(state);
    const provider = normalizeAiProvider(body.provider ?? current.provider);
    const customProviderName = normalizeText(
      body.customProviderName ?? current.customProviderName,
    );
    const baseUrl = normalizeAiProviderBaseUrl(
      provider,
      Object.prototype.hasOwnProperty.call(body, "baseUrl")
        ? normalizeAiBaseUrl(body.baseUrl)
        : current.baseUrl,
    );
    const apiKey = normalizeText(body.apiKey ?? current.apiKey);

    try {
      const result = await listAiProviderModels({
        provider,
        baseUrl,
        apiKey,
      });
      return ok({
        provider,
        customProviderName,
        baseUrl: result.baseUrl,
        models: result.models,
        source: result.source,
        supportsRemoteFetch: result.supportsRemoteFetch,
      });
    } catch (error) {
      return fail(
        400,
        error instanceof Error ? error.message : "Failed to load AI models",
      );
    }
  }

  if (
    method === "PATCH" &&
    path === "/sync/bilibili/bidirectional/settings"
  ) {
    const meta = ensureBidirectionalSyncMeta(state);
    if (Object.prototype.hasOwnProperty.call(body, "biliToLocalEnabled")) {
      meta.biliToLocalEnabled = Boolean(body.biliToLocalEnabled);
    }
    if (
      Object.prototype.hasOwnProperty.call(body, "biliDeleteToLocalEnabled")
    ) {
      meta.biliDeleteToLocalEnabled = Boolean(body.biliDeleteToLocalEnabled);
    }
    meta.localToBiliEnabled = false;
    meta.updatedAt = now();
    return ok({
      biliToLocalEnabled: meta.biliToLocalEnabled,
      biliDeleteToLocalEnabled: meta.biliDeleteToLocalEnabled,
      localToBiliEnabled: false,
      updatedAt: meta.updatedAt,
    });
  }

  if (method === "PATCH" && path === "/backup/webdav/settings") {
    const meta = ensureWebDavMeta(state);

    if (Object.prototype.hasOwnProperty.call(body, "enabled")) {
      meta.enabled = Boolean(body.enabled);
    }
    if (Object.prototype.hasOwnProperty.call(body, "baseUrl")) {
      meta.baseUrl = normalizeWebDavBaseUrl(body.baseUrl);
    }
    if (Object.prototype.hasOwnProperty.call(body, "username")) {
      meta.username = normalizeText(body.username);
    }
    if (Object.prototype.hasOwnProperty.call(body, "password")) {
      meta.password = String(body.password ?? "");
    }
    if (Object.prototype.hasOwnProperty.call(body, "remotePath")) {
      meta.remotePath = normalizeWebDavRemotePath(body.remotePath);
    }
    if (meta.enabled && !meta.baseUrl) {
      return fail(400, "WebDAV server URL is required when enabling WebDAV");
    }
    if (meta.enabled && !meta.username) {
      return fail(400, "WebDAV username is required when enabling WebDAV");
    }
    if (meta.enabled && !meta.password) {
      return fail(400, "WebDAV password is required when enabling WebDAV");
    }
    meta.updatedAt = now();
    return ok({
      ok: true,
      ...getWebDavSettings(meta),
    });
  }

  if (method === "POST" && path === "/backup/webdav/test") {
    const meta = ensureWebDavMeta(state);
    try {
      if (!meta.baseUrl) {
        throw new Error("WebDAV server URL is not configured");
      }
      if (!meta.username) {
        throw new Error("WebDAV username is not configured");
      }
      if (!meta.password) {
        throw new Error("WebDAV password is not configured");
      }
      await ensureWebDavRemoteDirectory(meta);
      const probeName = `.bilishelf-probe-${Date.now()}.txt`;
      const putResponse = await requestWebDav(
        meta,
        "PUT",
        probeName,
        `bilishelf-probe ${new Date().toISOString()}`,
      );
      if (![200, 201, 204].includes(putResponse.status)) {
        throw new Error(`WebDAV write probe failed (${putResponse.status})`);
      }
      const deleteResponse = await requestWebDav(meta, "DELETE", probeName);
      if (![200, 202, 204, 404].includes(deleteResponse.status)) {
        throw new Error(`WebDAV cleanup failed (${deleteResponse.status})`);
      }
      meta.lastTestAt = now();
      meta.lastTestOk = true;
      meta.lastError = null;
      return ok({
        ok: true,
        ...getWebDavSettings(meta),
      });
    } catch (error) {
      const baseMessage =
        error instanceof Error
          ? error.message
          : "WebDAV connectivity test failed";
      const has401 = /(?:\(|\s)401\)?/.test(baseMessage);
      const message = has401
        ? `${baseMessage}. Check WebDAV username/password (or app password), then save and retest.`
        : baseMessage;
      meta.lastTestAt = now();
      meta.lastTestOk = false;
      meta.lastError = message;
      return fail(400, message);
    }
  }

  if (method === "POST" && path === "/backup/webdav/upload") {
    const meta = ensureWebDavMeta(state);
    try {
      if (!meta.enabled) {
        throw new Error("WebDAV backup is disabled");
      }
      await ensureWebDavRemoteDirectory(meta);
      const jsonBackup = buildJsonExportResult(state);
      const latestFileName = WEBDAV_LATEST_FILE_NAME;
      const snapshotFileName = `bilishelf-${jsonBackup.stamp}.json`;
      const latestPut = await requestWebDav(
        meta,
        "PUT",
        latestFileName,
        jsonBackup.content,
      );
      if (![200, 201, 204].includes(latestPut.status)) {
        throw new Error(`WebDAV upload failed (${latestPut.status})`);
      }
      const snapshotPut = await requestWebDav(
        meta,
        "PUT",
        snapshotFileName,
        jsonBackup.content,
      );
      if (![200, 201, 204].includes(snapshotPut.status)) {
        throw new Error(
          `WebDAV snapshot upload failed (${snapshotPut.status})`,
        );
      }
      meta.lastBackupAt = now();
      meta.lastBackupFile = latestFileName;
      meta.lastError = null;
      await patchBackupReminderRecord({
        lastBackupAt: meta.lastBackupAt,
        lastReminderDay: "",
      });
      return ok({
        ok: true,
        latestFileName,
        snapshotFileName,
        summary: jsonBackup.summary,
        ...getWebDavSettings(meta),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "WebDAV backup failed";
      meta.lastError = message;
      return fail(400, message);
    }
  }

  if (method === "POST" && path === "/backup/webdav/download") {
    const meta = ensureWebDavMeta(state);
    try {
      const fileName = normalizeText(body.fileName) || WEBDAV_LATEST_FILE_NAME;
      const response = await requestWebDav(meta, "GET", fileName);
      if (response.status === 404) {
        throw new Error(`Remote backup file not found: ${fileName}`);
      }
      if (!response.ok) {
        throw new Error(`WebDAV download failed (${response.status})`);
      }
      const text = await response.text();
      if (!text || text.trim().length < 2) {
        throw new Error("Remote backup file is empty");
      }
      if (text.length > WEBDAV_MAX_DOWNLOAD_SIZE) {
        throw new Error("Remote backup file is too large");
      }
      meta.lastError = null;
      return ok({
        ok: true,
        fileName,
        mimeType: "application/json;charset=utf-8",
        content: text,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "WebDAV download failed";
      meta.lastError = message;
      return fail(400, message);
    }
  }

  if (method === "POST" && path === "/backup/webdav/restore") {
    if (syncRuntime.favoritesSyncTask) {
      return fail(
        423,
        "Favorites sync is running. Please retry restore after sync finishes.",
      );
    }
    const meta = ensureWebDavMeta(state);
    try {
      const fileName = normalizeText(body.fileName) || WEBDAV_LATEST_FILE_NAME;
      const response = await requestWebDav(meta, "GET", fileName);
      if (response.status === 404) {
        throw new Error(`Remote backup file not found: ${fileName}`);
      }
      if (!response.ok) {
        throw new Error(
          `WebDAV restore download failed (${response.status})`,
        );
      }
      const content = await response.text();
      if (!content || content.trim().length < 2) {
        throw new Error("Remote backup file is empty");
      }
      const parsed = parseImportRows("json", content);
      const summary = applyImportRowsToState(
        state,
        parsed.rows,
        parsed.skipped,
        parsed.comments,
        parsed.commentsSkipped,
        parsed.articles,
        parsed.followedUps,
      );
      meta.lastRestoreAt = now();
      meta.lastError = null;
      return ok({
        ok: true,
        fileName,
        summary,
        restoredAt: now(),
        webdav: getWebDavSettings(meta),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "WebDAV restore failed";
      meta.lastError = message;
      return fail(400, message);
    }
  }

  if (method === "POST" && path === "/sync/bilibili/video/pull") {
    const meta = ensureBidirectionalSyncMeta(state);
    if (!meta.biliToLocalEnabled) {
      return fail(403, "Bilibili->local action sync is disabled");
    }
    try {
      const result = await pullSingleFavoriteVideoFromBiliToLocal(state, {
        bvid: body.bvid,
        aid: body.aid,
      });
      return ok({
        ok: true,
        ...result,
      });
    } catch (error) {
      const message = isBiliRequestError(error)
        ? formatBiliRequestError(error)
        : error instanceof Error
          ? error.message
          : "Action sync failed";
      if (isBiliRequestError(error) && error.status === 412) {
        return fail(412, message);
      }
      return fail(500, message);
    }
  }

  if (method === "POST" && path === "/sync/bilibili") {
    const selectedRemoteFolderIds = Array.isArray(body.selectedRemoteFolderIds)
      ? body.selectedRemoteFolderIds
          .map((item) => toInt(item))
          .filter((item) => item > 0)
      : [];

    try {
      const data = await syncFromBilibiliToState(state, {
        selectedRemoteFolderIds,
      });
      return ok(data);
    } catch (error) {
      const message = isBiliRequestError(error)
        ? formatBiliRequestError(error)
        : error instanceof Error
          ? error.message
          : "Sync failed";
      if (isBiliRequestError(error) && error.status === 412) {
        return fail(
          412,
          `${message}. Open any Bilibili page in a tab, keep login active, and retry with one folder.`,
        );
      }
      const lower = message.toLocaleLowerCase();
      if (lower.includes("login")) {
        return fail(401, message);
      }
      return fail(500, message);
    }
  }

  if (method === "POST" && path === "/sync/bilibili/folders") {
    try {
      const forceRefresh = Boolean(body.forceRefresh);
      const items = await fetchRemoteFoldersFromBilibili(forceRefresh);
      return ok({
        ok: true,
        items,
        total: items.length,
      });
    } catch (error) {
      const message = isBiliRequestError(error)
        ? formatBiliRequestError(error)
        : error instanceof Error
          ? error.message
          : "Fetch folder list failed";
      if (isBiliRequestError(error) && error.status === 412) {
        return fail(
          412,
          `${message}. Open any Bilibili page in a tab and retry folder discovery.`,
        );
      }
      const lower = message.toLocaleLowerCase();
      if (lower.includes("login")) {
        return fail(401, message);
      }
      return fail(500, message);
    }
  }

  if (method === "POST" && path === "/import") {
    const format = normalizeText(body.format).toLowerCase();
    const content = String(body.content ?? "");
    if (format !== "json" && format !== "csv") {
      return fail(400, "Import format must be json or csv");
    }
    if (!content || content.trim().length < 2) {
      return fail(400, "Import content is empty");
    }

    try {
      const parsed = parseImportRows(format as "json" | "csv", content);
      const summary = applyImportRowsToState(
        state,
        parsed.rows,
        parsed.skipped,
        parsed.comments,
        parsed.commentsSkipped,
        parsed.articles,
        parsed.followedUps,
      );

      return ok({
        ok: true,
        summary,
        importedAt: now(),
      });
    } catch (error) {
      return fail(
        400,
        error instanceof Error ? error.message : "Import failed",
      );
    }
  }

  if (method === "GET" && path === "/export") {
    const format = params.get("format") === "csv" ? "csv" : "json";
    const {
      stamp,
      exportFolders,
      exportVideos,
      exportArticleFolders,
      exportTags,
      exportComments,
      exportArticles,
      exportFollowedUps,
      folderNamesByVideo,
      folderCountByVideo,
      latestAddedAtByVideo,
      customTagsByVideo,
      systemTagsByVideo,
    } = buildExportPayload(state);
    const summary = {
      folders: exportFolders.length,
      articleFolders: format === "json" ? exportArticleFolders.length : 0,
      videos: exportVideos.length,
      tags: exportTags.length,
      comments: format === "json" ? exportComments.length : 0,
      articles: format === "json" ? exportArticles.length : 0,
      followedUps: format === "json" ? exportFollowedUps.length : 0,
    };

    if (format === "json") {
      return ok(buildJsonExportResult(state));
    }

    const header = [...LIBRARY_EXPORT_VIDEO_CSV_HEADER];
    const lines = [header.join(",")];

    for (const video of exportVideos) {
      const metadata = buildExportVideoMetadata(video, {
        folderNamesByVideo,
        folderCountByVideo,
        latestAddedAtByVideo,
        customTagsByVideo,
        systemTagsByVideo,
      });
      const row = [
        video.bvid,
        video.title,
        video.uploader,
        normalizeBiliSpaceUrl(video.uploaderSpaceUrl) ?? "",
        video.bvidUrl,
        video.coverUrl,
        metadata.folders.join("|"),
        metadata.folderCount,
        metadata.systemTags.join("|"),
        metadata.customTags.join("|"),
        formatTimestamp(video.publishAt),
        formatTimestamp(metadata.favoriteAt),
        video.isInvalid ? "1" : "0",
        formatTimestamp(video.deletedAt),
        video.description,
      ].map(csvEscape);
      lines.push(row.join(","));
    }

    return ok({
      format: "csv",
      filename: `bilishelf-export-${stamp}.csv`,
      mimeType: "text/csv;charset=utf-8",
      content: `\uFEFF${lines.join("\n")}`,
      summary,
    });
  }

  return null;
}
