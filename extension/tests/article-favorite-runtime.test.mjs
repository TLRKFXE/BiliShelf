import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildArticlePayloadFromDynamicDetail,
  buildArticleSourceKey,
  normalizeCvId,
  normalizeFavoriteArticle,
} from "../shared/article-favorite.js";
import {
  extractOpusId,
  isActionSyncPageUrl,
  isArticleUiUrl,
} from "../utils/bili-action-sync.js";
import { runBackgroundScenario } from "./helpers/background-runtime-harness.mjs";
import { readBackgroundModuleSources } from "./helpers/background-source.mjs";
import { readContentModuleSources } from "./helpers/content-source.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");

const articleUrls = [
  "https://www.bilibili.com/opus/463389081041541660/?from=readlist",
  "https://www.bilibili.com/opus/1230104343281139717",
  "https://www.bilibili.com/opus/1171849743365570560?spm_id_from=333.1387.0.0",
  "https://www.bilibili.com/read/cv328714",
];
const expectedOpusIds = [
  "463389081041541660",
  "1230104343281139717",
  "1171849743365570560",
  "328714",
];

test("article URLs are recognized and preserve the opus id", () => {
  for (const [index, url] of articleUrls.entries()) {
    assert.equal(isArticleUiUrl(url), true);
    assert.equal(isActionSyncPageUrl(url), true);
    assert.equal(extractOpusId(url), expectedOpusIds[index]);
  }
  assert.equal(buildArticleSourceKey("1230104343281139717"), "opus:1230104343281139717");
});

test("article normalization creates a stable source key and safe source URL", () => {
  const article = normalizeFavoriteArticle({
    opusId: "1230104343281139717",
    title: "A saved column",
    summary: "Short summary",
    sourceUrl: articleUrls[1],
    authorName: "Author",
  }, 1700000000000);

  assert.equal(article.sourceKey, "opus:1230104343281139717");
  assert.equal(article.opusId, "1230104343281139717");
  assert.equal(article.savedAt, 1700000000000);
  assert.equal(article.sourceUrl, articleUrls[1]);
});

test("article favorites round-trip through JSON export and import", () => {
  const result = runBackgroundScenario({
    exports: [
      "buildJsonExportResult",
      "parseImportRows",
      "applyImportRowsToState",
    ],
    scenarioSource: `
      const emptyState = () => ({
        counters: { folder: 1, articleFolder: 1, video: 1, folderItem: 1, tag: 1, videoTag: 1, comment: 1, article: 1 },
        folders: [], articleFolders: [], videos: [], folderItems: [], tags: [], videoTags: [],
        followedUps: [], comments: [], articles: [], syncMeta: {}, ai: {},
      });
      const source = emptyState();
      source.articleFolders.push({
        id: 2,
        name: "Columns",
        description: null,
        sortOrder: 1,
        deletedAt: null,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      });
      source.followedUps.push({
        uid: 42,
        name: "Author",
        avatarUrl: "https://i0.hdslb.com/avatar.jpg",
        spaceUrl: "https://space.bilibili.com/42",
        sortOrder: 0,
        importedAt: 1700000000000,
        updatedAt: 1700000000000,
      });
      source.articles.push({
        id: 7,
        sourceKey: "opus:1230104343281139717",
        opusId: "1230104343281139717",
        title: "A saved column",
        summary: "Short summary",
        content: "Full article content",
        coverUrl: "https://i0.hdslb.com/cover.jpg",
        authorName: "Author",
        authorMid: "42",
        authorAvatarUrl: "https://i0.hdslb.com/avatar.jpg",
        sourceUrl: "https://www.bilibili.com/opus/1230104343281139717",
        folderIds: [2],
        savedAt: 1700000000000,
        updatedAt: 1700000000000,
      });
      const exported = buildJsonExportResult(source);
      const parsed = parseImportRows("json", exported.content);
      const target = emptyState();
      const summary = applyImportRowsToState(
        target,
        parsed.rows,
        parsed.skipped,
        parsed.comments,
        parsed.commentsSkipped,
        parsed.articles,
        parsed.followedUps,
      );
      return {
        exportSummary: exported.summary,
        exportedArticleFolders: JSON.parse(exported.content).articleFolders,
        exportedArticles: JSON.parse(exported.content).articles,
        importSummary: summary,
        restored: target.articles,
      };
    `,
  }).result;

  assert.equal(result.exportSummary.articles, 1);
  assert.equal(result.exportSummary.followedUps, 1);
  assert.equal(result.exportSummary.articleFolders, 1);
  assert.equal(result.exportedArticleFolders[0].name, "Columns");
  assert.equal(result.exportedArticles[0].sourceKey, "opus:1230104343281139717");
  assert.deepEqual(result.exportedArticles[0].folders, ["Columns"]);
  assert.equal(result.importSummary.articlesUpserted, 1);
  assert.equal(result.importSummary.articlesSkipped, 0);
  assert.equal(result.importSummary.followedUpsUpserted, 1);
  assert.equal(result.restored[0].title, "A saved column");
  assert.deepEqual(result.restored[0].folderIds, [1]);
});

