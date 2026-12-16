import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import {
  applyFolderCategoryAttempt,
  matchFolderAiCategoriesPath,
  runFolderAiCategories,
} from "../shared/ai-analysis.js";
import {
  categorizeFolderVideo,
  requestAiJson,
} from "../shared/ai-category-runtime.js";

import { readBackgroundModuleSources } from "./helpers/background-source.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");

test("runFolderAiCategories groups videos without generating summary fields", async () => {
  const input = {
    folderId: 7,
    folderName: "Favorites",
    folderDescription: "",
    videos: [
      {
        videoId: 101,
        title: "Video A",
        uploader: "Uploader A",
        description: "",
        customTags: [],
        systemTags: [],
      },
      {
        videoId: 102,
        title: "Video B",
        uploader: "Uploader B",
        description: "",
        customTags: [],
        systemTags: [],
      },
      {
        videoId: 103,
        title: "Video C",
        uploader: "Uploader C",
        description: "",
        customTags: [],
        systemTags: [],
      },
    ],
  };

  const categoryByVideo = new Map([
    [101, "music"],
    [102, "tech"],
    [103, "sports"],
  ]);

  const result = await runFolderAiCategories({
    folderId: 7,
    input,
    provider: "gemini",
    model: "gemini-2.5-flash",
    now: () => 1234,
    classifyVideo: async (_ctx, video) => ({
      category: categoryByVideo.get(video.videoId),
    }),
  });

  assert.equal(result.folderId, 7);
  assert.equal(result.status, "success");
  assert.equal("summary" in result, false);
  assert.deepEqual(
    result.videos.map((video) => ({
      videoId: video.videoId,
      category: video.category,
    })),
    [
      { videoId: 101, category: "music" },
      { videoId: 102, category: "tech" },
      { videoId: 103, category: "sports" },
    ],
  );
  assert.equal(
    result.videos.every((video) => "summary" in video === false),
    true,
  );
});

test("category rerun failure keeps previous successful categorized videos", () => {
  const previousSuccess = {
    folderId: 7,
    status: "success",
    lastError: null,
    startedAt: 100,
    finishedAt: 120,
    updatedAt: 120,
    provider: "openai",
    model: "gpt-4.1-mini",
    videos: [
      {
        folderId: 7,
        videoId: 11,
        category: "music",
        analyzedAt: 111,
        provider: "openai",
        model: "gpt-4.1-mini",
      },
      {
        folderId: 7,
        videoId: 12,
        category: "tech",
        analyzedAt: 112,
        provider: "openai",
        model: "gpt-4.1-mini",
      },
    ],
  };

  const failedAttempt = {
    folderId: 7,
    status: "error",
    lastError: "provider timeout",
    startedAt: 200,
    finishedAt: 205,
    updatedAt: 205,
    provider: "openai",
    model: "gpt-4.1-mini",
    videos: [],
  };

  const next = applyFolderCategoryAttempt(previousSuccess, failedAttempt);

  assert.deepEqual(next.videos, previousSuccess.videos);
  assert.equal(next.status, "error");
  assert.equal(next.lastError, "provider timeout");
  assert.equal(next.startedAt, 200);
  assert.equal(next.finishedAt, 205);
  assert.equal("summary" in next, false);
});

test("matchFolderAiCategoriesPath supports preferred route and legacy alias", () => {
  const preferred = matchFolderAiCategoriesPath("/folders/42/ai-categories");
  const legacy = matchFolderAiCategoriesPath("/folders/42/ai-analysis");
  const invalid = matchFolderAiCategoriesPath("/folders/42/ai-summary");

  assert.ok(preferred);
  assert.ok(legacy);
  assert.equal(preferred?.[1], "42");
  assert.equal(legacy?.[1], "42");
  assert.equal(invalid, null);
});

test("returns provider quota error instead of a generic timeout message", async () => {
  const provider429Body = JSON.stringify({
    error: {
      code: 429,
      status: "RESOURCE_EXHAUSTED",
      message: "Resource has been exhausted.",
      details: [{ retryDelay: "7s" }],
    },
  });

  await assert.rejects(
    () =>
      categorizeFolderVideo(
        {
          provider: "gemini",
          baseUrl: "https://generativelanguage.googleapis.com/v1beta",
          apiKey: "test-key",
          model: "gemini-2.5-flash",
        },
        {
          folderId: 1,
          folderName: "Favorites",
          folderDescription: "",
          videos: [],
        },
        {
          videoId: 99,
          bvid: "BVTEST",
          title: "Test Video",
          uploader: "Uploader",
          description: "",
          publishAt: null,
          addedAt: null,
          customTags: [],
          systemTags: [],
        },
        {
          fetchImpl: async () => ({
            ok: false,
            status: 429,
            text: async () => provider429Body,
          }),
        },
      ),
    (error) => {
      assert.match(String(error?.message), /quota/i);
      assert.match(String(error?.message), /retry after 7s/i);
      assert.doesNotMatch(String(error?.message), /timeout/i);
      return true;
    },
  );
});

