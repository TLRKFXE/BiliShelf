import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { readBackgroundModuleSources } from "./helpers/background-source.mjs";
import {
  compareExtensionVersions,
  normalizeExtensionVersion,
} from "../shared/extension-update.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");

async function readRepoText(...relativePath) {
  return readFile(path.join(repoRoot, ...relativePath), "utf8");
}

async function readRepoJson(...relativePath) {
  return JSON.parse(await readRepoText(...relativePath));
}

test("frontend package and extension manifest use the extension package version", async () => {
  const frontendPackage = await readRepoJson("frontend", "package.json");
  const extensionPackage = await readRepoJson("extension", "package.json");
  const wxtConfigSource = await readRepoText("extension", "wxt.config.ts");

  assert.equal(frontendPackage.version, extensionPackage.version);
  assert.match(
    wxtConfigSource,
    /import\s+packageJson\s+from\s+["']\.\/package\.json["']/,
    "expected WXT to read the extension package version",
  );
  assert.match(wxtConfigSource, /version:\s*packageJson\.version/);
  assert.doesNotMatch(wxtConfigSource, /version:\s*["']/);
});

function assertStoreVersionsNotAheadOfPackage(markdownText, packageVersion, label) {
  const expectedPkg = normalizeExtensionVersion(packageVersion);
  assert.ok(expectedPkg, `invalid extension package version: ${packageVersion}`);

  const match = markdownText.match(
    /bilishelf-store-version:\s*edge=([^\s;]+);\s*firefox=([^\s>;]+)/i,
  );
  assert.ok(match, `${label} is missing bilishelf-store-version metadata`);

  for (const [store, rawVersion] of [
    ["edge", match[1]],
    ["firefox", match[2]],
  ]) {
    const normalizedStore = normalizeExtensionVersion(rawVersion);
    assert.ok(
      normalizedStore && normalizedStore === rawVersion,
      `${label} ${store} store version "${rawVersion}" is invalid`,
    );
    assert.ok(
      compareExtensionVersions(normalizedStore, expectedPkg) <= 0,
      `${label} ${store} store version (${normalizedStore}) must not exceed extension package version (${expectedPkg})`,
    );
  }
}

test("README store metadata is valid and never ahead of the package version", async () => {
  const extensionPackage = await readRepoJson("extension", "package.json");
  const [readmeZh, readmeEn] = await Promise.all([
    readRepoText("README.md"),
    readRepoText("README.en.md"),
  ]);

  assertStoreVersionsNotAheadOfPackage(readmeZh, extensionPackage.version, "README.md");
  assertStoreVersionsNotAheadOfPackage(readmeEn, extensionPackage.version, "README.en.md");
});

test("store version validator allows --keep-store lag and rejects store ahead of package", () => {
  assert.doesNotThrow(() =>
    assertStoreVersionsNotAheadOfPackage(
      "<!-- bilishelf-store-version: edge=1.0.1.1; firefox=1.0.1.1 -->",
      "1.0.2",
      "README.md",
    ),
  );
  assert.doesNotThrow(() =>
    assertStoreVersionsNotAheadOfPackage(
      "<!-- bilishelf-store-version: edge=1.0.2; firefox=1.0.1.1 -->",
      "1.0.2",
      "README.md",
    ),
  );
  assert.throws(
    () =>
      assertStoreVersionsNotAheadOfPackage(
        "<!-- bilishelf-store-version: edge=1.0.3; firefox=1.0.2 -->",
        "1.0.2",
        "README.md",
      ),
    /must not exceed extension package version/,
  );
});

test("update checks use README stores and the GitHub latest release API", async () => {
  const backgroundSource = await readBackgroundModuleSources(
    path.join(repoRoot, "extension"),
  );

  assert.match(
    backgroundSource,
    /raw\.githubusercontent\.com\/TLRKFXE\/BiliShelf\/main\/README\.md/,
  );
  assert.match(
    backgroundSource,
    /cdn\.jsdelivr\.net\/gh\/TLRKFXE\/BiliShelf@main\/README\.md/,
  );
  assert.match(
    backgroundSource,
    /gh-proxy\.com\/https:\/\/api\.github\.com\/repos\/TLRKFXE\/BiliShelf\/releases\/latest/,
  );
  assert.match(
    backgroundSource,
    /api\.github\.com\/repos\/TLRKFXE\/BiliShelf\/releases\/latest/,
  );
  assert.match(
    backgroundSource,
    /github\.com\/TLRKFXE\/BiliShelf\/releases\.atom/,
  );
  assert.match(backgroundSource, /tag_name/);
  assert.match(
    backgroundSource,
    /cdn\.jsdelivr\.net\/gh\/TLRKFXE\/BiliShelf@main\/extension\/package\.json/,
  );
  assert.doesNotMatch(backgroundSource, /0\.1\.5/);
});

test("about page makes the sponsor name interactive with a heart burst", async () => {
  const source = await readRepoText(
    "frontend",
    "src",
    "components",
    "dialogs",
    "settings",
    "SettingsAboutTab.vue",
  );

  assert.match(source, /celebrateSponsor/);
  assert.match(source, /sponsor-heart/);
  assert.match(source, /💖/u);
});

test("release packaging script does not hardcode the initial extension version", async () => {
  const prepareReleaseSource = await readRepoText(
    "extension",
    "scripts",
    "prepare-release.mjs",
  );

  assert.doesNotMatch(prepareReleaseSource, /0\.1\.0/);
  assert.match(
    prepareReleaseSource,
    /(package\.json|packageVersion|readFile)/,
    "expected release packaging to derive the current version dynamically",
  );
});

test("manager security patch scans all chunks and preserves minified identifiers", async () => {
  const source = await readRepoText(
    "extension",
    "scripts",
    "patch-manager-innerhtml.mjs",
  );

  assert.match(source, /file\.endsWith\("\.js"\)/);
  assert.match(source, /match\[1\]/);
  assert.match(source, /patchedTargets\.length === 0/);
  assert.doesNotMatch(source, /\}\},It="/);
});

test("store publishing workflow covers Edge draft and Firefox AMO submissions safely", async () => {
  const workflow = await readRepoText(".github", "workflows", "publish-stores.yml");

  assert.match(workflow, /release:\s*\r?\n\s*types:\s*\[published\]/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /publish-edge:/);
  assert.match(workflow, /publish-firefox:/);
  assert.match(workflow, /node-version:\s*"22"/);
  assert.equal(
    workflow.match(/pnpm install --frozen-lockfile/g)?.length,
    2,
  );
  assert.equal(
    workflow.match(/pnpm --dir frontend install --frozen-lockfile/g)?.length,
    2,
  );
  assert.equal(
    workflow.match(/pnpm --dir extension install --frozen-lockfile/g)?.length,
    2,
  );
  assert.match(workflow, /extension\/package\.json/);
  assert.match(workflow, /frontend\/package\.json/);
  assert.match(workflow, /pnpm --dir extension run zip:edge/);
  assert.match(workflow, /pnpm --dir extension run zip:firefox/);
  assert.match(workflow, /pnpm --dir extension exec wxt submit/);
  assert.match(workflow, /--edge-skip-submit-review/);
  assert.match(workflow, /--firefox-sources-zip/);
  assert.match(workflow, /"--firefox-channel"\s+"listed"/);
  assert.match(workflow, /\$\{\{\s*secrets\.EDGE_PRODUCT_ID\s*\}\}/);
  assert.match(workflow, /\$\{\{\s*secrets\.EDGE_CLIENT_ID\s*\}\}/);
  assert.match(workflow, /\$\{\{\s*secrets\.EDGE_API_KEY\s*\}\}/);
  assert.match(workflow, /\$\{\{\s*secrets\.FIREFOX_EXTENSION_ID\s*\}\}/);
  assert.match(workflow, /\$\{\{\s*secrets\.FIREFOX_JWT_ISSUER\s*\}\}/);
  assert.match(workflow, /\$\{\{\s*secrets\.FIREFOX_JWT_SECRET\s*\}\}/);
});
