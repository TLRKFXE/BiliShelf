import { isCollectorUiUrl } from "../utils/bili-action-sync.js";
import {
  isEditableTarget,
  matchesQuickFavoriteShortcut,
} from "../utils/quick-favorite.js";
import {
  QUICK_FAVORITE_SHORTCUT_STORAGE_KEY,
  resolveStoredShortcut,
} from "../utils/shortcut-config.js";
import {
  handleCreateFolder,
  openCollectorModal,
  refreshFloatingFavoriteStateFromPage,
  saveCollectorItem,
} from "./collector-data.js";
import {
  closeCollectorModal,
  closeCreateFolderModal,
  openCreateFolderModal,
  renderCustomTagSuggestions,
  renderFolders,
  renderVideo,
  syncCreateFolderCounter,
} from "./collector-views.js";
import {
  DEFAULT_COVER,
  LOCALE_ZH,
  THEME_AUTO,
  THEME_DARK,
  THEME_LIGHT,
  THEME_STORAGE_KEY,
} from "./constants.js";
import {
  createBrandMarkSvg,
  createCheckSvg,
  createEl,
  createFloatingButtonSvg,
} from "./dom-and-icons.js";
import {
  applyInitialButtonPosition,
  applyStoredButtonSide,
  bindFloatingButtonDrag,
  placeFloatingButtonAt,
  restoreStoredButtonPosition,
  startFullscreenWatch,
  updateFloatingUiVisibility,
} from "./floating-position.js";
import {
  renderPlaybackQueueList,
  startPlaybackOverlayWatch,
  syncPlaybackOverlayState,
} from "./playback-overlay.js";
import {
  cs,
  readLocalStorage,
  syncFloatingButtonLabel,
  t,
} from "./runtime-state.js";
import { injectStyles } from "./styles.js";

function handleQuickFavoriteShortcut(event) {
  if (matchesQuickFavoriteShortcut(event, cs.activeQuickFavoriteShortcut)) {
    if (isEditableTarget(event.target)) return;
    if (!isCollectorUiUrl(location.href) && !cs.articleMode) return;
    event.preventDefault();
    event.stopPropagation();
    void openCollectorModal();
    return;
  }

  if (cs.panel?.classList.contains("bl-hidden")) return;

  if (event.key === "Escape") {
    event.preventDefault();
    if (cs.modal && !cs.modal.classList.contains("bl-hidden")) {
      closeCreateFolderModal();
      return;
    }
    closeCollectorModal();
    return;
  }

  if (event.isComposing) return;

  if (event.key === "Enter") {
    if (cs.modal && !cs.modal.classList.contains("bl-hidden")) return;
    event.preventDefault();
    void saveCollectorItem();
  }

  if (isEditableTarget(event.target)) return;
}

function bindEvents() {
  if (!cs.floatingBtn || !cs.panel || !cs.panelBackdrop) return;

  cs.floatingBtn.addEventListener("click", async () => {
    if (cs.suppressButtonClick) return;
    if (!cs.panel.classList.contains("bl-hidden")) {
      closeCollectorModal();
      return;
    }

    await openCollectorModal();
  });

  cs.closeBtn?.addEventListener("click", closeCollectorModal);
  cs.saveBtn?.addEventListener("click", saveCollectorItem);

  cs.folderSearchInput?.addEventListener("input", (event) => {
    renderFolders(event.target.value || "");
  });

  cs.customTagsInput?.addEventListener("input", () => {
    renderCustomTagSuggestions();
  });

  cs.openCreateFolderBtn?.addEventListener("click", () => {
    openCreateFolderModal();
  });

  cs.selectAllFoldersBtn?.addEventListener("click", () => {
    const keyword = (cs.folderSearchInput?.value || "").trim().toLowerCase();
    const visibleIds = cs.allFolders
      .filter((folder) => folder.name.toLowerCase().includes(keyword))
      .map((folder) => folder.id);
    cs.selectedFolderIds = new Set([...cs.selectedFolderIds, ...visibleIds]);
    renderFolders(cs.folderSearchInput?.value || "");
  });

  cs.clearFolderSelectionBtn?.addEventListener("click", () => {
    cs.selectedFolderIds.clear();
    renderFolders(cs.folderSearchInput?.value || "");
  });

  cs.folderModalCloseBtn?.addEventListener("click", closeCreateFolderModal);
  cs.folderModalCancelBtn?.addEventListener("click", closeCreateFolderModal);
  cs.folderModalSaveBtn?.addEventListener("click", handleCreateFolder);

  cs.folderModalNameInput?.addEventListener("input", syncCreateFolderCounter);
  cs.folderModalDescInput?.addEventListener("input", syncCreateFolderCounter);
  cs.folderModalNameInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleCreateFolder();
    }
  });

  cs.modal?.addEventListener("click", (event) => {
    if (event.target === cs.modal) {
      closeCreateFolderModal();
    }
  });

  cs.panelBackdrop.addEventListener("click", (event) => {
    if (event.target === cs.panelBackdrop) {
      closeCollectorModal();
    }
  });

  window.addEventListener("resize", () => {
    updateFloatingUiVisibility();
    const rect = cs.floatingBtn.getBoundingClientRect();
    placeFloatingButtonAt(rect.left, rect.top, false);
  });
  window.addEventListener("keydown", handleQuickFavoriteShortcut);
}

