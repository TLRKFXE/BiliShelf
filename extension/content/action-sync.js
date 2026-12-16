import {
  containsFavoriteActionKeyword,
  extractBvidFromAny,
  extractFavoriteFolderIdFromUrl,
  isDynamicVideoUrl,
  isSpecialMediaUrl,
  normalizeBvidToken,
} from "../utils/bili-action-sync.js";
import { refreshFloatingFavoriteStateFromPage } from "./collector-data.js";
import {
  BIDIRECTIONAL_SETTINGS_CACHE_MS,
  BILI_SYNC_PULL_DEBOUNCE_MS,
} from "./constants.js";
import { pickBasePayload } from "./media-parsers.js";
import { cs, requestLocalApi, showToast, t } from "./runtime-state.js";

let bidirectionalSettingsCache = {
  value: null,
  expiresAt: 0,
};
let nativeFavoritePullTimer = 0;
let pendingNativeFavoriteBvid = "";
let pendingNativeFavoriteFolderId = 0;
let pendingForceFolderReconcile = false;
let nativeFavoriteActionListenerBound = false;

function normalizeBidirectionalSettings(raw) {
  return {
    biliToLocalEnabled: Boolean(raw?.biliToLocalEnabled),
    biliDeleteToLocalEnabled: raw?.biliDeleteToLocalEnabled !== false,
    localToBiliEnabled: Boolean(raw?.localToBiliEnabled),
    updatedAt: Number(raw?.updatedAt || 0),
  };
}

export async function fetchBidirectionalSettings(force = false) {
  const nowTs = Date.now();
  if (
    !force &&
    bidirectionalSettingsCache.value &&
    bidirectionalSettingsCache.expiresAt > nowTs
  ) {
    return bidirectionalSettingsCache.value;
  }
  try {
    const data = await requestLocalApi(
      "GET",
      "/sync/bilibili/bidirectional/settings",
    );
    const normalized = normalizeBidirectionalSettings(data);
    bidirectionalSettingsCache = {
      value: normalized,
      expiresAt: nowTs + BIDIRECTIONAL_SETTINGS_CACHE_MS,
    };
    return normalized;
  } catch {
    const fallback = normalizeBidirectionalSettings(null);
    bidirectionalSettingsCache = {
      value: fallback,
      expiresAt: nowTs + 6_000,
    };
    return fallback;
  }
}

function hasFavoriteKeyword(text) {
  return containsFavoriteActionKeyword(text);
}

function isLikelyNativeFavoriteActionTarget(target) {
  if (!(target instanceof Element)) return false;
  if (cs.root && cs.root.contains(target)) return false;
  const interactive = target.closest("button,a,[role='button'],div");
  if (!interactive) return false;
  const text = [
    interactive.getAttribute("aria-label"),
    interactive.getAttribute("title"),
    interactive.id,
    interactive.className,
    interactive.textContent,
  ]
    .map((value) => String(value || ""))
    .join(" ");
  return hasFavoriteKeyword(text);
}

function collectBvidCandidatesFromElement(element, bucket) {
  if (!(element instanceof Element)) return;
  const attrs = [
    "data-bvid",
    "data-bv",
    "data-bv-id",
    "data-video-bvid",
    "href",
  ];
  for (const attr of attrs) {
    bucket.push(element.getAttribute(attr));
  }
  if (element instanceof HTMLAnchorElement) {
    bucket.push(element.href);
  }
  const data = element.dataset || {};
  for (const [key, value] of Object.entries(data)) {
    if (!key.toLowerCase().includes("bv")) continue;
    bucket.push(value);
  }
}

function extractBvidFromFavoriteActionTarget(target) {
  if (!(target instanceof Element)) return "";
  const candidates = [];
  let current = target;
  for (let depth = 0; depth < 7 && current; depth += 1) {
    collectBvidCandidatesFromElement(current, candidates);
    const nearbyAnchor = current.querySelector?.('a[href*="/video/"]');
    if (nearbyAnchor) {
      collectBvidCandidatesFromElement(nearbyAnchor, candidates);
    }
    current = current.parentElement;
  }
  const nearestAnchor = target.closest?.('a[href*="/video/"]');
  if (nearestAnchor) {
    collectBvidCandidatesFromElement(nearestAnchor, candidates);
  }
  for (const candidate of candidates) {
    const bvid = extractBvidFromAny(candidate);
    if (bvid) return bvid;
  }
  return "";
}

