import { normalizeFavoriteArticle } from "../shared/article-favorite.js";
import { normalizeFavoriteComment } from "../shared/comment-favorite.js";
import {
  buildExportVideoMetadata,
  buildVideoExportMaps,
  normalizeVideoPartition,
} from "../shared/export-video-metadata.js";
import { mergeFollowedUpRecords, normalizeFollowedUpRecord } from "../shared/following-up.js";
import { normalizeBiliSpaceUrl } from "../shared/library-export.js";
import { BLOCKED_SYSTEM_TAGS } from "./constants.ts";
import {
  formatTimestamp,
  normalizeBiliVideoUrl,
  normalizeBvidKey,
  normalizeCoverUrl,
  normalizeKey,
  normalizeText,
  now,
  parsePipeList,
  parseTimestampInput,
  toInt,
  uniqueTextList,
} from "./helpers.ts";
import {
  activeArticleFolders,
  activeFolders,
  ensureTag,
  ensureVideoTag,
} from "./library-index.ts";
import type {
  ArticleFolderRecord,
  FolderRecord,
  ImportArticleRow,
  ImportCommentRow,
  ImportFollowedUpRow,
  ImportVideoRow,
  LocalState,
  VideoRecord,
} from "./types.ts";

function parseCsvRows(content: string) {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];
    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ",") {
      current.push(field);
      field = "";
      continue;
    }
    if (ch === "\n") {
      current.push(field);
      rows.push(current);
      current = [];
      field = "";
      continue;
    }
    if (ch === "\r") continue;
    field += ch;
  }

  if (field.length > 0 || current.length > 0) {
    current.push(field);
    rows.push(current);
  }

  return rows;
}

