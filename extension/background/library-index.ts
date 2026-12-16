import {
  getExtensionStorageArea,
  promisifyStorageArea,
} from "../shared/extension-storage.js";
import type { StorageAreaLike } from "../shared/extension-storage.js";
import {
  FOLDER_PLAYBACK_STORAGE_KEY,
  buildFolderPlaybackSession,
  findPlaybackQueueIndex,
  normalizePlaybackSession,
} from "../shared/folder-playback-session.js";
import {
  includesIgnoreCase,
  normalizeBiliVideoUrl,
  normalizeKey,
  normalizeOutputBvid,
  normalizeText,
  now,
  paginate,
  toInt,
  toIntOrNull,
} from "./helpers.ts";
import {
  getCachedStateSnapshot,
  setCachedIndexesSnapshot,
} from "./state.ts";
import type {
  FolderItemRecord,
  FolderPlaybackCursor,
  FolderPlaybackQueueItem,
  FolderPlaybackRequest,
  FolderPlaybackSessionRecord,
  FolderRecord,
  LocalState,
  LocalStateIndexes,
  TagRecord,
  VideoListArgs,
  VideoRecord,
  VideoTagSummary,
} from "./types.ts";

export function activeFolders(state: LocalState) {
  return state.folders
    .filter((folder) => folder.deletedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt);
}

export function activeArticleFolders(state: LocalState) {
  return (state.articleFolders ?? [])
    .filter((folder) => folder.deletedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt);
}

export function folderItemExists(
  state: LocalState,
  folderId: number,
  videoId: number,
) {
  return state.folderItems.some(
    (item) => item.folderId === folderId && item.videoId === videoId,
  );
}

export function hasActiveFolder(state: LocalState, videoId: number) {
  return state.folderItems.some((item) => {
    if (item.videoId !== videoId) return false;
    const folder = state.folders.find((row) => row.id === item.folderId);
    return !!folder && folder.deletedAt === null;
  });
}

export function markOrphanVideosDeleted(state: LocalState) {
  const ts = now();
  for (const video of state.videos) {
    if (video.deletedAt !== null) continue;
    if (!hasActiveFolder(state, video.id)) {
      video.deletedAt = ts;
      video.updatedAt = ts;
    }
  }
}

export function copyVideoToFolder(
  state: LocalState,
  folderId: number,
  videoId: number,
) {
  const video = state.videos.find(
    (row) => row.id === videoId && row.deletedAt === null,
  );
  if (!video) return false;

  // Copying changes folder membership only. Keep one video entity and one BV ID
  // so tags, metadata, and later synchronization stay shared.
  if (!folderItemExists(state, folderId, videoId)) {
    state.folderItems.push({
      id: state.counters.folderItem++,
      folderId,
      videoId,
      addedAt: now(),
    });
  }
  video.updatedAt = now();
  return true;
}

export function ensureTag(
  state: LocalState,
  rawName: unknown,
  type: "system" | "custom",
) {
  const name = normalizeText(rawName);
  if (!name) return null;

  const key = normalizeKey(name);
  const existing = state.tags.find(
    (tag) =>
      tag.archivedAt === null &&
      tag.type === type &&
      normalizeKey(tag.name) === key,
  );
  if (existing) return existing;

  const created: TagRecord = {
    id: state.counters.tag++,
    name,
    type,
    createdAt: now(),
    archivedAt: null,
  };
  state.tags.push(created);
  return created;
}

export function ensureVideoTag(
  state: LocalState,
  videoId: number,
  tagId: number,
) {
  if (
    state.videoTags.some(
      (edge) => edge.videoId === videoId && edge.tagId === tagId,
    )
  ) {
    return;
  }
  state.videoTags.push({
    id: state.counters.videoTag++,
    videoId,
    tagId,
  });
}

export function emptyVideoTagSummary(): VideoTagSummary {
  return {
    tags: [],
    systemTags: [],
    customTags: [],
  };
}