export function injectUi() {
  injectStyles();

  const root = document.createElement("div");
  root.id = "bl-floating-root";

  const panelBackdrop = createEl("div", {
    id: "bl-collector-backdrop",
    className: "bl-hidden",
  });

  const panel = createEl(
    "div",
    {
      id: "bl-floating-panel",
      className: "bl-hidden",
      attrs: {
        "data-theme": "light",
        role: "dialog",
        "aria-modal": "true",
        "aria-hidden": "true",
        "aria-labelledby": "bl-collector-title",
      },
    },
    [
      createEl("div", { className: "bl-header" }, [
        createEl("div", { className: "bl-title-wrap" }, [
          createEl(
            "h2",
            { id: "bl-collector-title", className: "bl-title" },
            [
              createEl("span", { className: "bl-title-row" }, [
                createEl(
                  "span",
                  {
                    className: "bl-brand-mark",
                    attrs: { "aria-hidden": "true" },
                  },
                  [createBrandMarkSvg()],
                ),
                createEl("span", { text: t("title.collector") }),
              ]),
            ],
          ),
        ]),
        createEl("button", {
          id: "bl-close-btn",
          className: "bl-btn bl-btn-outline bl-icon-btn",
          attrs: {
            type: "button",
            title: t("button.close"),
            "aria-label": t("button.close"),
          },
          text: "×",
        }),
      ]),
      createEl("div", { className: "bl-panel-scroll" }, [
        createEl("section", { className: "bl-video-card" }, [
          createEl("img", {
            id: "bl-video-cover",
            className: "bl-video-cover",
            attrs: { src: DEFAULT_COVER, alt: t("status.coverAlt") },
          }),
          createEl("div", {}, [
            createEl("p", {
              id: "bl-video-title",
              className: "bl-video-title",
              text: t("status.noVideoTitle"),
            }),
            createEl("p", {
              id: "bl-video-meta",
              className: "bl-video-meta",
              text: "-",
            }),
          ]),
        ]),
        createEl("section", { className: "bl-card" }, [
          createEl("div", { className: "bl-card-head" }, [
            createEl("span", {
              className: "bl-label",
              text: t(
                cs.articleMode ? "section.articleFolders" : "section.folders",
              ),
            }),
            createEl("span", {
              id: "bl-selected-count",
              className: "bl-selected-count",
              text: t("status.selectedCount", { count: 0 }),
            }),
          ]),
          createEl("div", { className: "bl-folder-toolbar" }, [
            createEl("input", {
              id: "bl-folder-search",
              className: "bl-input",
              attrs: { placeholder: t("field.searchFolders") },
            }),
            createEl("button", {
              id: "bl-folder-create-open",
              className: "bl-btn bl-btn-secondary",
              attrs: { type: "button" },
              text: t(
                cs.articleMode
                  ? "button.newArticleFolder"
                  : "button.newFolder",
              ),
            }),
          ]),
          createEl("p", {
            id: "bl-current-favorite-folders",
            className: "bl-current-favorite-folders",
            text:
              cs.activeLocale === LOCALE_ZH
                ? "当前内容尚未收藏到 BiliShelf"
                : "This content is not saved in BiliShelf",
          }),
          createEl("div", { className: "bl-folder-actions" }, [
            createEl("div", { className: "bl-folder-actions-left" }, [
              createEl("button", {
                id: "bl-select-all-folders",
                className: "bl-btn bl-btn-outline",
                attrs: { type: "button" },
                text: t("button.selectAll"),
              }),
              createEl("button", {
                id: "bl-clear-folders",
                className: "bl-btn bl-btn-outline",
                attrs: { type: "button" },
                text: t("button.clear"),
              }),
            ]),
          ]),
          createEl("div", {
            id: "bl-folder-list",
            className: "bl-folder-list",
          }),
        ]),
        createEl(
          "section",
          { id: "bl-custom-tags-section", className: "bl-card" },
          [
            createEl("div", { className: "bl-card-head" }, [
              createEl("span", {
                className: "bl-label",
                text: t("section.customTags"),
              }),
            ]),
            createEl("input", {
              id: "bl-custom-tags",
              className: "bl-input",
              attrs: { placeholder: t("field.customTags") },
            }),
            createEl("div", {
              id: "bl-custom-tag-suggestions",
              className: "bl-tag-suggestions bl-hidden",
            }),
          ],
        ),
        createEl(
          "div",
          {
            id: "bl-save-feedback",
            className: "bl-save-feedback bl-hidden",
            attrs: {
              role: "status",
              "aria-live": "polite",
              "data-state": "saved",
            },
          },
          [
            createEl("span", { className: "bl-save-feedback-icon" }, [
              createCheckSvg(),
            ]),
            createEl("div", { className: "bl-save-feedback-copy" }, [
              createEl("p", {
                id: "bl-save-feedback-title",
                className: "bl-save-feedback-title",
                text: t("status.favoriteSavedTitle"),
              }),
              createEl("p", {
                id: "bl-save-feedback-message",
                className: "bl-save-feedback-message",
                text: "",
              }),
            ]),
          ],
        ),
      ]),
      createEl("div", { className: "bl-footer" }, [
        createEl("button", {
          id: "bl-save-btn",
          className: "bl-btn bl-btn-primary",
          attrs: { type: "button" },
          text: t("button.save"),
        }),
        createEl("p", { className: "bl-credit", text: t("footer.credit") }),
      ]),
    ],
  );

  const modal = createEl(
    "div",
    {
      id: "bl-create-folder-modal",
      className: "bl-hidden",
      attrs: { "data-theme": "light" },
    },
    [
      createEl("div", { className: "bl-modal-panel" }, [
        createEl("div", { className: "bl-modal-header" }, [
          createEl("h3", {
            className: "bl-modal-title",
            text: t(
              cs.articleMode
                ? "modal.createArticleFolder"
                : "modal.createFolder",
            ),
          }),
          createEl("button", {
            id: "bl-modal-folder-close",
            className: "bl-btn bl-btn-outline",
            attrs: { type: "button" },
            text: t("button.close"),
          }),
        ]),
        createEl("div", { className: "bl-form-item" }, [
          createEl("div", { className: "bl-form-row" }, [
            createEl("span", { className: "bl-form-label" }, [
              t("modal.name"),
              " ",
              createEl("span", {
                attrs: { style: "color:#ef4444" },
                text: "*",
              }),
            ]),
            createEl("span", {
              id: "bl-folder-name-count",
              className: "bl-form-count",
              text: "0/20",
            }),
          ]),
          createEl("input", {
            id: "bl-modal-folder-name",
            className: "bl-input",
            attrs: {
              maxlength: "20",
              placeholder: t("modal.folderNamePlaceholder"),
            },
          }),
        ]),
        createEl("div", { className: "bl-form-item" }, [
          createEl("div", { className: "bl-form-row" }, [
            createEl("span", {
              className: "bl-form-label",
              text: t("modal.description"),
            }),
            createEl("span", {
              id: "bl-folder-desc-count",
              className: "bl-form-count",
              text: "0/200",
            }),
          ]),
          createEl("textarea", {
            id: "bl-modal-folder-desc",
            className: "bl-textarea",
            attrs: {
              maxlength: "200",
              placeholder: t("modal.folderDescPlaceholder"),
            },
          }),
        ]),
        createEl("div", { className: "bl-form-item" }, [
          createEl("span", {
            className: "bl-form-label",
            text: t("modal.group"),
          }),
          createEl("input", {
            id: "bl-modal-folder-group",
            className: "bl-input",
            attrs: {
              maxlength: "40",
              placeholder: t("modal.groupPlaceholder"),
            },
          }),
        ]),
        createEl("div", { className: "bl-modal-actions" }, [
          createEl("button", {
            id: "bl-modal-folder-cancel",
            className: "bl-btn bl-btn-outline",
            attrs: { type: "button" },
            text: t("button.cancel"),
          }),
          createEl("button", {
            id: "bl-modal-folder-save",
            className: "bl-btn bl-btn-primary",
            attrs: { type: "button" },
            text: t("button.create"),
          }),
        ]),
      ]),
    ],
  );

  const playbackOverlay = createEl(
    "section",
    {
      id: "bl-playback-overlay",
      className: "bl-hidden",
      attrs: { "data-theme": "light", "aria-live": "polite" },
    },
    [
      createEl(
        "p",
        {
          className: "bl-playback-header",
        },
        [
          createEl("div", { className: "bl-playback-header-copy" }, [
            createEl("p", {
              className: "bl-playback-caption",
              text: t("playback.title"),
            }),
            createEl("p", {
              id: "bl-playback-current-title",
              className: "bl-playback-title",
              text: t("status.noVideoTitle"),
            }),
            createEl("p", {
              id: "bl-playback-progress",
              className: "bl-playback-meta",
              text: t("playback.progress", { current: 0, total: 0 }),
            }),
          ]),
          createEl("div", { className: "bl-playback-header-actions" }, [
            createEl("button", {
              id: "bl-playback-collapse",
              className: "bl-btn bl-btn-outline",
              attrs: { type: "button" },
              text: t("button.collapse"),
            }),
          ]),
        ],
      ),
      createEl("div", { className: "bl-playback-actions" }, [
        createEl("button", {
          id: "bl-playback-prev",
          className: "bl-btn bl-btn-outline",
          attrs: { type: "button" },
          text: t("button.previous"),
        }),
        createEl("button", {
          id: "bl-playback-next",
          className: "bl-btn bl-btn-primary",
          attrs: { type: "button" },
          text: t("button.next"),
        }),
        createEl("button", {
          id: "bl-playback-list-toggle",
          className: "bl-btn bl-btn-secondary",
          attrs: { type: "button" },
          text: t("button.hideList"),
        }),
      ]),
      createEl("div", {
        id: "bl-playback-list",
        className: "bl-playback-list",
      }),
    ],
  );

  const floatingBtn = createEl(
    "button",
    {
      id: "bl-floating-btn",
      attrs: {
        "data-theme": "light",
        "data-favorite-state": "loading",
        "aria-controls": "bl-floating-panel",
        "aria-expanded": "false",
        "aria-pressed": "false",
        title: t("title.collector"),
        "aria-label": t("title.collector"),
      },
    },
    [createFloatingButtonSvg()],
  );

  const toastRoot = createEl("div", {
    className: "bl-toast-root",
    attrs: { "aria-live": "polite", "aria-atomic": "true" },
  });

  root.appendChild(panelBackdrop);
  root.appendChild(panel);
  root.appendChild(modal);
  root.appendChild(playbackOverlay);
  root.appendChild(floatingBtn);
  root.appendChild(toastRoot);
  document.body.appendChild(root);

  cs.root = root;
  cs.panelBackdrop = panelBackdrop;
  cs.panel = panel;
  cs.modal = modal;
  cs.playbackOverlay = playbackOverlay;
  cs.floatingBtn = floatingBtn;
  cs.toastRoot = toastRoot;

  cs.folderListEl = panel.querySelector("#bl-folder-list");
  cs.folderSearchInput = panel.querySelector("#bl-folder-search");
  cs.customTagsInput = panel.querySelector("#bl-custom-tags");
  cs.customTagsSection = panel.querySelector("#bl-custom-tags-section");
  cs.customTagSuggestionsEl = panel.querySelector("#bl-custom-tag-suggestions");
  cs.saveBtn = panel.querySelector("#bl-save-btn");
  cs.closeBtn = panel.querySelector("#bl-close-btn");
  cs.openCreateFolderBtn = panel.querySelector("#bl-folder-create-open");
  cs.selectAllFoldersBtn = panel.querySelector("#bl-select-all-folders");
  cs.clearFolderSelectionBtn = panel.querySelector("#bl-clear-folders");
  cs.selectedCountEl = panel.querySelector("#bl-selected-count");
  cs.currentFavoriteFoldersEl = panel.querySelector(
    "#bl-current-favorite-folders",
  );
  cs.videoTitleEl = panel.querySelector("#bl-video-title");
  cs.videoMetaEl = panel.querySelector("#bl-video-meta");
  cs.videoCoverEl = panel.querySelector("#bl-video-cover");
  cs.saveFeedbackEl = panel.querySelector("#bl-save-feedback");
  cs.saveFeedbackTitleEl = panel.querySelector("#bl-save-feedback-title");
  cs.saveFeedbackMessageEl = panel.querySelector("#bl-save-feedback-message");

  cs.folderNameCountEl = modal.querySelector("#bl-folder-name-count");
  cs.folderDescCountEl = modal.querySelector("#bl-folder-desc-count");
  cs.folderModalNameInput = modal.querySelector("#bl-modal-folder-name");
  cs.folderModalDescInput = modal.querySelector("#bl-modal-folder-desc");
  cs.folderModalGroupInput = modal.querySelector("#bl-modal-folder-group");
  cs.folderModalSaveBtn = modal.querySelector("#bl-modal-folder-save");
  cs.folderModalCancelBtn = modal.querySelector("#bl-modal-folder-cancel");
  cs.folderModalCloseBtn = modal.querySelector("#bl-modal-folder-close");
  cs.playbackOverlayTitleEl = playbackOverlay.querySelector(
    "#bl-playback-current-title",
  );
  cs.playbackOverlayProgressEl = playbackOverlay.querySelector(
    "#bl-playback-progress",
  );
  cs.playbackPrevBtn = playbackOverlay.querySelector("#bl-playback-prev");
  cs.playbackNextBtn = playbackOverlay.querySelector("#bl-playback-next");
  cs.playbackListToggleBtn = playbackOverlay.querySelector(
    "#bl-playback-list-toggle",
  );
  cs.playbackCollapseBtn = playbackOverlay.querySelector(
    "#bl-playback-collapse",
  );
  cs.playbackListEl = playbackOverlay.querySelector("#bl-playback-list");

  applyInitialButtonPosition();
  void restoreStoredButtonPosition();
  void applyStoredButtonSide();
  syncFloatingButtonLabel();
  bindFloatingButtonDrag();
  bindEvents();
  startFullscreenWatch();
  startPlaybackOverlayWatch();
  renderVideo(null);
  renderFolders("");
  renderCustomTagSuggestions();
  renderPlaybackQueueList([], -1);
  syncPlaybackOverlayState();
  syncCreateFolderCounter();
  void refreshFloatingFavoriteStateFromPage(true);
}