export function parseImportRows(format: "json" | "csv", content: string) {
  const nowTs = now();
  const rows: ImportVideoRow[] = [];
  const comments: ImportCommentRow[] = [];
  const articles: ImportArticleRow[] = [];
  const followedUps: ImportFollowedUpRow[] = [];
  let skipped = 0;
  let commentsSkipped = 0;

  const pushRow = (row: Partial<ImportVideoRow>) => {
    const bvid = normalizeText(row.bvid);
    const title = normalizeText(row.title);
    const bvidUrl = normalizeBiliVideoUrl(row.bvidUrl, bvid);
    if (!bvid || !title || !bvidUrl) {
      skipped += 1;
      return;
    }
    rows.push({
      bvid,
      title,
      coverUrl: normalizeCoverUrl(row.coverUrl),
      uploader: normalizeText(row.uploader) || "Unknown uploader",
      uploaderSpaceUrl: normalizeBiliSpaceUrl(row.uploaderSpaceUrl),
      description: normalizeText(row.description),
      publishAt: parseTimestampInput(row.publishAt),
      bvidUrl,
      isInvalid: Boolean(row.isInvalid),
      addedAt: parseTimestampInput(row.addedAt) ?? nowTs,
      partition: normalizeVideoPartition(row.partition),
      folders: uniqueTextList((row.folders ?? []) as unknown[]),
      folderGroups: row.folderGroups ?? {},
      customTags: uniqueTextList((row.customTags ?? []) as unknown[]),
      systemTags: uniqueTextList((row.systemTags ?? []) as unknown[]),
    });
  };

  if (format === "json") {
    const parsed = JSON.parse(content) as Record<string, unknown>;
    const jsonVideos = Array.isArray(parsed?.videos)
      ? (parsed.videos as Array<Record<string, unknown>>)
      : [];
    const jsonFolders = Array.isArray(parsed?.folders)
      ? (parsed.folders as Array<Record<string, unknown>>)
      : [];
    const jsonArticleFolders = Array.isArray(parsed?.articleFolders)
      ? (parsed.articleFolders as Array<Record<string, unknown>>)
      : [];
    const jsonFolderItems = Array.isArray(parsed?.folderItems)
      ? (parsed.folderItems as Array<Record<string, unknown>>)
      : [];
    const jsonTags = Array.isArray(parsed?.tags)
      ? (parsed.tags as Array<Record<string, unknown>>)
      : [];
    const jsonVideoTags = Array.isArray(parsed?.videoTags)
      ? (parsed.videoTags as Array<Record<string, unknown>>)
      : [];
    const jsonComments = Array.isArray(parsed?.comments)
      ? (parsed.comments as Array<Record<string, unknown>>)
      : [];
    const jsonArticles = Array.isArray(parsed?.articles)
      ? (parsed.articles as Array<Record<string, unknown>>)
      : [];
    const jsonFollowedUps = Array.isArray(parsed?.followedUps)
      ? (parsed.followedUps as Array<Record<string, unknown>>)
      : [];

    const folderNameById = new Map<number, string>();
    const folderGroupByName = new Map<string, string>();
    for (const folder of jsonFolders) {
      const id = Number(folder.id);
      const name = normalizeText(folder.name);
      if (Number.isFinite(id) && id > 0 && name) {
        folderNameById.set(Math.trunc(id), name);
        const groupName = normalizeText(folder.groupName);
        if (groupName) folderGroupByName.set(normalizeKey(name), groupName);
      }
    }
    const articleFolderNameById = new Map<number, string>();
    const articleFolderGroupByName = new Map<string, string>();
    for (const folder of jsonArticleFolders) {
      const id = Number(folder.id);
      const name = normalizeText(folder.name);
      if (Number.isFinite(id) && id > 0 && name) {
        articleFolderNameById.set(Math.trunc(id), name);
        const groupName = normalizeText(folder.groupName);
        if (groupName) {
          articleFolderGroupByName.set(normalizeKey(name), groupName);
        }
      }
    }

    for (const followedUp of jsonFollowedUps) {
      const normalized = normalizeFollowedUpRecord(followedUp);
      if (normalized) followedUps.push(normalized);
    }

    for (const comment of jsonComments) {
      try {
        const normalized = normalizeFavoriteComment(comment, nowTs);
        const savedAt =
          parseTimestampInput(comment.savedAt ?? comment.savedAtText) ?? nowTs;
        comments.push({
          ...normalized,
          savedAt,
          updatedAt:
            parseTimestampInput(comment.updatedAt ?? comment.updatedAtText) ??
            savedAt,
        });
      } catch {
        commentsSkipped += 1;
      }
    }

    for (const article of jsonArticles) {
      try {
        const normalized = normalizeFavoriteArticle(article, nowTs);
        const explicitFolderNames = Array.isArray(article.folders)
          ? uniqueTextList(article.folders)
          : [];
        const folderNames =
          explicitFolderNames.length > 0
            ? explicitFolderNames
            : normalized.folderIds
                .map(
                  (folderId) =>
                    articleFolderNameById.get(folderId) ||
                    folderNameById.get(folderId) ||
                    "",
                )
                .filter(Boolean);
        articles.push({
          ...normalized,
          folderNames,
          folderGroups: Object.fromEntries(
            folderNames.flatMap((name) => {
              const group = articleFolderGroupByName.get(normalizeKey(name));
              return group ? [[name, group]] : [];
            }),
          ),
        });
      } catch {
        // Ignore malformed article rows while preserving the rest of the backup.
      }
    }

    const tagById = new Map<
      number,
      { name: string; type: "system" | "custom" }
    >();
    for (const tag of jsonTags) {
      const id = Number(tag.id);
      const name = normalizeText(tag.name);
      const type = tag.type === "system" ? "system" : "custom";
      if (Number.isFinite(id) && id > 0 && name) {
        tagById.set(Math.trunc(id), { name, type });
      }
    }

    const foldersByVideoId = new Map<number, string[]>();
    const addedAtByVideoId = new Map<number, number>();
    for (const relation of jsonFolderItems) {
      const videoId = Number(relation.videoId);
      const folderId = Number(relation.folderId);
      const folderName = folderNameById.get(Math.trunc(folderId));
      if (!Number.isFinite(videoId) || videoId <= 0 || !folderName) continue;
      const key = Math.trunc(videoId);
      const bucket = foldersByVideoId.get(key) ?? [];
      if (!bucket.includes(folderName)) bucket.push(folderName);
      foldersByVideoId.set(key, bucket);

      const addedAt = parseTimestampInput(
        relation.addedAt ?? relation.addedAtText,
      );
      if (addedAt && addedAt > 0) {
        const prev = addedAtByVideoId.get(key) ?? 0;
        if (addedAt > prev) addedAtByVideoId.set(key, addedAt);
      }
    }

    const customTagsByVideoId = new Map<number, string[]>();
    const systemTagsByVideoId = new Map<number, string[]>();
    for (const relation of jsonVideoTags) {
      const videoId = Number(relation.videoId);
      const tagId = Number(relation.tagId);
      if (
        !Number.isFinite(videoId) ||
        videoId <= 0 ||
        !Number.isFinite(tagId) ||
        tagId <= 0
      ) {
        continue;
      }
      const tag = tagById.get(Math.trunc(tagId));
      if (!tag) continue;
      const key = Math.trunc(videoId);
      const target =
        tag.type === "system" ? systemTagsByVideoId : customTagsByVideoId;
      const bucket = target.get(key) ?? [];
      if (!bucket.includes(tag.name)) bucket.push(tag.name);
      target.set(key, bucket);
    }

    for (const video of jsonVideos) {
      const videoId = Number(video.id);
      const key =
        Number.isFinite(videoId) && videoId > 0 ? Math.trunc(videoId) : -1;
      const favoriteAt =
        addedAtByVideoId.get(key) ??
        parseTimestampInput(
          video.favoriteAt ??
            video.favoriteAtText ??
            video.addedAt ??
            video.addedAtText,
        ) ??
        nowTs;
      pushRow({
        bvid: normalizeText(video.bvid),
        title: normalizeText(video.title),
        coverUrl: normalizeText(video.coverUrl),
        uploader: normalizeText(video.uploader),
        uploaderSpaceUrl: normalizeText(
          video.uploaderSpaceUrl || video.uploaderUrl,
        ),
        description: normalizeText(video.description),
        publishAt: parseTimestampInput(video.publishAt ?? video.publishAtText),
        bvidUrl: normalizeText(video.bvidUrl),
        isInvalid: Boolean(video.isInvalid),
        partition: normalizeVideoPartition(video.partition),
        addedAt: favoriteAt,
        folders: foldersByVideoId.get(key) ?? ["Imported"],
        folderGroups: Object.fromEntries(
          (foldersByVideoId.get(key) ?? []).flatMap((name) => {
            const group = folderGroupByName.get(normalizeKey(name));
            return group ? [[name, group]] : [];
          }),
        ),
        customTags: customTagsByVideoId.get(key) ?? [],
        systemTags: systemTagsByVideoId.get(key) ?? [],
      });
    }
    return { rows, skipped, comments, commentsSkipped, articles, followedUps };
  }

  const csvRows = parseCsvRows(content);
  if (csvRows.length === 0) {
    return { rows, skipped, comments, commentsSkipped, articles, followedUps };
  }
  const [header, ...bodyRows] = csvRows;
  const indexByName = new Map<string, number>();
  header.forEach((name, idx) => indexByName.set(normalizeText(name), idx));
  const pick = (row: string[], name: string) => {
    const idx = indexByName.get(name);
    if (idx === undefined || idx < 0) return "";
    return row[idx] ?? "";
  };
  for (const row of bodyRows) {
    pushRow({
      bvid: pick(row, "bvid"),
      title: pick(row, "title"),
      coverUrl: pick(row, "coverUrl"),
      uploader: pick(row, "uploader"),
      uploaderSpaceUrl: pick(row, "uploaderSpaceUrl"),
      description: pick(row, "description"),
      publishAt: parseTimestampInput(
        pick(row, "publishAtMs") || pick(row, "publishAt"),
      ),
      bvidUrl: pick(row, "bvidUrl"),
      isInvalid: pick(row, "isInvalid") === "1",
      partition: pick(row, "partition"),
      addedAt:
        parseTimestampInput(
          pick(row, "favoriteAtMs") ||
            pick(row, "favoriteAt") ||
            pick(row, "addedAtMs") ||
            pick(row, "addedAt"),
        ) ?? nowTs,
      folders: parsePipeList(pick(row, "folders")),
      customTags: parsePipeList(pick(row, "customTags")),
      systemTags: parsePipeList(pick(row, "systemTags")),
    });
  }
  return { rows, skipped, comments, commentsSkipped, articles, followedUps };
}