export function buildLocalStateIndexes(state: LocalState): LocalStateIndexes {
  const activeFoldersById = new Map<number, FolderRecord>();
  for (const folder of state.folders) {
    if (folder.deletedAt === null) {
      activeFoldersById.set(folder.id, folder);
    }
  }

  const activeVideoIds = new Set<number>();
  const videosById = new Map<number, VideoRecord>();
  for (const video of state.videos) {
    videosById.set(video.id, video);
    if (video.deletedAt === null) {
      activeVideoIds.add(video.id);
    }
  }

  const folderItemsByVideoId = new Map<number, FolderItemRecord[]>();
  const activeFolderIdsByVideoId = new Map<number, Set<number>>();
  const activeFolderItemCountByFolderId = new Map<number, number>();
  const activeAddedAtByVideoId = new Map<number, number>();
  const activeAddedAtByFolderAndVideoId = new Map<
    number,
    Map<number, number>
  >();
  for (const item of state.folderItems) {
    const existingItems = folderItemsByVideoId.get(item.videoId);
    if (existingItems) {
      existingItems.push(item);
    } else {
      folderItemsByVideoId.set(item.videoId, [item]);
    }

    if (!activeFoldersById.has(item.folderId)) continue;

    let folderIds = activeFolderIdsByVideoId.get(item.videoId);
    if (!folderIds) {
      folderIds = new Set<number>();
      activeFolderIdsByVideoId.set(item.videoId, folderIds);
    }
    folderIds.add(item.folderId);

    if (activeVideoIds.has(item.videoId)) {
      activeFolderItemCountByFolderId.set(
        item.folderId,
        (activeFolderItemCountByFolderId.get(item.folderId) ?? 0) + 1,
      );
      activeAddedAtByVideoId.set(
        item.videoId,
        Math.max(activeAddedAtByVideoId.get(item.videoId) ?? 0, item.addedAt),
      );
      let folderAddedAt = activeAddedAtByFolderAndVideoId.get(item.folderId);
      if (!folderAddedAt) {
        folderAddedAt = new Map<number, number>();
        activeAddedAtByFolderAndVideoId.set(item.folderId, folderAddedAt);
      }
      folderAddedAt.set(
        item.videoId,
        Math.max(folderAddedAt.get(item.videoId) ?? 0, item.addedAt),
      );
    }
  }

  const activeTagsById = new Map<number, TagRecord>();
  for (const tag of state.tags) {
    if (tag.archivedAt === null) {
      activeTagsById.set(tag.id, tag);
    }
  }

  const tagSetsByVideoId = new Map<
    number,
    { tags: Set<string>; systemTags: Set<string>; customTags: Set<string> }
  >();
  for (const edge of state.videoTags) {
    const tag = activeTagsById.get(edge.tagId);
    if (!tag) continue;

    let summary = tagSetsByVideoId.get(edge.videoId);
    if (!summary) {
      summary = {
        tags: new Set<string>(),
        systemTags: new Set<string>(),
        customTags: new Set<string>(),
      };
      tagSetsByVideoId.set(edge.videoId, summary);
    }

    summary.tags.add(tag.name);
    if (tag.type === "system") {
      summary.systemTags.add(tag.name);
    } else {
      summary.customTags.add(tag.name);
    }
  }

  const tagSummaryByVideoId = new Map<number, VideoTagSummary>();
  for (const [videoId, summary] of tagSetsByVideoId) {
    tagSummaryByVideoId.set(videoId, {
      tags: Array.from(summary.tags),
      systemTags: Array.from(summary.systemTags),
      customTags: Array.from(summary.customTags),
    });
  }

  const compareVideoIds = (
    leftId: number,
    rightId: number,
    folderId?: number,
  ) => {
    const left = videosById.get(leftId);
    const right = videosById.get(rightId);
    const folderAddedAt =
      folderId === undefined
        ? null
        : (activeAddedAtByFolderAndVideoId.get(folderId) ?? null);
    const leftRank =
      (folderAddedAt?.get(leftId) ?? activeAddedAtByVideoId.get(leftId) ?? 0) ||
      left?.updatedAt ||
      0;
    const rightRank =
      (folderAddedAt?.get(rightId) ??
        activeAddedAtByVideoId.get(rightId) ??
        0) ||
      right?.updatedAt ||
      0;
    return rightRank - leftRank || rightId - leftId;
  };

  const sortedActiveVideoIds = Array.from(activeVideoIds)
    .filter((videoId) => (activeFolderIdsByVideoId.get(videoId)?.size ?? 0) > 0)
    .sort((leftId, rightId) => compareVideoIds(leftId, rightId));
  const sortedDeletedVideoIds = state.videos
    .filter((video) => video.deletedAt !== null)
    .sort(
      (left, right) =>
        (right.deletedAt ?? 0) - (left.deletedAt ?? 0) || right.id - left.id,
    )
    .map((video) => video.id);
  const sortedActiveVideoIdsByFolderId = new Map<number, number[]>();
  for (const [folderId, addedAtByVideoId] of activeAddedAtByFolderAndVideoId) {
    sortedActiveVideoIdsByFolderId.set(
      folderId,
      Array.from(addedAtByVideoId.keys()).sort((leftId, rightId) =>
        compareVideoIds(leftId, rightId, folderId),
      ),
    );
  }

  return {
    activeFoldersById,
    activeVideoIds,
    videosById,
    folderItemsByVideoId,
    activeFolderIdsByVideoId,
    activeFolderItemCountByFolderId,
    tagSummaryByVideoId,
    sortedActiveVideoIds,
    sortedDeletedVideoIds,
    sortedActiveVideoIdsByFolderId,
  };
}

