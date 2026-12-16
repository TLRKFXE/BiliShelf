import {
  getExtensionStorageArea,
  invokeExtensionApi,
} from "../shared/extension-storage.js";
import {
  BACKUP_REMINDER_ALARM,
  BACKUP_REMINDER_CHECK_INTERVAL_MINUTES,
  BACKUP_REMINDER_INTERVAL_MS,
  BACKUP_REMINDER_NOTIFICATION_ID,
  BACKUP_REMINDER_STORAGE_KEY,
  WEBDAV_REQUEST_TIMEOUT_MS,
} from "./constants.ts";
import {
  defaultBidirectionalSyncMeta,
  defaultFavoritesSyncJobMeta,
  defaultStage3ReconcileMeta,
  defaultTagEnrichmentMeta,
  defaultWebDavMeta,
  fetchWithTimeout,
  normalizeText,
  now,
  toInt,
} from "./helpers.ts";
import { readState } from "./state.ts";
import type { BackupReminderRecord, LocalState, WebDavMeta } from "./types.ts";

function toBasicAuthHeader(username: string, password: string) {
  const token = btoa(`${username}:${password}`);
  return `Basic ${token}`;
}

export function normalizeWebDavBaseUrl(rawUrl: unknown) {
  const text = normalizeText(rawUrl);
  if (!text) return "";
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    throw new Error("WebDAV server URL is invalid");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("WebDAV server URL must start with http:// or https://");
  }
  return parsed.toString().replace(/\/+$/, "");
}

export function normalizeWebDavRemotePath(rawPath: unknown) {
  const text = normalizeText(rawPath).replace(/\\/g, "/");
  return text
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean)
    .join("/");
}

function buildWebDavFileUrl(meta: WebDavMeta, fileName: string) {
  const safeFileName = normalizeText(fileName);
  if (!safeFileName) throw new Error("WebDAV file name is required");
  const baseUrl = normalizeWebDavBaseUrl(meta.baseUrl);
  const path = normalizeWebDavRemotePath(meta.remotePath);
  const encodedPath = path
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const encodedFileName = encodeURIComponent(safeFileName);
  if (!encodedPath) {
    return `${baseUrl}/${encodedFileName}`;
  }
  return `${baseUrl}/${encodedPath}/${encodedFileName}`;
}

export function buildWebDavCollectionUrls(
  baseUrlInput: unknown,
  remotePathInput: unknown,
) {
  const baseUrl = normalizeWebDavBaseUrl(baseUrlInput);
  const path = normalizeWebDavRemotePath(remotePathInput);
  if (!path) return [];

  const segments = path
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);
  const urls: string[] = [];
  let currentPath = "";

  for (const segment of segments) {
    currentPath = currentPath ? `${currentPath}/${segment}` : segment;
    const encodedPath = currentPath
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/");
    urls.push(`${baseUrl}/${encodedPath}`);
  }

  return urls;
}

export async function requestWebDav(
  meta: WebDavMeta,
  method: "GET" | "PUT" | "DELETE" | "HEAD" | "MKCOL",
  fileName: string,
  body: string | null = null,
) {
  const baseUrl = normalizeWebDavBaseUrl(meta.baseUrl);
  if (!baseUrl) throw new Error("WebDAV server URL is not configured");
  const username = normalizeText(meta.username);
  if (!username) throw new Error("WebDAV username is not configured");
  if (!meta.password) throw new Error("WebDAV password is not configured");

  const url = buildWebDavFileUrl(meta, fileName);
  const headers: Record<string, string> = {
    Authorization: toBasicAuthHeader(username, meta.password),
  };
  if (method === "PUT") {
    headers["Content-Type"] = "application/json; charset=utf-8";
  }
  return fetchWithTimeout(
    url,
    {
      method,
      headers,
      body: method === "PUT" ? (body ?? "") : undefined,
    },
    WEBDAV_REQUEST_TIMEOUT_MS,
    "WebDAV request",
  );
}

async function requestWebDavCollection(
  meta: WebDavMeta,
  method: "MKCOL",
  collectionUrl: string,
) {
  const username = normalizeText(meta.username);
  if (!username) throw new Error("WebDAV username is not configured");
  if (!meta.password) throw new Error("WebDAV password is not configured");

  return fetchWithTimeout(
    collectionUrl,
    {
      method,
      headers: {
        Authorization: toBasicAuthHeader(username, meta.password),
      },
    },
    WEBDAV_REQUEST_TIMEOUT_MS,
    "WebDAV request",
  );
}

export async function ensureWebDavRemoteDirectory(meta: WebDavMeta) {
  const collectionUrls = buildWebDavCollectionUrls(
    meta.baseUrl,
    meta.remotePath,
  );
  for (const collectionUrl of collectionUrls) {
    const response = await requestWebDavCollection(
      meta,
      "MKCOL",
      collectionUrl,
    );
    if ([200, 201, 204, 301, 302, 405].includes(response.status)) {
      continue;
    }
    throw new Error(`WebDAV directory preparation failed (${response.status})`);
  }
}

