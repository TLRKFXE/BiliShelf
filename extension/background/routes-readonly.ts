import {
  matchFolderAiCategoriesPath,
  normalizeFolderAiCategoriesResponse,
} from "../shared/ai-analysis.js";
import { ensureAiMeta, getAiSettings, getFolderAiAnalysis } from "./ai-settings.ts";
import { AI_CATEGORIES_ENABLED } from "./constants.ts";
import {
  normalizeBiliDeleteToLocalEnabled,
  normalizeBvidKey,
  normalizeOutputBvid,
  normalizeText,
  paginate,
  parseListParam,
  toInt,
  toIntOrNull,
} from "./helpers.ts";
import {
  listActiveArticleFoldersWithCounts,
  listActiveFoldersWithCounts,
  listTagsWithUsageCounts,
  mapVideo,
  queryVideoPage,
} from "./library-index.ts";
import { queryFavoriteArticles, queryFavoriteComments } from "./library-mutations.ts";
import { ok } from "./state.ts";
import type { ApiResult, FolderRecord, LocalState } from "./types.ts";
import { ensureWebDavMeta, getWebDavSettings } from "./webdav-and-backup.ts";

/**
 * Handles fast-path read-only GET queries directly against a state snapshot
 * so UI reads never stall behind state-queue write operations.
 */
export function handleReadOnlyApi(
  state: LocalState,
  path: string,
  params: URLSearchParams,
): ApiResult | null {
  if (path === "/health") {
    return ok({ ok: true });
  }

  if (path === "/sync/bilibili/bidirectional/settings") {
    const settings = state.syncMeta?.bidirectionalSync;
    return ok({
      biliToLocalEnabled: Boolean(settings?.biliToLocalEnabled),
      biliDeleteToLocalEnabled: normalizeBiliDeleteToLocalEnabled(
        settings?.biliDeleteToLocalEnabled,
      ),
      localToBiliEnabled: false,
      updatedAt: toInt(settings?.updatedAt, 0),
    });
  }

  if (path === "/ai/settings") {
    const settings = ensureAiMeta(state);
    return ok(getAiSettings(settings));
  }

  if (path === "/backup/webdav/settings") {
    const settings = ensureWebDavMeta(state);
    return ok(getWebDavSettings(settings));
  }

  if (path === "/folders") {
    return ok({ items: listActiveFoldersWithCounts(state) });
  }

  if (path === "/article-folders") {
    return ok({ items: listActiveArticleFoldersWithCounts(state) });
  }

  if (path === "/trash/folders") {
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

  if (path === "/trash/comments") {
    const items = state.comments
      .filter((comment) => comment.deletedAt != null)
      .sort(
        (left, right) =>
          (right.deletedAt ?? 0) - (left.deletedAt ?? 0) || right.id - left.id,
      );
    return ok(paginate(items, params.get("page"), params.get("pageSize")));
  }

  if (path === "/trash/articles") {
    const items = state.articles
      .filter((article) => article.deletedAt != null)
      .sort(
        (left, right) =>
          (right.deletedAt ?? 0) - (left.deletedAt ?? 0) || right.id - left.id,
      );
    return ok(paginate(items, params.get("page"), params.get("pageSize")));
  }

  if (path === "/videos") {
    const folderIdRaw = params.get("folderId");
    const folderId = folderIdRaw ? toInt(folderIdRaw) : undefined;
    const data = queryVideoPage(
      state,
      {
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
      },
      params.get("page"),
      params.get("pageSize"),
    );
    return ok(data);
  }

  if (path === "/videos/by-bvid") {
    const bvid = normalizeOutputBvid(params.get("bvid") || "");
    if (!bvid) return ok(null);
    const video = state.videos.find(
      (row) =>
        row.deletedAt === null &&
        normalizeBvidKey(row.bvid) === normalizeBvidKey(bvid),
    );
    if (!video) return ok(null);
    const folders = state.folderItems
      .filter((item) => item.videoId === video.id)
      .map((item) =>
        state.folders.find((folder) => folder.id === item.folderId),
      )
      .filter(
        (folder): folder is FolderRecord =>
          !!folder && folder.deletedAt === null,
      )
      .map((folder) => ({ id: folder.id, name: folder.name }));
    return ok({ video: mapVideo(state, video), folders });
  }

  if (path === "/comments/keys") {
    return ok({
      items: state.comments
        .filter((comment) => comment.deletedAt == null)
        .map((comment) => comment.sourceKey),
    });
  }

  if (path === "/comments") {
    return ok(queryFavoriteComments(state, params));
  }

  if (path === "/articles/keys") {
    return ok({
      items: state.articles
        .filter((article) => article.deletedAt == null)
        .map((article) => article.sourceKey),
    });
  }

  if (path === "/articles/by-key") {
    const sourceKey = normalizeText(params.get("sourceKey"));
    const article = state.articles.find(
      (item) => item.sourceKey === sourceKey && item.deletedAt == null,
    );
    return ok(article ?? null);
  }

  if (path === "/articles") {
    return ok(queryFavoriteArticles(state, params));
  }

  if (path === "/videos/search") {
    const folderIdRaw = params.get("folderId");
    const folderId = folderIdRaw ? toInt(folderIdRaw) : undefined;
    const data = queryVideoPage(
      state,
      {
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
      },
      params.get("page"),
      params.get("pageSize"),
    );
    return ok(data);
  }

  if (path === "/tags") {
    const data = listTagsWithUsageCounts(state, {
      page: params.get("page"),
      pageSize: params.get("pageSize"),
      type: params.get("type"),
      search: normalizeText(params.get("search")),
    });
    return ok(data);
  }

  if (path === "/trash/videos") {
    const data = queryVideoPage(
      state,
      { includeDeleted: true },
      params.get("page"),
      params.get("pageSize"),
    );
    return ok(data);
  }

  const folderAiCategoryMatch = matchFolderAiCategoriesPath(path);
  if (folderAiCategoryMatch) {
    if (!AI_CATEGORIES_ENABLED) {
      return ok(null);
    }
    const folderId = toInt(folderAiCategoryMatch[1]);
    return ok(
      normalizeFolderAiCategoriesResponse(getFolderAiAnalysis(state, folderId)),
    );
  }

  return null;
}
