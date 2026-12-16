import { invokeExtensionApi } from "../shared/extension-storage.js";
import {
  compareExtensionVersions,
  formatReleaseNotesSummary,
  normalizeExtensionVersion,
  pickChannelAssetDownloadUrl,
  resolveExtensionReleaseChannel,
  resolveExtensionUpdateAvailability,
} from "../shared/extension-update.js";
import {
  EXTENSION_UPDATE_ALARM,
  EXTENSION_UPDATE_CHECK_INTERVAL_MINUTES,
  EXTENSION_UPDATE_CHECK_INTERVAL_MS,
  EXTENSION_UPDATE_GITHUB_API_URL,
  EXTENSION_UPDATE_GITHUB_ATOM_URL,
  EXTENSION_UPDATE_GITHUB_CDN_PACKAGE_URL,
  EXTENSION_UPDATE_GITHUB_PROXY_API_URL,
  EXTENSION_UPDATE_GITHUB_PROXY_ATOM_URL,
  EXTENSION_UPDATE_NOTIFICATION_ID,
  EXTENSION_UPDATE_README_MIRROR_URLS,
  EXTENSION_UPDATE_STATE_KEY,
  GITHUB_RELEASES_URL,
  GITHUB_REPOSITORY_URL,
} from "./constants.ts";
import {
  fetchFromUpdateMirrors,
  normalizeText,
  toInt,
  toIntOrNull,
} from "./helpers.ts";
import { readStoredValue, writeStoredValues } from "./state.ts";
import type {
  ExtensionReleaseChannel,
  ExtensionReleaseDocument,
  ExtensionReleaseEntry,
  ExtensionUpdateState,
  ExtensionUpdateStatus,
} from "./types.ts";

type ActionBadgeApi = {
  setBadgeText?: (details: { text: string }) => Promise<void> | void;
  setBadgeBackgroundColor?: (details: { color: string }) => Promise<void> | void;
  setBadgeTextColor?: (details: { color: string }) => Promise<void> | void;
};

const defaultExtensionReleaseDocument = (): ExtensionReleaseDocument => ({
  schemaVersion: 1,
  github: {
    version: null,
    label: null,
    url: GITHUB_RELEASES_URL,
  },
  channels: {
    chrome: { version: null, label: null, url: null },
    edge: {
      version: null,
      label: null,
      url: "https://microsoftedge.microsoft.com/addons/detail/bilishelf-manager/cnenidkjccfkjjbkcmkkbgjilhohpjbi",
    },
    firefox: {
      version: null,
      label: null,
      url: "https://addons.mozilla.org/firefox/addon/bilishelf/",
    },
  },
});

function normalizeUpdateUrl(value: unknown) {
  const text = normalizeText(value);
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function normalizeReleaseAssets(
  raw: unknown,
): Partial<Record<ExtensionReleaseChannel, string>> {
  const source =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const assets: Partial<Record<ExtensionReleaseChannel, string>> = {};
  for (const channel of ["chrome", "edge", "firefox"] as const) {
    const url = normalizeUpdateUrl(source[channel]);
    if (url) assets[channel] = url;
  }
  return assets;
}

function normalizeReleaseEntry(
  raw: unknown,
  fallback: ExtensionReleaseEntry,
): ExtensionReleaseEntry {
  const source =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawPublishedAt = toIntOrNull(source.publishedAt);
  const rawNotes =
    typeof source.releaseNotes === "string" ? source.releaseNotes.trim() : "";
  const assets = normalizeReleaseAssets(source.assets);
  const fallbackAssets = fallback.assets ?? {};
  return {
    version: normalizeText(source.version) || fallback.version,
    label: normalizeText(source.label) || fallback.label,
    url: normalizeUpdateUrl(source.url) ?? fallback.url,
    publishedAt: rawPublishedAt ?? fallback.publishedAt ?? null,
    releaseNotes: rawNotes || fallback.releaseNotes || null,
    assets:
      Object.keys(assets).length > 0
        ? assets
        : Object.keys(fallbackAssets).length > 0
          ? fallbackAssets
          : undefined,
  };
}

function normalizeExtensionReleaseDocument(
  raw: unknown,
): ExtensionReleaseDocument | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  if (toInt(source.schemaVersion, 0) !== 1) return null;
  const fallback = defaultExtensionReleaseDocument();
  const channels =
    source.channels && typeof source.channels === "object"
      ? (source.channels as Record<string, unknown>)
      : {};
  return {
    schemaVersion: 1,
    github: normalizeReleaseEntry(source.github, fallback.github),
    channels: {
      chrome: normalizeReleaseEntry(channels.chrome, fallback.channels.chrome),
      edge: normalizeReleaseEntry(channels.edge, fallback.channels.edge),
      firefox: normalizeReleaseEntry(
        channels.firefox,
        fallback.channels.firefox,
      ),
    },
  };
}