export function getLocalStateIndexes(state: LocalState) {
  const snapshot = getCachedStateSnapshot();
  if (
    state === snapshot.cachedState &&
    snapshot.cachedIndexes?.revision === snapshot.stateRevision
  ) {
    return snapshot.cachedIndexes.value;
  }
  const value = buildLocalStateIndexes(state);
  if (state === snapshot.cachedState) {
    setCachedIndexesSnapshot({ revision: snapshot.stateRevision, value });
  }
  return value;
}

export function getTagSummaryForVideo(state: LocalState, videoId: number) {
  const links = state.videoTags.filter((edge) => edge.videoId === videoId);
  const tags = links
    .map((edge) => state.tags.find((tag) => tag.id === edge.tagId))
    .filter((tag): tag is TagRecord => !!tag && tag.archivedAt === null);

  const systemTags = tags
    .filter((tag) => tag.type === "system")
    .map((tag) => tag.name);
  const customTags = tags
    .filter((tag) => tag.type === "custom")
    .map((tag) => tag.name);

  return {
    tags: Array.from(new Set(tags.map((tag) => tag.name))),
    systemTags: Array.from(new Set(systemTags)),
    customTags: Array.from(new Set(customTags)),
  };
}

export function computeAddedAtFromItems(
  items: FolderItemRecord[],
  activeFoldersById: Map<number, FolderRecord>,
  folderId?: number,
) {
  const active = items.filter((item) => {
    const folder = activeFoldersById.get(item.folderId);
    if (!folder || folder.deletedAt !== null) return false;
    if (folderId !== undefined && folder.id !== folderId) return false;
    return true;
  });

  if (active.length === 0) return null;
  return active.reduce((max, item) => Math.max(max, item.addedAt), 0);
}

export function computeAddedAt(
  state: LocalState,
  videoId: number,
  folderId?: number,
) {
  const indexes = getLocalStateIndexes(state);
  return computeAddedAtFromItems(
    indexes.folderItemsByVideoId.get(videoId) ?? [],
    indexes.activeFoldersById,
    folderId,
  );
}

export function mapVideo(
  state: LocalState,
  video: VideoRecord,
  folderId?: number,
  indexes?: LocalStateIndexes,
) {
  const tagSummary =
    indexes?.tagSummaryByVideoId.get(video.id) ??
    (indexes ? emptyVideoTagSummary() : getTagSummaryForVideo(state, video.id));
  const addedAt = indexes
    ? computeAddedAtFromItems(
        indexes.folderItemsByVideoId.get(video.id) ?? [],
        indexes.activeFoldersById,
        folderId,
      )
    : computeAddedAt(state, video.id, folderId);
  return {
    ...video,
    bvid: normalizeOutputBvid(video.bvid),
    addedAt,
    tags: tagSummary.tags,
    systemTags: tagSummary.systemTags,
    customTags: tagSummary.customTags,
  };
}

function hasVideoFilters(args: VideoListArgs) {
  return Boolean(
    args.tags?.length ||
    normalizeText(args.q) ||
    normalizeText(args.title) ||
    normalizeText(args.description) ||
    normalizeText(args.uploader) ||
    normalizeText(args.customTag) ||
    normalizeText(args.systemTag) ||
    (args.from !== null && args.from !== undefined) ||
    (args.to !== null && args.to !== undefined),
  );
}

function getBaseVideoIds(args: VideoListArgs, indexes: LocalStateIndexes) {
  if (args.includeDeleted) return indexes.sortedDeletedVideoIds;
  if (args.folderId !== undefined) {
    return indexes.sortedActiveVideoIdsByFolderId.get(args.folderId) ?? [];
  }
  return indexes.sortedActiveVideoIds;
}

