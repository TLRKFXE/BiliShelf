import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(__dirname, "..", "src");

const readSource = (...parts) => readFile(path.join(srcRoot, ...parts), "utf8");

test("desktop manager gives folders and results independent scroll containers", async () => {
  const [app, navigation, sidebar] = await Promise.all([
    readSource("App.vue"),
    readSource("components", "layout", "ManagerFolderNavigation.vue"),
    readSource("components", "FolderSidebar.vue"),
  ]);

  assert.match(app, /lg:h-\[100dvh\]/);
  assert.match(app, /lg:overflow-hidden/);
  assert.match(app, /<section class="min-w-0 space-y-4 lg:h-full lg:min-h-0 lg:overflow-y-auto/);
  assert.match(navigation, /lg:h-full lg:overflow-hidden/);
  assert.match(sidebar, /class="mt-3 min-h-0 flex-1 overflow-y-auto/);
});

test("folder entries use compact explorer rows and retain edit and delete actions", async () => {
  const source = await readSource("components", "FolderSidebar.vue");

  assert.match(source, /class="group flex min-h-9 items-center gap-1 rounded-md px-1/);
  assert.match(source, /class="h-7 w-7 shrink-0"/);
  assert.match(source, /class="h-7 w-7 shrink-0 text-red-500"/);
  assert.doesNotMatch(source, /line-clamp-2 text-xs text-muted-foreground/);
});

test("keyword search follows the selected view without a redundant scope switch", async () => {
  const [store, searchBar, query] = await Promise.all([
    readSource("stores", "library.ts"),
    readSource("components", "SearchBar.vue"),
    readSource("lib", "manager-query.ts"),
  ]);

  assert.match(store, /folderId: selectedFolderId\.value \?\? undefined/);
  assert.doesNotMatch(store, /SearchScope|searchScope/);
  assert.doesNotMatch(searchBar, /searchScope|currentFolderAvailable|TabsTrigger/);
  assert.match(query, /if \(state\.selectedFolderId !== null\) query\.folderId/);
  assert.doesNotMatch(query, /query\.scope|searchScope/);
  assert.doesNotMatch(store, /FileReader|backup/i);
});

test("selected folder description is shown above its video results", async () => {
  const panel = await readSource("components", "panels", "ManagerPanel.vue");

  assert.match(panel, /v-if="activeFolder"/);
  assert.match(panel, /\{\{ activeFolder\.name \}\}/);
  assert.match(panel, /v-if="activeFolder\.description"/);
  assert.match(panel, /\{\{ activeFolder\.description \}\}/);
  assert.ok(
    panel.indexOf('v-if="activeFolder"') < panel.indexOf("<SearchBar"),
    "folder name and description should appear before search",
  );
});

test("video card width is adjustable, persisted, and fills the available grid width", async () => {
  const [uiStore, app, panel, settingsDialog, appearanceTabs, grid] = await Promise.all([
    readSource("stores", "app-ui.ts"),
    readSource("App.vue"),
    readSource("components", "panels", "ManagerPanel.vue"),
    readSource("components", "dialogs", "AiSettingsDialog.vue"),
    readSource("components", "dialogs", "settings", "SettingsAppearanceTabs.vue"),
    readSource("components", "VideoGrid.vue"),
  ]);

  assert.match(uiStore, /bili-like-video-card-width/);
  assert.match(uiStore, /bili-like-comment-card-width/);
  assert.match(uiStore, /bili-like-article-card-width/);
  assert.match(uiStore, /value === null \|\| value === undefined/);
  assert.match(uiStore, /function setVideoCardWidth/);
  assert.match(uiStore, /function setCommentCardWidth/);
  assert.match(uiStore, /function setArticleCardWidth/);
  assert.match(uiStore, /readExtensionStorage/);
  assert.match(uiStore, /writeExtensionStorage/);
  assert.match(uiStore, /async function initFromStorage/);
  assert.match(app, /await uiStore\.initFromStorage\(\)/);
  assert.doesNotMatch(panel, /type="range"|update:videoCardWidth/);
  const settings = `${settingsDialog}\n${appearanceTabs}`;
  assert.match(settings, /value="cards"/);
  assert.match(settings, /v-model="localVideoCardWidth"/);
  assert.match(settings, /type="number"/);
  assert.match(settings, /String\(value \?\? ""\)\.trim\(\)/);
  assert.match(settings, /emit\("setVideoCardWidth", Number\(normalized\)\)/);
  assert.match(settings, /emit\("setCommentCardWidth", Number\(normalized\)\)/);
  assert.match(settings, /emit\("setArticleCardWidth", Number\(normalized\)\)/);
  assert.match(grid, /--video-card-width/);
  assert.match(grid, /repeat\(\s*auto-fit,/);
  assert.match(grid, /minmax\(min\(100%, var\(--video-card-width\)\), 1fr\)/);
  assert.match(grid, /grid-template-columns: minmax\(0, 1fr\)/);
  assert.doesNotMatch(grid, /justify-content: start/);
});
