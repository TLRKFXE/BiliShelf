import type {
  AiCategoryKey,
  CreateVideoPayload,
  Folder,
  Pagination,
  Tag,
  Video,
  VideoFilter,
} from "../../types";
import { request } from "./client";

export type FolderPlaybackSession = {
  folderId: number;
  currentIndex: number;
  createdAt: number;
  updatedAt: number;
  queue: Array<{
    id: number | null;
    videoId: number | null;
    bvid: string | null;
    title: string | null;
    url: string | null;
    coverUrl: string | null;
    isInvalid: boolean;
  }>;
};

export type StartFolderPlaybackResult = {
  folderId: number;
  session: FolderPlaybackSession | null;
  firstItem: FolderPlaybackSession["queue"][number] | null;
  playable: number;
  skippedInvalid: number;
  truncated: boolean;
  opened: boolean;
};

export async function fetchFolders() {
  const data = await request<{ items: Folder[] }>("/folders");
  return data.items;
}

export async function createFolder(payload: {
  name: string;
  description?: string;
  groupName?: string | null;
}) {
  return request<Folder>("/folders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateFolder(
  id: number,
  payload: { name?: string; description?: string | null; groupName?: string | null },
) {
  return request<Folder>(`/folders/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteFolder(id: number) {
  return request<void>(`/folders/${id}`, {
    method: "DELETE",
  });
}

export async function reorderFolders(folderIds: number[]) {
  return request<{ ok: true; orderedIds: number[] }>("/folders/order", {
    method: "PATCH",
    body: JSON.stringify({ folderIds }),
  });
}

export async function fetchTrashFolders() {
  const data = await request<{ items: Folder[] }>("/trash/folders");
  return data.items;
}

export async function restoreTrashFolder(id: number, restoreVideos = true) {
  return request<{ ok: true }>(`/trash/folders/${id}/restore`, {
    method: "POST",
    body: JSON.stringify({ restoreVideos }),
  });
}

export async function purgeTrashFolder(id: number) {
  return request<void>(`/trash/folders/${id}`, {
    method: "DELETE",
  });
}

export async function createVideo(payload: CreateVideoPayload) {
  return request<Video>("/videos", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchVideoById(id: number) {
  return request<
    Video & {
      folders?: Array<{ id: number; name: string }>;
      tags?: Array<{ id: number; name: string; type: "system" | "custom" }>;
      aiAnalysis?: {
        category: AiCategoryKey;
        analyzedAt: number | null;
        provider: string;
        model: string;
      };
    }
  >(`/videos/${id}`);
}

export async function updateVideo(
  id: number,
  payload: {
    title?: string;
    coverUrl?: string;
    uploader?: string;
    uploaderSpaceUrl?: string | null;
    description?: string;
    partition?: string;
    publishAt?: number | null;
    bvidUrl?: string;
    isInvalid?: boolean;
    customTags?: string[];
    systemTags?: string[];
  },
) {
  return request<Video>(`/videos/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function startFolderPlaybackSession(payload: {
  folderId: number;
  q?: string;
  tags?: string[];
  filters?: VideoFilter;
  openTab?: boolean;
}) {
  return request<StartFolderPlaybackResult>("/playback/folder-session", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

function buildVideoQueryParams(options: {
  q?: string;
  page?: number;
  pageSize?: number;
  folderId?: number;
  tags?: string[];
  filters?: VideoFilter;
}) {
  const searchParams = new URLSearchParams();
  if (options.q !== undefined) searchParams.set("q", options.q);
  if (options.page) searchParams.set("page", String(options.page));
  if (options.pageSize) searchParams.set("pageSize", String(options.pageSize));
  if (options.folderId) searchParams.set("folderId", String(options.folderId));
  if (options.tags && options.tags.length > 0) {
    searchParams.set("tags", options.tags.join(","));
  }
  if (options.filters?.title) searchParams.set("title", options.filters.title);
  if (options.filters?.description) {
    searchParams.set("description", options.filters.description);
  }
  if (options.filters?.uploader) {
    searchParams.set("uploader", options.filters.uploader);
  }
  if (options.filters?.customTag) {
    searchParams.set("customTag", options.filters.customTag);
  }
  if (options.filters?.systemTag) {
    searchParams.set("systemTag", options.filters.systemTag);
  }
  if (options.filters?.from) {
    searchParams.set("from", String(options.filters.from));
  }
  if (options.filters?.to) searchParams.set("to", String(options.filters.to));
  return searchParams;
}

export async function fetchVideos(options: {
  page?: number;
  pageSize?: number;
  folderId?: number;
  tags?: string[];
  filters?: VideoFilter;
}) {
  const searchParams = buildVideoQueryParams(options);
  return request<{ items: Video[]; pagination: Pagination }>(
    `/videos?${searchParams.toString()}`,
  );
}

export async function searchVideos(options: {
  q: string;
  page?: number;
  pageSize?: number;
  folderId?: number;
  tags?: string[];
  filters?: VideoFilter;
}) {
  const searchParams = buildVideoQueryParams(options);
  return request<{ items: Video[]; pagination: Pagination }>(
    `/videos/search?${searchParams.toString()}`,
  );
}

export async function fetchTags(options?: {
  search?: string;
  type?: "system" | "custom";
}) {
  const baseParams = new URLSearchParams();
  if (options?.search) baseParams.set("search", options.search);
  if (options?.type) baseParams.set("type", options.type);

  const pageSize = 100;
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  const allTags: Tag[] = [];

  while (allTags.length < total) {
    const params = new URLSearchParams(baseParams);
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));

    const data = await request<{ items: Tag[]; pagination?: Pagination }>(
      `/tags?${params.toString()}`,
    );
    const items = data.items ?? [];
    allTags.push(...items);

    if (data.pagination?.total !== undefined) {
      total = data.pagination.total;
    } else {
      total = allTags.length;
    }

    if (items.length === 0) break;
    page += 1;
    if (page > 200) break;
  }

  return allTags;
}

export async function createTag(payload: {
  name: string;
  type?: "system" | "custom";
}) {
  return request<Tag>("/tags", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateTag(id: number, payload: { name: string }) {
  return request<Tag>(`/tags/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteTag(id: number) {
  return request<void>(`/tags/${id}`, {
    method: "DELETE",
  });
}

export async function batchMoveOrCopyVideos(payload: {
  videoIds: number[];
  folderId: number;
  sourceFolderId?: number;
  mode: "move" | "copy";
}) {
  const query = payload.sourceFolderId
    ? `?sourceFolderId=${payload.sourceFolderId}`
    : "";
  return request<{ ok: true; affected: number }>(
    `/videos/batch/folders${query}`,
    {
      method: "POST",
      body: JSON.stringify({
        videoIds: payload.videoIds,
        folderId: payload.folderId,
        mode: payload.mode,
      }),
    },
  );
}

export async function batchDeleteVideos(payload: {
  videoIds: number[];
  mode: "folderOnly" | "global";
  folderId?: number;
}) {
  return request<{ ok: true; affected: number }>("/videos/batch/delete", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchTrashVideos(options?: {
  page?: number;
  pageSize?: number;
}) {
  const searchParams = new URLSearchParams();
  if (options?.page) searchParams.set("page", String(options.page));
  if (options?.pageSize) searchParams.set("pageSize", String(options.pageSize));

  return request<{ items: Video[]; pagination: Pagination }>(
    `/trash/videos?${searchParams.toString()}`,
  );
}

export async function restoreTrashVideo(id: number) {
  return request<{ ok: true }>(`/trash/videos/${id}/restore`, {
    method: "POST",
  });
}

export async function purgeTrashVideo(id: number) {
  return request<void>(`/trash/videos/${id}`, {
    method: "DELETE",
  });
}