function buildVideoQueryCacheKey(args: VideoListArgs) {
  return JSON.stringify({
    includeDeleted: args.includeDeleted,
    folderId: args.folderId ?? null,
    tags: (args.tags ?? [])
      .map((item) => normalizeKey(item))
      .filter(Boolean)
      .sort(),
    q: normalizeKey(args.q),
    title: normalizeKey(args.title),
    description: normalizeKey(args.description),
    uploader: normalizeKey(args.uploader),
    customTag: normalizeKey(args.customTag),
    systemTag: normalizeKey(args.systemTag),
    from: args.from ?? null,
    to: args.to ?? null,
  });
}

function getVideoIdsForQuery(
  state: LocalState,
  args: VideoListArgs,
  indexes = getLocalStateIndexes(state),
) {
  const baseIds = getBaseVideoIds(args, indexes);
  if (!hasVideoFilters(args)) return baseIds;

  const snapshot = getCachedStateSnapshot();
  const cacheKey = buildVideoQueryCacheKey(args);
  if (state === snapshot.cachedState) {
    const cached = snapshot.videoQueryResultCache.get(cacheKey);
    if (cached?.revision === snapshot.stateRevision) {
      snapshot.videoQueryResultCache.delete(cacheKey);
      snapshot.videoQueryResultCache.set(cacheKey, cached);
      return cached.ids;
    }
  }

  const requiredTags = (args.tags || [])
    .map((item) => normalizeKey(item))
    .filter(Boolean);
  const qKeyword = normalizeText(args.q);
  const titleKeyword = normalizeText(args.title);
  const descriptionKeyword = normalizeText(args.description);
  const uploaderKeyword = normalizeText(args.uploader);
  const customTagKeyword = normalizeText(args.customTag);
  const systemTagKeyword = normalizeText(args.systemTag);

  const ids = baseIds.filter((videoId) => {
    const video = indexes.videosById.get(videoId);
    if (!video) return false;
    const tagSummary =
      indexes.tagSummaryByVideoId.get(videoId) ?? emptyVideoTagSummary();

    const allTags = tagSummary.tags;
    if (
      requiredTags.length > 0 &&
      !requiredTags.every((keyword) =>
        allTags.some((tagName) => normalizeKey(tagName) === keyword),
      )
    ) {
      return false;
    }

    if (qKeyword) {
      const hitTitle = includesIgnoreCase(video.title, qKeyword);
      const hitTag = allTags.some((tagName) =>
        includesIgnoreCase(tagName, qKeyword),
      );
      if (!hitTitle && !hitTag) return false;
    }

    if (titleKeyword && !includesIgnoreCase(video.title, titleKeyword)) {
      return false;
    }
    if (
      descriptionKeyword &&
      !includesIgnoreCase(video.description, descriptionKeyword)
    ) {
      return false;
    }
    if (uploaderKeyword && !includesIgnoreCase(video.uploader, uploaderKeyword)) {
      return false;
    }

    if (
      customTagKeyword &&
      !tagSummary.customTags.some((tagName) =>
        includesIgnoreCase(tagName, customTagKeyword),
      )
    ) {
      return false;
    }

    if (
      systemTagKeyword &&
      !tagSummary.systemTags.some((tagName) =>
        includesIgnoreCase(tagName, systemTagKeyword),
      )
    ) {
      return false;
    }

    const addedAt =
      computeAddedAtFromItems(
        indexes.folderItemsByVideoId.get(videoId) ?? [],
        indexes.activeFoldersById,
        args.folderId,
      ) ?? 0;
    if (args.from !== null && args.from !== undefined && addedAt < args.from) {
      return false;
    }
    if (args.to !== null && args.to !== undefined && addedAt > args.to) {
      return false;
    }

    return true;
  });

  if (state === snapshot.cachedState) {
    snapshot.videoQueryResultCache.set(cacheKey, {
      revision: snapshot.stateRevision,
      ids,
    });
    while (snapshot.videoQueryResultCache.size > 20) {
      const oldestKey = snapshot.videoQueryResultCache.keys().next().value as
        | string
        | undefined;
      if (!oldestKey) break;
      snapshot.videoQueryResultCache.delete(oldestKey);
    }
  }
  return ids;
}

