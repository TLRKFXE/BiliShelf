import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { readContentModuleSources } from "./helpers/content-source.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");

async function readContentSource() {
  return readContentModuleSources(path.join(repoRoot, "extension"));
}

test("content script reads the active playback session and renders a dedicated overlay", async () => {
  const source = await readContentSource();

  assert.match(source, /requestLocalApi\("GET", "\/playback\/session"\)/);
  assert.match(source, /id: "bl-playback-overlay"/);
  assert.match(source, /function refreshPlaybackOverlay\(\)/);
  assert.match(source, /isMarkedFolderPlaybackUrl\(location\.href\)/);
  assert.match(source, /markFolderPlaybackUrl\(resolvePlaybackItemUrl\(item\)\)/);
});

test("playback overlay exposes previous next list and collapse controls", async () => {
  const source = await readContentSource();

  assert.match(source, /id: "bl-playback-prev"/);
  assert.match(source, /id: "bl-playback-next"/);
  assert.match(source, /id: "bl-playback-list-toggle"/);
  assert.match(source, /id: "bl-playback-collapse"/);
  assert.match(source, /id: "bl-playback-list"/);
  assert.doesNotMatch(source, /id: "bl-playback-open-manager"/);
  assert.doesNotMatch(source, /id: "bl-playback-end-session"/);
});

test("playback overlay updates the active cursor before rendering controls", async () => {
  const source = await readContentSource();

  assert.match(source, /requestLocalApi\("PATCH", "\/playback\/session\/current"/);
  assert.match(source, /videoId: Number\(item\?\.videoId\)/);
  assert.match(source, /findPlaybackQueueIndex\(/);
  assert.match(source, /getAdjacentPlaybackItems\(/);
});

test("playback overlay stays hidden on non-queued pages", async () => {
  const source = await readContentSource();

  assert.match(source, /if \(!session\) \{\s*hidePlaybackOverlay\(\);/s);
  assert.match(source, /if \(currentIndex < 0\) \{\s*hidePlaybackOverlay\(\);/s);
});

test("playback overlay renders an in-page queue list and supports collapsed state", async () => {
  const source = await readContentSource();

  assert.match(source, /function renderPlaybackQueueList\(/);
  assert.match(source, /playbackListOpen/);
  assert.match(source, /playbackCollapsed/);
  assert.match(source, /togglePlaybackOverlayCollapsed/);
  assert.match(
    source,
    /#bl-playback-overlay\[data-collapsed="true"\] \.bl-playback-header-copy \{\s*display: none;/s,
  );
  assert.match(
    source,
    /#bl-playback-overlay\[data-collapsed="true"\] \{[\s\S]*width: max-content;/,
  );
});
