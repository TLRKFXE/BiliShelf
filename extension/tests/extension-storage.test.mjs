import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readContentModuleSources } from "./helpers/content-source.mjs";

import {
  getExtensionStorageArea,
  invokeExtensionApi,
  promisifyStorageArea,
} from "../shared/extension-storage.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionDir = path.resolve(__dirname, "..");

test("promisifyStorageArea supports callback-only storage hosts and runtime.lastError", async () => {
  const store = {};
  const previousChrome = globalThis.chrome;
  let nextError = null;
  globalThis.chrome = {
    runtime: {
      get lastError() {
        return nextError;
      },
    },
  };

  try {
    const area = promisifyStorageArea({
      get(keys, callback) {
        const names = Array.isArray(keys) ? keys : [keys];
        const result = {};
        for (const name of names) result[name] = store[name];
        callback(result);
        return undefined;
      },
      set(items, callback) {
        if (nextError) {
          callback();
          return undefined;
        }
        Object.assign(store, items || {});
        callback();
        return undefined;
      },
      remove(keys, callback) {
        const names = Array.isArray(keys) ? keys : [keys];
        for (const name of names) delete store[name];
        callback();
        return undefined;
      },
    });

    assert.ok(area);
    await area.set({ foo: "bar" });
    assert.deepEqual(await area.get(["foo"]), { foo: "bar" });

    nextError = { message: "Quota exceeded" };
    await assert.rejects(() => area.set({ big: 1 }), /Quota exceeded/);
    nextError = null;

    await area.remove("foo");
    assert.deepEqual(await area.get(["foo"]), { foo: undefined });
  } finally {
    globalThis.chrome = previousChrome;
  }
});

test("getExtensionStorageArea falls back to Promise-only browser.storage.local without passing callbacks", async () => {
  const previousChrome = globalThis.chrome;
  const previousBrowser = globalThis.browser;
  const store = { bili_like_locale: "zh-CN" };

  globalThis.chrome = undefined;
  globalThis.browser = {
    storage: {
      local: {
        async get(keys) {
          assert.equal(arguments.length, 1);
          const names = Array.isArray(keys) ? keys : [keys];
          const result = {};
          for (const name of names) result[name] = store[name];
          return result;
        },
        async set(items) {
          assert.equal(arguments.length, 1);
          Object.assign(store, items);
        },
        async remove(keys) {
          assert.equal(arguments.length, 1);
          const names = Array.isArray(keys) ? keys : [keys];
          for (const name of names) delete store[name];
        },
      },
    },
  };

  try {
    const area = getExtensionStorageArea();
    assert.ok(area);
    assert.deepEqual(await area.get(["bili_like_locale"]), {
      bili_like_locale: "zh-CN",
    });
    await area.set({ theme: "dark" });
    assert.equal(store.theme, "dark");
    await area.remove("theme");
    assert.equal("theme" in store, false);
  } finally {
    globalThis.chrome = previousChrome;
    globalThis.browser = previousBrowser;
  }
});

test("invokeExtensionApi normalizes callback-only and Promise-returning tabs APIs", async () => {
  const callbackTabs = {
    query(queryInfo, callback) {
      assert.deepEqual(queryInfo, { active: true });
      callback([{ id: 42 }]);
      return undefined;
    },
  };
  const promiseTabs = {
    async query(queryInfo) {
      assert.deepEqual(queryInfo, { active: true });
      return [{ id: 99 }];
    },
  };

  assert.deepEqual(
    await invokeExtensionApi(callbackTabs, "query", [{ active: true }]),
    [{ id: 42 }],
  );
  assert.deepEqual(
    await invokeExtensionApi(promiseTabs, "query", [{ active: true }]),
    [{ id: 99 }],
  );
});

test("content.js and popup.js avoid raw chrome.storage.local.{get,set,remove} calls", async () => {
  const [contentSource, popupSource] = await Promise.all([
    readContentModuleSources(extensionDir),
    readFile(path.join(extensionDir, "popup.js"), "utf8"),
  ]);

  assert.doesNotMatch(
    contentSource,
    /chrome\.storage\.local\.(get|set|remove)\b/,
  );
  assert.doesNotMatch(
    popupSource,
    /chrome\.storage\.local\.(get|set|remove)\b/,
  );
});