export function filterVideoList(state: LocalState, args: VideoListArgs) {
  const indexes = getLocalStateIndexes(state);
  return getVideoIdsForQuery(state, args, indexes)
    .map((videoId) => indexes.videosById.get(videoId))
    .filter((video): video is VideoRecord => Boolean(video))
    .map((video) => mapVideo(state, video, args.folderId, indexes));
}

export function queryVideoPage(
  state: LocalState,
  args: VideoListArgs,
  pageRaw: string | null,
  pageSizeRaw: string | null,
) {
  const indexes = getLocalStateIndexes(state);
  const ids = getVideoIdsForQuery(state, args, indexes);
  const page = Math.max(1, toInt(pageRaw, 1));
  const pageSize = Math.max(1, toInt(pageSizeRaw, 30));
  const start = (page - 1) * pageSize;
  const items = ids
    .slice(start, start + pageSize)
    .map((videoId) => indexes.videosById.get(videoId))
    .filter((video): video is VideoRecord => Boolean(video))
    .map((video) => mapVideo(state, video, args.folderId, indexes));
  return {
    items,
    pagination: { page, pageSize, total: ids.length },
  };
}

export function listActiveFoldersWithCounts(
  state: LocalState,
  indexes = getLocalStateIndexes(state),
) {
  return activeFolders(state).map((folder) => ({
    ...folder,
    itemCount: indexes.activeFolderItemCountByFolderId.get(folder.id) ?? 0,
  }));
}

export function listActiveArticleFoldersWithCounts(state: LocalState) {
  const activeIds = new Set(
    activeArticleFolders(state).map((folder) => folder.id),
  );
  const countByFolderId = new Map<number, number>();
  for (const article of state.articles ?? []) {
    if (article.deletedAt != null) continue;
    for (const folderId of article.folderIds ?? []) {
      if (!activeIds.has(folderId)) continue;
      countByFolderId.set(folderId, (countByFolderId.get(folderId) ?? 0) + 1);
    }
  }
  return activeArticleFolders(state).map((folder) => ({
    ...folder,
    itemCount: countByFolderId.get(folder.id) ?? 0,
  }));
}

export function listTagsWithUsageCounts(
  state: LocalState,
  args: {
    page: string | null;
    pageSize: string | null;
    type: string | null;
    search: string;
  },
) {
  const indexes = getLocalStateIndexes(state);
  const usageCountByTagId = new Map<number, Set<number>>();
  for (const edge of state.videoTags) {
    if (!indexes.activeVideoIds.has(edge.videoId)) continue;
    let videoIds = usageCountByTagId.get(edge.tagId);
    if (!videoIds) {
      videoIds = new Set<number>();
      usageCountByTagId.set(edge.tagId, videoIds);
    }
    videoIds.add(edge.videoId);
  }

  const items = state.tags
    .filter((tag) => tag.archivedAt === null)
    .filter((tag) =>
      args.type === "system" || args.type === "custom"
        ? tag.type === args.type
        : true,
    )
    .filter((tag) =>
      args.search ? includesIgnoreCase(tag.name, args.search) : true,
    )
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((tag) => ({
      id: tag.id,
      name: tag.name,
      type: tag.type,
      usageCount: usageCountByTagId.get(tag.id)?.size ?? 0,
      createdAt: tag.createdAt,
    }));

  return paginate(items, args.page, args.pageSize);
}

export function removeVideoCompletely(state: LocalState, videoId: number) {
  state.videos = state.videos.filter((video) => video.id !== videoId);
  state.folderItems = state.folderItems.filter(
    (item) => item.videoId !== videoId,
  );
  state.videoTags = state.videoTags.filter((edge) => edge.videoId !== videoId);
}

export function recalculateFolderSortOrders(state: LocalState) {
  const active = activeFolders(state);
  active.forEach((folder, index) => {
    folder.sortOrder = index + 1;
  });
}

function getPlaybackStorageArea(storage?: StorageAreaLike) {
  const resolved = storage
    ? promisifyStorageArea(storage)
    : getExtensionStorageArea();
  if (!resolved) {
    throw new Error("chrome.storage.local is unavailable");
  }
  return resolved;
}