async function getThemePreference() {
  try {
    const result = await readLocalStorage([THEME_STORAGE_KEY]);
    const mode = result?.[THEME_STORAGE_KEY];
    if (mode === THEME_DARK || mode === THEME_LIGHT || mode === THEME_AUTO) {
      return mode;
    }
  } catch {}
  return THEME_AUTO;
}

function resolveThemeMode(mode) {
  if (mode === THEME_DARK || mode === THEME_LIGHT) return mode;
  return cs.themeMediaQuery.matches ? THEME_DARK : THEME_LIGHT;
}

function applyTheme() {
  const mode = resolveThemeMode(cs.activeThemePreference);
  if (cs.panel) cs.panel.dataset.theme = mode;
  if (cs.floatingBtn) cs.floatingBtn.dataset.theme = mode;
  if (cs.modal) cs.modal.dataset.theme = mode;
  if (cs.playbackOverlay) cs.playbackOverlay.dataset.theme = mode;
}

export function setupThemeSync() {
  getThemePreference()
    .then((mode) => {
      cs.activeThemePreference = mode;
      applyTheme();
    })
    .catch(() => {
      cs.activeThemePreference = THEME_AUTO;
      applyTheme();
    });

  cs.themeMediaQuery.addEventListener("change", () => {
    if (cs.activeThemePreference === THEME_AUTO) {
      applyTheme();
    }
  });

  if (chrome?.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local") return;
      if (changes[THEME_STORAGE_KEY]) {
        const next = changes[THEME_STORAGE_KEY].newValue;
        if (
          next === THEME_AUTO ||
          next === THEME_LIGHT ||
          next === THEME_DARK
        ) {
          cs.activeThemePreference = next;
          applyTheme();
        }
      }
      if (changes[QUICK_FAVORITE_SHORTCUT_STORAGE_KEY]) {
        cs.activeQuickFavoriteShortcut = resolveStoredShortcut(
          changes[QUICK_FAVORITE_SHORTCUT_STORAGE_KEY].newValue ?? null,
        );
        syncFloatingButtonLabel();
      }
    });
  }

  if (chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message?.type !== "bl-theme-updated") return;
      const next = message?.theme;
      if (
        next === THEME_AUTO ||
        next === THEME_LIGHT ||
        next === THEME_DARK
      ) {
        cs.activeThemePreference = next;
        applyTheme();
      }
    });
  }
}
