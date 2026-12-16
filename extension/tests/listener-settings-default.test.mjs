import test from "node:test";
import assert from "node:assert/strict";

import { runBackgroundScenario } from "./helpers/background-runtime-harness.mjs";

test("Bilibili-to-local listener defaults on while preserving an explicit opt-out", () => {
  const payload = runBackgroundScenario({
    exports: [
      "defaultBidirectionalSyncMeta",
      "normalizeBiliToLocalEnabled",
      "normalizeBiliDeleteToLocalEnabled",
    ],
    scenarioSource: `
      return {
        defaults: defaultBidirectionalSyncMeta(),
        missing: normalizeBiliToLocalEnabled(undefined),
        enabled: normalizeBiliToLocalEnabled(true),
        disabled: normalizeBiliToLocalEnabled(false),
        deleteMissing: normalizeBiliDeleteToLocalEnabled(undefined),
        deleteDisabled: normalizeBiliDeleteToLocalEnabled(false),
      };
    `,
  });

  assert.equal(payload.result.defaults.biliToLocalEnabled, true);
  assert.equal(payload.result.defaults.biliDeleteToLocalEnabled, true);
  assert.equal(payload.result.defaults.localToBiliEnabled, false);
  assert.equal(payload.result.missing, true);
  assert.equal(payload.result.enabled, true);
  assert.equal(payload.result.disabled, false);
  assert.equal(payload.result.deleteMissing, true);
  assert.equal(payload.result.deleteDisabled, false);
});

test("biliDeleteToLocalEnabled controls whether Bilibili removals delete local folder links", () => {
  const payload = runBackgroundScenario({
    exports: ["pullSingleFavoriteVideoFromBiliToLocal"],
    preImportSource: `
      globalThis.fetch = async (url) => {
        const respond = (payload) => ({
          ok: true,
          status: 200,
          json: async () => payload,
          text: async () => JSON.stringify(payload),
        });
        if (String(url).includes("/x/web-interface/view")) {
          return respond({
            code: 0,
            data: {
              bvid: "BV1Ab411c7mD",
              aid: 1001,
              title: "Test video",
              pic: "",
              desc: "",
              owner: { name: "UP", mid: 10 },
              pubdate: 1700000000,
            },
          });
        }
        if (String(url).includes("/x/web-interface/nav")) {
          return respond({ code: 0, data: { isLogin: true, mid: 88 } });
        }
        if (String(url).includes("/x/v3/fav/folder/created/list-all")) {
          return respond({
            code: 0,
            data: {
              list: [
                { id: 100, title: "Folder A", media_count: 1, fav_state: 0 },
                { id: 200, title: "Folder B", media_count: 1, fav_state: 1 },
              ],
            },
          });
        }
        throw new Error("Unexpected fetch: " + url);
      };
    `,
    scenarioSource: `
      const base = () => ({
        counters: { folder: 3, articleFolder: 1, video: 2, folderItem: 2, tag: 1, videoTag: 1, comment: 1, article: 1 },
        folders: [
          { id: 1, name: "Folder A", description: null, remoteMediaId: 100, sortOrder: 1, deletedAt: null, createdAt: 1, updatedAt: 1 },
          { id: 2, name: "Folder B", description: null, remoteMediaId: 200, sortOrder: 2, deletedAt: null, createdAt: 1, updatedAt: 1 },
        ],
        articleFolders: [],
        videos: [
          { id: 1, bvid: "BV1Ab411c7mD", title: "Test video", coverUrl: "", uploader: "UP", uploaderSpaceUrl: null, description: "", partition: "", publishAt: null, bvidUrl: "https://www.bilibili.com/video/BV1Ab411c7mD/", isInvalid: false, deletedAt: null, createdAt: 1, updatedAt: 1 },
        ],
        folderItems: [{ id: 1, folderId: 1, videoId: 1, addedAt: 1 }],
        tags: [],
        videoTags: [],
        followedUps: [],
        comments: [],
        articles: [],
        syncMeta: {
          bidirectionalSync: {
            biliToLocalEnabled: true,
            biliDeleteToLocalEnabled: false,
            localToBiliEnabled: false,
            updatedAt: 1,
          },
        },
        ai: {},
      });

      const keepState = base();
      const keepRes = await pullSingleFavoriteVideoFromBiliToLocal(keepState, { bvid: "BV1Ab411c7mD" });

      const syncDeleteState = base();
      syncDeleteState.syncMeta.bidirectionalSync.biliDeleteToLocalEnabled = true;
      const syncDeleteRes = await pullSingleFavoriteVideoFromBiliToLocal(syncDeleteState, { bvid: "BV1Ab411c7mD" });

      return {
        keepRes,
        keepFolderIds: keepState.folderItems.map((item) => item.folderId),
        syncDeleteRes,
        syncDeleteFolderIds: syncDeleteState.folderItems.map((item) => item.folderId),
      };
    `,
  }).result;

  assert.equal(payload.keepRes.folderLinksAdded, 1);
  assert.equal(payload.keepRes.folderLinksRemoved, 0);
  assert.deepEqual(payload.keepFolderIds, [1, 2]);
  assert.equal(payload.syncDeleteRes.folderLinksAdded, 1);
  assert.equal(payload.syncDeleteRes.folderLinksRemoved, 1);
  assert.deepEqual(payload.syncDeleteFolderIds, [2]);
});
