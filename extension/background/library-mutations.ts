import { normalizeFavoriteArticle } from "../shared/article-favorite.js";
import { normalizeFavoriteComment } from "../shared/comment-favorite.js";
import { normalizeVideoPartition } from "../shared/export-video-metadata.js";
import { normalizeBiliSpaceUrl } from "../shared/library-export.js";
import type { RemoteFolder } from "./bili-client.ts";
import {
  normalizeBiliVideoUrl,
  normalizeBvidKey,
  normalizeKey,
  normalizeText,
  now,
  paginate,
  toInt,
  toIntOrNull,
} from "./helpers.ts";
import {
  activeArticleFolders,
  activeFolders,
  ensureTag,
  ensureVideoTag,
  folderItemExists,
  mapVideo,
  removeVideoCompletely,
} from "./library-index.ts";
import { fail, ok } from "./state.ts";
import type {
  ApiResult,
  ArticleFolderRecord,
  FavoriteArticleRecord,
  FavoriteCommentRecord,
  FolderRecord,
  LocalState,
  VideoRecord,
} from "./types.ts";

export function ensureLocalFolderByRemoteId(
  state: LocalState,
  remoteFolder: RemoteFolder,
) {
  const timestamp = now();
  const byRemote = state.folders.find(
    (folder) => folder.remoteMediaId === remoteFolder.remoteId,
  );
  if (byRemote) {
    byRemote.name = remoteFolder.title || byRemote.name;
    byRemote.deletedAt = null;
    byRemote.updatedAt = timestamp;
    return byRemote;
  }

  const byName = state.folders.find(
    (folder) => normalizeKey(folder.name) === normalizeKey(remoteFolder.title),
  );
  if (byName) {
    byName.remoteMediaId = remoteFolder.remoteId;
    byName.deletedAt = null;
    byName.updatedAt = timestamp;
    return byName;
  }

  const created: FolderRecord = {
    id: state.counters.folder++,
    name: remoteFolder.title,
    description: "Synced from Bilibili",
    remoteMediaId: remoteFolder.remoteId,
    sortOrder: activeFolders(state).length + 1,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  state.folders.push(created);
  return created;
}

export function isFavoriteFolderFlagged(raw: Record<string, unknown>) {
  const candidates = [
    raw.fav_state,
    raw.favState,
    raw.is_fav,
    raw.favored,
    raw.state,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "boolean") return candidate;
    if (typeof candidate === "number") return candidate > 0;
    if (typeof candidate === "string") {
      const normalized = candidate.trim().toLowerCase();
      if (normalized === "true") return true;
      if (normalized === "false") return false;
      const parsed = Number(normalized);
      if (Number.isFinite(parsed)) return parsed > 0;
    }
  }
  return false;
}

export function listVideoFinalFolders(state: LocalState, videoId: number) {
  return state.folderItems
    .filter((item) => item.videoId === videoId)
    .map((item) => state.folders.find((folder) => folder.id === item.folderId))
    .filter(
      (folder): folder is FolderRecord => !!folder && folder.deletedAt === null,
    )
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .map((folder) => ({ id: folder.id, name: folder.name }));
}