function normalizeExtensionUpdateState(raw: unknown): ExtensionUpdateState {
  const source =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawNotice =
    source.notice && typeof source.notice === "object"
      ? (source.notice as Record<string, unknown>)
      : null;
  const currentVersion =
    normalizeText(chrome.runtime.getManifest?.().version) || "0.0.0";
  const notice =
    rawNotice && normalizeText(rawNotice.previousVersion)
      ? {
          previousVersion: normalizeText(rawNotice.previousVersion),
          currentVersion:
            normalizeText(rawNotice.currentVersion) || currentVersion,
          installedAt: toInt(rawNotice.installedAt, 0),
        }
      : null;
  return {
    lastCheckedAt: toInt(source.lastCheckedAt, 0),
    lastError: normalizeText(source.lastError) || null,
    release: normalizeExtensionReleaseDocument(source.release),
    notice,
    autoCheckEnabled: source.autoCheckEnabled !== false,
    ignoredVersion: normalizeExtensionVersion(source.ignoredVersion),
    lastNotifiedVersion: normalizeExtensionVersion(source.lastNotifiedVersion),
  };
}

function getExtensionUpdateChannel(): ExtensionReleaseChannel {
  const manifest = chrome.runtime.getManifest?.() as
    | { browser_specific_settings?: { gecko?: unknown } }
    | undefined;
  return resolveExtensionReleaseChannel({
    userAgent: typeof navigator === "undefined" ? "" : navigator.userAgent,
    hasGeckoSettings: Boolean(manifest?.browser_specific_settings?.gecko),
  }) as ExtensionReleaseChannel;
}

function getCurrentExtensionVersion() {
  return normalizeText(chrome.runtime.getManifest?.().version) || "0.0.0";
}

export function buildExtensionUpdateStatus(
  state: ExtensionUpdateState,
): ExtensionUpdateStatus {
  const release = state.release ?? defaultExtensionReleaseDocument();
  const channel = getExtensionUpdateChannel();
  const store = release.channels[channel];
  const github = release.github;
  const availability = resolveExtensionUpdateAvailability({
    currentVersion: getCurrentExtensionVersion(),
    storeVersion: store.version,
    storeUrl: store.url,
    githubVersion: github.version,
    githubLabel: github.label,
    githubUrl: github.url ?? GITHUB_RELEASES_URL,
    ignoredVersion: state.ignoredVersion,
  });
  const downloadUrl = github.assets?.[channel] ?? null;
  return {
    ...availability,
    preferredUrl: availability.preferredUrl ?? GITHUB_RELEASES_URL,
    channel,
    checkedAt: state.lastCheckedAt || null,
    lastError: state.lastError,
    storeUrl: store.url,
    githubLabel: github.label,
    githubUrl: github.url ?? GITHUB_RELEASES_URL,
    autoCheckEnabled: state.autoCheckEnabled !== false,
    publishedAt: github.publishedAt ?? null,
    releaseNotes: github.releaseNotes ?? null,
    downloadUrl,
    repositoryUrl: GITHUB_REPOSITORY_URL,
    releasesUrl: GITHUB_RELEASES_URL,
    notice: state.notice,
  };
}

