import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function readPopupHtmlSource() {
  const fullPath = path.resolve(__dirname, "..", "entrypoints", "popup.html");
  const source = await readFile(fullPath, "utf8");
  return source.replace(/\r\n/g, "\n");
}

async function readPopupScriptSource() {
  const fullPath = path.resolve(__dirname, "..", "popup.js");
  const source = await readFile(fullPath, "utf8");
  return source.replace(/\r\n/g, "\n");
}

async function readPopupCssSource() {
  const fullPath = path.resolve(__dirname, "..", "popup.css");
  const source = await readFile(fullPath, "utf8");
  return source.replace(/\r\n/g, "\n");
}

test("popup includes a dedicated shortcut settings card and recording controls", async () => {
  const source = await readPopupHtmlSource();

  assert.match(source, /id="shortcut-card"/);
  assert.match(source, /id="shortcut-current-label"/);
  assert.match(source, /Ctrl\+Alt\+1/);
  assert.match(source, /id="shortcut-recording-hint"/);
  assert.match(source, /id="shortcut-start-recording"/);
  assert.match(source, /id="shortcut-restore-default"/);
  assert.match(source, /id="shortcut-clear"/);
});

test("popup shortcut logic reads storage, writes custom and disabled states, restores defaults, and cancels recording with Esc", async () => {
  const source = await readPopupScriptSource();

  assert.match(source, /from "\.\/utils\/popup-feedback\.js"/);
  assert.match(source, /from "\.\/shared\/extension-storage\.js"/);
  assert.match(source, /QUICK_FAVORITE_SHORTCUT_STORAGE_KEY/);
  assert.match(source, /readLocalStorage\(\[[^\]]*QUICK_FAVORITE_SHORTCUT_STORAGE_KEY[^\]]*\]\)/);
  assert.match(source, /writeLocalStorage\(\{\s*\[QUICK_FAVORITE_SHORTCUT_STORAGE_KEY\]:/);
  assert.match(source, /mode:\s*"custom"/);
  assert.match(source, /mode:\s*"disabled"/);
  assert.match(source, /removeLocalStorage\(QUICK_FAVORITE_SHORTCUT_STORAGE_KEY\)/);
  assert.match(source, /event\.key === "Escape"/);
  assert.match(source, /if \(isModifierOnlyShortcutEvent\(event\)\) \{\s*return;\s*\}/s);
  assert.match(source, /const toastGate = createPopupToastGate\(/);
});

test("popup uses one shared action button system for shortcut and footer rows", async () => {
  const htmlSource = await readPopupHtmlSource();
  const cssSource = await readPopupCssSource();

  assert.match(
    htmlSource,
    /<div class="popup-action-grid popup-action-grid--triple shortcut-actions">/,
  );
  assert.match(
    htmlSource,
    /id="shortcut-start-recording" class="popup-btn popup-btn--primary"/,
  );
  assert.match(
    htmlSource,
    /id="shortcut-restore-default" class="popup-btn popup-btn--secondary"/,
  );
  assert.match(
    htmlSource,
    /id="shortcut-clear" class="popup-btn popup-btn--secondary"/,
  );
  assert.match(
    htmlSource,
    /<section class="card actions popup-action-grid popup-action-grid--double">/,
  );
  assert.match(
    htmlSource,
    /id="open-manager" class="popup-btn popup-btn--primary"/,
  );
  assert.match(
    htmlSource,
    /id="open-video" class="popup-btn popup-btn--secondary"/,
  );
  assert.doesNotMatch(htmlSource, /primary-btn|secondary-btn|ghost-btn/);
  assert.match(cssSource, /\.popup-action-grid\s*\{/);
  assert.match(cssSource, /\.popup-btn\s*\{/);
  assert.match(cssSource, /\.Vue-Toastification__toast--info\s*\{/);
  assert.doesNotMatch(cssSource, /background:\s*rgba\(25,\s*183,\s*95,\s*\.14\)/);
  assert.doesNotMatch(cssSource, /background:\s*rgba\(230,\s*38,\s*76,\s*\.14\)/);
});

test("popup removes the AI placeholder action and uses a compact settings layout", async () => {
  const htmlSource = await readPopupHtmlSource();
  const scriptSource = await readPopupScriptSource();
  const cssSource = await readPopupCssSource();

  assert.doesNotMatch(htmlSource, /id="open-ai-placeholder"/);
  assert.doesNotMatch(scriptSource, /toast\.comingSoon/);
  assert.doesNotMatch(scriptSource, /openAiPlaceholderBtn/);
  assert.doesNotMatch(scriptSource, /openAiPlaceholderBtn\?\.addEventListener\("click"/);
  assert.match(
    htmlSource,
    /<section class="card actions popup-action-grid popup-action-grid--double">\s*<button id="open-manager"[\s\S]*<button id="open-video"/,
  );
  assert.match(cssSource, /body,\s*body\[data-theme="light"\]\s*\{[\s\S]*overflow:\s*hidden;/);
  assert.match(cssSource, /body,\s*body\[data-theme="light"\]\s*\{[\s\S]*width:\s*390px;/);
  assert.match(cssSource, /\.appearance-card\s*\{[\s\S]*grid-template-columns:\s*minmax\(0, 1fr\) auto;/);
  assert.match(cssSource, /\.popup-btn\s*\{[\s\S]*min-height:\s*38px;/);
  assert.match(cssSource, /\.Vue-Toastification__toast\s*\{[\s\S]*min-width:\s*280px;/);
  assert.match(cssSource, /border-left:\s*3px solid var\(--toast-accent\)/);
  assert.doesNotMatch(cssSource, /linear-gradient\(/);
  assert.doesNotMatch(cssSource, /\.popup-btn--placeholder\s*\{/);
  assert.doesNotMatch(cssSource, /backdrop-filter:/);
});
