import { matchFolderAiCategoriesPath } from "../shared/ai-analysis.js";
import { normalizeVideoPartition } from "../shared/export-video-metadata.js";
import { normalizeBiliSpaceUrl } from "../shared/library-export.js";
import { ensureAiMeta } from "./ai-settings.ts";
import { AI_CATEGORIES_ENABLED, BLOCKED_SYSTEM_TAGS } from "./constants.ts";
import {
  includesIgnoreCase,
  normalizeBiliVideoUrl,
  normalizeCoverUrl,
  normalizeKey,
  normalizeText,
  now,
  paginate,
  parseListParam,
  parseTimestampInput,
  toInt,
  toIntOrNull,
  uniqueTextList,
} from "./helpers.ts";
import {
  activeArticleFolders,
  activeFolders,
  copyVideoToFolder,
  ensureTag,
  ensureVideoTag,
  filterVideoList,
  folderItemExists,
  hasActiveFolder,
  mapVideo,
  markOrphanVideosDeleted,
  recalculateFolderSortOrders,
  removeVideoCompletely,
} from "./library-index.ts";
import {
  moveFavoriteArticleToTrash,
  moveFavoriteCommentToTrash,
  purgeFavoriteArticleFromTrash,
  purgeFavoriteCommentFromTrash,
  restoreFavoriteArticleFromTrash,
  restoreFavoriteCommentFromTrash,
  saveArticleSelectionToState,
  saveVideoSelectionToState,
  toggleFavoriteArticle,
  toggleFavoriteComment,
} from "./library-mutations.ts";
import { fail, ok } from "./state.ts";
import type {
  ApiResult,
  ArticleFolderRecord,
  FolderRecord,
  LocalState,
  TagRecord,
} from "./types.ts";

/**
 * Handles CRUD routes for folders, article folders, videos, tags, comments,
 * articles, and trash items inside the serialized state lock.
 */
