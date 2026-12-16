import {
  findPlaybackQueueIndex,
  getAdjacentPlaybackItems,
  isMarkedFolderPlaybackUrl,
  markFolderPlaybackUrl,
} from "../shared/folder-playback-session.js";
import { extractBvidFromAny, normalizeBvidToken } from "../utils/bili-action-sync.js";
import { refreshFloatingFavoriteStateFromPage } from "./collector-data.js";
import { DEFAULT_COVER } from "./constants.js";
import { createEl, ensureAbsoluteUrl } from "./dom-and-icons.js";
import { pickBasePayload } from "./media-parsers.js";
import { cs, requestLocalApi, t } from "./runtime-state.js";

export function hidePlaybackOverlay() {
  if (!cs.playbackOverlay) return;
  cs.playbackOverlay.classList.add("bl-hidden");
}

function resolvePlaybackCursor() {
  const base = pickBasePayload();
  return {
    bvid: normalizeBvidToken(
      extractBvidFromAny(location.href) ||
        base.bvid ||
        cs.currentVideo?.bvid ||
        "",
    ),
  };
}

function resolvePlaybackItemUrl(item) {
  const directUrl = ensureAbsoluteUrl(item?.url, "");
  if (directUrl) return directUrl;

  const bvid = normalizeBvidToken(item?.bvid || "");
  return bvid ? `https://www.bilibili.com/video/${bvid}/` : "";
}

async function navigateToPlaybackItem(item) {
  const url = markFolderPlaybackUrl(resolvePlaybackItemUrl(item));
  if (!url) return;
  try {
    await requestLocalApi("PATCH", "/playback/session/current", {
      videoId: Number(item?.videoId) || undefined,
      bvid: normalizeBvidToken(item?.bvid || "") || undefined,
    });
  } catch (error) {
    console.warn(
      "[BiliShelf extension] playback cursor update failed",
      error,
    );
  }
  window.location.assign(url);
}

export function syncPlaybackOverlayState() {
  if (!cs.playbackOverlay) return;
  cs.playbackOverlay.dataset.collapsed = cs.playbackCollapsed
    ? "true"
    : "false";
  cs.playbackOverlay.dataset.listOpen = cs.playbackListOpen ? "true" : "false";
  if (cs.playbackListEl) {
    cs.playbackListEl.classList.toggle(
      "bl-hidden",
      cs.playbackCollapsed || !cs.playbackListOpen,
    );
  }
  if (cs.playbackListToggleBtn) {
    cs.playbackListToggleBtn.textContent = cs.playbackListOpen
      ? t("button.hideList")
      : t("button.showList");
    cs.playbackListToggleBtn.setAttribute(
      "aria-pressed",
      cs.playbackListOpen ? "true" : "false",
    );
  }
  if (cs.playbackCollapseBtn) {
    cs.playbackCollapseBtn.textContent = cs.playbackCollapsed
      ? t("button.expand")
      : t("button.collapse");
    cs.playbackCollapseBtn.setAttribute(
      "aria-pressed",
      cs.playbackCollapsed ? "true" : "false",
    );
  }
}

function togglePlaybackOverlayCollapsed() {
  cs.playbackCollapsed = !cs.playbackCollapsed;
  syncPlaybackOverlayState();
}

function togglePlaybackQueueList() {
  if (cs.playbackCollapsed) {
    cs.playbackCollapsed = false;
  }
  cs.playbackListOpen = !cs.playbackListOpen;
  syncPlaybackOverlayState();
}

export function renderPlaybackQueueList(queue = [], currentIndex = -1) {
  if (!cs.playbackListEl) return;
  cs.playbackListEl.replaceChildren();

  const normalizedQueue = Array.isArray(queue) ? queue : [];
  if (!normalizedQueue.length) {
    cs.playbackListEl.appendChild(
      createEl("div", {
        className: "bl-playback-empty",
        text: t("playback.queueEmpty"),
      }),
    );
    return;
  }

  normalizedQueue.forEach((item, index) => {
    const isActive = index === currentIndex;
    const row = createEl(
      "button",
      {
        className: `bl-playback-list-item${isActive ? " is-active" : ""}`,
        attrs: {
          type: "button",
          "data-queue-index": String(index),
          "aria-current": isActive ? "true" : "false",
        },
      },
      [
        createEl("img", {
          className: "bl-playback-thumb",
          attrs: {
            src: ensureAbsoluteUrl(item?.coverUrl, DEFAULT_COVER),
            alt: item?.title || t("status.coverAlt"),
            loading: "lazy",
          },
        }),
        createEl("div", { className: "bl-playback-list-copy" }, [
          createEl("p", {
            className: "bl-playback-list-title",
            text: item?.title || t("status.untitled"),
          }),
          createEl("p", {
            className: "bl-playback-list-meta",
            text: isActive
              ? t("playback.current")
              : normalizeBvidToken(item?.bvid || "") || "",
          }),
        ]),
        createEl("span", {
          className: "bl-playback-list-index",
          text: String(index + 1),
        }),
      ],
    );

    row.disabled = isActive;
    row.addEventListener("click", () => {
      void navigateToPlaybackItem(item);
    });
    cs.playbackListEl.appendChild(row);
  });
}

