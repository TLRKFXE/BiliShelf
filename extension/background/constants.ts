export const DB_NAME = "bilishelf-local-db";
export const DB_VERSION = 1;
export const STORE_NAME = "kv";
export const STATE_KEY = "state";
export const MESSAGE_TYPE = "BILISHELF_LOCAL_API";

export const BILI_NAV_API = "https://api.bilibili.com/x/web-interface/nav";
export const BILI_FOLDERS_API =
  "https://api.bilibili.com/x/v3/fav/folder/created/list-all";
export const BILI_FOLDER_VIDEOS_API =
  "https://api.bilibili.com/x/v3/fav/resource/list";
export const BILI_VIEW_API = "https://api.bilibili.com/x/web-interface/view";
export const BILI_ARCHIVE_TAGS_API =
  "https://api.bilibili.com/x/tag/archive/tags";
export const BILI_FOLLOWING_UPS_API =
  "https://api.bilibili.com/x/relation/followings";
export const BILI_ORIGIN = "https://www.bilibili.com";

export const BLOCKED_SYSTEM_TAGS = new Set(["uncategorized", "未分类"]);
export const DEFAULT_COVER = "https://i0.hdslb.com/bfs/archive/placeholder.jpg";
export const PAGE_FETCH_MESSAGE_TYPE = "BILISHELF_PAGE_FETCH_JSON";

export const TAG_ENRICH_ALARM = "bilishelf-tag-enrich";
export const AI_ORGANIZER_ALARM = "bilishelf-ai-organizer";
export const STAGE3_RECONCILE_ALARM = "bilishelf-stage3-reconcile";
export const FAVORITES_SYNC_RETRY_ALARM = "bilishelf-favorites-sync-retry";

export const BACKUP_REMINDER_ALARM = "bilishelf-backup-reminder";
export const BACKUP_REMINDER_NOTIFICATION_ID = "bilishelf-backup-reminder";
export const BACKUP_REMINDER_STORAGE_KEY = "bilishelf-backup-reminder-v1";
export const BACKUP_REMINDER_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
export const BACKUP_REMINDER_CHECK_INTERVAL_MINUTES = 60;

export const EXTENSION_UPDATE_ALARM = "bilishelf-extension-update-check";
export const EXTENSION_UPDATE_NOTIFICATION_ID = "bilishelf-extension-update";
// v3 drops cached metadata produced by the old release-channels source.
export const EXTENSION_UPDATE_STATE_KEY = "extension-update-state-v3";
export const EXTENSION_UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const EXTENSION_UPDATE_CHECK_INTERVAL_MINUTES = 24 * 60;
export const EXTENSION_UPDATE_README_URL =
  "https://raw.githubusercontent.com/TLRKFXE/BiliShelf/main/README.md";
export const EXTENSION_UPDATE_README_MIRROR_URLS = [
  "https://cdn.jsdelivr.net/gh/TLRKFXE/BiliShelf@main/README.md",
  "https://fastly.jsdelivr.net/gh/TLRKFXE/BiliShelf@main/README.md",
  "https://gh-proxy.com/https://raw.githubusercontent.com/TLRKFXE/BiliShelf/main/README.md",
  EXTENSION_UPDATE_README_URL,
];
export const EXTENSION_UPDATE_GITHUB_API_URL =
  "https://api.github.com/repos/TLRKFXE/BiliShelf/releases/latest";
export const EXTENSION_UPDATE_GITHUB_PROXY_API_URL =
  "https://gh-proxy.com/https://api.github.com/repos/TLRKFXE/BiliShelf/releases/latest";
export const EXTENSION_UPDATE_GITHUB_ATOM_URL =
  "https://github.com/TLRKFXE/BiliShelf/releases.atom";
export const EXTENSION_UPDATE_GITHUB_PROXY_ATOM_URL =
  "https://gh-proxy.com/https://github.com/TLRKFXE/BiliShelf/releases.atom";
export const EXTENSION_UPDATE_GITHUB_CDN_PACKAGE_URL =
  "https://cdn.jsdelivr.net/gh/TLRKFXE/BiliShelf@main/extension/package.json";
export const EXTENSION_UPDATE_REQUEST_TIMEOUT_MS = 12_000;
export const GITHUB_REPOSITORY_URL = "https://github.com/TLRKFXE/BiliShelf";
export const GITHUB_RELEASES_URL = `${GITHUB_REPOSITORY_URL}/releases`;

export const TAG_ENRICH_BATCH_SIZE_MIN = 1;
export const TAG_ENRICH_BATCH_SIZE_DEFAULT = 5;
export const TAG_ENRICH_BATCH_SIZE_MAX = 10;
export const TAG_ENRICH_INTERVAL_SECONDS_MIN = 20;
export const TAG_ENRICH_INTERVAL_SECONDS_DEFAULT = 20;
export const TAG_ENRICH_INTERVAL_SECONDS_MAX = 300;
// Kept as named defaults for compatibility with existing task diagnostics/tests.
export const TAG_ENRICH_BATCH_SIZE = TAG_ENRICH_BATCH_SIZE_DEFAULT;
export const TAG_ENRICH_BATCH_DELAY_MIN_MS =
  TAG_ENRICH_INTERVAL_SECONDS_DEFAULT * 1000;
export const TAG_ENRICH_BATCH_DELAY_JITTER_MS = 10_000;
export const TAG_ENRICH_RESTORE_DELAY_MS = 5_000;

export const AI_ORGANIZER_TASK_KEY = "ai-organizer-task-v1";
export const AI_ORGANIZER_SNAPSHOT_PREFIX = "ai-organizer-snapshot-v1:";
export const AI_ORGANIZER_BATCH_DELAY_MS = 1_500;
export const AI_ORGANIZER_MAX_RETRY_ATTEMPTS = 3;
export const AI_ORGANIZER_REQUEST_TIMEOUT_MS = 90_000;
export const AI_ORGANIZER_WATCHDOG_GRACE_MS = 2_000;

export const STAGE3_RECONCILE_DEFAULT_INTERVAL_MINUTES = 30;
export const STAGE3_RECONCILE_RETRY_DELAY_MINUTES = 5;
export const STAGE3_RECONCILE_RISK_DELAY_MINUTES = 20;

export const TAG_SYNC_ENABLED = true;
export const AI_CATEGORIES_ENABLED = false;

export const BILI_FETCH_TIMEOUT_MS = 18_000;
export const BILI_META_API_GAP_MS = 280;
export const BILI_META_API_GAP_JITTER_MS = 100;
export const REMOTE_FOLDERS_CACHE_TTL_MS = 5 * 60 * 1000;
export const ALLOW_PAGE_CONTEXT_FALLBACK = false;

export const WEBDAV_REQUEST_TIMEOUT_MS = 45_000;
export const WEBDAV_LATEST_FILE_NAME = "bilishelf-latest.json";
export const WEBDAV_MAX_DOWNLOAD_SIZE = 30 * 1024 * 1024;

export const SLOW_API_THRESHOLD_MS = 400;
export const INVALID_VIDEO_RECOVERY_API = "https://www.biliplus.com/api/view";
export const INVALID_VIDEO_RECOVERY_TIMEOUT_MS = 15_000;
export const INVALID_VIDEO_RECOVERY_GAP_MS = 1_200;

export const BILI_FOLLOWING_UPS_PAGE_SIZE = 50;
export const BILI_FOLLOWING_UPS_PAGE_GAP_MS = 900;
export const REMOTE_FAVORITE_ORDER_FALLBACK_BASE_MS = 1_000_000_000_000;