test("article toggle moves the saved record to trash without losing its payload", () => {
  const result = runBackgroundScenario({
    exports: ["toggleFavoriteArticle"],
    scenarioSource: `
      const state = {
        counters: { article: 1 },
        articles: [],
      };
      const payload = {
        sourceUrl: "https://www.bilibili.com/opus/1230104343281139717",
        opusId: "1230104343281139717",
        title: "A saved column",
        content: "Full article content",
      };
      const first = toggleFavoriteArticle(state, payload);
      const second = toggleFavoriteArticle(state, payload);
      return { first, second, remaining: state.articles };
    `,
  }).result;

  assert.equal(result.first.saved, true);
  assert.equal(result.second.saved, false);
  assert.equal(result.remaining.length, 1);
  assert.equal(result.remaining[0].title, "A saved column");
  assert.equal(typeof result.remaining[0].deletedAt, "number");
});

test("article collector saves folder selection without touching video folders", () => {
  const result = runBackgroundScenario({
    exports: ["saveArticleSelectionToState"],
    scenarioSource: `
      const state = {
        counters: { article: 1, articleFolder: 4 },
        articles: [],
        articleFolders: [
          { id: 2, name: "Columns", description: null, sortOrder: 1, deletedAt: null, createdAt: 1, updatedAt: 1 },
          { id: 3, name: "Research", description: null, sortOrder: 2, deletedAt: null, createdAt: 1, updatedAt: 1 },
        ],
      };
      const payload = {
        sourceUrl: "https://www.bilibili.com/opus/1230104343281139717",
        opusId: "1230104343281139717",
        title: "A saved column",
        content: "Full article content",
        folderIds: [2],
      };
      const first = saveArticleSelectionToState(state, payload);
      const firstIds = [...first.data.article.folderIds];
      const second = saveArticleSelectionToState(state, { ...payload, folderIds: [3] });
      const secondIds = [...second.data.article.folderIds];
      const removed = saveArticleSelectionToState(state, { ...payload, folderIds: [] });
      return {
        firstSaved: first.data.saved,
        firstIds,
        secondIds,
        removedSaved: removed.data.saved,
        articles: state.articles,
      };
    `,
  }).result;

  assert.equal(result.firstSaved, true);
  assert.deepEqual(result.firstIds, [2]);
  assert.deepEqual(result.secondIds, [3]);
  assert.equal(result.removedSaved, false);
  assert.equal(result.articles.length, 1);
  assert.deepEqual(result.articles[0].folderIds, [3]);
  assert.equal(typeof result.articles[0].deletedAt, "number");
});