export async function handleLibraryRoutes(
  state: LocalState,
  method: string,
  path: string,
  params: URLSearchParams,
  body: Record<string, unknown>,
): Promise<ApiResult | null> {
  if (method === "GET" && path === "/folders") {
    const items = activeFolders(state).map((folder) => {
      const itemCount = state.folderItems.filter((item) => {
        if (item.folderId !== folder.id) return false;
        const video = state.videos.find((row) => row.id === item.videoId);
        return !!video && video.deletedAt === null;
      }).length;

      return { ...folder, itemCount };
    });
    return ok({ items });
  }

  if (method === "POST" && path === "/comments/toggle") {
    try {
      return ok(toggleFavoriteComment(state, body));
    } catch (error) {
      return fail(
        400,
        error instanceof Error ? error.message : "Comment favorite failed",
      );
    }
  }

  if (method === "POST" && path === "/articles/toggle") {
    try {
      return ok(toggleFavoriteArticle(state, body));
    } catch (error) {
      return fail(
        400,
        error instanceof Error ? error.message : "Article favorite failed",
      );
    }
  }

  if (method === "POST" && path === "/articles") {
    try {
      return saveArticleSelectionToState(state, body);
    } catch (error) {
      return fail(
        400,
        error instanceof Error ? error.message : "Article favorite failed",
      );
    }
  }

  const articleFoldersMatch = path.match(/^\/articles\/(\d+)\/folders$/);
  if (articleFoldersMatch && method === "PATCH") {
    const articleId = toInt(articleFoldersMatch[1]);
    const article = state.articles.find(
      (row) => row.id === articleId && row.deletedAt == null,
    );
    if (!article) return fail(404, "Article favorite not found");
    const requestedIds = Array.isArray(body.folderIds)
      ? [
          ...new Set(
            body.folderIds.map((item) => toInt(item)).filter((id) => id > 0),
          ),
        ]
      : [];
    const activeFolderIds = new Set(
      activeArticleFolders(state).map((folder) => folder.id),
    );
    article.folderIds = requestedIds.filter((folderId) =>
      activeFolderIds.has(folderId),
    );
    article.updatedAt = now();
    return ok(article);
  }

  const commentMatch = path.match(/^\/comments\/(\d+)$/);
  if (commentMatch && method === "DELETE") {
    const commentId = toInt(commentMatch[1]);
    if (!moveFavoriteCommentToTrash(state, commentId)) {
      return fail(404, "Comment favorite not found");
    }
    return ok({ ok: true });
  }

  const restoreCommentMatch = path.match(
    /^\/trash\/comments\/(\d+)\/restore$/,
  );
  if (restoreCommentMatch && method === "POST") {
    const commentId = toInt(restoreCommentMatch[1]);
    if (!restoreFavoriteCommentFromTrash(state, commentId)) {
      return fail(404, "Comment favorite not found in trash");
    }
    return ok({ ok: true });
  }

  const purgeCommentMatch = path.match(/^\/trash\/comments\/(\d+)$/);
  if (purgeCommentMatch && method === "DELETE") {
    const commentId = toInt(purgeCommentMatch[1]);
    if (!purgeFavoriteCommentFromTrash(state, commentId)) {
      return fail(404, "Comment favorite not found in trash");
    }
    return ok(undefined, 204);
  }

  const articleMatch = path.match(/^\/articles\/(\d+)$/);
  if (articleMatch && method === "DELETE") {
    const articleId = toInt(articleMatch[1]);
    if (!moveFavoriteArticleToTrash(state, articleId)) {
      return fail(404, "Article favorite not found");
    }
    return ok({ ok: true });
  }

  const restoreArticleMatch = path.match(
    /^\/trash\/articles\/(\d+)\/restore$/,
  );
  if (restoreArticleMatch && method === "POST") {
    const articleId = toInt(restoreArticleMatch[1]);
    if (!restoreFavoriteArticleFromTrash(state, articleId)) {
      return fail(404, "Article favorite not found in trash");
    }
    return ok({ ok: true });
  }

  const purgeArticleMatch = path.match(/^\/trash\/articles\/(\d+)$/);
  if (purgeArticleMatch && method === "DELETE") {
    const articleId = toInt(purgeArticleMatch[1]);
    if (!purgeFavoriteArticleFromTrash(state, articleId)) {
      return fail(404, "Article favorite not found in trash");
    }
    return ok(undefined, 204);
  }

  if (method === "POST" && path === "/folders") {
    const name = normalizeText(body.name);
    if (!name) return fail(400, "Folder name is required");

    const hasConflict = activeFolders(state).some(
      (folder) => normalizeKey(folder.name) === normalizeKey(name),
    );
    if (hasConflict) return fail(409, "Folder name already exists");

    const created: FolderRecord = {
      id: state.counters.folder++,
      name,
      description: normalizeText(body.description) || null,
      groupName: normalizeText(body.groupName) || null,
      remoteMediaId: null,
      sortOrder: activeFolders(state).length + 1,
      deletedAt: null,
      createdAt: now(),
      updatedAt: now(),
    };
    state.folders.push(created);
    return ok(created, 201);
  }

  if (method === "POST" && path === "/article-folders") {
    state.articleFolders ??= [];
    const name = normalizeText(body.name);
    if (!name) return fail(400, "Article folder name is required");
    const hasConflict = activeArticleFolders(state).some(
      (folder) => normalizeKey(folder.name) === normalizeKey(name),
    );
    if (hasConflict) return fail(409, "Article folder name already exists");
    const timestamp = now();
    const nextId = Math.max(1, toInt(state.counters.articleFolder, 1));
    const created: ArticleFolderRecord = {
      id: nextId,
      name,
      description: normalizeText(body.description) || null,
      groupName: normalizeText(body.groupName) || null,
      sortOrder: activeArticleFolders(state).length + 1,
      deletedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    state.counters.articleFolder = nextId + 1;
    state.articleFolders.push(created);
    return ok(created, 201);
  }

  const articleFolderMatch = path.match(/^\/article-folders\/(\d+)$/);
  if (articleFolderMatch && method === "PATCH") {
    state.articleFolders ??= [];
    const folderId = toInt(articleFolderMatch[1]);
    const folder = state.articleFolders.find((item) => item.id === folderId);
    if (!folder || folder.deletedAt !== null) {
      return fail(404, "Article folder not found");
    }
    const nextName = normalizeText(body.name);
    if (nextName) {
      const hasConflict = activeArticleFolders(state).some(
        (item) =>
          item.id !== folderId &&
          normalizeKey(item.name) === normalizeKey(nextName),
      );
      if (hasConflict) return fail(409, "Article folder name already exists");
      folder.name = nextName;
    }
    if (Object.prototype.hasOwnProperty.call(body, "description")) {
      folder.description = normalizeText(body.description) || null;
    }
    if (Object.prototype.hasOwnProperty.call(body, "groupName")) {
      folder.groupName = normalizeText(body.groupName) || null;
    }
    folder.updatedAt = now();
    return ok(folder);
  }

  if (articleFolderMatch && method === "DELETE") {
    state.articleFolders ??= [];
    const folderId = toInt(articleFolderMatch[1]);
    const folder = state.articleFolders.find((item) => item.id === folderId);
    if (!folder || folder.deletedAt !== null) {
      return fail(404, "Article folder not found");
    }
    state.articleFolders = state.articleFolders.filter(
      (item) => item.id !== folderId,
    );
    state.articles = state.articles.map((article) => ({
      ...article,
      folderIds: article.folderIds.filter((id) => id !== folderId),
    }));
    return ok({ ok: true });
  }

  if (method === "PATCH" && path === "/article-folders/order") {
    state.articleFolders ??= [];
    const requestedIds = Array.isArray(body.folderIds)
      ? body.folderIds.map((item) => toInt(item))
      : [];
    if (requestedIds.length === 0) {
      return fail(400, "folderIds is required");
    }
    const active = activeArticleFolders(state);
    const activeIds = new Set(active.map((folder) => folder.id));
    const ordered = requestedIds.filter(
      (id, index) => activeIds.has(id) && requestedIds.indexOf(id) === index,
    );
    for (const folder of active) {
      if (!ordered.includes(folder.id)) ordered.push(folder.id);
    }
    ordered.forEach((id, index) => {
      const folder = state.articleFolders.find((item) => item.id === id);
      if (folder) folder.sortOrder = index + 1;
    });
    return ok({ ok: true, orderedIds: ordered });
  }

  const folderMatch = path.match(/^\/folders\/(\d+)$/);
  const folderAiCategoryWriteMatch = matchFolderAiCategoriesPath(path);
  if (folderAiCategoryWriteMatch && method === "DELETE") {
    if (!AI_CATEGORIES_ENABLED) {
      return fail(403, "AI categorization is temporarily disabled");
    }
    const folderId = toInt(folderAiCategoryWriteMatch[1]);
    ensureAiMeta(state);
    state.ai.folderAnalyses = state.ai.folderAnalyses.filter(
      (item) => item.folderId !== folderId,
    );
    state.ai.videoAnalyses = state.ai.videoAnalyses.filter(
      (item) => item.folderId !== folderId,
    );
    state.ai.updatedAt = now();
    return ok(undefined, 204);
  }

  if (folderMatch && method === "PATCH") {
    const folderId = toInt(folderMatch[1]);
    const folder = state.folders.find((row) => row.id === folderId);
    if (!folder || folder.deletedAt !== null) {
      return fail(404, "Folder not found");
    }

    const nextName = normalizeText(body.name);
    if (nextName) {
      const hasConflict = activeFolders(state).some(
        (row) =>
          row.id !== folderId &&
          normalizeKey(row.name) === normalizeKey(nextName),
      );
      if (hasConflict) return fail(409, "Folder name already exists");
      folder.name = nextName;
    }

    if (Object.prototype.hasOwnProperty.call(body, "description")) {
      folder.description = normalizeText(body.description) || null;
    }
    if (Object.prototype.hasOwnProperty.call(body, "groupName")) {
      folder.groupName = normalizeText(body.groupName) || null;
    }

    folder.updatedAt = now();
    return ok(folder);
  }

  if (folderMatch && method === "DELETE") {
    const folderId = toInt(folderMatch[1]);
    const folder = state.folders.find((row) => row.id === folderId);
    if (!folder || folder.deletedAt !== null) {
      return fail(404, "Folder not found");
    }
    folder.deletedAt = now();
    folder.updatedAt = now();
    markOrphanVideosDeleted(state);
    return ok({ ok: true });
  }

  if (method === "PATCH" && path === "/folders/order") {
    const folderIds = Array.isArray(body.folderIds)
      ? body.folderIds.map((item) => toInt(item))
      : [];
    if (folderIds.length === 0) return fail(400, "folderIds is required");

    const active = activeFolders(state);
    const activeSet = new Set(active.map((item) => item.id));
    const ordered: number[] = [];
    for (const id of folderIds) {
      if (activeSet.has(id) && !ordered.includes(id)) ordered.push(id);
    }
    for (const folder of active) {
      if (!ordered.includes(folder.id)) ordered.push(folder.id);
    }

    ordered.forEach((id, index) => {
      const folder = state.folders.find((row) => row.id === id);
      if (folder) folder.sortOrder = index + 1;
    });
    return ok({ ok: true, orderedIds: ordered });
  }

  if (method === "GET" && path === "/trash/folders") {
    const items = state.folders
      .filter((folder) => folder.deletedAt !== null)
      .sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0))
      .map((folder) => {
        const itemCount = state.folderItems.filter(
          (item) => item.folderId === folder.id,
        ).length;
        return { ...folder, itemCount };
      });
    return ok({ items });
  }

  const restoreFolderMatch = path.match(/^\/trash\/folders\/(\d+)\/restore$/);
  if (restoreFolderMatch && method === "POST") {
    const folderId = toInt(restoreFolderMatch[1]);
    const folder = state.folders.find((row) => row.id === folderId);
    if (!folder || folder.deletedAt === null) {
      return fail(404, "Folder not found");
    }

    folder.deletedAt = null;
    folder.updatedAt = now();
    recalculateFolderSortOrders(state);

    const restoreVideos = body.restoreVideos !== false;
    if (restoreVideos) {
      const linkedVideoIds = state.folderItems
        .filter((item) => item.folderId === folder.id)
        .map((item) => item.videoId);
      for (const video of state.videos) {
        if (linkedVideoIds.includes(video.id)) {
          video.deletedAt = null;
          video.updatedAt = now();
        }
      }
    }
    return ok({ ok: true });
  }

  const purgeFolderMatch = path.match(/^\/trash\/folders\/(\d+)$/);
  if (purgeFolderMatch && method === "DELETE") {
    const folderId = toInt(purgeFolderMatch[1]);
    const folder = state.folders.find((row) => row.id === folderId);
    if (!folder || folder.deletedAt === null) {
      return fail(404, "Folder not found");
    }

    const linkedVideoIds = state.folderItems
      .filter((item) => item.folderId === folderId)
      .map((item) => item.videoId);

    state.folderItems = state.folderItems.filter(
      (item) => item.folderId !== folderId,
    );
    state.folders = state.folders.filter((row) => row.id !== folderId);

    for (const videoId of linkedVideoIds) {
      const stillLinked = state.folderItems.some(
        (item) => item.videoId === videoId,
      );
      if (!stillLinked) {
        removeVideoCompletely(state, videoId);
      }
    }
    return ok(undefined, 204);
  }

  if (method === "POST" && path === "/videos") {
    return saveVideoSelectionToState(state, body);
  }

  const videoByIdMatch = path.match(/^\/videos\/(\d+)$/);
  if (videoByIdMatch && method === "GET") {
    const videoId = toInt(videoByIdMatch[1]);
    const video = state.videos.find(
      (row) => row.id === videoId && row.deletedAt === null,
    );
    if (!video) return fail(404, "Video not found");

    const folders = state.folderItems
      .filter((item) => item.videoId === videoId)
      .map((item) =>
        state.folders.find((folder) => folder.id === item.folderId),
      )
      .filter(
        (folder): folder is FolderRecord =>
          !!folder && folder.deletedAt === null,
      )
      .map((folder) => ({ id: folder.id, name: folder.name }));

    const tags = state.videoTags
      .filter((edge) => edge.videoId === videoId)
      .map((edge) => state.tags.find((tag) => tag.id === edge.tagId))
      .filter((tag): tag is TagRecord => !!tag && tag.archivedAt === null)
      .map((tag) => ({ id: tag.id, name: tag.name, type: tag.type }));

    return ok({
      ...mapVideo(state, video),
      folders,
      tags,
    });
  }

  if (videoByIdMatch && method === "PATCH") {
    const videoId = toInt(videoByIdMatch[1]);
    const video = state.videos.find(
      (row) => row.id === videoId && row.deletedAt === null,
    );
    if (!video) return fail(404, "Video not found");

    const hasAnyPatchField = [
      "title",
      "coverUrl",
      "uploader",
      "uploaderSpaceUrl",
      "description",
      "partition",
      "publishAt",
      "bvidUrl",
      "isInvalid",
      "customTags",
      "systemTags",
    ].some((key) => Object.prototype.hasOwnProperty.call(body, key));
    if (!hasAnyPatchField) return fail(400, "At least one field is required");

    if (Object.prototype.hasOwnProperty.call(body, "title")) {
      const title = normalizeText(body.title);
      if (!title) return fail(400, "title cannot be empty");
      video.title = title;
    }
    if (Object.prototype.hasOwnProperty.call(body, "coverUrl")) {
      video.coverUrl = normalizeCoverUrl(body.coverUrl);
    }
    if (Object.prototype.hasOwnProperty.call(body, "uploader")) {
      const uploader = normalizeText(body.uploader);
      if (!uploader) return fail(400, "uploader cannot be empty");
      video.uploader = uploader;
    }
    if (Object.prototype.hasOwnProperty.call(body, "uploaderSpaceUrl")) {
      video.uploaderSpaceUrl = normalizeBiliSpaceUrl(body.uploaderSpaceUrl);
    }
    if (Object.prototype.hasOwnProperty.call(body, "description")) {
      video.description = normalizeText(body.description);
    }
    if (Object.prototype.hasOwnProperty.call(body, "partition")) {
      video.partition = normalizeVideoPartition(body.partition);
    }
    if (Object.prototype.hasOwnProperty.call(body, "publishAt")) {
      video.publishAt = parseTimestampInput(body.publishAt);
    }
    if (Object.prototype.hasOwnProperty.call(body, "bvidUrl")) {
      video.bvidUrl = normalizeBiliVideoUrl(body.bvidUrl, video.bvid);
    }
    if (Object.prototype.hasOwnProperty.call(body, "isInvalid")) {
      video.isInvalid = Boolean(body.isInvalid);
    }

    if (Object.prototype.hasOwnProperty.call(body, "customTags")) {
      const customTagIds = new Set(
        state.videoTags
          .filter((edge) => edge.videoId === videoId)
          .filter((edge) => {
            const tag = state.tags.find((row) => row.id === edge.tagId);
            return !!tag && tag.archivedAt === null && tag.type === "custom";
          })
          .map((edge) => edge.tagId),
      );

      if (customTagIds.size > 0) {
        state.videoTags = state.videoTags.filter(
          (edge) => !(edge.videoId === videoId && customTagIds.has(edge.tagId)),
        );
      }

      const customTagNames = uniqueTextList(
        Array.isArray(body.customTags) ? body.customTags : [],
      );
      for (const tagName of customTagNames) {
        const tag = ensureTag(state, tagName, "custom");
        if (!tag) continue;
        ensureVideoTag(state, videoId, tag.id);
      }
    }

    if (Object.prototype.hasOwnProperty.call(body, "systemTags")) {
      const systemTagIds = new Set(
        state.videoTags
          .filter((edge) => edge.videoId === videoId)
          .filter((edge) => {
            const tag = state.tags.find((row) => row.id === edge.tagId);
            return !!tag && tag.archivedAt === null && tag.type === "system";
          })
          .map((edge) => edge.tagId),
      );

      if (systemTagIds.size > 0) {
        state.videoTags = state.videoTags.filter(
          (edge) => !(edge.videoId === videoId && systemTagIds.has(edge.tagId)),
        );
      }

      const systemTagNames = uniqueTextList(
        Array.isArray(body.systemTags) ? body.systemTags : [],
      ).filter((tagName) => !BLOCKED_SYSTEM_TAGS.has(normalizeKey(tagName)));
      for (const tagName of systemTagNames) {
        const tag = ensureTag(state, tagName, "system");
        if (!tag) continue;
        ensureVideoTag(state, videoId, tag.id);
      }
    }

    video.updatedAt = now();

    return ok(mapVideo(state, video));
  }

  if (videoByIdMatch && method === "DELETE") {
    const videoId = toInt(videoByIdMatch[1]);
    const video = state.videos.find(
      (row) => row.id === videoId && row.deletedAt === null,
    );
    if (!video) return fail(404, "Video not found");
    video.deletedAt = now();
    video.updatedAt = now();
    return ok(undefined, 204);
  }

  if (method === "GET" && path === "/videos") {
    const folderIdRaw = params.get("folderId");
    const folderId = folderIdRaw ? toInt(folderIdRaw) : undefined;
    const items = filterVideoList(state, {
      includeDeleted: false,
      folderId,
      tags: parseListParam(params, "tags"),
      title: params.get("title") || undefined,
      description: params.get("description") || undefined,
      uploader: params.get("uploader") || undefined,
      customTag: params.get("customTag") || undefined,
      systemTag: params.get("systemTag") || undefined,
      from: toIntOrNull(params.get("from")),
      to: toIntOrNull(params.get("to")),
    });
    const data = paginate(items, params.get("page"), params.get("pageSize"));
    return ok(data);
  }

  if (method === "GET" && path === "/videos/search") {
    const folderIdRaw = params.get("folderId");
    const folderId = folderIdRaw ? toInt(folderIdRaw) : undefined;
    const items = filterVideoList(state, {
      includeDeleted: false,
      folderId,
      tags: parseListParam(params, "tags"),
      q: params.get("q") || undefined,
      title: params.get("title") || undefined,
      description: params.get("description") || undefined,
      uploader: params.get("uploader") || undefined,
      customTag: params.get("customTag") || undefined,
      systemTag: params.get("systemTag") || undefined,
      from: toIntOrNull(params.get("from")),
      to: toIntOrNull(params.get("to")),
    });
    const data = paginate(items, params.get("page"), params.get("pageSize"));
    return ok(data);
  }

  if (method === "POST" && path === "/videos/batch/folders") {
    const mode =
      body.mode === "move" ? "move" : body.mode === "copy" ? "copy" : "";
    const folderId = toInt(body.folderId);
    const targetFolder = state.folders.find(
      (row) => row.id === folderId && row.deletedAt === null,
    );
    if (!targetFolder) return fail(400, "Target folder is invalid");
    if (!mode) return fail(400, "mode must be move or copy");

    const sourceFolderId = params.get("sourceFolderId")
      ? toInt(params.get("sourceFolderId"))
      : null;
    const videoIds = Array.isArray(body.videoIds)
      ? body.videoIds.map((id) => toInt(id))
      : [];
    let affected = 0;

    for (const videoId of videoIds) {
      const video = state.videos.find(
        (row) => row.id === videoId && row.deletedAt === null,
      );
      if (!video) continue;

      if (mode === "move") {
        if (sourceFolderId) {
          state.folderItems = state.folderItems.filter(
            (item) =>
              !(item.videoId === videoId && item.folderId === sourceFolderId),
          );
        }

        if (!folderItemExists(state, folderId, videoId)) {
          state.folderItems.push({
            id: state.counters.folderItem++,
            folderId,
            videoId,
            addedAt: now(),
          });
        }

        video.updatedAt = now();
        affected += 1;
        continue;
      }

      if (copyVideoToFolder(state, folderId, videoId)) affected += 1;
    }

    if (mode === "move") {
      markOrphanVideosDeleted(state);
    }
    return ok({ ok: true, affected });
  }

  if (method === "POST" && path === "/videos/batch/delete") {
    const mode =
      body.mode === "folderOnly"
        ? "folderOnly"
        : body.mode === "global"
          ? "global"
          : "";
    if (!mode) return fail(400, "mode is invalid");

    const videoIds = Array.isArray(body.videoIds)
      ? body.videoIds.map((id) => toInt(id))
      : [];
    let affected = 0;

    if (mode === "folderOnly") {
      const folderId = toInt(body.folderId);
      if (!folderId) return fail(400, "folderId is required");
      const scopedVideoIds = Array.from(
        new Set(
          state.folderItems
            .filter(
              (item) =>
                item.folderId === folderId && videoIds.includes(item.videoId),
            )
            .map((item) => item.videoId),
        ),
      );
      if (scopedVideoIds.length === 0) {
        return ok({ ok: true, affected: 0 });
      }
      const scopedVideoIdSet = new Set(scopedVideoIds);

      const folderCountByVideo = new Map<number, number>();
      for (const item of state.folderItems) {
        if (!scopedVideoIdSet.has(item.videoId)) continue;
        folderCountByVideo.set(
          item.videoId,
          (folderCountByVideo.get(item.videoId) ?? 0) + 1,
        );
      }

      const toSoftDelete = scopedVideoIds.filter(
        (videoId) => (folderCountByVideo.get(videoId) ?? 0) <= 1,
      );
      const toDetachOnly = scopedVideoIds.filter(
        (videoId) => (folderCountByVideo.get(videoId) ?? 0) > 1,
      );
      const toSoftDeleteSet = new Set(toSoftDelete);
      const toDetachOnlySet = new Set(toDetachOnly);

      if (toSoftDelete.length > 0) {
        const deletedAt = now();
        for (const video of state.videos) {
          if (!toSoftDeleteSet.has(video.id)) continue;
          if (video.deletedAt !== null) continue;
          video.deletedAt = deletedAt;
          video.updatedAt = deletedAt;
        }
      }

      if (toDetachOnly.length > 0) {
        state.folderItems = state.folderItems.filter(
          (item) =>
            !(
              item.folderId === folderId && toDetachOnlySet.has(item.videoId)
            ),
        );
      }

      affected = scopedVideoIds.length;
    } else {
      for (const video of state.videos) {
        if (!videoIds.includes(video.id)) continue;
        if (video.deletedAt === null) {
          video.deletedAt = now();
          video.updatedAt = now();
          affected += 1;
        }
      }
    }

    return ok({ ok: true, affected });
  }

  if (method === "GET" && path === "/tags") {
    const page = params.get("page");
    const pageSize = params.get("pageSize");
    const type = params.get("type");
    const search = normalizeText(params.get("search"));
    const startedAt = Date.now();
    const tagCount = state.tags.length;
    const videoTagCount = state.videoTags.length;
    const videoCount = state.videos.length;

    const items = state.tags
      .filter((tag) => tag.archivedAt === null)
      .filter((tag) =>
        type === "system" || type === "custom" ? tag.type === type : true,
      )
      .filter((tag) => (search ? includesIgnoreCase(tag.name, search) : true))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((tag) => {
        const linkedVideoIds = state.videoTags
          .filter((edge) => edge.tagId === tag.id)
          .map((edge) => edge.videoId);
        const usageCount = state.videos.filter(
          (video) =>
            video.deletedAt === null && linkedVideoIds.includes(video.id),
        ).length;
        return {
          id: tag.id,
          name: tag.name,
          type: tag.type,
          usageCount,
          createdAt: tag.createdAt,
        };
      });

    const data = paginate(items, page, pageSize);
    const elapsedMs = Date.now() - startedAt;
    if (elapsedMs > 400) {
      console.warn(
        `[tags] computed in ${elapsedMs}ms (tags=${tagCount}, videoTags=${videoTagCount}, videos=${videoCount}, page=${page ?? "1"}, pageSize=${pageSize ?? "30"})`,
      );
    }
    return ok(data);
  }

  if (method === "POST" && path === "/tags") {
    const name = normalizeText(body.name);
    const type = body.type === "system" ? "system" : "custom";
    if (!name) return fail(400, "Tag name is required");

    const existing = state.tags.find(
      (tag) =>
        tag.archivedAt === null &&
        tag.type === type &&
        normalizeKey(tag.name) === normalizeKey(name),
    );

    if (existing) {
      return ok({
        id: existing.id,
        name: existing.name,
        type: existing.type,
        usageCount: 0,
        createdAt: existing.createdAt,
      });
    }

    const created: TagRecord = {
      id: state.counters.tag++,
      name,
      type,
      createdAt: now(),
      archivedAt: null,
    };
    state.tags.push(created);
    return ok(
      {
        id: created.id,
        name: created.name,
        type: created.type,
        usageCount: 0,
        createdAt: created.createdAt,
      },
      201,
    );
  }

  const tagMatch = path.match(/^\/tags\/(\d+)$/);
  if (tagMatch && method === "PATCH") {
    const tagId = toInt(tagMatch[1]);
    const tag = state.tags.find(
      (row) => row.id === tagId && row.archivedAt === null,
    );
    if (!tag) return fail(404, "Tag not found");

    const nextName = normalizeText(body.name);
    if (!nextName) return fail(400, "Tag name is required");

    const mergedTarget = state.tags.find(
      (row) =>
        row.id !== tag.id &&
        row.archivedAt === null &&
        row.type === tag.type &&
        normalizeKey(row.name) === normalizeKey(nextName),
    );

    if (mergedTarget) {
      for (const edge of state.videoTags.filter((row) => row.tagId === tag.id)) {
        ensureVideoTag(state, edge.videoId, mergedTarget.id);
      }
      state.videoTags = state.videoTags.filter((row) => row.tagId !== tag.id);
      tag.archivedAt = now();

      return ok({
        id: mergedTarget.id,
        name: mergedTarget.name,
        type: mergedTarget.type,
        usageCount: 0,
        createdAt: mergedTarget.createdAt,
      });
    }

    tag.name = nextName;
    return ok({
      id: tag.id,
      name: tag.name,
      type: tag.type,
      usageCount: 0,
      createdAt: tag.createdAt,
    });
  }

  if (tagMatch && method === "DELETE") {
    const tagId = toInt(tagMatch[1]);
    const tag = state.tags.find(
      (row) => row.id === tagId && row.archivedAt === null,
    );
    if (!tag) return fail(404, "Tag not found");
    tag.archivedAt = now();
    state.videoTags = state.videoTags.filter((edge) => edge.tagId !== tagId);
    return ok(undefined, 204);
  }

  if (method === "GET" && path === "/trash/videos") {
    const items = filterVideoList(state, { includeDeleted: true })
      .filter((video) => video.deletedAt !== null)
      .sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0));
    const data = paginate(items, params.get("page"), params.get("pageSize"));
    return ok(data);
  }

  const restoreVideoMatch = path.match(/^\/trash\/videos\/(\d+)\/restore$/);
  if (restoreVideoMatch && method === "POST") {
    const videoId = toInt(restoreVideoMatch[1]);
    const video = state.videos.find(
      (row) => row.id === videoId && row.deletedAt !== null,
    );
    if (!video) return fail(404, "Video not found");
    const restoredAt = now();
    video.deletedAt = null;
    video.updatedAt = restoredAt;
    // Backward-compat: old folderOnly delete logic could drop folder links.
    // Ensure restored videos are visible in manager by attaching one active folder link.
    if (!hasActiveFolder(state, videoId)) {
      const fallbackFolder = activeFolders(state)[0];
      if (fallbackFolder && !folderItemExists(state, fallbackFolder.id, videoId)) {
        state.folderItems.push({
          id: state.counters.folderItem++,
          folderId: fallbackFolder.id,
          videoId,
          addedAt: restoredAt,
        });
      }
    }
    return ok({ ok: true });
  }

  const purgeVideoMatch = path.match(/^\/trash\/videos\/(\d+)$/);
  if (purgeVideoMatch && method === "DELETE") {
    const videoId = toInt(purgeVideoMatch[1]);
    const video = state.videos.find(
      (row) => row.id === videoId && row.deletedAt !== null,
    );
    if (!video) return fail(404, "Video not found");
    removeVideoCompletely(state, videoId);
    return ok(undefined, 204);
  }

  return null;
}
