import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { runBackgroundScenario } from "./helpers/background-runtime-harness.mjs";
import { readBackgroundModuleSources } from "./helpers/background-source.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionRoot = path.resolve(__dirname, "..");

function baseState() {
  return {
    counters: { folder: 3, video: 4, folderItem: 3, tag: 2, videoTag: 2 },
    folders: [
      { id: 1, name: "Remote", remoteMediaId: 10, deletedAt: null },
      { id: 2, name: "Local", remoteMediaId: null, deletedAt: null },
    ],
    videos: [
      { id: 1, bvid: "BV1", title: "One", deletedAt: null, isInvalid: false },
      { id: 2, bvid: "BV2", title: "Two", deletedAt: null, isInvalid: true },
      { id: 3, bvid: "BV3", title: "Three", deletedAt: null, isInvalid: false },
    ],
    folderItems: [
      { id: 1, folderId: 1, videoId: 1, addedAt: 1 },
      { id: 2, folderId: 1, videoId: 2, addedAt: 1 },
    ],
    tags: [{ id: 1, name: "Tag", type: "custom", archivedAt: null }],
    videoTags: [{ id: 1, videoId: 1, tagId: 1 }],
    followedUps: [],
    syncMeta: {},
    ai: {},
  };
}

test("organizer source selection supports full-library and folder scopes", () => {
  const payload = runBackgroundScenario({
    exports: ["buildAiOrganizerSourceSelection"],
    input: { state: baseState() },
    scenarioSource: `
      return {
        all: buildAiOrganizerSourceSelection(input.state, {
          scope: "all",
          folderId: null,
        }),
        folder: buildAiOrganizerSourceSelection(input.state, {
          scope: "folder",
          folderId: 1,
        }),
      };
    `,
  });

  assert.deepEqual(payload.result.all.sourceVideoIds, [1, 3]);
  assert.equal(payload.result.all.skippedInvalid, 1);
  assert.deepEqual(payload.result.folder.sourceVideoIds, [1]);
  assert.equal(payload.result.folder.sourceFolderName, "Remote");
  assert.equal(payload.result.folder.skippedInvalid, 1);
});

test("organizer conflict hash ignores tag/manual metadata but tracks AI relations", () => {
  const payload = runBackgroundScenario({
    exports: ["computeAiOrganizerSourceHash"],
    input: { state: baseState() },
    scenarioSource: `
      const original = await computeAiOrganizerSourceHash(input.state, [1]);
      const manualChange = structuredClone(input.state);
      manualChange.tags[0].name = "Changed tag";
      manualChange.folderItems.push({ id: 9, folderId: 2, videoId: 1, addedAt: 2 });
      const afterManual = await computeAiOrganizerSourceHash(manualChange, [1]);
      const aiChange = structuredClone(manualChange);
      aiChange.folders.push({
        id: 9,
        name: "AI",
        deletedAt: null,
        origin: "ai",
        organizerId: "other",
        taxonomyKey: "ai",
      });
      aiChange.folderItems.push({
        id: 10,
        folderId: 9,
        videoId: 1,
        addedAt: 3,
        origin: "ai",
        organizerId: "other",
      });
      const afterAi = await computeAiOrganizerSourceHash(aiChange, [1]);
      return { original, afterManual, afterAi };
    `,
  });

  assert.equal(payload.result.original, payload.result.afterManual);
  assert.notEqual(payload.result.original, payload.result.afterAi);
});