export function ensureFolderByNameForImport(
  state: LocalState,
  rawName: unknown,
) {
  const name = normalizeText(rawName);
  if (!name) return null;
  const timestamp = now();
  const existing = state.folders.find(
    (folder) => normalizeKey(folder.name) === normalizeKey(name),
  );
  if (existing) {
    existing.deletedAt = null;
    existing.updatedAt = timestamp;
    return { folder: existing, created: false };
  }

  const created: FolderRecord = {
    id: state.counters.folder++,
    name,
    description: "Imported",
    remoteMediaId: null,
    sortOrder: activeFolders(state).length + 1,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  state.folders.push(created);
  return { folder: created, created: true };
}

function ensureArticleFolderByNameForImport(
  state: LocalState,
  rawName: unknown,
) {
  state.articleFolders ??= [];
  const name = normalizeText(rawName);
  if (!name) return null;
  const timestamp = now();
  const existing = (state.articleFolders ?? []).find(
    (folder) => normalizeKey(folder.name) === normalizeKey(name),
  );
  if (existing) {
    existing.deletedAt = null;
    existing.updatedAt = timestamp;
    return { folder: existing, created: false };
  }

  const created: ArticleFolderRecord = {
    id: Math.max(1, toInt(state.counters.articleFolder, 1)),
    name,
    description: "Imported",
    groupName: null,
    sortOrder: activeArticleFolders(state).length + 1,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  state.counters.articleFolder = created.id + 1;
  state.articleFolders.push(created);
  return { folder: created, created: true };
}

export function buildExportPayload(state: LocalState) {
  const exportedAt = now();
  const stamp = new Date(exportedAt).toISOString().replace(/[:.]/g, "-");
  const exportFolders = state.folders.filter(
    (folder) => folder.deletedAt === null,
  );
  const exportFolderIds = new Set(exportFolders.map((folder) => folder.id));
  const exportVideos = state.videos.filter((video) => video.deletedAt === null);
  const exportVideoIds = new Set(exportVideos.map((video) => video.id));
  const exportFolderItems = state.folderItems.filter(
    (item) =>
      exportFolderIds.has(item.folderId) && exportVideoIds.has(item.videoId),
  );
  const referencedTagIds = new Set(
    state.videoTags
      .filter((edge) => exportVideoIds.has(edge.videoId))
      .map((edge) => edge.tagId),
  );
  const exportTags = state.tags.filter(
    (tag) => tag.archivedAt === null && referencedTagIds.has(tag.id),
  );
  const exportTagIds = new Set(exportTags.map((tag) => tag.id));
  const exportVideoTags = state.videoTags.filter(
    (edge) => exportVideoIds.has(edge.videoId) && exportTagIds.has(edge.tagId),
  );
  const exportComments = (state.comments ?? [])
    .filter((comment) => comment.deletedAt == null)
    .sort((left, right) => right.savedAt - left.savedAt || right.id - left.id);
  const activeExportArticles = (state.articles ?? []).filter(
    (article) => article.deletedAt == null,
  );
  const legacyArticleFolderIds = new Set(
    activeExportArticles.flatMap((article) => article.folderIds ?? []),
  );
  const exportArticleFolders =
    (state.articleFolders ?? []).length > 0
      ? activeArticleFolders(state)
      : state.folders
          .filter(
            (folder) =>
              folder.deletedAt === null &&
              legacyArticleFolderIds.has(folder.id),
          )
          .map((folder, index) => ({
            id: folder.id,
            name: folder.name,
            description: folder.description,
            groupName: folder.groupName,
            sortOrder: index + 1,
            deletedAt: null,
            createdAt: folder.createdAt,
            updatedAt: folder.updatedAt,
          }));
  const exportArticleFolderById = new Map(
    exportArticleFolders.map((folder) => [folder.id, folder]),
  );
  const exportArticles = activeExportArticles
    .sort((left, right) => right.savedAt - left.savedAt || right.id - left.id)
    .map((article) => {
      const folderIds = (article.folderIds ?? []).filter((folderId) =>
        exportArticleFolderById.has(folderId),
      );
      return {
        ...article,
        folderIds,
        folders: folderIds
          .map((folderId) => exportArticleFolderById.get(folderId)?.name ?? "")
          .filter(Boolean),
      };
    });
  const exportFollowedUps = [...(state.followedUps ?? [])].sort(
    (left, right) => left.sortOrder - left.sortOrder || left.uid - right.uid,
  );
  const {
    folderNamesByVideo,
    folderCountByVideo,
    latestAddedAtByVideo,
    customTagsByVideo,
    systemTagsByVideo,
  } = buildVideoExportMaps(
    {
      ...state,
      folders: exportFolders,
      folderItems: exportFolderItems,
      tags: exportTags,
      videoTags: exportVideoTags,
    },
    exportVideoIds,
  );

  return {
    exportedAt,
    stamp,
    exportFolders,
    exportVideos,
    exportFolderItems,
    exportTags,
    exportVideoTags,
    exportComments,
    exportArticleFolders,
    exportArticles,
    exportFollowedUps,
    folderNamesByVideo,
    folderCountByVideo,
    latestAddedAtByVideo,
    customTagsByVideo,
    systemTagsByVideo,
  };
}

export function buildJsonExportResult(state: LocalState) {
  const {
    exportedAt,
    stamp,
    exportFolders,
    exportVideos: activeExportVideos,
    exportFolderItems,
    exportTags,
    exportVideoTags,
    exportComments,
    exportArticleFolders,
    exportArticles,
    exportFollowedUps,
    latestAddedAtByVideo,
    folderCountByVideo,
    folderNamesByVideo,
    customTagsByVideo,
    systemTagsByVideo,
  } = buildExportPayload(state);
  const summary = {
    folders: exportFolders.length,
    articleFolders: exportArticleFolders.length,
    videos: activeExportVideos.length,
    tags: exportTags.length,
    comments: exportComments.length,
    articles: exportArticles.length,
    followedUps: exportFollowedUps.length,
  };

  const exportVideos = activeExportVideos.map((video) => {
    const metadata = buildExportVideoMetadata(video, {
      folderNamesByVideo,
      folderCountByVideo,
      latestAddedAtByVideo,
      customTagsByVideo,
      systemTagsByVideo,
    });
    const { partition: _partition, ...videoWithoutPartition } = video;
    return {
      ...videoWithoutPartition,
      uploaderSpaceUrl: normalizeBiliSpaceUrl(video.uploaderSpaceUrl),
      folderCount: metadata.folderCount,
      publishAtText: formatTimestamp(video.publishAt),
      favoriteAt: metadata.favoriteAt,
      favoriteAtText: formatTimestamp(metadata.favoriteAt),
    };
  });
  const exportFolderItemsWithText = exportFolderItems.map((item) => ({
    ...item,
    addedAtText: formatTimestamp(item.addedAt),
  }));
  const content = JSON.stringify(
    {
      meta: {
        version: "v1",
        exportedAt,
        exportedAtText: formatTimestamp(exportedAt),
        source: "bilishelf-extension-local",
      },
      folders: exportFolders,
      articleFolders: exportArticleFolders,
      videos: exportVideos,
      folderItems: exportFolderItemsWithText,
      tags: exportTags,
      videoTags: exportVideoTags,
      followedUps: exportFollowedUps,
      comments: exportComments,
      articles: exportArticles,
    },
    null,
    2,
  );

  return {
    format: "json" as const,
    filename: `bilishelf-export-${stamp}.json`,
    mimeType: "application/json;charset=utf-8",
    content,
    summary,
    stamp,
  };
}

export function applyImportRowsToState(
  state: LocalState,
  rows: ImportVideoRow[],
  skippedRows: number,
  commentRows: ImportCommentRow[] = [],
  skippedComments = 0,
  articleRows: ImportArticleRow[] = [],
  followedUpRows: ImportFollowedUpRow[] = [],
) {
  state.articles ??= [];
  state.followedUps ??= [];
  const summary = {
    videosUpserted: 0,
    folderLinksAdded: 0,
    tagsBound: 0,
    foldersCreated: 0,
    tagsCreated: 0,
    rowsSkipped: skippedRows,
    commentsUpserted: 0,
    commentsSkipped: skippedComments,
    articlesUpserted: 0,
    articlesSkipped: 0,
    followedUpsUpserted: 0,
  };

  for (const row of rows) {
    const timestamp = now();
    const existed = state.videos.find(
      (video) => normalizeBvidKey(video.bvid) === normalizeBvidKey(row.bvid),
    );
    const video: VideoRecord = existed || {
      id: state.counters.video++,
      bvid: row.bvid,
      title: row.title,
      coverUrl: normalizeCoverUrl(row.coverUrl),
      uploader: row.uploader,
      uploaderSpaceUrl: normalizeBiliSpaceUrl(row.uploaderSpaceUrl),
      description: row.description,
      partition: normalizeVideoPartition(row.partition),
      publishAt: row.publishAt,
      bvidUrl: row.bvidUrl,
      isInvalid: row.isInvalid,
      deletedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    video.bvid = row.bvid;
    video.title = row.title;
    video.coverUrl = normalizeCoverUrl(row.coverUrl);
    video.uploader = row.uploader || "Unknown uploader";
    video.uploaderSpaceUrl = normalizeBiliSpaceUrl(row.uploaderSpaceUrl);
    video.description = row.description;
    video.partition = normalizeVideoPartition(row.partition);
    video.publishAt = row.publishAt;
    video.bvidUrl = row.bvidUrl;
    video.isInvalid = row.isInvalid;
    video.deletedAt = null;
    video.updatedAt = timestamp;

    if (!existed) state.videos.push(video);
    summary.videosUpserted += 1;

    const folderNames = row.folders.length > 0 ? row.folders : ["Imported"];
    for (const folderName of folderNames) {
      const ensured = ensureFolderByNameForImport(state, folderName);
      if (!ensured) continue;
      const importedGroupName = row.folderGroups?.[folderName];
      if (importedGroupName) {
        ensured.folder.groupName = normalizeText(importedGroupName) || null;
      }
      if (ensured.created) summary.foldersCreated += 1;

      const addedAt = row.addedAt > 0 ? row.addedAt : timestamp;
      const existingLink = state.folderItems.find(
        (item) =>
          item.folderId === ensured.folder.id && item.videoId === video.id,
      );
      if (!existingLink) {
        state.folderItems.push({
          id: state.counters.folderItem++,
          folderId: ensured.folder.id,
          videoId: video.id,
          addedAt,
        });
        summary.folderLinksAdded += 1;
      }
    }

    for (const tagName of row.customTags) {
      const existedTag = state.tags.some(
        (candidate) =>
          candidate.archivedAt === null &&
          candidate.type === "custom" &&
          normalizeKey(candidate.name) === normalizeKey(tagName),
      );
      const tag = ensureTag(state, tagName, "custom");
      if (!tag) continue;
      if (!existedTag) summary.tagsCreated += 1;
      const before = state.videoTags.length;
      ensureVideoTag(state, video.id, tag.id);
      if (state.videoTags.length > before) summary.tagsBound += 1;
    }
    for (const tagName of row.systemTags) {
      if (BLOCKED_SYSTEM_TAGS.has(normalizeText(tagName).toLowerCase())) {
        continue;
      }
      const existedTag = state.tags.some(
        (candidate) =>
          candidate.archivedAt === null &&
          candidate.type === "system" &&
          normalizeKey(candidate.name) === normalizeKey(tagName),
      );
      const tag = ensureTag(state, tagName, "system");
      if (!tag) continue;
      if (!existedTag) summary.tagsCreated += 1;
      const before = state.videoTags.length;
      ensureVideoTag(state, video.id, tag.id);
      if (state.videoTags.length > before) summary.tagsBound += 1;
    }
  }

  for (const row of commentRows) {
    const existing = state.comments.find(
      (comment) => comment.sourceKey === row.sourceKey,
    );
    if (existing) {
      const id = existing.id;
      const savedAt = Math.min(existing.savedAt, row.savedAt);
      Object.assign(existing, row, {
        id,
        savedAt,
        updatedAt: Math.max(existing.updatedAt, row.updatedAt),
        deletedAt: null,
      });
    } else {
      state.comments.push({
        ...row,
        id: state.counters.comment++,
        deletedAt: null,
      });
    }
    summary.commentsUpserted += 1;
  }

  for (const row of articleRows) {
    try {
      const normalized = normalizeFavoriteArticle(row, now());
      const folderIds: number[] = [];
      for (const folderName of uniqueTextList(row.folderNames ?? [])) {
        const ensured = ensureArticleFolderByNameForImport(state, folderName);
        if (!ensured) continue;
        const importedGroupName = row.folderGroups?.[folderName];
        if (importedGroupName) {
          ensured.folder.groupName = normalizeText(importedGroupName) || null;
        }
        if (ensured.created) summary.foldersCreated += 1;
        folderIds.push(ensured.folder.id);
      }
      normalized.folderIds = folderIds;
      const existing = state.articles.find(
        (article) => article.sourceKey === normalized.sourceKey,
      );
      if (existing) {
        const id = existing.id;
        const savedAt = Math.min(existing.savedAt, normalized.savedAt);
        Object.assign(existing, normalized, {
          id,
          savedAt,
          updatedAt: Math.max(existing.updatedAt, normalized.updatedAt),
          deletedAt: null,
        });
      } else {
        state.articles.push({
          ...normalized,
          id: state.counters.article++,
          deletedAt: null,
        });
      }
      summary.articlesUpserted += 1;
    } catch {
      summary.articlesSkipped += 1;
    }
  }

  if (followedUpRows.length > 0) {
    const merged = mergeFollowedUpRecords(
      state.followedUps,
      followedUpRows,
      now(),
    );
    state.followedUps = merged.records;
    summary.followedUpsUpserted = followedUpRows.length;
  }

  return summary;
}
