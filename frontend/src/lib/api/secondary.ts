import type {
  FavoriteArticle,
  FavoriteComment,
  FollowedUp,
  FollowingUpImportStatus,
  Folder,
  Pagination,
} from "../../types";
import { request } from "./client";

export async function fetchArticleFolders() {
  const data = await request<{ items: Folder[] }>("/article-folders");
  return data.items;
}

export async function fetchFollowingUps() {
  const data = await request<{ items: FollowedUp[] }>("/following-ups");
  return data.items;
}

export async function fetchFavoriteComments(options?: {
  q?: string;
  page?: number;
  pageSize?: number;
}) {
  const params = new URLSearchParams();
  if (options?.q) params.set("q", options.q);
  params.set("page", String(options?.page ?? 1));
  params.set("pageSize", String(options?.pageSize ?? 20));
  return request<{ items: FavoriteComment[]; pagination: Pagination }>(
    `/comments?${params.toString()}`,
  );
}

export async function deleteFavoriteComment(id: number) {
  return request<{ ok: true }>(`/comments/${id}`, { method: "DELETE" });
}

export async function fetchTrashComments(options?: {
  page?: number;
  pageSize?: number;
}) {
  const params = new URLSearchParams();
  params.set("page", String(options?.page ?? 1));
  params.set("pageSize", String(options?.pageSize ?? 20));
  return request<{ items: FavoriteComment[]; pagination: Pagination }>(
    `/trash/comments?${params.toString()}`,
  );
}

export async function restoreTrashComment(id: number) {
  return request<{ ok: true }>(`/trash/comments/${id}/restore`, {
    method: "POST",
  });
}

export async function purgeTrashComment(id: number) {
  return request<void>(`/trash/comments/${id}`, { method: "DELETE" });
}

export async function fetchFavoriteArticles(options?: {
  q?: string;
  page?: number;
  pageSize?: number;
  folderId?: number;
}) {
  const params = new URLSearchParams();
  if (options?.q) params.set("q", options.q);
  params.set("page", String(options?.page ?? 1));
  params.set("pageSize", String(options?.pageSize ?? 20));
  if (options?.folderId) params.set("folderId", String(options.folderId));
  return request<{ items: FavoriteArticle[]; pagination: Pagination }>(
    `/articles?${params.toString()}`,
  );
}

export async function deleteFavoriteArticle(id: number) {
  return request<{ ok: true }>(`/articles/${id}`, { method: "DELETE" });
}

export async function fetchTrashArticles(options?: {
  page?: number;
  pageSize?: number;
}) {
  const params = new URLSearchParams();
  params.set("page", String(options?.page ?? 1));
  params.set("pageSize", String(options?.pageSize ?? 20));
  return request<{ items: FavoriteArticle[]; pagination: Pagination }>(
    `/trash/articles?${params.toString()}`,
  );
}

export async function restoreTrashArticle(id: number) {
  return request<{ ok: true }>(`/trash/articles/${id}/restore`, {
    method: "POST",
  });
}

export async function purgeTrashArticle(id: number) {
  return request<void>(`/trash/articles/${id}`, { method: "DELETE" });
}

export async function updateFavoriteArticleFolders(
  id: number,
  folderIds: number[],
) {
  return request<FavoriteArticle>(`/articles/${id}/folders`, {
    method: "PATCH",
    body: JSON.stringify({ folderIds }),
  });
}

export async function createArticleFolder(payload: {
  name: string;
  description?: string;
  groupName?: string | null;
}) {
  return request<Folder>("/article-folders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateArticleFolder(
  id: number,
  payload: { name?: string; description?: string | null; groupName?: string | null },
) {
  return request<Folder>(`/article-folders/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteArticleFolder(id: number) {
  return request<void>(`/article-folders/${id}`, { method: "DELETE" });
}

export async function reorderArticleFolders(folderIds: number[]) {
  return request<{ ok: true; orderedIds: number[] }>("/article-folders/order", {
    method: "PATCH",
    body: JSON.stringify({ folderIds }),
  });
}

export async function startFollowingUpImport(payload?: Record<string, never>) {
  return request<{
    ok: true;
    started: boolean;
    status: FollowingUpImportStatus;
  }>("/sync/bilibili/following-ups/start", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export async function fetchFollowingUpImportStatus() {
  return request<FollowingUpImportStatus>(
    "/sync/bilibili/following-ups/status",
  );
}