test("keeps non-quota 429 provider errors without rewriting to quota exceeded", async () => {
  const provider429Body = JSON.stringify({
    error: {
      code: 429,
      status: "RATE_LIMITED",
      message: "Too many requests. Please slow down.",
    },
  });

  await assert.rejects(
    () =>
      categorizeFolderVideo(
        {
          provider: "gemini",
          baseUrl: "https://generativelanguage.googleapis.com/v1beta",
          apiKey: "test-key",
          model: "gemini-2.5-flash",
        },
        {
          folderId: 1,
          folderName: "Favorites",
          folderDescription: "",
          videos: [],
        },
        {
          videoId: 100,
          bvid: "BVTEST2",
          title: "Test Video 2",
          uploader: "Uploader",
          description: "",
          publishAt: null,
          addedAt: null,
          customTags: [],
          systemTags: [],
        },
        {
          fetchImpl: async () => ({
            ok: false,
            status: 429,
            text: async () => provider429Body,
          }),
        },
      ),
    (error) => {
      assert.match(String(error?.message), /too many requests/i);
      assert.doesNotMatch(String(error?.message), /quota exceeded/i);
      return true;
    },
  );
});

test("AI JSON requests honor zero temperature and small test responses", async () => {
  let requestBody = null;
  const payload = await requestAiJson(
    {
      provider: "openai",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "test-key",
      model: "test-model",
    },
    "test",
    {
      maxTokens: 128,
      temperature: 0,
      fetchImpl: async (_url, init) => {
        requestBody = JSON.parse(init.body);
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
        };
      },
    },
  );

  assert.deepEqual(payload, { ok: true });
  assert.equal(requestBody.max_tokens, 128);
  assert.equal(requestBody.temperature, 0);
});

test("background temporarily disables ai categorization routes", async () => {
  const source = await readBackgroundModuleSources(
    path.join(repoRoot, "extension"),
  );

  assert.match(source, /const AI_CATEGORIES_ENABLED = false;/);
  assert.match(
    source,
    /if \(folderAiCategoryMatch\) \{\s*if \(!AI_CATEGORIES_ENABLED\) \{\s*return ok\(null\);/s,
  );
  assert.match(
    source,
    /if \(folderAiCategoryMatch && method === "POST"\) \{\s*if \(!AI_CATEGORIES_ENABLED\) \{\s*return fail\(403, "AI categorization is temporarily disabled"\);/s,
  );
  assert.match(
    source,
    /if \(folderAiCategoryWriteMatch && method === "DELETE"\) \{\s*if \(!AI_CATEGORIES_ENABLED\) \{\s*return fail\(403, "AI categorization is temporarily disabled"\);/s,
  );
});

test("requestAiJson sends response_format for openai-compatible and falls back on 400", async () => {
  const seenBodies = [];
  const payload = await requestAiJson(
    {
      provider: "openai-compatible",
      baseUrl: "https://relay.example.com/v1",
      apiKey: "test-key",
      model: "custom-model",
    },
    "Return folders",
    {
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(init.body);
        seenBodies.push(body);
        if (seenBodies.length === 1) {
          return {
            ok: false,
            status: 400,
            text: async () =>
              JSON.stringify({
                error: { message: "response_format is not supported" },
              }),
          };
        }
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              choices: [
                {
                  message: {
                    content:
                      '<think>Maybe {ignored: true}```json\n{"bad":1}\n```</think>\nHere is the plan:\n```json\n{"folders":[{"key":"tech","name":"科技"},{"key":"game","name":"游戏"}]}\n```\nNote: {ignore trailing braces}.',
                  },
                },
              ],
            }),
        };
      },
    },
  );

  assert.equal(seenBodies.length, 2);
  assert.deepEqual(seenBodies[0].response_format, { type: "json_object" });
  assert.equal("response_format" in seenBodies[1], false);
  assert.equal(payload.folders.length, 2);
  assert.equal(payload.folders[0].key, "tech");
});

test("requestAiJson extracts top-level JSON arrays and ignores Gemini thinking parts", async () => {
  const arrayPayload = await requestAiJson(
    {
      provider: "openai-compatible",
      baseUrl: "https://relay.example.com/v1",
      apiKey: "test-key",
      model: "qwen",
    },
    "Return folders",
    {
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    'Sure, here is the taxonomy:\n[{"key":"tech","name":"技术"},{"key":"music","name":"音乐"}]',
                },
              },
            ],
          }),
      }),
    },
  );
  assert.equal(Array.isArray(arrayPayload), true);
  assert.equal(arrayPayload.length, 2);

  const geminiPayload = await requestAiJson(
    {
      provider: "gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
      apiKey: "test-key",
      model: "gemini-2.5-flash",
    },
    "Return json",
    {
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    { thought: true, text: "Thinking {draft} before output" },
                    { text: '{"folders":[{"key":"a","name":"A"},{"key":"b","name":"B"}]}' },
                  ],
                },
              },
            ],
          }),
      }),
    },
  );
  assert.equal(geminiPayload.folders.length, 2);
});
