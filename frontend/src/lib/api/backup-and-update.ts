import { request } from "./client";

export type ExtensionUpdateStatus = {
  currentVersion: string;
  channel: "chrome" | "edge" | "firefox";
  checkedAt: number | null;
  lastError: string | null;
  storeVersion: string | null;
  storeUrl: string | null;
  githubVersion: string | null;
  githubLabel: string | null;
  githubUrl: string;
  latestVersion: string;
  latestLabel: string;
  updateAvailable: boolean;
  ignored: boolean;
  ignoredVersion: string | null;
  hasActionableUpdate: boolean;
  autoCheckEnabled: boolean;
  publishedAt: number | null;
  releaseNotes: string | null;
  downloadUrl: string | null;
  storeUpdateAvailable: boolean;
  githubUpdateAvailable: boolean;
  storePending: boolean;
  preferredSource: "store" | "github";
  preferredUrl: string;
  repositoryUrl: string;
  releasesUrl: string;
  notice: {
    previousVersion: string;
    currentVersion: string;
    installedAt: number;
  } | null;
};

export type WebDavSettings = {
  enabled: boolean;
  baseUrl: string;
  username: string;
  passwordSet: boolean;
  remotePath: string;
  lastTestAt: number | null;
  lastTestOk: boolean;
  lastError: string | null;
  lastBackupAt: number | null;
  lastBackupFile: string | null;
  lastRestoreAt: number | null;
  updatedAt: number;
};

export type ExportLibraryResult = {
  format: "json" | "csv";
  filename: string;
  mimeType: string;
  content: string;
  summary: {
    folders: number;
    videos: number;
    tags: number;
    comments: number;
    articles: number;
    followedUps: number;
  };
};

export type ImportLibraryPayload = {
  format: "json" | "csv";
  content: string;
};

export type ImportLibraryResult = {
  ok: true;
  summary: {
    videosUpserted: number;
    folderLinksAdded: number;
    tagsBound: number;
    foldersCreated: number;
    tagsCreated: number;
    rowsSkipped: number;
    commentsUpserted: number;
    commentsSkipped: number;
    articlesUpserted: number;
    articlesSkipped: number;
    followedUpsUpserted: number;
  };
  importedAt: number;
};

export async function fetchExtensionUpdateStatus() {
  return request<ExtensionUpdateStatus>("/app/update/status");
}

export async function checkExtensionUpdate() {
  return request<ExtensionUpdateStatus>("/app/update/check", {
    method: "POST",
  });
}

export async function acknowledgeExtensionUpdateNotice() {
  return request<ExtensionUpdateStatus>("/app/update/acknowledge", {
    method: "POST",
  });
}

export async function dismissExtensionUpdate(version?: string | null) {
  return request<ExtensionUpdateStatus>("/app/update/dismiss", {
    method: "POST",
    body: JSON.stringify(version ? { version } : {}),
  });
}

export async function clearDismissedExtensionUpdate() {
  return request<ExtensionUpdateStatus>("/app/update/clear-dismiss", {
    method: "POST",
  });
}

export async function updateExtensionUpdateSettings(payload: {
  autoCheckEnabled: boolean;
}) {
  return request<ExtensionUpdateStatus>("/app/update/settings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchWebDavSettings() {
  return request<WebDavSettings>("/backup/webdav/settings");
}

export async function markBackupReminderBackupCompleted(
  timestamp = Date.now(),
  options?: { migration?: boolean },
) {
  return request<{ ok: true; lastBackupAt: number; lastReminderDay: string }>(
    "/backup/reminder/backup-completed",
    {
      method: "POST",
      body: JSON.stringify({
        timestamp,
        migration: options?.migration === true,
      }),
    },
  );
}

export async function markBackupReminderShown() {
  return request<{ ok: true; lastBackupAt: number; lastReminderDay: string }>(
    "/backup/reminder/shown",
    { method: "POST" },
  );
}

export async function updateWebDavSettings(payload: {
  enabled?: boolean;
  baseUrl?: string;
  username?: string;
  password?: string;
  remotePath?: string;
}) {
  return request<{ ok: true } & WebDavSettings>("/backup/webdav/settings", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function testWebDavConnection() {
  return request<{ ok: true } & WebDavSettings>("/backup/webdav/test", {
    method: "POST",
  });
}

export async function uploadWebDavBackup() {
  return request<
    {
      ok: true;
      latestFileName: string;
      snapshotFileName: string;
      summary: {
        folders: number;
        videos: number;
        tags: number;
        comments: number;
        articles: number;
        followedUps: number;
      };
    } & WebDavSettings
  >("/backup/webdav/upload", {
    method: "POST",
  });
}

export async function downloadWebDavBackup(payload?: { fileName?: string }) {
  return request<{
    ok: true;
    fileName: string;
    mimeType: string;
    content: string;
  }>("/backup/webdav/download", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export async function restoreWebDavBackup(payload?: { fileName?: string }) {
  return request<{
    ok: true;
    fileName: string;
    summary: {
      videosUpserted: number;
      folderLinksAdded: number;
      tagsBound: number;
      foldersCreated: number;
      tagsCreated: number;
      rowsSkipped: number;
      commentsUpserted: number;
      commentsSkipped: number;
      articlesUpserted: number;
      articlesSkipped: number;
      followedUpsUpserted: number;
    };
    restoredAt: number;
    webdav: WebDavSettings;
  }>("/backup/webdav/restore", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export async function exportLibrary(format: "json" | "csv") {
  const params = new URLSearchParams();
  params.set("format", format);
  return request<ExportLibraryResult>(`/export?${params.toString()}`);
}

export async function importLibrary(payload: ImportLibraryPayload) {
  return request<ImportLibraryResult>("/import", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