export async function refreshPlaybackOverlay() {
  if (cs.playbackOverlayBusy || !cs.playbackOverlay) return;
  cs.playbackOverlayBusy = true;

  try {
    const session = await requestLocalApi("GET", "/playback/session");
    if (!session) {
      hidePlaybackOverlay();
      return;
    }

    const cursor = resolvePlaybackCursor();
    let currentIndex = findPlaybackQueueIndex(session.queue, cursor);
    if (
      currentIndex < 0 &&
      isMarkedFolderPlaybackUrl(location.href) &&
      Number.isInteger(Number(session.currentIndex)) &&
      Number(session.currentIndex) >= 0 &&
      Number(session.currentIndex) < session.queue.length
    ) {
      currentIndex = Number(session.currentIndex);
    }
    if (currentIndex < 0) {
      hidePlaybackOverlay();
      return;
    }

    let activeSession = session;
    if (Number(session.currentIndex) !== currentIndex) {
      activeSession = await requestLocalApi(
        "PATCH",
        "/playback/session/current",
        cursor,
      );
    }

    const activeQueue = Array.isArray(activeSession?.queue)
      ? activeSession.queue
      : session.queue;
    const currentItem = activeQueue[currentIndex] || null;
    const adjacent = getAdjacentPlaybackItems(activeQueue, currentIndex);

    if (cs.playbackOverlayTitleEl) {
      cs.playbackOverlayTitleEl.textContent =
        currentItem?.title || cs.currentVideo?.title || t("status.untitled");
    }
    if (cs.playbackOverlayProgressEl) {
      cs.playbackOverlayProgressEl.textContent = [
        t("playback.progress", {
          current: currentIndex + 1,
          total: activeQueue.length,
        }),
        t("playback.folder", {
          folderId:
            Number(activeSession?.folderId) || Number(session.folderId) || 0,
        }),
      ].join(" · ");
    }

    if (cs.playbackPrevBtn) {
      cs.playbackPrevBtn.disabled = adjacent.previous.disabled;
      cs.playbackPrevBtn.onclick = () => {
        void navigateToPlaybackItem(adjacent.previous.item);
      };
    }
    if (cs.playbackNextBtn) {
      cs.playbackNextBtn.disabled = adjacent.next.disabled;
      cs.playbackNextBtn.onclick = () => {
        void navigateToPlaybackItem(adjacent.next.item);
      };
    }
    if (cs.playbackListToggleBtn) {
      cs.playbackListToggleBtn.onclick = togglePlaybackQueueList;
    }
    if (cs.playbackCollapseBtn) {
      cs.playbackCollapseBtn.onclick = togglePlaybackOverlayCollapsed;
    }
    renderPlaybackQueueList(activeQueue, currentIndex);
    syncPlaybackOverlayState();

    cs.playbackOverlay.classList.remove("bl-hidden");
  } catch (error) {
    console.warn(
      "[BiliShelf extension] playback overlay refresh failed",
      error,
    );
    hidePlaybackOverlay();
  } finally {
    cs.playbackOverlayBusy = false;
  }
}

export function startPlaybackOverlayWatch() {
  if (cs.playbackOverlayTimer !== null) {
    window.clearInterval(cs.playbackOverlayTimer);
    cs.playbackOverlayTimer = null;
  }

  cs.lastPlaybackOverlayUrl = location.href;
  void refreshPlaybackOverlay();

  cs.playbackOverlayTimer = window.setInterval(() => {
    if (cs.lastPlaybackOverlayUrl !== location.href) {
      cs.lastPlaybackOverlayUrl = location.href;
      void refreshFloatingFavoriteStateFromPage(true);
    }
    void refreshPlaybackOverlay();
  }, 1500);

  window.addEventListener("focus", () => {
    cs.lastPlaybackOverlayUrl = location.href;
    void refreshPlaybackOverlay();
    void refreshFloatingFavoriteStateFromPage(true);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    cs.lastPlaybackOverlayUrl = location.href;
    void refreshPlaybackOverlay();
    void refreshFloatingFavoriteStateFromPage(true);
  });
}
