import test from "node:test";
import assert from "node:assert/strict";

import { runBackgroundScenario } from "./helpers/background-runtime-harness.mjs";
import {
  resolveNextVersion,
  updateChangelog,
  updateReadmeStoreVersions,
} from "../../scripts/bump-version.mjs";

test("background updater syncs NEW badge, dismisses versions, and toggles autoCheck alarms", () => {
  const result = runBackgroundScenario({
    exports: [
      "checkExtensionUpdate",
      "dismissExtensionUpdate",
      "clearDismissedExtensionUpdate",
      "updateExtensionUpdateSettings",
    ],
    preImportSource: `
      const kvStore = new Map();
      const database = {
        objectStoreNames: { contains() { return true; } },
        transaction() {
          const tx = {
            oncomplete: null,
            onerror: null,
            onabort: null,
            objectStore() {
              return {
                get(key) {
                  const req = {};
                  queueMicrotask(() => {
                    req.result = kvStore.has(key)
                      ? { key, value: structuredClone(kvStore.get(key)) }
                      : undefined;
                    req.onsuccess?.();
                    tx.oncomplete?.();
                  });
                  return req;
                },
                put(record) {
                  const req = {};
                  queueMicrotask(() => {
                    kvStore.set(record.key, structuredClone(record.value));
                    req.onsuccess?.();
                    tx.oncomplete?.();
                  });
                  return req;
                },
              };
            },
          };
          return tx;
        },
      };
      globalThis.indexedDB = {
        open() {
          const req = { result: database };
          queueMicrotask(() => req.onsuccess?.());
          return req;
        },
      };

      const badgeCalls = [];
      const clearedAlarms = [];
      const createdAlarms = [];
      const notifications = [];
      globalThis.__updaterTelemetry = { badgeCalls, clearedAlarms, createdAlarms, notifications };

      globalThis.chrome.runtime.getManifest = () => ({ version: "1.0.1.1" });
      globalThis.chrome.runtime.getURL = (rel) => "chrome-extension://test/" + rel;
      globalThis.chrome.action = {
        async setBadgeText(details) {
          badgeCalls.push({ kind: "text", ...details });
        },
        async setBadgeBackgroundColor(details) {
          badgeCalls.push({ kind: "bg", ...details });
        },
      };
      globalThis.chrome.alarms = {
        create(name, info) { createdAlarms.push({ name, info }); },
        clear(name) { clearedAlarms.push(name); },
        onAlarm: { addListener() {} },
      };
      globalThis.chrome.notifications = {
        create(id, opts) { notifications.push({ id, opts }); },
      };

      globalThis.fetch = async (url) => {
        if (String(url).includes("README.md")) {
          return new Response(
            "<!-- bilishelf-store-version: edge=1.0.2; firefox=1.0.1.1 -->",
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            tag_name: "v1.0.2",
            html_url: "https://github.com/TLRKFXE/BiliShelf/releases/tag/v1.0.2",
            published_at: "2026-12-16T08:00:00Z",
            body: "## Fixes\\n- Fix updater",
            assets: [
              {
                name: "bilishelf-extension-1.0.2-chrome.zip",
                browser_download_url: "https://github.com/TLRKFXE/BiliShelf/releases/download/v1.0.2/bilishelf-extension-1.0.2-chrome.zip",
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      };
    `,
    scenarioSource: `
      const initial = await checkExtensionUpdate(true, { notify: true });
      const repeatNotifyCheck = await checkExtensionUpdate(true, { notify: true });
      const dismissed = await dismissExtensionUpdate("1.0.2");
      const cleared = await clearDismissedExtensionUpdate();
      const autoOff = await updateExtensionUpdateSettings(false);
      const cachedWhileOff = await checkExtensionUpdate(false, { respectAutoSetting: true });
      return {
        initial,
        repeatNotifyCheck,
        dismissed,
        cleared,
        autoOff,
        cachedWhileOff,
        telemetry: globalThis.__updaterTelemetry,
      };
    `,
  }).result;

  assert.equal(result.initial.updateAvailable, true);
  assert.equal(result.initial.hasActionableUpdate, true);
  assert.equal(result.initial.ignored, false);
  assert.match(result.initial.releaseNotes || "", /Fix updater/);
  assert.match(result.initial.downloadUrl || "", /1\.0\.2-chrome\.zip$/);
  assert.equal(result.telemetry.notifications.length, 1);

  assert.equal(result.dismissed.updateAvailable, true);
  assert.equal(result.dismissed.ignored, true);
  assert.equal(result.dismissed.hasActionableUpdate, false);

  assert.equal(result.cleared.hasActionableUpdate, true);
  assert.equal(result.cleared.ignored, false);

  assert.equal(result.autoOff.autoCheckEnabled, false);
  assert.equal(result.cachedWhileOff.autoCheckEnabled, false);
  assert.ok(result.telemetry.clearedAlarms.includes("bilishelf-extension-update-check"));

  const textCalls = result.telemetry.badgeCalls
    .filter((entry) => entry.kind === "text")
    .map((entry) => entry.text);
  assert.deepEqual(textCalls, ["NEW", "NEW", "", "NEW", "NEW", "NEW"]);
});

test("bump-version helpers increment 3-segment/4-segment versions and sync README + CHANGELOG", () => {
  assert.equal(resolveNextVersion("1.0.1.1", "patch"), "1.0.2");
  assert.equal(resolveNextVersion("1.0.1.1", "build"), "1.0.1.2");
  assert.equal(resolveNextVersion("1.0.2", "minor"), "1.1.0");
  assert.equal(resolveNextVersion("1.0.2", "major"), "2.0.0");
  assert.equal(resolveNextVersion("1.0.2", "v1.2.3"), "1.2.3");

  const zhReadme = [
    "<!-- bilishelf-store-version: edge=1.0.1.1; firefox=1.0.1.1 -->",
    "- 商店当前版本：Edge v1.0.1.1；Firefox v1.0.1.1",
  ].join("\n");
  const updatedReadme = updateReadmeStoreVersions(zhReadme, {
    edgeVersion: "1.0.2",
    firefoxVersion: "1.0.2",
  });
  assert.match(
    updatedReadme,
    /<!-- bilishelf-store-version: edge=1\.0\.2; firefox=1\.0\.2 -->/,
  );
  assert.match(
    updatedReadme,
    /商店当前版本：Edge v1\.0\.2；Firefox v1\.0\.2/,
  );

  const changelog = "## [Unreleased]\n\n- Added updater\n\n## [1.0.1.1] - 2026-10-04\n";
  const nextChangelog = updateChangelog(changelog, "1.0.2", "2026-12-16");
  assert.match(
    nextChangelog,
    /## \[Unreleased\]\n\n## \[1\.0\.2\] - 2026-12-16\n\n- Added updater/,
  );
});
