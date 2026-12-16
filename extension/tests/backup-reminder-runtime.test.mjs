import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { runBackgroundScenario } from "./helpers/background-runtime-harness.mjs";
import { readBackgroundModuleSources } from "./helpers/background-source.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");

test("background backup reminder is due after seven days and once per local day", () => {
  const now = new Date(2026, 7, 5, 12, 0, 0).getTime();
  const result = runBackgroundScenario({
    exports: ["shouldShowExtensionBackupReminder"],
    input: { now },
    scenarioSource: `
      return {
        fresh: shouldShowExtensionBackupReminder({
          hasData: true,
          now: input.now,
          lastBackupAt: input.now - 6 * 24 * 60 * 60 * 1000,
          lastReminderDay: "",
        }),
        overdue: shouldShowExtensionBackupReminder({
          hasData: true,
          now: input.now,
          lastBackupAt: input.now - 7 * 24 * 60 * 60 * 1000,
          lastReminderDay: "",
        }),
        sameDay: shouldShowExtensionBackupReminder({
          hasData: true,
          now: input.now,
          lastBackupAt: 0,
          lastReminderDay: "2026-08-05",
        }),
      };
    `,
  }).result;

  assert.equal(result.fresh, false);
  assert.equal(result.overdue, true);
  assert.equal(result.sameDay, false);
});

test("extension schedules hourly reminder alarms and declares notification permission", async () => {
  const [background, config] = await Promise.all([
    readBackgroundModuleSources(path.join(repoRoot, "extension")),
    readFile(path.join(repoRoot, "extension", "wxt.config.ts"), "utf8"),
  ]);

  assert.match(background, /periodInMinutes: BACKUP_REMINDER_CHECK_INTERVAL_MINUTES/);
  assert.match(
    background,
    /await invokeExtensionApi<[^>]*>\(\s*chrome\.alarms,\s*"get",\s*\[BACKUP_REMINDER_ALARM\],?\s*\)/s,
  );
  assert.match(background, /if \(alarm\.name === BACKUP_REMINDER_ALARM\)/);
  assert.match(background, /chrome\.notifications\?\.create/);
  assert.match(background, /path === "\/backup\/reminder\/backup-completed"/);
  assert.match(background, /path === "\/backup\/reminder\/shown"/);
  assert.match(
    background,
    /state\.videos\.some\(\(video\) => video\.deletedAt === null\)[\s\S]*state\.comments\.some\(\(comment\) => comment\.deletedAt == null\)[\s\S]*state\.articles\.some\(\(article\) => article\.deletedAt == null\)/,
  );
});

// Firefox exposes a callback-style `chrome.storage.local`: calling get/set/remove
// without a callback returns `undefined` instead of a Promise. Reading the record
// then threw "can't access property ..., t is undefined", which surfaced as a
// failed WebDAV upload even though every PUT had already succeeded.
test("backup reminder record survives callback-only chrome.storage hosts", () => {
  const payload = runBackgroundScenario({
    exports: ["patchBackupReminderRecord", "readBackupReminderRecord"],
    preImportSource: `
      const store = {};
      globalThis.__bilishelfStore = store;
      globalThis.chrome.storage.local = {
        get(keys, callback) {
          const names = Array.isArray(keys) ? keys : [keys];
          const result = {};
          for (const name of names) result[name] = store[name];
          if (callback) callback(result);
          return undefined;
        },
        set(items, callback) {
          Object.assign(store, items || {});
          if (callback) callback();
          return undefined;
        },
        remove(keys, callback) {
          const names = Array.isArray(keys) ? keys : [keys];
          for (const name of names) delete store[name];
          if (callback) callback();
          return undefined;
        },
      };
    `,
    scenarioSource: `
      await patchBackupReminderRecord({ lastBackupAt: 1700000000000 });
      const record = await readBackupReminderRecord();
      return {
        record,
        storedKeys: Object.keys(globalThis.__bilishelfStore || {}),
      };
    `,
  }).result;

  assert.equal(payload.record.lastBackupAt, 1700000000000);
  assert.deepEqual(payload.storedKeys, ["bilishelf-backup-reminder-v1"]);
});