test("background wires persisted organizer status, controls, apply, undo, and alarm recovery", async () => {
  const source = await readBackgroundModuleSources(extensionRoot);
  assert.match(source, /AI_ORGANIZER_TASK_KEY = "ai-organizer-task-v1"/);
  assert.match(source, /path === "\/ai\/organizer\/status"/);
  assert.match(source, /path === "\/ai\/organizer\/preview"/);
  assert.match(source, /path === "\/ai\/organizer\/assignments"/);
  assert.match(source, /path === "\/ai\/organizer\/start"/);
  assert.match(source, /path === "\/ai\/organizer\/pause"/);
  assert.match(source, /path === "\/ai\/organizer\/resume"/);
  assert.match(source, /path === "\/ai\/organizer\/cancel"/);
  assert.match(source, /path === "\/ai\/organizer\/apply"/);
  assert.match(source, /path === "\/ai\/organizer\/undo"/);
  assert.match(source, /alarm\.name === AI_ORGANIZER_ALARM/);
  assert.match(source, /writeStateAndStoredValue\(/);
  assert.match(source, /AI_ORGANIZER_REQUEST_TIMEOUT_MS = 90_000/);
  assert.match(source, /scheduleAiOrganizerRequestWatchdog\(\)/);
  assert.match(source, /persistedSnapshot\?\.runId !== id/);
  assert.match(source, /aiOrganizerStartPending \|\| aiOrganizerApplyPending/);
});

test("processAiOrganizerPlanning retries once with format reminder when first response lacks valid JSON or folders", () => {
  const payload = runBackgroundScenario({
    exports: ["processAiOrganizerPlanning", "writeState", "writeStoredValues"],
    preImportSource: `
      const idbStore = new Map();
      const database = {
        objectStoreNames: { contains() { return true; } },
        transaction() {
          const tx = {
            oncomplete: null,
            onerror: null,
            objectStore() {
              return {
                get(key) {
                  const request = {};
                  queueMicrotask(() => {
                    request.result = idbStore.has(key) ? { key, value: idbStore.get(key) } : undefined;
                    request.onsuccess?.();
                  });
                  return request;
                },
                put(entry) {
                  idbStore.set(entry.key, entry.value);
                  const request = {};
                  queueMicrotask(() => {
                    request.onsuccess?.();
                    tx.oncomplete?.();
                  });
                  return request;
                },
                delete(key) {
                  idbStore.delete(key);
                  const request = {};
                  queueMicrotask(() => {
                    request.onsuccess?.();
                    tx.oncomplete?.();
                  });
                  return request;
                },
              };
            },
          };
          return tx;
        },
      };
      globalThis.indexedDB = {
        open() {
          const request = { result: database };
          queueMicrotask(() => request.onsuccess?.());
          return request;
        },
      };

      let calls = 0;
      globalThis.__aiCalls = 0;
      globalThis.fetch = async () => {
        calls += 1;
        globalThis.__aiCalls = calls;
        const content = calls === 1
          ? "Sorry, here are some ideas without JSON."
          : JSON.stringify({
              folders: [
                { key: "tech", name: "技术", description: "Tech" },
                { key: "life", name: "生活", description: "Life" },
              ],
            });
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ choices: [{ message: { content } }] }),
        };
      };
    `,
    scenarioSource: `
      const state = {
        counters: { folder: 1, articleFolder: 1, video: 3, folderItem: 1, tag: 1, videoTag: 1, comment: 1, article: 1 },
        folders: [],
        articleFolders: [],
        videos: [
          { id: 1, bvid: "BV1", title: "One", uploader: "UP", description: "", partition: "Tech", bvidUrl: "https://www.bilibili.com/video/BV1", isInvalid: false, deletedAt: null, createdAt: 1, updatedAt: 1 },
          { id: 2, bvid: "BV2", title: "Two", uploader: "UP", description: "", partition: "Life", bvidUrl: "https://www.bilibili.com/video/BV2", isInvalid: false, deletedAt: null, createdAt: 1, updatedAt: 1 },
        ],
        folderItems: [],
        tags: [],
        videoTags: [],
        followedUps: [],
        comments: [],
        articles: [],
        syncMeta: {},
        ai: {
          provider: "openai-compatible",
          customProviderName: "Test",
          baseUrl: "https://relay.example.com/v1",
          apiKey: "secret",
          model: "test-model",
          enabled: true,
        },
      };
      await writeState(state);
      const task = {
        version: 1,
        id: "run-retry",
        stage: "planning",
        paused: false,
        config: {
          scope: "all",
          folderId: null,
          locale: "zh-CN",
          folderCount: 4,
          referenceExistingFolders: true,
          instructions: "",
          confidenceThreshold: 0.65,
          batchSize: 25,
        },
        sourceHash: "hash",
        sourceVideoIds: [1, 2],
        sourceFolderName: null,
        total: 2,
        skippedInvalid: 0,
        previousAiRelationCount: 0,
        cursor: 0,
        taxonomy: [],
        reviewFolderName: "待确认",
        assignments: [],
        invalidResults: 0,
        provider: "openai-compatible",
        model: "test-model",
        baseUrl: "https://relay.example.com/v1",
        retryAttempt: 0,
        nextRunAt: null,
        startedAt: 1,
        updatedAt: 1,
        finishedAt: null,
        appliedAt: null,
        undoneAt: null,
        lastError: null,
        snapshotKey: "ai-organizer-snapshot-run-retry",
        applySummary: null,
        undo: null,
      };
      await writeStoredValues([
        { key: task.snapshotKey, value: { version: 1, runId: task.id, createdAt: 1, state } },
        { key: "ai-organizer-task-v1", value: task },
      ]);
      const next = await processAiOrganizerPlanning(task);
      return { calls: globalThis.__aiCalls, stage: next.stage, taxonomy: next.taxonomy };
    `,
  });

  assert.equal(payload.result.calls, 2);
  assert.equal(payload.result.stage, "classifying");
  assert.equal(payload.result.taxonomy.length, 2);
});