export function ensureWebDavMeta(state: LocalState) {
  if (!state.syncMeta) {
    state.syncMeta = {
      tagEnrichment: defaultTagEnrichmentMeta(),
      bidirectionalSync: defaultBidirectionalSyncMeta(),
      webdav: defaultWebDavMeta(),
      stage3Reconcile: defaultStage3ReconcileMeta(),
      favoritesJob: defaultFavoritesSyncJobMeta(),
    };
  }
  if (!state.syncMeta.webdav) {
    state.syncMeta.webdav = defaultWebDavMeta();
  }
  const meta = state.syncMeta.webdav;
  meta.baseUrl = normalizeText(meta.baseUrl);
  meta.username = normalizeText(meta.username);
  meta.password = String(meta.password ?? "");
  meta.remotePath = normalizeWebDavRemotePath(meta.remotePath);
  if (meta.enabled === undefined || meta.enabled === null) {
    meta.enabled = false;
  }
  return meta;
}

export function getWebDavSettings(meta: WebDavMeta) {
  return {
    enabled: meta.enabled,
    baseUrl: meta.baseUrl,
    username: meta.username,
    passwordSet: Boolean(meta.password),
    remotePath: meta.remotePath,
    lastTestAt: meta.lastTestAt,
    lastTestOk: meta.lastTestOk,
    lastError: meta.lastError,
    lastBackupAt: meta.lastBackupAt,
    lastBackupFile: meta.lastBackupFile,
    lastRestoreAt: meta.lastRestoreAt,
    updatedAt: meta.updatedAt,
  };
}

export function formatLocalCalendarDay(timestamp = now()) {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeBackupReminderRecord(value: unknown): BackupReminderRecord {
  const raw =
    value && typeof value === "object"
      ? (value as Partial<BackupReminderRecord>)
      : {};
  return {
    lastBackupAt: Math.max(0, toInt(raw.lastBackupAt, 0)),
    lastReminderDay: normalizeText(raw.lastReminderDay),
  };
}

export async function readBackupReminderRecord() {
  const storage = getExtensionStorageArea();
  if (!storage) return normalizeBackupReminderRecord(null);
  const stored = await storage.get(BACKUP_REMINDER_STORAGE_KEY);
  return normalizeBackupReminderRecord(stored[BACKUP_REMINDER_STORAGE_KEY]);
}

export async function patchBackupReminderRecord(
  patch: Partial<BackupReminderRecord>,
) {
  const storage = getExtensionStorageArea();
  if (!storage) return normalizeBackupReminderRecord(patch);
  const current = await readBackupReminderRecord();
  const next = normalizeBackupReminderRecord({ ...current, ...patch });
  await storage.set({ [BACKUP_REMINDER_STORAGE_KEY]: next });
  return next;
}

export function shouldShowExtensionBackupReminder(options: {
  hasData: boolean;
  now: number;
  lastBackupAt: number;
  lastReminderDay: string;
}) {
  if (!options.hasData) return false;
  if (options.lastReminderDay === formatLocalCalendarDay(options.now)) {
    return false;
  }
  return (
    options.lastBackupAt <= 0 ||
    options.now - options.lastBackupAt >= BACKUP_REMINDER_INTERVAL_MS
  );
}

export async function scheduleBackupReminderAlarm() {
  if (!chrome.alarms?.create) return;
  if (typeof chrome.alarms.get === "function") {
    const existing = await invokeExtensionApi<chrome.alarms.Alarm | undefined>(
      chrome.alarms,
      "get",
      [BACKUP_REMINDER_ALARM],
    );
    if (existing) return;
  }
  chrome.alarms.create(BACKUP_REMINDER_ALARM, {
    delayInMinutes: 1,
    periodInMinutes: BACKUP_REMINDER_CHECK_INTERVAL_MINUTES,
  });
}

export async function checkAndNotifyBackupReminder() {
  const state = await readState();
  const record = await readBackupReminderRecord();
  const timestamp = now();
  if (
    !shouldShowExtensionBackupReminder({
      hasData:
        state.videos.some((video) => video.deletedAt === null) ||
        state.comments.some((comment) => comment.deletedAt == null) ||
        state.articles.some((article) => article.deletedAt == null),
      now: timestamp,
      lastBackupAt: record.lastBackupAt,
      lastReminderDay: record.lastReminderDay,
    })
  ) {
    return false;
  }

  await patchBackupReminderRecord({
    lastReminderDay: formatLocalCalendarDay(timestamp),
  });
  chrome.notifications?.create?.(BACKUP_REMINDER_NOTIFICATION_ID, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/128.png"),
    title: chrome.i18n?.getUILanguage?.().toLowerCase().startsWith("zh")
      ? "BiliShelf 建议定期备份"
      : "BiliShelf backup reminder",
    message: chrome.i18n?.getUILanguage?.().toLowerCase().startsWith("zh")
      ? "本地已有收藏数据，建议现在导出一次 JSON 完整备份。"
      : "You have local saved data. Export a complete JSON backup now.",
    priority: 1,
  });
  return true;
}
