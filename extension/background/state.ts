import { normalizeAiState } from "../shared/ai-state.js";
import { normalizeStoredFavoriteArticle } from "../shared/article-favorite.js";
import { normalizeFavoriteComment } from "../shared/comment-favorite.js";
import { normalizeVideoPartition } from "../shared/export-video-metadata.js";
import { normalizeBiliSpaceUrl } from "../shared/library-export.js";
import {
  DB_NAME,
  DB_VERSION,
  STATE_KEY,
  STORE_NAME,
} from "./constants.ts";
import {
  defaultState,
  normalizeBiliDeleteToLocalEnabled,
  normalizeBiliToLocalEnabled,
  normalizeFavoritesSyncJobMeta,
  normalizeFavoritesSyncSummary,
  normalizeTagEnrichmentMeta,
  normalizeText,
  now,
  toInt,
  toIntOrNull,
} from "./helpers.ts";
import type {
  ApiResult,
  ArticleFolderRecord,
  FavoriteArticleRecord,
  FavoriteCommentRecord,
  FolderRecord,
  FollowedUpRecord,
  LocalState,
  LocalStateIndexes,
  VideoRecord,
} from "./types.ts";

let dbPromise: Promise<IDBDatabase> | null = null;
let cachedState: LocalState | null = null;
let stateRevision = 0;
let cachedIndexes: { revision: number; value: LocalStateIndexes } | null = null;
const videoQueryResultCache = new Map<
  string,
  { revision: number; ids: number[] }
>();
let stateQueue: Promise<void> = Promise.resolve();

export function getCachedStateSnapshot() {
  return {
    cachedState,
    stateRevision,
    cachedIndexes,
    videoQueryResultCache,
  };
}

export function setCachedIndexesSnapshot(
  value: { revision: number; value: LocalStateIndexes } | null,
) {
  cachedIndexes = value;
}

export function ok(data: unknown, status = 200): ApiResult {
  return { ok: true, status, data };
}

export function fail(status: number, error: string): ApiResult {
  return { ok: false, status, error };
}

export function openDatabase() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error("IndexedDB open failed"));
  });

  return dbPromise;
}

export function cloneStoredValue<T>(value: T): T {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function readStoredValue<T>(key: string): Promise<T | null> {
  const db = await openDatabase();
  return new Promise<T | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).get(key);
    request.onsuccess = () => {
      const record = request.result as { key: string; value: T } | undefined;
      resolve(record?.value ?? null);
    };
    request.onerror = () =>
      reject(request.error || new Error(`Read ${key} failed`));
  });
}

export async function writeStoredValues(
  records: Array<{ key: string; value: unknown }>,
) {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    for (const record of records) store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("IndexedDB write failed"));
    tx.onabort = () =>
      reject(tx.error || new Error("IndexedDB write was aborted"));
  });
}

export async function deleteStoredValue(key: string) {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error(`Delete ${key} failed`));
    tx.onabort = () =>
      reject(tx.error || new Error(`Delete ${key} was aborted`));
  });
}

function invalidateCaches(state: LocalState) {
  cachedState = state;
  stateRevision += 1;
  cachedIndexes = null;
  videoQueryResultCache.clear();
}

export async function writeStateAndStoredValue(
  state: LocalState,
  key: string,
  value: unknown,
) {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put({ key: STATE_KEY, value: state });
    store.put({ key, value });
    tx.oncomplete = () => {
      invalidateCaches(state);
      resolve();
    };
    tx.onerror = () =>
      reject(tx.error || new Error("Library transaction failed"));
    tx.onabort = () =>
      reject(tx.error || new Error("Library transaction was aborted"));
  });
}

function normalizeStoredFavoriteComment(
  raw: unknown,
  fallbackId: number,
): FavoriteCommentRecord | null {
  try {
    const source = (raw ?? {}) as Partial<FavoriteCommentRecord>;
    const timestamp = now();
    const normalized = normalizeFavoriteComment(source, timestamp);
    const savedAt = Math.max(0, toInt(source.savedAt, timestamp));
    return {
      ...normalized,
      id: Math.max(1, toInt(source.id, fallbackId)),
      savedAt,
      updatedAt: Math.max(savedAt, toInt(source.updatedAt, savedAt)),
      deletedAt: toIntOrNull(source.deletedAt),
    };
  } catch {
    return null;
  }
}

function normalizeStoredArticleFolder(
  raw: unknown,
  fallbackId: number,
): ArticleFolderRecord | null {
  const source = (raw ?? {}) as Partial<ArticleFolderRecord>;
  const name = normalizeText(source.name);
  if (!name) return null;
  const id = Math.max(1, toInt(source.id, fallbackId));
  const createdAt = Math.max(0, toInt(source.createdAt, now()));
  return {
    id,
    name,
    description: normalizeText(source.description) || null,
    groupName: normalizeText(source.groupName) || null,
    sortOrder: Math.max(1, toInt(source.sortOrder, fallbackId)),
    deletedAt: toIntOrNull(source.deletedAt),
    createdAt,
    updatedAt: Math.max(createdAt, toInt(source.updatedAt, createdAt)),
  };
}

