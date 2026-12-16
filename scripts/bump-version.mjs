#!/usr/bin/env node
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const VERSION_REGEX = /^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?$/;

export function parseVersion(raw) {
  const value = String(raw || "").trim().replace(/^v/i, "");
  const match = value.match(VERSION_REGEX);
  if (!match) return null;
  return {
    raw: value,
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: Number.parseInt(match[3], 10),
    build: match[4] !== undefined ? Number.parseInt(match[4], 10) : null,
  };
}

export function resolveNextVersion(currentRaw, targetArg) {
  const current = parseVersion(currentRaw);
  if (!current) {
    throw new Error(`Invalid current version: ${currentRaw}`);
  }
  const arg = String(targetArg || "").trim();
  if (!arg) {
    throw new Error(
      "Missing version argument. Use: patch | minor | major | X.Y.Z[.W]",
    );
  }

  if (arg === "major") {
    return `${current.major + 1}.0.0`;
  }
  if (arg === "minor") {
    return `${current.major}.${current.minor + 1}.0`;
  }
  if (arg === "patch") {
    return `${current.major}.${current.minor}.${current.patch + 1}`;
  }
  if (arg === "build") {
    const nextBuild = current.build === null ? 1 : current.build + 1;
    return `${current.major}.${current.minor}.${current.patch}.${nextBuild}`;
  }

  const explicit = parseVersion(arg);
  if (!explicit) {
    throw new Error(
      `Unsupported version target "${arg}". Expected patch, minor, major, build, or X.Y.Z[.W]`,
    );
  }
  return explicit.raw;
}

export function updateReadmeStoreVersions(
  content,
  { edgeVersion, firefoxVersion, syncHistory = false, nextVersion = "" },
) {
  let next = content;
  next = next.replace(
    /<!--\s*bilishelf-store-version:[^>]+-->/i,
    `<!-- bilishelf-store-version: edge=${edgeVersion}; firefox=${firefoxVersion} -->`,
  );
  next = next.replace(
    /^(\s*-\s*商店当前版本：)Edge v[^\s；;]+[；;]\s*Firefox v[^\r\n]+/m,
    `$1Edge v${edgeVersion}；Firefox v${firefoxVersion}`,
  );
  next = next.replace(
    /^(\s*-\s*Current store versions:\s*)Edge v[^\s;]+;\s*Firefox v[^\r\n]+/m,
    `$1Edge v${edgeVersion}; Firefox v${firefoxVersion}`,
  );
  if (syncHistory && nextVersion) {
    // Keep README sections unchanged unless manually adding release notes.
  }
  return next;
}

export function updateChangelog(content, nextVersion, dateStr) {
  if (new RegExp(`^## \\[${nextVersion.replace(/\./g, "\\.")}\\]`, "m").test(content)) {
    return content;
  }
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  const unreleasedIdx = lines.findIndex((line) => /^## \[Unreleased\]\s*$/i.test(line));
  if (unreleasedIdx === -1) {
    return `${content.trimEnd()}${eol}${eol}## [${nextVersion}] - ${dateStr}${eol}${eol}- Release v${nextVersion}${eol}`;
  }
  let endIdx = lines.length;
  for (let i = unreleasedIdx + 1; i < lines.length; i += 1) {
    if (/^## \[/.test(lines[i])) {
      endIdx = i;
      break;
    }
  }
  const body = lines.slice(unreleasedIdx + 1, endIdx).join("\n").trim();
  const sectionLines = body ? body.split("\n") : ["- Release notes pending."];
  const nextLines = [
    ...lines.slice(0, unreleasedIdx + 1),
    "",
    `## [${nextVersion}] - ${dateStr}`,
    "",
    ...sectionLines,
    "",
    ...lines.slice(endIdx),
  ];
  return nextLines.join(eol).replace(/(\r?\n){3,}$/, eol);
}

function parseCliArgs(argv) {
  const flags = {
    dryRun: false,
    keepStore: false,
    edge: null,
    firefox: null,
    target: "",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--dry-run") flags.dryRun = true;
    else if (token === "--keep-store") flags.keepStore = true;
    else if (token === "--edge" && argv[i + 1]) {
      flags.edge = parseVersion(argv[++i])?.raw ?? null;
    } else if (token === "--firefox" && argv[i + 1]) {
      flags.firefox = parseVersion(argv[++i])?.raw ?? null;
    } else if (!token.startsWith("-") && !flags.target) {
      flags.target = token;
    }
  }
  return flags;
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

async function writeJson(filePath, data) {
  const raw = await fs.readFile(filePath, "utf8");
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const text = `${JSON.stringify(data, null, 2).replace(/\n/g, eol)}${eol}`;
  await fs.writeFile(filePath, text, "utf8");
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const extPkgPath = path.join(repoRoot, "extension", "package.json");
  const fePkgPath = path.join(repoRoot, "frontend", "package.json");
  const readmeZhPath = path.join(repoRoot, "README.md");
  const readmeEnPath = path.join(repoRoot, "README.en.md");
  const changelogPath = path.join(repoRoot, "CHANGELOG.md");

  const extPkg = await readJson(extPkgPath);
  const fePkg = await readJson(fePkgPath);
  const currentVersion = extPkg.version;
  const nextVersion = resolveNextVersion(currentVersion, args.target);
  const today = new Date().toISOString().slice(0, 10);

  const readmeZh = await fs.readFile(readmeZhPath, "utf8");
  const currentMarker = readmeZh.match(
    /bilishelf-store-version:\s*edge=([^\s;]+);\s*firefox=([^\s>]+)/i,
  );
  const edgeVersion =
    args.edge ??
    (args.keepStore && currentMarker ? currentMarker[1] : nextVersion);
  const firefoxVersion =
    args.firefox ??
    (args.keepStore && currentMarker ? currentMarker[2] : nextVersion);

  console.log(`Version bump: ${currentVersion} -> ${nextVersion}`);
  console.log(`Store versions: edge=${edgeVersion}, firefox=${firefoxVersion}`);

  if (args.dryRun) {
    console.log("[dry-run] No files modified.");
    return;
  }

  extPkg.version = nextVersion;
  fePkg.version = nextVersion;
  await writeJson(extPkgPath, extPkg);
  await writeJson(fePkgPath, fePkg);

  const nextReadmeZh = updateReadmeStoreVersions(readmeZh, {
    edgeVersion,
    firefoxVersion,
  });
  await fs.writeFile(readmeZhPath, nextReadmeZh, "utf8");

  const readmeEn = await fs.readFile(readmeEnPath, "utf8");
  const nextReadmeEn = updateReadmeStoreVersions(readmeEn, {
    edgeVersion,
    firefoxVersion,
  });
  await fs.writeFile(readmeEnPath, nextReadmeEn, "utf8");

  try {
    const changelog = await fs.readFile(changelogPath, "utf8");
    const nextChangelog = updateChangelog(changelog, nextVersion, today);
    await fs.writeFile(changelogPath, nextChangelog, "utf8");
  } catch {
    // Skip if CHANGELOG.md is absent.
  }

  console.log(
    `Updated extension/package.json, frontend/package.json, README.md, README.en.md, and CHANGELOG.md.`,
  );
  console.log(
    `Next step: commit changes, then run: git tag v${nextVersion} && git push origin v${nextVersion}`,
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
