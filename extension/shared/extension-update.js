const VERSION_PATTERN = /^v?(\d+(?:\.\d+){0,3})(?:[-+].*)?$/i;

export function normalizeExtensionVersion(value) {
  const text = typeof value === "string" ? value.trim() : "";
  const match = text.match(VERSION_PATTERN);
  return match ? match[1] : null;
}

function versionParts(value) {
  const normalized = normalizeExtensionVersion(value);
  if (!normalized) return null;
  const parts = normalized.split(".").map((part) => Number.parseInt(part, 10));
  while (parts.length < 4) parts.push(0);
  return parts;
}

export function compareExtensionVersions(left, right) {
  const leftParts = versionParts(left);
  const rightParts = versionParts(right);
  if (!leftParts || !rightParts) return 0;
  for (let index = 0; index < 4; index += 1) {
    if (leftParts[index] === rightParts[index]) continue;
    return leftParts[index] > rightParts[index] ? 1 : -1;
  }
  return 0;
}

export function resolveExtensionReleaseChannel({
  userAgent = "",
  hasGeckoSettings = false,
} = {}) {
  const normalizedUserAgent = String(userAgent).toLowerCase();
  if (normalizedUserAgent.includes("edg/")) return "edge";
  if (normalizedUserAgent.includes("firefox/") || hasGeckoSettings) {
    return "firefox";
  }
  return "chrome";
}

export function formatReleaseNotesSummary(rawBody, maxLength = 1500) {
  const raw = typeof rawBody === "string" ? rawBody : "";
  if (!raw.trim()) return null;
  const cleaned = raw
    .replace(/\r\n/g, "\n")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!cleaned) return null;
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, Math.max(0, maxLength - 3)).trimEnd()}...`;
}

export function pickChannelAssetDownloadUrl(assets, channel) {
  if (!Array.isArray(assets)) return null;
  const target = String(channel || "").toLowerCase();
  if (!target) return null;

  const normalizeHttpsUrl = (value) => {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text) return null;
    try {
      const url = new URL(text);
      return url.protocol === "https:" ? url.toString() : null;
    } catch {
      return null;
    }
  };

  for (const item of assets) {
    if (!item || typeof item !== "object") continue;
    const name = String(item.name || "").toLowerCase();
    if (!name.endsWith(".zip")) continue;
    if (!name.includes(`-${target}.zip`) && !name.includes(target)) continue;
    const url = normalizeHttpsUrl(item.browser_download_url);
    if (url) return url;
  }
  return null;
}

export function resolveExtensionUpdateAvailability({
  currentVersion,
  storeVersion,
  storeUrl,
  githubVersion,
  githubLabel,
  githubUrl,
  ignoredVersion,
}) {
  const current = normalizeExtensionVersion(currentVersion) ?? "0";
  const store = normalizeExtensionVersion(storeVersion);
  const github = normalizeExtensionVersion(githubVersion);
  const normalizedIgnored = normalizeExtensionVersion(ignoredVersion);
  const storeUpdateAvailable = Boolean(
    store && compareExtensionVersions(store, current) > 0,
  );
  const githubUpdateAvailable = Boolean(
    github && compareExtensionVersions(github, current) > 0,
  );
  const latestVersion =
    store && github
      ? compareExtensionVersions(store, github) >= 0
        ? store
        : github
      : store ?? github ?? current;
  const latestLabel =
    github && latestVersion === github && String(githubLabel || "").trim()
      ? String(githubLabel).trim()
      : `v${latestVersion}`;
  const storePending = Boolean(
    store && storeUrl && githubUpdateAvailable && !storeUpdateAvailable,
  );
  const updateAvailable = storeUpdateAvailable || githubUpdateAvailable;
  const ignored = Boolean(
    updateAvailable &&
      normalizedIgnored &&
      compareExtensionVersions(latestVersion, normalizedIgnored) <= 0,
  );
  const hasActionableUpdate = updateAvailable && !ignored;
  const preferredSource = storeUpdateAvailable
    ? "store"
    : storePending
      ? "store"
      : githubUpdateAvailable
        ? "github"
        : storeUrl
          ? "store"
          : "github";
  const preferredUrl =
    preferredSource === "store" && storeUrl ? storeUrl : githubUrl;

  return {
    currentVersion: current,
    storeVersion: store,
    githubVersion: github,
    latestVersion,
    latestLabel,
    storeUpdateAvailable,
    githubUpdateAvailable,
    updateAvailable,
    ignored,
    ignoredVersion: normalizedIgnored,
    hasActionableUpdate,
    storePending,
    preferredSource,
    preferredUrl,
  };
}