function normalizeFolderPlaybackSessionRecord(
  session: unknown,
): FolderPlaybackSessionRecord | null {
  const normalized = normalizePlaybackSession(
    session,
  ) as Partial<FolderPlaybackSessionRecord> | null;
  if (!normalized) return null;

  return {
    folderId: Math.max(0, toInt(normalized.folderId, 0)),
    queue: Array.isArray(normalized.queue)
      ? (normalized.queue as FolderPlaybackQueueItem[])
      : [],
    currentIndex: Math.max(0, toInt(normalized.currentIndex, 0)),
    createdAt: toInt(normalized.createdAt, now()),
    updatedAt: toInt(normalized.updatedAt, now()),
  };
}

export function buildFolderPlaybackSessionFromState(
  state: LocalState,
  request: FolderPlaybackRequest = {},
) {
  const folderId = toInt(request.folderId);
  if (folderId <= 0) {
    throw new Error("folderId is required");
  }

  const folder = state.folders.find(
    (item) => item.id === folderId && item.deletedAt === null,
  );
  if (!folder) {
    throw new Error("Folder not found");
  }

  const rawFilters =
    request.filters && typeof request.filters === "object"
      ? (request.filters as Record<string, unknown>)
      : {};
  const videos = filterVideoList(state, {
    includeDeleted: false,
    folderId,
    tags: Array.isArray(request.tags)
      ? request.tags.map((item) => normalizeText(item)).filter(Boolean)
      : [],
    q: normalizeText(request.q),
    title: normalizeText(rawFilters.title),
    description: normalizeText(rawFilters.description),
    uploader: normalizeText(rawFilters.uploader),
    customTag: normalizeText(rawFilters.customTag),
    systemTag: normalizeText(rawFilters.systemTag),
    from: toIntOrNull(rawFilters.from),
    to: toIntOrNull(rawFilters.to),
  });

  const built = buildFolderPlaybackSession(
    videos.map((video) => ({
      ...video,
      videoId: video.id,
      url: normalizeBiliVideoUrl(video.bvidUrl, video.bvid),
    })),
  );

  const queuedAt = now();
  const session = normalizeFolderPlaybackSessionRecord({
    folderId,
    queue: built.queue,
    currentIndex: 0,
    createdAt: queuedAt,
    updatedAt: queuedAt,
  });

  return {
    folderId,
    session: session && session.queue.length > 0 ? session : null,
    firstItem: session?.queue[0] ?? null,
    playable: session?.queue.length ?? 0,
    skippedInvalid: built.skippedInvalid,
    truncated: built.truncated,
  };
}

export async function getStoredFolderPlaybackSession(
  storage?: StorageAreaLike,
) {
  const area = getPlaybackStorageArea(storage);
  const result = await area.get([FOLDER_PLAYBACK_STORAGE_KEY]);
  return normalizeFolderPlaybackSessionRecord(
    result[FOLDER_PLAYBACK_STORAGE_KEY],
  );
}

export async function setStoredFolderPlaybackSession(
  session: unknown,
  storage?: StorageAreaLike,
) {
  const area = getPlaybackStorageArea(storage);
  const normalized = normalizeFolderPlaybackSessionRecord(session);
  if (!normalized) {
    throw new Error("session is required");
  }
  await area.set({
    [FOLDER_PLAYBACK_STORAGE_KEY]: normalized,
  });
  return normalized;
}

export async function updateStoredFolderPlaybackCurrent(
  cursor: FolderPlaybackCursor = {},
  storage?: StorageAreaLike,
) {
  const area = getPlaybackStorageArea(storage);
  const current = await getStoredFolderPlaybackSession(area);
  if (!current) {
    throw new Error("No active playback session");
  }

  const nextIndex = findPlaybackQueueIndex(current.queue, {
    videoId: toIntOrNull(cursor.videoId) ?? undefined,
    bvid: normalizeText(cursor.bvid) || undefined,
  });
  if (nextIndex < 0) {
    throw new Error("Playback item not found in active session");
  }

  const updated = normalizeFolderPlaybackSessionRecord({
    ...current,
    currentIndex: nextIndex,
    updatedAt: now(),
  });
  if (!updated) {
    throw new Error("Failed to update playback session");
  }

  await area.set({
    [FOLDER_PLAYBACK_STORAGE_KEY]: updated,
  });
  return updated;
}

export async function clearStoredFolderPlaybackSession(
  storage?: StorageAreaLike,
) {
  const area = getPlaybackStorageArea(storage);
  await area.remove([FOLDER_PLAYBACK_STORAGE_KEY]);
}