export async function readState() {
  if (cachedState) return cachedState;
  const db = await openDatabase();
  return new Promise<LocalState>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(STATE_KEY);

    request.onsuccess = () => {
      const record = request.result as
        | { key: string; value: LocalState }
        | undefined;
      if (!record?.value) {
        cachedState = defaultState();
        stateRevision += 1;
        resolve(cachedState);
        return;
      }

      const raw = record.value as Partial<LocalState>;
      const base = defaultState();
      const comments = (raw.comments ?? [])
        .map((comment, index) =>
          normalizeStoredFavoriteComment(comment, index + 1),
        )
        .filter((comment): comment is FavoriteCommentRecord =>
          Boolean(comment),
        );
      const nextCommentId = comments.reduce(
        (maximum, comment) => Math.max(maximum, comment.id + 1),
        1,
      );
      const hasStoredArticleFolders = Object.prototype.hasOwnProperty.call(
        raw,
        "articleFolders",
      );
      let articleFolders = (raw.articleFolders ?? [])
        .map((folder, index) => normalizeStoredArticleFolder(folder, index + 1))
        .filter((folder): folder is ArticleFolderRecord => Boolean(folder));
      if (!hasStoredArticleFolders) {
        const legacyFolderIds = new Set(
          (raw.articles ?? []).flatMap((article) =>
            Array.isArray(article.folderIds)
              ? article.folderIds.map((id) => toInt(id)).filter((id) => id > 0)
              : [],
          ),
        );
        articleFolders = (raw.folders ?? [])
          .filter((folder) => legacyFolderIds.has(toInt(folder.id)))
          .map((folder, index) =>
            normalizeStoredArticleFolder(
              {
                id: toInt(folder.id),
                name: folder.name,
                description: folder.description,
                groupName: folder.groupName,
                sortOrder: index + 1,
                deletedAt: null,
                createdAt: folder.createdAt,
                updatedAt: folder.updatedAt,
              },
              index + 1,
            ),
          )
          .filter((folder): folder is ArticleFolderRecord => Boolean(folder));
      }
      const articleFolderIds = new Set(
        articleFolders
          .filter((folder) => folder.deletedAt === null)
          .map((folder) => folder.id),
      );
      const articles = (raw.articles ?? [])
        .map((article, index) => {
          const normalizedArticle = normalizeStoredFavoriteArticle(
            article,
            index + 1,
            now(),
          );
          return normalizedArticle
            ? {
                ...normalizedArticle,
                deletedAt: toIntOrNull(
                  (article as Partial<FavoriteArticleRecord>).deletedAt,
                ),
              }
            : null;
        })
        .map((article) =>
          article
            ? {
                ...article,
                folderIds: article.folderIds.filter((id) =>
                  articleFolderIds.has(id),
                ),
              }
            : article,
        )
        .filter((article): article is FavoriteArticleRecord =>
          Boolean(article),
        );
      const nextArticleId = articles.reduce(
        (maximum, article) => Math.max(maximum, article.id + 1),
        1,
      );
      const normalized: LocalState = {
        counters: {
          folder: raw.counters?.folder ?? base.counters.folder,
          articleFolder: Math.max(
            raw.counters?.articleFolder ?? 1,
            articleFolders.reduce(
              (maximum, folder) => Math.max(maximum, folder.id + 1),
              1,
            ),
          ),
          video: raw.counters?.video ?? base.counters.video,
          folderItem: raw.counters?.folderItem ?? base.counters.folderItem,
          tag: raw.counters?.tag ?? base.counters.tag,
          videoTag: raw.counters?.videoTag ?? base.counters.videoTag,
          comment: Math.max(raw.counters?.comment ?? 1, nextCommentId),
          article: Math.max(raw.counters?.article ?? 1, nextArticleId),
        },
        folders: (raw.folders ?? []).map((folder) => ({
          ...folder,
          groupName:
            normalizeText((folder as Partial<FolderRecord>).groupName) || null,
          remoteMediaId:
            folder.remoteMediaId === null || folder.remoteMediaId === undefined
              ? null
              : toInt(folder.remoteMediaId),
        })),
        articleFolders,
        videos: (raw.videos ?? []).map((video) => ({
          ...video,
          partition: normalizeVideoPartition(
            (video as Partial<VideoRecord>).partition,
          ),
          uploaderSpaceUrl: normalizeBiliSpaceUrl(
            (video as Partial<VideoRecord>).uploaderSpaceUrl,
          ),
        })),
        folderItems: raw.folderItems ?? [],
        tags: raw.tags ?? [],
        videoTags: raw.videoTags ?? [],
        followedUps: (raw.followedUps ?? [])
          .map((item, index) => ({
            uid: toInt((item as Partial<FollowedUpRecord>).uid),
            name: normalizeText((item as Partial<FollowedUpRecord>).name),
            avatarUrl: normalizeText(
              (item as Partial<FollowedUpRecord>).avatarUrl,
            ),
            spaceUrl:
              normalizeBiliSpaceUrl(
                (item as Partial<FollowedUpRecord>).spaceUrl,
                (item as Partial<FollowedUpRecord>).uid,
              ) || "",
            sortOrder: Math.max(
              0,
              toInt((item as Partial<FollowedUpRecord>).sortOrder, index),
            ),
            importedAt: Math.max(
              0,
              toInt((item as Partial<FollowedUpRecord>).importedAt, 0),
            ),
            updatedAt: Math.max(
              0,
              toInt((item as Partial<FollowedUpRecord>).updatedAt, 0),
            ),
          }))
          .filter((item) => item.uid > 0 && item.name),
        comments,
        articles,
        syncMeta: {
          tagEnrichment: normalizeTagEnrichmentMeta(
            raw.syncMeta?.tagEnrichment,
          ),
          bidirectionalSync: {
            biliToLocalEnabled: normalizeBiliToLocalEnabled(
              raw.syncMeta?.bidirectionalSync?.biliToLocalEnabled,
            ),
            biliDeleteToLocalEnabled: normalizeBiliDeleteToLocalEnabled(
              raw.syncMeta?.bidirectionalSync?.biliDeleteToLocalEnabled,
            ),
            localToBiliEnabled: false,
            updatedAt: toInt(
              raw.syncMeta?.bidirectionalSync?.updatedAt,
              base.syncMeta.bidirectionalSync.updatedAt,
            ),
          },
          webdav: {
            enabled: Boolean(raw.syncMeta?.webdav?.enabled),
            baseUrl: normalizeText(raw.syncMeta?.webdav?.baseUrl),
            username: normalizeText(raw.syncMeta?.webdav?.username),
            password: String(raw.syncMeta?.webdav?.password ?? ""),
            remotePath:
              normalizeText(raw.syncMeta?.webdav?.remotePath) || "bilishelf",
            lastTestAt: toIntOrNull(raw.syncMeta?.webdav?.lastTestAt),
            lastTestOk: Boolean(raw.syncMeta?.webdav?.lastTestOk),
            lastError: normalizeText(raw.syncMeta?.webdav?.lastError) || null,
            lastBackupAt: toIntOrNull(raw.syncMeta?.webdav?.lastBackupAt),
            lastBackupFile:
              normalizeText(raw.syncMeta?.webdav?.lastBackupFile) || null,
            lastRestoreAt: toIntOrNull(raw.syncMeta?.webdav?.lastRestoreAt),
            updatedAt: toInt(
              raw.syncMeta?.webdav?.updatedAt,
              base.syncMeta.webdav.updatedAt,
            ),
          },
          stage3Reconcile: {
            enabled: raw.syncMeta?.stage3Reconcile?.enabled !== false,
            intervalMinutes: Math.max(
              5,
              toInt(
                raw.syncMeta?.stage3Reconcile?.intervalMinutes,
                base.syncMeta.stage3Reconcile.intervalMinutes,
              ),
            ),
            cursorAfterRemoteMediaId: Math.max(
              0,
              toInt(raw.syncMeta?.stage3Reconcile?.cursorAfterRemoteMediaId, 0),
            ),
            nextRunAt: toIntOrNull(raw.syncMeta?.stage3Reconcile?.nextRunAt),
            running: false,
            lastRunAt: toIntOrNull(raw.syncMeta?.stage3Reconcile?.lastRunAt),
            lastError:
              normalizeText(raw.syncMeta?.stage3Reconcile?.lastError) || null,
            lastRemoteMediaId: toIntOrNull(
              raw.syncMeta?.stage3Reconcile?.lastRemoteMediaId,
            ),
            lastSummary: normalizeFavoritesSyncSummary(
              raw.syncMeta?.stage3Reconcile?.lastSummary,
            ),
          },
          favoritesJob: normalizeFavoritesSyncJobMeta(
            raw.syncMeta?.favoritesJob,
          ),
        },
        ai: normalizeAiState(raw.ai, base.ai.updatedAt),
      };
      cachedState = normalized;
      stateRevision += 1;
      resolve(cachedState);
    };
    request.onerror = () =>
      reject(request.error || new Error("Read state failed"));
  });
}

export async function writeState(state: LocalState) {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put({ key: STATE_KEY, value: state });

    tx.oncomplete = () => {
      invalidateCaches(state);
      resolve();
    };
    tx.onerror = () => reject(tx.error || new Error("Write state failed"));
    tx.onabort = () => reject(tx.error || new Error("Write state was aborted"));
  });
}

export function withState<T>(
  mutate: (state: LocalState) => Promise<T> | T,
  persist: boolean,
) {
  const task = stateQueue.then(async () => {
    const state = await readState();
    const result = await mutate(state);
    if (persist) {
      await writeState(state);
    }
    return result;
  });

  stateQueue = task.then(
    () => undefined,
    () => undefined,
  );

  return task;
}
