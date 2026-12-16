import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { runBackgroundScenario } from "./helpers/background-runtime-harness.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");

test("scheduleBackupReminderAlarm supports callback-only chrome.alarms hosts", () => {
  const result = runBackgroundScenario({
    exports: ["scheduleBackupReminderAlarm"],
    preImportSource: `
      const created = [];
      globalThis.__alarmCalls = { get: 0, created };
      globalThis.chrome.alarms = {
        get(name, callback) {
          globalThis.__alarmCalls.get += 1;
          if (typeof callback !== "function") {
            throw new TypeError("Callback is required for chrome.alarms.get");
          }
          callback(undefined);
          return undefined;
        },
        create(name, info) {
          created.push({ name, info });
        },
        clear() {},
        onAlarm: { addListener() {} },
      };
    `,
    scenarioSource: `
      await scheduleBackupReminderAlarm();
      return globalThis.__alarmCalls;
    `,
  }).result;

  assert.equal(result.get, 1);
  assert.equal(result.created.length, 1);
  assert.equal(result.created[0].name, "bilishelf-backup-reminder");
});

test("injectSyncBridgeScript supports MV3 scripting and MV2 tabs.executeScript fallback", () => {
  const result = runBackgroundScenario({
    exports: ["injectSyncBridgeScript"],
    preImportSource: `
      globalThis.__injectCalls = [];
      globalThis.chrome.tabs = {
        executeScript(tabId, details, callback) {
          globalThis.__injectCalls.push({ kind: "mv2", tabId, details });
          if (typeof callback === "function") callback([]);
          return undefined;
        },
      };
    `,
    scenarioSource: `
      await injectSyncBridgeScript(42);
      globalThis.chrome.scripting = {
        async executeScript(injection) {
          globalThis.__injectCalls.push({ kind: "mv3", injection });
          return [];
        },
      };
      await injectSyncBridgeScript(99);
      return globalThis.__injectCalls;
    `,
  }).result;

  assert.deepEqual(result, [
    {
      kind: "mv2",
      tabId: 42,
      details: { file: "content-scripts/sync-bridge.js" },
    },
    {
      kind: "mv3",
      injection: {
        target: { tabId: 99 },
        files: ["content-scripts/sync-bridge.js"],
      },
    },
  ]);
});

test("sync-bridge serializes CustomEvent detail as JSON for Firefox Xray safety", async () => {
  const source = await readFile(
    path.join(repoRoot, "extension", "entrypoints", "sync-bridge.content.ts"),
    "utf8",
  );

  assert.match(source, /typeof event\.detail === "string"/);
  assert.match(source, /JSON\.parse\(event\.detail\)/);
  assert.match(source, /detail: JSON\.stringify\(request\)/);
});

test("app-ui setLocale persists extension locale through writeExtensionStorage", async () => {
  const source = await readFile(
    path.join(repoRoot, "frontend", "src", "stores", "app-ui.ts"),
    "utf8",
  );

  assert.match(
    source,
    /void writeExtensionStorage\(\{ \[EXT_LOCALE_STORAGE_KEY\]: next \}\)\.catch/,
  );
  assert.doesNotMatch(source, /runtimeChrome\.storage\.local\.set/);
});
