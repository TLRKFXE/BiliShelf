import { getExtensionStorageArea } from "../shared/extension-storage.js";
import {
  QUICK_FAVORITE_SHORTCUT_STORAGE_KEY,
  formatShortcutLabel,
  resolveStoredShortcut,
} from "../utils/shortcut-config.js";
import {
  I18N,
  LOCALE_EN,
  LOCALE_STORAGE_KEY,
  LOCALE_ZH,
  LOCAL_API_MESSAGE,
  LOCAL_API_TIMEOUT_MS,
  THEME_AUTO,
  resolveLocaleFromBrowser,
} from "./constants.js";

let extensionContextInvalidated = false;
let extensionReloadToastShown = false;

export const cs = {
  activeLocale: LOCALE_EN,
  articleMode: false,
  currentArticle: null,
  currentArticleFavorite: null,
  articleSaved: false,
  root: null,
  panelBackdrop: null,
  panel: null,
  floatingBtn: null,
  modal: null,
  toastRoot: null,
  folderListEl: null,
  folderSearchInput: null,
  customTagsInput: null,
  customTagsSection: null,
  customTagSuggestionsEl: null,
  saveBtn: null,
  closeBtn: null,
  openCreateFolderBtn: null,
  selectAllFoldersBtn: null,
  clearFolderSelectionBtn: null,
  selectedCountEl: null,
  currentFavoriteFoldersEl: null,
  videoTitleEl: null,
  videoMetaEl: null,
  videoCoverEl: null,
  saveFeedbackEl: null,
  saveFeedbackTitleEl: null,
  saveFeedbackMessageEl: null,
  folderNameCountEl: null,
  folderDescCountEl: null,
  folderModalNameInput: null,
  folderModalDescInput: null,
  folderModalGroupInput: null,
  folderModalSaveBtn: null,
  folderModalCancelBtn: null,
  folderModalCloseBtn: null,
  fullscreenObserver: null,
  fullscreenPollTimer: null,
  playbackOverlay: null,
  playbackOverlayTitleEl: null,
  playbackOverlayProgressEl: null,
  playbackPrevBtn: null,
  playbackNextBtn: null,
  playbackListToggleBtn: null,
  playbackCollapseBtn: null,
  playbackListEl: null,
  playbackOverlayTimer: null,
  playbackOverlayBusy: false,
  lastPlaybackOverlayUrl: location.href,
  playbackListOpen: true,
  playbackCollapsed: false,
  collectorCloseTimer: 0,
  saveFeedbackTimer: 0,
  floatingFavoriteRequestId: 0,
  lastFloatingFavoriteBvid: "",
  suppressButtonClick: false,
  allFolders: [],
  allCustomTags: [],
  collapsedFolderGroups: new Set(),
  selectedFolderIds: new Set(),
  currentVideo: null,
  currentVideoLocalFolders: [],
  currentArticleLocalFolders: [],
  activeThemePreference: THEME_AUTO,
  activeQuickFavoriteShortcut: resolveStoredShortcut(null),
  themeMediaQuery: window.matchMedia("(prefers-color-scheme: dark)"),
};

export function t(key, vars = {}) {
  const table = I18N[key];
  const template = table?.[cs.activeLocale] || table?.[LOCALE_EN] || key;
  return template.replace(/\{(\w+)\}/g, (_, token) =>
    String(vars[token] ?? ""),
  );
}

export async function readLocalStorage(keys) {
  const storage = getExtensionStorageArea();
  if (!storage) return {};
  return await storage.get(keys);
}

export async function writeLocalStorage(items) {
  const storage = getExtensionStorageArea();
  if (!storage) return;
  await storage.set(items);
}

export async function resolveLocale() {
  const fallback = resolveLocaleFromBrowser();
  try {
    const result = await readLocalStorage([LOCALE_STORAGE_KEY]);
    const saved = result?.[LOCALE_STORAGE_KEY];
    if (saved === LOCALE_ZH || saved === LOCALE_EN) {
      return saved;
    }
  } catch {}
  return fallback;
}