export function saveVideoSelectionToState(
  state: LocalState,
  body: Record<string, unknown>,
): ApiResult {
  const bvid = normalizeText(body.bvid);
  const title = normalizeText(body.title);
  const bvidUrl = normalizeBiliVideoUrl(body.bvidUrl, bvid);
  if (!bvid || !title || !bvidUrl) {
    return fail(400, "Video payload is incomplete");
  }

  const folderIds = Array.isArray(body.folderIds)
    ? body.folderIds.map((id) => toInt(id))
    : [];
  const uniqueFolderIds = Array.from(new Set(folderIds.filter((id) => id > 0)));
  const activeFolderIdSet = new Set(
    activeFolders(state).map((folder) => folder.id),
  );
  const validFolderIds = uniqueFolderIds.filter((id) =>
    activeFolderIdSet.has(id),
  );
  const existed = state.videos.find(
    (video) => normalizeBvidKey(video.bvid) === normalizeBvidKey(bvid),
  );
  if (validFolderIds.length === 0 && !existed) {
    return fail(400, "At least one folder is required");
  }

  const timestamp = now();
  const video: VideoRecord = existed || {
    id: state.counters.video++,
    bvid,
    title,
    coverUrl: normalizeText(body.coverUrl),
    uploader: normalizeText(body.uploader),
    uploaderSpaceUrl: normalizeBiliSpaceUrl(body.uploaderSpaceUrl),
    description: normalizeText(body.description),
    partition: normalizeVideoPartition(body.partition),
    publishAt: toIntOrNull(body.publishAt),
    bvidUrl,
    isInvalid: false,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  video.bvid = bvid;
  video.title = title;
  video.coverUrl = normalizeText(body.coverUrl);
  video.uploader = normalizeText(body.uploader);
  video.uploaderSpaceUrl = normalizeBiliSpaceUrl(body.uploaderSpaceUrl);
  video.description = normalizeText(body.description);
  video.partition = normalizeVideoPartition(body.partition);
  video.publishAt = toIntOrNull(body.publishAt);
  video.bvidUrl = bvidUrl;
  video.isInvalid = Boolean(body.isInvalid);
  video.deletedAt = null;
  video.updatedAt = timestamp;

  if (!existed) {
    state.videos.push(video);
  }

  const addedFolderIds: number[] = [];
  const existingFolderIds: number[] = [];
  for (const folderId of validFolderIds) {
    if (folderItemExists(state, folderId, video.id)) {
      existingFolderIds.push(folderId);
      continue;
    }
    state.folderItems.push({
      id: state.counters.folderItem++,
      folderId,
      videoId: video.id,
      addedAt: timestamp,
    });
    addedFolderIds.push(folderId);
  }

  const validFolderIdSet = new Set(validFolderIds);
  const removedFolderIds: number[] = [];
  state.folderItems = state.folderItems.filter((item) => {
    if (item.videoId !== video.id) return true;
    if (validFolderIdSet.has(item.folderId)) return true;
    if (!removedFolderIds.includes(item.folderId)) {
      removedFolderIds.push(item.folderId);
    }
    return false;
  });

  const customTags = Array.isArray(body.customTags) ? body.customTags : [];
  const systemTags = Array.isArray(body.systemTags) ? body.systemTags : [];
  for (const tagName of customTags) {
    const tag = ensureTag(state, tagName, "custom");
    if (tag) ensureVideoTag(state, video.id, tag.id);
  }
  for (const tagName of systemTags) {
    const tag = ensureTag(state, tagName, "system");
    if (tag) ensureVideoTag(state, video.id, tag.id);
  }

  const finalFolders = listVideoFinalFolders(state, video.id);
  const finalFolderIds = finalFolders.map((folder) => folder.id);
  const deleted = finalFolderIds.length === 0;
  if (deleted) {
    removeVideoCompletely(state, video.id);
  }

  return ok(
    {
      video: mapVideo(state, video),
      created: !existed,
      deleted,
      addedFolderIds,
      existingFolderIds,
      removedFolderIds,
      finalFolderIds,
      finalFolders,
    },
    existed ? 200 : 201,
  );
}

export function queryFavoriteComments(
  state: LocalState,
  params: URLSearchParams,
) {
  const keyword = normalizeText(params.get("q")).toLocaleLowerCase();
  const items = state.comments
    .filter((comment) => comment.deletedAt == null)
    .filter((comment) => {
      if (!keyword) return true;
      return [
        comment.content,
        comment.authorName,
        comment.replyToName,
        comment.videoTitle,
        comment.bvid,
      ].some((value) =>
        normalizeText(value).toLocaleLowerCase().includes(keyword),
      );
    })
    .sort((left, right) => right.savedAt - left.savedAt || right.id - left.id);
  return paginate(items, params.get("page"), params.get("pageSize"));
}

export function queryFavoriteArticles(
  state: LocalState,
  params: URLSearchParams,
) {
  state.articles ??= [];
  const keyword = normalizeText(params.get("q")).toLocaleLowerCase();
  const folderId = params.get("folderId") ? toInt(params.get("folderId")) : 0;
  const items = state.articles
    .filter((article) => article.deletedAt == null)
    .filter((article) => {
      if (folderId > 0 && !(article.folderIds ?? []).includes(folderId)) {
        return false;
      }
      if (!keyword) return true;
      return [
        article.title,
        article.summary,
        article.content,
        article.authorName,
        article.opusId,
        article.cvId,
        article.origAuthorName,
        article.origContent,
        article.embeddedVideo?.bvid,
        article.embeddedVideo?.title,
      ].some((value) =>
        normalizeText(value).toLocaleLowerCase().includes(keyword),
      );
    })
    .sort((left, right) => right.savedAt - left.savedAt || right.id - left.id);
  return paginate(items, params.get("page"), params.get("pageSize"));
}

export function toggleFavoriteArticle(state: LocalState, raw: unknown) {
  state.articles ??= [];
  const normalized = normalizeFavoriteArticle(raw, now());
  const existing = state.articles.find(
    (article) => article.sourceKey === normalized.sourceKey,
  );
  if (existing && existing.deletedAt == null) {
    moveFavoriteArticleToTrash(state, existing.id);
    return { saved: false, article: existing };
  }
  if (existing) {
    const timestamp = now();
    Object.assign(existing, normalized, {
      id: existing.id,
      savedAt: existing.savedAt,
      updatedAt: timestamp,
      deletedAt: null,
    });
    return { saved: true, article: existing };
  }
  const timestamp = now();
  const article: FavoriteArticleRecord = {
    ...normalized,
    id: state.counters.article++,
    savedAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  };
  state.articles.push(article);
  return { saved: true, article };
}

export function saveArticleSelectionToState(
  state: LocalState,
  raw: Record<string, unknown>,
): ApiResult {
  state.articles ??= [];
  state.articleFolders ??= [];
  const timestamp = now();
  const normalized = normalizeFavoriteArticle(raw, timestamp);
  const requestedIds = Array.isArray(raw.folderIds)
    ? [
        ...new Set(
          raw.folderIds.map((item) => toInt(item)).filter((id) => id > 0),
        ),
      ]
    : [];
  const activeIds = new Set(
    activeArticleFolders(state).map((folder) => folder.id),
  );
  const folderIds = requestedIds.filter((id) => activeIds.has(id));
  const existingIndex = state.articles.findIndex(
    (article) => article.sourceKey === normalized.sourceKey,
  );
  const existing = existingIndex >= 0 ? state.articles[existingIndex] : null;
  if ((!existing || existing.deletedAt != null) && folderIds.length === 0) {
    return fail(400, "At least one article folder is required");
  }

  const previousIds = new Set(existing?.folderIds ?? []);
  const addedFolderIds = folderIds.filter((id) => !previousIds.has(id));
  const existingFolderIds = folderIds.filter((id) => previousIds.has(id));
  const nextIds = new Set(folderIds);
  const removedFolderIds = [...previousIds].filter((id) => !nextIds.has(id));

  if (existing && existing.deletedAt == null && folderIds.length === 0) {
    moveFavoriteArticleToTrash(state, existing.id, timestamp);
    return ok({
      saved: false,
      deleted: true,
      article: existing,
      addedFolderIds,
      existingFolderIds,
      removedFolderIds,
      finalFolderIds: [],
      finalFolders: [],
    });
  }

  const article: FavoriteArticleRecord = existing
    ? Object.assign(existing, normalized, {
        id: existing.id,
        folderIds,
        savedAt: existing.savedAt,
        updatedAt: timestamp,
        deletedAt: null,
      })
    : {
        ...normalized,
        id: state.counters.article++,
        folderIds,
        savedAt: timestamp,
        updatedAt: timestamp,
        deletedAt: null,
      };
  if (!existing) state.articles.push(article);

  const folderById = new Map(
    activeArticleFolders(state).map((folder) => [folder.id, folder]),
  );
  const finalFolders = folderIds
    .map((id) => folderById.get(id))
    .filter((folder): folder is ArticleFolderRecord => Boolean(folder))
    .map((folder) => ({ id: folder.id, name: folder.name }));
  return ok(
    {
      saved: true,
      deleted: false,
      created: !existing,
      article,
      addedFolderIds,
      existingFolderIds,
      removedFolderIds,
      finalFolderIds: folderIds,
      finalFolders,
    },
    existing ? 200 : 201,
  );
}

export function moveFavoriteCommentToTrash(
  state: LocalState,
  commentId: number,
  timestamp = now(),
) {
  const comment = state.comments.find(
    (item) => item.id === commentId && item.deletedAt == null,
  );
  if (!comment) return false;
  comment.deletedAt = timestamp;
  comment.updatedAt = timestamp;
  return true;
}

export function restoreFavoriteCommentFromTrash(
  state: LocalState,
  commentId: number,
  timestamp = now(),
) {
  const comment = state.comments.find(
    (item) => item.id === commentId && item.deletedAt != null,
  );
  if (!comment) return false;
  comment.deletedAt = null;
  comment.updatedAt = timestamp;
  return true;
}

export function purgeFavoriteCommentFromTrash(
  state: LocalState,
  commentId: number,
) {
  const index = state.comments.findIndex(
    (item) => item.id === commentId && item.deletedAt != null,
  );
  if (index < 0) return false;
  state.comments.splice(index, 1);
  return true;
}

export function moveFavoriteArticleToTrash(
  state: LocalState,
  articleId: number,
  timestamp = now(),
) {
  const article = state.articles.find(
    (item) => item.id === articleId && item.deletedAt == null,
  );
  if (!article) return false;
  article.deletedAt = timestamp;
  article.updatedAt = timestamp;
  return true;
}

export function restoreFavoriteArticleFromTrash(
  state: LocalState,
  articleId: number,
  timestamp = now(),
) {
  const article = state.articles.find(
    (item) => item.id === articleId && item.deletedAt != null,
  );
  if (!article) return false;
  article.deletedAt = null;
  article.updatedAt = timestamp;
  return true;
}

export function purgeFavoriteArticleFromTrash(
  state: LocalState,
  articleId: number,
) {
  const index = state.articles.findIndex(
    (item) => item.id === articleId && item.deletedAt != null,
  );
  if (index < 0) return false;
  state.articles.splice(index, 1);
  return true;
}

export function toggleFavoriteComment(state: LocalState, raw: unknown) {
  const normalized = normalizeFavoriteComment(raw, now());
  const existing = state.comments.find(
    (comment) => comment.sourceKey === normalized.sourceKey,
  );
  if (existing && existing.deletedAt == null) {
    moveFavoriteCommentToTrash(state, existing.id);
    return { saved: false, comment: existing };
  }
  if (existing) {
    const timestamp = now();
    Object.assign(existing, normalized, {
      id: existing.id,
      savedAt: existing.savedAt,
      updatedAt: timestamp,
      deletedAt: null,
    });
    return { saved: true, comment: existing };
  }
  const timestamp = now();
  const comment: FavoriteCommentRecord = {
    ...normalized,
    id: state.counters.comment++,
    savedAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  };
  state.comments.push(comment);
  return { saved: true, comment };
}