async function startFavoriteFolderReconcileFromBiliAction(remoteFolderId) {
  if (!Number.isFinite(remoteFolderId) || remoteFolderId <= 0) return;
  try {
    await requestLocalApi("POST", "/sync/bilibili/history-model/start", {
      selectedRemoteFolderIds: [Math.trunc(remoteFolderId)],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : t("error.unknown");
    const lower = String(message).toLowerCase();
    if (lower.includes("already running")) return;
    if (lower.includes("favorites sync is running")) return;
    throw error;
  }
}

async function pullCurrentVideoFromBiliAction(
  preferredBvid = "",
  preferredFolderId = 0,
  forceFolderReconcile = false,
) {
  const settings = await fetchBidirectionalSettings();
  if (!settings.biliToLocalEnabled) return;

  const base = pickBasePayload();
  const bvid = normalizeBvidToken(
    preferredBvid || cs.currentVideo?.bvid || base.bvid || "",
  );
  const aid = Number(cs.currentVideo?.aid || 0);
  if (!bvid && !(Number.isFinite(aid) && aid > 0)) {
    if (Number.isFinite(preferredFolderId) && preferredFolderId > 0) {
      try {
        await startFavoriteFolderReconcileFromBiliAction(preferredFolderId);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : t("error.unknown");
        showToast(message, "err");
      }
    }
    return;
  }

  try {
    const result = await requestLocalApi("POST", "/sync/bilibili/video/pull", {
      bvid: bvid || undefined,
      aid: Number.isFinite(aid) && aid > 0 ? aid : undefined,
    });
    if (
      Number(result?.folderLinksAdded || 0) > 0 ||
      Number(result?.folderLinksRemoved || 0) > 0
    ) {
      showToast(t("toast.biliPullSynced"), "info");
    }
    await refreshFloatingFavoriteStateFromPage(true);
    if (
      forceFolderReconcile &&
      Number.isFinite(preferredFolderId) &&
      preferredFolderId > 0
    ) {
      await startFavoriteFolderReconcileFromBiliAction(preferredFolderId);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : t("error.unknown");
    if (String(message).toLowerCase().includes("disabled")) return;
    if (String(message).toLowerCase().includes("favorites sync is running"))
      return;
    showToast(message, "err");
  }
}

function schedulePullCurrentVideoFromBiliAction(
  candidateBvid = "",
  candidateFolderId = 0,
  forceFolderReconcile = false,
) {
  const normalizedCandidate = normalizeBvidToken(candidateBvid);
  if (normalizedCandidate) {
    pendingNativeFavoriteBvid = normalizedCandidate;
  }
  const normalizedFolderId = Number.isFinite(candidateFolderId)
    ? Math.trunc(candidateFolderId)
    : 0;
  if (normalizedFolderId > 0) {
    pendingNativeFavoriteFolderId = normalizedFolderId;
  }
  if (forceFolderReconcile) {
    pendingForceFolderReconcile = true;
  }
  if (nativeFavoritePullTimer) {
    window.clearTimeout(nativeFavoritePullTimer);
    nativeFavoritePullTimer = 0;
  }
  nativeFavoritePullTimer = window.setTimeout(() => {
    nativeFavoritePullTimer = 0;
    const bvid = pendingNativeFavoriteBvid;
    const folderId = pendingNativeFavoriteFolderId;
    const forceReconcile = pendingForceFolderReconcile;
    pendingNativeFavoriteBvid = "";
    pendingNativeFavoriteFolderId = 0;
    pendingForceFolderReconcile = false;
    void pullCurrentVideoFromBiliAction(bvid, folderId, forceReconcile);
  }, BILI_SYNC_PULL_DEBOUNCE_MS);
}

export function bindNativeFavoriteActionListener() {
  if (isDynamicVideoUrl(location.href) || isSpecialMediaUrl(location.href))
    return;
  if (nativeFavoriteActionListenerBound) return;
  nativeFavoriteActionListenerBound = true;
  document.addEventListener(
    "click",
    (event) => {
      if (!isLikelyNativeFavoriteActionTarget(event.target)) return;
      const candidateBvid = extractBvidFromFavoriteActionTarget(event.target);
      const candidateFolderId = extractFavoriteFolderIdFromUrl(location.href);
      const forceFolderReconcile = candidateFolderId > 0;
      void fetchBidirectionalSettings().then((settings) => {
        if (!settings.biliToLocalEnabled) return;
        schedulePullCurrentVideoFromBiliAction(
          candidateBvid,
          candidateFolderId,
          forceFolderReconcile,
        );
      });
    },
    true,
  );
}