test("background and content expose paged article APIs and article-page capture", async () => {
  const [background, content] = await Promise.all([
    readBackgroundModuleSources(path.join(repoRoot, "extension")),
    readContentModuleSources(path.join(repoRoot, "extension")),
  ]);

  assert.match(background, /if \(path === "\/articles"\) \{\s*return ok\(queryFavoriteArticles/);
  assert.match(background, /params\.get\("folderId"\)/);
  assert.match(background, /path === "\/articles\/keys"/);
  assert.match(background, /path === "\/articles\/toggle"/);
  assert.match(background, /path === "\/article-folders"/);
  assert.match(background, /path === "\/articles\/by-key"/);
  assert.match(background, /path === "\/articles"[\s\S]*saveArticleSelectionToState/);
  assert.ok(
    background.includes(String.raw`const articleFoldersMatch = path.match(/^\/articles\/(\d+)\/folders$/);`),
  );
  assert.ok(
    background.includes(String.raw`const articleMatch = path.match(/^\/articles\/(\d+)$/);`),
  );
  assert.match(content, /isArticleUiUrl/);
  assert.match(content, /pickArticlePayload/);
  assert.match(content, /fetchDynamicArticleDetail/);
  assert.doesNotMatch(content, /innerHTML\.match\(\/BV/);
  assert.match(content, /requestLocalApi\("POST", "\/articles",/);
  assert.match(content, /requestLocalApi\(\s*"GET",\s*`\/articles\/by-key/);
  assert.match(content, /cs\.articleMode \? "\/article-folders" : "\/folders"/);
  assert.match(content, /saveCollectorItem/);
});

test("t.bilibili.com dynamics map to article mode and deduplicate with opus URLs", () => {
  const dynUrl = "https://t.bilibili.com/602188697334024380";
  const opusUrl = "https://www.bilibili.com/opus/602188697334024380";
  assert.equal(isArticleUiUrl(dynUrl), true);
  assert.equal(isActionSyncPageUrl(dynUrl), true);
  assert.equal(extractOpusId(dynUrl), "602188697334024380");
  assert.equal(
    buildArticleSourceKey(extractOpusId(dynUrl)),
    buildArticleSourceKey(extractOpusId(opusUrl)),
  );
});

test("dynamic detail builder preserves forwarder info, original post, embedded video, and cvId", () => {
  const forwardedVideo = buildArticlePayloadFromDynamicDetail(
    {
      id_str: "385190177693666264",
      type: "DYNAMIC_TYPE_FORWARD",
      modules: {
        module_author: {
          name: "Forwarder",
          mid: 208259,
          face: "https://i0.hdslb.com/forwarder.png",
        },
        module_dynamic: {
          desc: { text: "转发附言内容" },
          major: null,
        },
      },
      orig: {
        id_str: "385078426940755424",
        type: "DYNAMIC_TYPE_AV",
        modules: {
          module_author: { name: "OrigUploader", mid: 8047632 },
          module_dynamic: {
            desc: { text: "原动态文案" },
            major: {
              archive: {
                bvid: "BV1FV411d7u7",
                aid: "412935552",
                title: "原视频标题",
                desc: "原视频简介",
                cover: "http://i0.hdslb.com/cover.jpg",
                jump_url: "//www.bilibili.com/video/BV1FV411d7u7",
              },
            },
          },
        },
      },
    },
    { sourceUrl: "https://t.bilibili.com/385190177693666264" },
  );

  assert.equal(forwardedVideo.sourceKey, "opus:385190177693666264");
  assert.equal(forwardedVideo.authorName, "Forwarder");
  assert.equal(forwardedVideo.origOpusId, "385078426940755424");
  assert.equal(forwardedVideo.origAuthorName, "OrigUploader");
  assert.match(forwardedVideo.origContent, /原动态文案/);
  assert.match(forwardedVideo.content, /转发附言内容/);
  assert.match(forwardedVideo.content, /转发自 @OrigUploader/);
  assert.equal(forwardedVideo.embeddedVideo?.bvid, "BV1FV411d7u7");
  assert.equal(forwardedVideo.cvId, "");

  const forwardedPlain = buildArticlePayloadFromDynamicDetail(
    {
      id_str: "998877665544332211",
      type: "DYNAMIC_TYPE_FORWARD",
      modules: {
        module_author: { name: "Forwarder2", mid: 101 },
        module_dynamic: { desc: { text: "纯文字转发" }, major: null },
      },
      orig: {
        id_str: "112233445566778899",
        type: "DYNAMIC_TYPE_WORD",
        modules: {
          module_author: { name: "OrigAuthor2", mid: 202 },
          module_dynamic: { desc: { text: "原动态纯文本" }, major: null },
        },
      },
    },
    { sourceUrl: "https://t.bilibili.com/998877665544332211" },
  );

  assert.equal(forwardedPlain.embeddedVideo, null);
  assert.equal(forwardedPlain.origOpusId, "112233445566778899");
  assert.match(forwardedPlain.content, /纯文字转发/);
  assert.match(forwardedPlain.content, /原动态纯文本/);

  const columnArticle = buildArticlePayloadFromDynamicDetail(
    {
      id_str: "100515463227185759",
      type: "DYNAMIC_TYPE_ARTICLE",
      basic: { rid_str: "328714" },
      modules: {
        module_author: { name: "B站", mid: 1 },
        module_dynamic: {
          major: {
            article: {
              id: "328714",
              jump_url: "//www.bilibili.com/read/cv328714/",
              title: "公开信",
              desc: "简短摘要",
            },
          },
        },
      },
    },
    {
      content: "更完整的网页正文内容超过简短摘要的长度",
      sourceUrl: "https://www.bilibili.com/opus/100515463227185759",
    },
  );
  assert.equal(columnArticle.cvId, "cv328714");
  assert.equal(columnArticle.content, "更完整的网页正文内容超过简短摘要的长度");

  const drawDynamic = buildArticlePayloadFromDynamicDetail({
    id_str: "602188697334024380",
    type: "DYNAMIC_TYPE_DRAW",
    basic: { rid_str: "175805161" },
    modules: {
      module_author: { name: "Drawer", mid: 2 },
      module_dynamic: { major: { draw: { id: "175805161", items: [] } } },
    },
  });
  assert.equal(drawDynamic.cvId, "");
  assert.equal(normalizeCvId("CV328714"), "cv328714");
});

test("cvId and forwarded metadata round-trip through export/import and search", () => {
  const result = runBackgroundScenario({
    exports: [
      "buildJsonExportResult",
      "parseImportRows",
      "applyImportRowsToState",
      "handleReadOnlyApi",
    ],
    scenarioSource: `
      const emptyState = () => ({
        counters: { folder: 1, articleFolder: 1, video: 1, folderItem: 1, tag: 1, videoTag: 1, comment: 1, article: 1 },
        folders: [], articleFolders: [], videos: [], folderItems: [], tags: [], videoTags: [],
        followedUps: [], comments: [], articles: [], syncMeta: {}, ai: {},
      });
      const source = emptyState();
      source.articleFolders.push({
        id: 1,
        name: "Columns",
        description: null,
        sortOrder: 1,
        deletedAt: null,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      });
      source.articles.push({
        id: 1,
        sourceKey: "opus:100515463227185759",
        opusId: "100515463227185759",
        cvId: "cv328714",
        title: "Column with cvId",
        summary: "Summary",
        content: "Content",
        coverUrl: "",
        authorName: "Author",
        authorMid: "1",
        authorAvatarUrl: "",
        sourceUrl: "https://www.bilibili.com/opus/100515463227185759",
        origOpusId: "385078426940755424",
        origAuthorName: "OrigAuthor",
        origAuthorMid: "2",
        origContent: "Original body",
        embeddedVideo: {
          bvid: "BV1FV411d7u7",
          aid: "412935552",
          title: "Video title",
          url: "https://www.bilibili.com/video/BV1FV411d7u7/",
          coverUrl: "",
        },
        folderIds: [1],
        savedAt: 1700000000000,
        updatedAt: 1700000000000,
        deletedAt: null,
      });
      const exported = buildJsonExportResult(source);
      const parsed = parseImportRows("json", exported.content);
      const target = emptyState();
      applyImportRowsToState(
        target,
        parsed.rows,
        parsed.skipped,
        parsed.comments,
        parsed.commentsSkipped,
        parsed.articles,
        parsed.followedUps,
      );
      const byCv = handleReadOnlyApi(target, "/articles", new URLSearchParams({ q: "cv328714" }));
      const byBv = handleReadOnlyApi(target, "/articles", new URLSearchParams({ q: "BV1FV411d7u7" }));
      return {
        exportedArticle: JSON.parse(exported.content).articles[0],
        restoredArticle: target.articles[0],
        byCvCount: byCv.data?.items?.length || 0,
        byBvCount: byBv.data?.items?.length || 0,
      };
    `,
  }).result;

  assert.equal(result.exportedArticle.cvId, "cv328714");
  assert.equal(result.exportedArticle.origOpusId, "385078426940755424");
  assert.equal(result.exportedArticle.embeddedVideo?.bvid, "BV1FV411d7u7");
  assert.equal(result.restoredArticle.cvId, "cv328714");
  assert.equal(result.restoredArticle.origAuthorName, "OrigAuthor");
  assert.equal(result.restoredArticle.embeddedVideo?.bvid, "BV1FV411d7u7");
  assert.equal(result.byCvCount, 1);
  assert.equal(result.byBvCount, 1);
});