export async function resolveQuickFavoriteShortcutPreference() {
  try {
    const result = await readLocalStorage([QUICK_FAVORITE_SHORTCUT_STORAGE_KEY]);
    return resolveStoredShortcut(
      result?.[QUICK_FAVORITE_SHORTCUT_STORAGE_KEY] ?? null,
    );
  } catch {
    return resolveStoredShortcut(null);
  }
}

export function syncFloatingButtonLabel() {
  if (!cs.floatingBtn) return;
  const shortcutLabel = formatShortcutLabel(cs.activeQuickFavoriteShortcut);
  const saved = cs.floatingBtn.dataset.favoriteState === "saved";
  const actionLabel = cs.articleMode
    ? saved
      ? t("status.favoriteArticleButtonSaved")
      : t("status.favoriteArticleButton")
    : saved
      ? t("status.favoriteButtonSaved")
      : t("status.favoriteButton");
  const label = `${actionLabel} (${shortcutLabel})`;
  cs.floatingBtn.title = label;
  cs.floatingBtn.setAttribute("aria-label", label);
}

export function setFloatingFavoriteState(saved) {
  if (!cs.floatingBtn) return;
  cs.floatingBtn.dataset.favoriteState = saved ? "saved" : "idle";
  cs.floatingBtn.setAttribute("aria-pressed", saved ? "true" : "false");
  syncFloatingButtonLabel();
}

export function showToast(message, type = "ok") {
  if (!cs.toastRoot || !message) return;
  const toastType =
    type === "err" ? "error" : type === "info" ? "info" : "success";
  const node = document.createElement("div");
  node.className = `Vue-Toastification__toast Vue-Toastification__toast--${toastType}`;
  node.setAttribute("role", toastType === "error" ? "alert" : "status");

  const icon = document.createElement("span");
  icon.className = "Vue-Toastification__icon";
  icon.textContent =
    toastType === "error" ? "!" : toastType === "info" ? "i" : "✓";

  const body = document.createElement("div");
  body.className = "Vue-Toastification__toast-body";
  body.textContent = message;

  node.appendChild(icon);
  node.appendChild(body);
  cs.toastRoot.appendChild(node);
  window.setTimeout(() => {
    node.classList.add("is-leaving");
    window.setTimeout(() => node.remove(), 220);
  }, 3200);
}

export function setStatus(message, type = "ok") {
  if (type === "ok" || type === "err") {
    showToast(message, type);
  }
  if (type === "err") {
    console.error("[BiliShelf extension]", message);
  } else {
    console.info("[BiliShelf extension]", message);
  }
}

export function currentCollectorFolderIds() {
  const folders = cs.articleMode
    ? cs.currentArticleLocalFolders
    : cs.currentVideoLocalFolders;
  return folders
    .map((folder) => Number(folder?.id))
    .filter((id) => Number.isInteger(id) && id > 0);
}

export function requestLocalApi(method, path, body) {
  if (extensionContextInvalidated) {
    return Promise.reject(new Error(t("toast.extensionReloadRequired")));
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (handler) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      handler();
    };
    const timer = window.setTimeout(() => {
      finish(() =>
        reject(new Error(`Local API request timeout (${method} ${path})`)),
      );
    }, LOCAL_API_TIMEOUT_MS);

    chrome.runtime.sendMessage(
      {
        type: LOCAL_API_MESSAGE,
        request: {
          method,
          path,
          body,
        },
      },
      (response) => {
        const runtimeError = chrome.runtime.lastError;
        if (runtimeError) {
          const runtimeMessage =
            runtimeError.message || "Local API unavailable";
          if (
            runtimeMessage
              .toLowerCase()
              .includes("extension context invalidated")
          ) {
            extensionContextInvalidated = true;
            if (!extensionReloadToastShown) {
              extensionReloadToastShown = true;
              showToast(t("toast.extensionReloadRequired"), "err");
            }
            finish(() => reject(new Error(t("toast.extensionReloadRequired"))));
            return;
          }
          finish(() => reject(new Error(runtimeMessage)));
          return;
        }

        if (!response) {
          finish(() => reject(new Error("No response from local API")));
          return;
        }

        if (response.ok) {
          finish(() => resolve(response.data));
          return;
        }

        const error = new Error(response.error || t("error.unknown"));
        error.statusCode = response.status || 500;
        finish(() => reject(error));
      },
    );
  });
}