async function fetchLatestGithubReleaseEntry(): Promise<ExtensionReleaseEntry> {
  let apiError: unknown = null;
  try {
    const response = await fetchFromUpdateMirrors(
      [
        EXTENSION_UPDATE_GITHUB_PROXY_API_URL,
        EXTENSION_UPDATE_GITHUB_API_URL,
      ],
      {
        method: "GET",
        headers: {
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "BiliShelf-Extension",
        },
        cache: "no-store",
      },
      "GitHub release version request",
    );
    const payload = (await response.json()) as Record<string, unknown>;
    const version = normalizeText(payload.tag_name);
    if (!version) throw new Error("GitHub latest release has no tag");
    const publishedTimestamp = Date.parse(String(payload.published_at || ""));
    const assets: Partial<Record<ExtensionReleaseChannel, string>> = {};
    for (const channel of ["chrome", "edge", "firefox"] as const) {
      const assetUrl = pickChannelAssetDownloadUrl(payload.assets, channel);
      if (assetUrl) assets[channel] = assetUrl;
    }
    return normalizeReleaseEntry(
      {
        version,
        label: version,
        url: normalizeUpdateUrl(payload.html_url) ?? GITHUB_RELEASES_URL,
        publishedAt: Number.isFinite(publishedTimestamp)
          ? publishedTimestamp
          : null,
        releaseNotes: formatReleaseNotesSummary(payload.body),
        assets,
      },
      defaultExtensionReleaseDocument().github,
    );
  } catch (error) {
    apiError = error;
  }

  let atomError: unknown = null;
  try {
    const response = await fetchFromUpdateMirrors(
      [
        EXTENSION_UPDATE_GITHUB_PROXY_ATOM_URL,
        EXTENSION_UPDATE_GITHUB_ATOM_URL,
      ],
      {
        method: "GET",
        headers: { Accept: "application/atom+xml, application/xml, text/xml" },
        cache: "no-store",
      },
      "GitHub release feed request",
    );
    const atom = await response.text();
    const firstEntry = atom.match(/<entry\b[\s\S]*?<\/entry>/i)?.[0] ?? atom;
    const link =
      firstEntry.match(/<link\b[^>]*\bhref=["']([^"']+)["']/i)?.[1] ?? "";
    const version = link.match(/\/tag\/([^/?#]+)/i)?.[1] ?? "";
    if (!version) throw new Error("GitHub release feed has no tag");
    const updatedRaw =
      firstEntry.match(/<updated>([^<]+)<\/updated>/i)?.[1] ?? "";
    const updatedTimestamp = Date.parse(updatedRaw);
    const contentRaw =
      firstEntry.match(/<content\b[^>]*>([\s\S]*?)<\/content>/i)?.[1] ?? "";
    const decodedNotes = contentRaw
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<[^>]+>/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .replace(/\s+\n/g, "\n");
    return normalizeReleaseEntry(
      {
        version,
        label: version,
        url: normalizeUpdateUrl(link) ?? GITHUB_RELEASES_URL,
        publishedAt: Number.isFinite(updatedTimestamp) ? updatedTimestamp : null,
        releaseNotes: formatReleaseNotesSummary(decodedNotes),
      },
      defaultExtensionReleaseDocument().github,
    );
  } catch (error) {
    atomError = error;
  }

  // jsDelivr mirrors repository tags and remains reachable where GitHub does
  // not. It is the final version-only fallback; the release page link still
  // points to GitHub for users who can access it.
  try {
    const response = await fetchFromUpdateMirrors(
      [EXTENSION_UPDATE_GITHUB_CDN_PACKAGE_URL],
      {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      },
      "CDN release version request",
    );
    const payload = (await response.json()) as Record<string, unknown>;
    const version = normalizeText(payload.version);
    if (!version) throw new Error("CDN package has no version");
    return normalizeReleaseEntry(
      {
        version,
        label: `v${version}`,
        url: GITHUB_RELEASES_URL,
      },
      defaultExtensionReleaseDocument().github,
    );
  } catch (cdnError) {
    const apiMessage =
      apiError instanceof Error ? apiError.message : String(apiError);
    const atomMessage =
      atomError instanceof Error ? atomError.message : String(atomError);
    const cdnMessage =
      cdnError instanceof Error ? cdnError.message : String(cdnError);
    throw new Error(`${apiMessage}; ${atomMessage}; ${cdnMessage}`);
  }
}

async function fetchExtensionReleaseDocument() {
  const fallback = defaultExtensionReleaseDocument();
  const errors: string[] = [];
  const document: ExtensionReleaseDocument = {
    schemaVersion: 1,
    github: { ...fallback.github },
    channels: {
      chrome: { ...fallback.channels.chrome },
      edge: { ...fallback.channels.edge },
      firefox: { ...fallback.channels.firefox },
    },
  };

  const [readmeResult, githubResult] = await Promise.allSettled([
    fetchFromUpdateMirrors(
      EXTENSION_UPDATE_README_MIRROR_URLS,
      {
        method: "GET",
        headers: { Accept: "text/plain, text/markdown" },
        cache: "no-store",
      },
      "Extension store version request",
    ),
    fetchLatestGithubReleaseEntry(),
  ]);

  if (readmeResult.status === "fulfilled") {
    try {
      if (!readmeResult.value.ok) {
        throw new Error(`README request failed (${readmeResult.value.status})`);
      }
      const readme = await readmeResult.value.text();
      const marker =
        readme.match(
          /<!--\s*bilishelf-store-version:\s*([^>]+?)\s*-->/i,
        )?.[1] ?? "";
      const versions = new Map<string, string>();
      for (const entry of marker.split(/[;,]/)) {
        const match = entry.trim().match(/^(edge|firefox|chrome)\s*=\s*(.+)$/i);
        const version = match
          ? normalizeExtensionVersion(match[2].trim())
          : null;
        if (match && version) versions.set(match[1].toLowerCase(), version);
      }
      for (const channel of ["chrome", "edge", "firefox"] as const) {
        document.channels[channel] = normalizeReleaseEntry(
          { version: versions.get(channel) },
          document.channels[channel],
        );
      }
      if (![...versions.values()].some((version) => normalizeText(version))) {
        throw new Error("README store version marker is missing or invalid");
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  } else {
    errors.push(
      readmeResult.reason instanceof Error
        ? readmeResult.reason.message
        : String(readmeResult.reason),
    );
  }

  if (githubResult.status === "fulfilled") {
    document.github = githubResult.value;
  } else {
    errors.push(
      githubResult.reason instanceof Error
        ? githubResult.reason.message
        : String(githubResult.reason),
    );
  }

  if (errors.length >= 2) {
    throw new Error(errors.join("; "));
  }
  return { document, warning: null };
}

export async function readExtensionUpdateState() {
  return normalizeExtensionUpdateState(
    await readStoredValue<ExtensionUpdateState>(EXTENSION_UPDATE_STATE_KEY),
  );
}

function resolveExtensionActionApi(): ActionBadgeApi | null {
  const g = globalThis as {
    browser?: { action?: ActionBadgeApi; browserAction?: ActionBadgeApi };
    chrome?: { action?: ActionBadgeApi; browserAction?: ActionBadgeApi };
  };
  return (
    g.browser?.action ??
    g.browser?.browserAction ??
    g.chrome?.action ??
    g.chrome?.browserAction ??
    null
  );
}

async function syncExtensionUpdateBadge(status: ExtensionUpdateStatus) {
  const actionApi = resolveExtensionActionApi();
  if (!actionApi?.setBadgeText) return;
  try {
    if (status.hasActionableUpdate) {
      await Promise.resolve(actionApi.setBadgeText({ text: "NEW" }));
      if (actionApi.setBadgeBackgroundColor) {
        await Promise.resolve(
          actionApi.setBadgeBackgroundColor({ color: "#d97706" }),
        );
      }
      if (actionApi.setBadgeTextColor) {
        await Promise.resolve(
          actionApi.setBadgeTextColor({ color: "#ffffff" }),
        );
      }
    } else {
      await Promise.resolve(actionApi.setBadgeText({ text: "" }));
    }
  } catch {
    // Ignore badge API errors on hosts without toolbar action support.
  }
}

async function maybeNotifyExtensionUpdate(
  state: ExtensionUpdateState,
  status: ExtensionUpdateStatus,
) {
  if (!status.hasActionableUpdate) return false;
  if (status.currentVersion === "0.0.0") return false;
  if (state.lastNotifiedVersion === status.latestVersion) return false;
  if (!chrome.notifications?.create) return false;

  const isZh = Boolean(
    chrome.i18n?.getUILanguage?.().toLowerCase().startsWith("zh"),
  );
  const title = isZh
    ? `发现 BiliShelf 新版本 ${status.latestLabel}`
    : `BiliShelf ${status.latestLabel} available`;
  const message = status.storeUpdateAvailable
    ? isZh
      ? "扩展商店已同步发布新版本，点击查看更新。"
      : "A new version is available on the extension store. Click to view."
    : status.storePending
      ? isZh
        ? "GitHub 已发布新版（商店审核中），点击查看更新详情。"
        : "A new GitHub release is available (store review pending). Click for details."
      : isZh
        ? "GitHub 已发布新版本，点击查看更新详情。"
        : "A new release is available on GitHub. Click for details.";

  state.lastNotifiedVersion = status.latestVersion;
  await writeStoredValues([{ key: EXTENSION_UPDATE_STATE_KEY, value: state }]);
  try {
    chrome.notifications.create(EXTENSION_UPDATE_NOTIFICATION_ID, {
      type: "basic",
      iconUrl: chrome.runtime.getURL("icons/128.png"),
      title,
      message,
      priority: 1,
    });
  } catch {
    // Ignore notification failures on unsupported environments.
  }
  return true;
}

export async function checkExtensionUpdate(
  force = false,
  options: { respectAutoSetting?: boolean; notify?: boolean } = {},
) {
  const current = await readExtensionUpdateState();
  if (!force && options.respectAutoSetting && !current.autoCheckEnabled) {
    const cachedStatus = buildExtensionUpdateStatus(current);
    await syncExtensionUpdateBadge(cachedStatus);
    return cachedStatus;
  }
  const due =
    force ||
    !current.release ||
    Date.now() - current.lastCheckedAt >= EXTENSION_UPDATE_CHECK_INTERVAL_MS;
  if (!due) {
    const cachedStatus = buildExtensionUpdateStatus(current);
    await syncExtensionUpdateBadge(cachedStatus);
    return cachedStatus;
  }

  const next = { ...current, lastCheckedAt: Date.now() };
  try {
    const result = await fetchExtensionReleaseDocument();
    next.release = result.document;
    next.lastError = result.warning;
  } catch (error) {
    next.lastError = error instanceof Error ? error.message : String(error);
  }
  await writeStoredValues([{ key: EXTENSION_UPDATE_STATE_KEY, value: next }]);
  const status = buildExtensionUpdateStatus(next);
  await syncExtensionUpdateBadge(status);
  if (options.notify) {
    await maybeNotifyExtensionUpdate(next, status);
  }
  return status;
}

export async function dismissExtensionUpdate(versionInput?: unknown) {
  const state = await readExtensionUpdateState();
  const currentStatus = buildExtensionUpdateStatus(state);
  const targetVersion =
    normalizeExtensionVersion(versionInput) ??
    normalizeExtensionVersion(currentStatus.latestVersion);
  state.ignoredVersion = targetVersion;
  await writeStoredValues([{ key: EXTENSION_UPDATE_STATE_KEY, value: state }]);
  const nextStatus = buildExtensionUpdateStatus(state);
  await syncExtensionUpdateBadge(nextStatus);
  return nextStatus;
}

export async function clearDismissedExtensionUpdate() {
  const state = await readExtensionUpdateState();
  state.ignoredVersion = null;
  await writeStoredValues([{ key: EXTENSION_UPDATE_STATE_KEY, value: state }]);
  const nextStatus = buildExtensionUpdateStatus(state);
  await syncExtensionUpdateBadge(nextStatus);
  return nextStatus;
}

export async function updateExtensionUpdateSettings(autoCheckEnabled: boolean) {
  const state = await readExtensionUpdateState();
  state.autoCheckEnabled = Boolean(autoCheckEnabled);
  await writeStoredValues([{ key: EXTENSION_UPDATE_STATE_KEY, value: state }]);
  if (state.autoCheckEnabled) {
    scheduleExtensionUpdateCheckAlarm();
  } else if (chrome.alarms?.clear) {
    chrome.alarms.clear(EXTENSION_UPDATE_ALARM);
  }
  const status = buildExtensionUpdateStatus(state);
  await syncExtensionUpdateBadge(status);
  return status;
}

export async function acknowledgeExtensionUpdateNotice() {
  const state = await readExtensionUpdateState();
  state.notice = null;
  await writeStoredValues([{ key: EXTENSION_UPDATE_STATE_KEY, value: state }]);
  const status = buildExtensionUpdateStatus(state);
  await syncExtensionUpdateBadge(status);
  return status;
}

export async function recordExtensionUpdate(previousVersion: unknown) {
  const previous = normalizeText(previousVersion);
  const current = getCurrentExtensionVersion();
  if (!previous || previous === current) return;
  const state = await readExtensionUpdateState();
  state.notice = {
    previousVersion: previous,
    currentVersion: current,
    installedAt: Date.now(),
  };
  if (
    state.ignoredVersion &&
    compareExtensionVersions(current, state.ignoredVersion) >= 0
  ) {
    state.ignoredVersion = null;
  }
  if (
    state.lastNotifiedVersion &&
    compareExtensionVersions(current, state.lastNotifiedVersion) >= 0
  ) {
    state.lastNotifiedVersion = null;
  }
  await writeStoredValues([{ key: EXTENSION_UPDATE_STATE_KEY, value: state }]);
  await syncExtensionUpdateBadge(buildExtensionUpdateStatus(state));
}

export function scheduleExtensionUpdateCheckAlarm() {
  if (!chrome.alarms?.create) return;
  chrome.alarms.create(EXTENSION_UPDATE_ALARM, {
    delayInMinutes: 5,
    periodInMinutes: EXTENSION_UPDATE_CHECK_INTERVAL_MINUTES,
  });
}
