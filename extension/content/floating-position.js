import { isSpecialMediaUrl } from "../utils/bili-action-sync.js";
import {
  closeCollectorModal,
  closeCreateFolderModal,
} from "./collector-views.js";
import {
  BUTTON_MIN_MARGIN,
  BUTTON_POS_STORAGE_KEY,
  BUTTON_SIDE_STORAGE_KEY,
  LEGACY_BUTTON_POS_STORAGE_KEY,
  LEGACY_BUTTON_SIDE_STORAGE_KEY,
} from "./constants.js";
import { cs, readLocalStorage, writeLocalStorage } from "./runtime-state.js";

function readButtonPositionFromLocalStorage(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

function readButtonSideFromLocalStorage(key) {
  try {
    const value = localStorage.getItem(key);
    return value === "left" || value === "right" ? value : null;
  } catch {
    return null;
  }
}

function calcButtonRange(
  viewportWidth = window.innerWidth,
  viewportHeight = window.innerHeight,
) {
  const width = cs.floatingBtn?.offsetWidth || 56;
  const height = cs.floatingBtn?.offsetHeight || 56;
  const min = BUTTON_MIN_MARGIN;
  const maxX = Math.max(min, viewportWidth - width - min);
  const maxY = Math.max(min, viewportHeight - height - min);
  return {
    min,
    maxX,
    maxY,
    rangeX: Math.max(1, maxX - min),
    rangeY: Math.max(1, maxY - min),
  };
}

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function resolveButtonPositionFromRecord(record) {
  if (!record || typeof record !== "object") return null;
  const currentRange = calcButtonRange();

  const nx = Number(record.nx);
  const ny = Number(record.ny);
  if (Number.isFinite(nx) && Number.isFinite(ny)) {
    return {
      x: currentRange.min + clamp01(nx) * currentRange.rangeX,
      y: currentRange.min + clamp01(ny) * currentRange.rangeY,
    };
  }

  const x = Number(record.x);
  const y = Number(record.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  const vw = Number(record.vw);
  const vh = Number(record.vh);
  if (Number.isFinite(vw) && Number.isFinite(vh) && vw > 0 && vh > 0) {
    const oldRange = calcButtonRange(vw, vh);
    const ratioX = clamp01((x - oldRange.min) / oldRange.rangeX);
    const ratioY = clamp01((y - oldRange.min) / oldRange.rangeY);
    return {
      x: currentRange.min + ratioX * currentRange.rangeX,
      y: currentRange.min + ratioY * currentRange.rangeY,
    };
  }

  return { x, y };
}

async function readStoredButtonPositionRecord() {
  try {
    const result = await readLocalStorage([BUTTON_POS_STORAGE_KEY]);
    const stored = result?.[BUTTON_POS_STORAGE_KEY];
    if (stored && typeof stored === "object") {
      return stored;
    }
  } catch {}

  return (
    readButtonPositionFromLocalStorage(BUTTON_POS_STORAGE_KEY) ||
    readButtonPositionFromLocalStorage(LEGACY_BUTTON_POS_STORAGE_KEY)
  );
}

function saveButtonPosition(x, y) {
  const position = clampButtonPosition(x, y);
  const range = calcButtonRange();
  const record = {
    x: position.x,
    y: position.y,
    nx: clamp01((position.x - range.min) / range.rangeX),
    ny: clamp01((position.y - range.min) / range.rangeY),
    vw: window.innerWidth,
    vh: window.innerHeight,
    updatedAt: Date.now(),
  };

  try {
    localStorage.setItem(BUTTON_POS_STORAGE_KEY, JSON.stringify(record));
    localStorage.setItem(
      LEGACY_BUTTON_POS_STORAGE_KEY,
      JSON.stringify({ x: position.x, y: position.y }),
    );
  } catch {}

  try {
    void writeLocalStorage({
      [BUTTON_POS_STORAGE_KEY]: record,
    });
  } catch {}
}

function clampButtonPosition(x, y) {
  const range = calcButtonRange();
  return {
    x: Math.min(Math.max(range.min, x), range.maxX),
    y: Math.min(Math.max(range.min, y), range.maxY),
  };
}

export function placeFloatingButtonAt(x, y, persist = true) {
  if (!cs.floatingBtn) return;
  const position = clampButtonPosition(x, y);
  cs.floatingBtn.style.left = `${position.x}px`;
  cs.floatingBtn.style.top = `${position.y}px`;
  cs.floatingBtn.style.right = "auto";
  cs.floatingBtn.style.bottom = "auto";
  if (persist) saveButtonPosition(position.x, position.y);
}

function setButtonSide(side, persist = true) {
  if (!cs.floatingBtn) return;
  const normalized = side === "left" ? "left" : "right";
  if (normalized === "left") {
    cs.floatingBtn.classList.add("bl-side-left");
    cs.floatingBtn.classList.remove("bl-side-right");
  } else {
    cs.floatingBtn.classList.add("bl-side-right");
    cs.floatingBtn.classList.remove("bl-side-left");
  }
  if (!persist) return;

  try {
    localStorage.setItem(BUTTON_SIDE_STORAGE_KEY, normalized);
    localStorage.setItem(LEGACY_BUTTON_SIDE_STORAGE_KEY, normalized);
  } catch {}

  try {
    void writeLocalStorage({
      [BUTTON_SIDE_STORAGE_KEY]: normalized,
    });
  } catch {}
}

export async function applyStoredButtonSide() {
  let side =
    readButtonSideFromLocalStorage(BUTTON_SIDE_STORAGE_KEY) ||
    readButtonSideFromLocalStorage(LEGACY_BUTTON_SIDE_STORAGE_KEY) ||
    "right";

  try {
    const result = await readLocalStorage([BUTTON_SIDE_STORAGE_KEY]);
    const stored = result?.[BUTTON_SIDE_STORAGE_KEY];
    if (stored === "left" || stored === "right") {
      side = stored;
    }
  } catch {}

  setButtonSide(side, false);
}

export function applyInitialButtonPosition() {
  if (!cs.floatingBtn) return;
  const width = cs.floatingBtn.offsetWidth || 56;
  const height = cs.floatingBtn.offsetHeight || 56;
  placeFloatingButtonAt(
    window.innerWidth - width - 24,
    window.innerHeight - height - 24,
    false,
  );
}

export async function restoreStoredButtonPosition() {
  const record = await readStoredButtonPositionRecord();
  const position = resolveButtonPositionFromRecord(record);
  if (!position) return;
  placeFloatingButtonAt(position.x, position.y, false);
}

export function bindFloatingButtonDrag() {
  if (!cs.floatingBtn) return;

  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let originX = 0;
  let originY = 0;
  let moved = false;

  cs.floatingBtn.addEventListener("pointerdown", (event) => {
    pointerId = event.pointerId;
    cs.floatingBtn.setPointerCapture(pointerId);
    const rect = cs.floatingBtn.getBoundingClientRect();
    startX = event.clientX;
    startY = event.clientY;
    originX = rect.left;
    originY = rect.top;
    moved = false;
  });

  cs.floatingBtn.addEventListener("pointermove", (event) => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    const nextX = originX + (event.clientX - startX);
    const nextY = originY + (event.clientY - startY);
    if (
      Math.abs(event.clientX - startX) > 4 ||
      Math.abs(event.clientY - startY) > 4
    ) {
      moved = true;
    }
    placeFloatingButtonAt(nextX, nextY, false);
  });

  const finishDrag = (event) => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    cs.floatingBtn.releasePointerCapture(pointerId);
    pointerId = null;

    const rect = cs.floatingBtn.getBoundingClientRect();
    placeFloatingButtonAt(rect.left, rect.top, true);
    const centerX = rect.left + rect.width / 2;
    setButtonSide(centerX < window.innerWidth / 2 ? "left" : "right");

    cs.suppressButtonClick = moved;
    if (moved) {
      setTimeout(() => {
        cs.suppressButtonClick = false;
      }, 0);
    }
  };

  cs.floatingBtn.addEventListener("pointerup", finishDrag);
  cs.floatingBtn.addEventListener("pointercancel", finishDrag);
}

function isLikelyFullscreenPlayback() {
  // Bilibili Music uses fullscreen-related body classes for its normal player layout.
  if (isSpecialMediaUrl(location.href)) return false;
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    return true;
  }

  const bodyClass = document.body?.className || "";
  if (/(webfullscreen|fullscreen|player-mode-full)/i.test(bodyClass)) {
    return true;
  }

  const playerContainer = document.querySelector(".bpx-player-container");
  const playerScreen = String(
    playerContainer?.getAttribute("data-screen") || "",
  );
  if (playerScreen === "full" || playerScreen === "web") {
    return true;
  }

  return false;
}

export function updateFloatingUiVisibility() {
  if (!cs.root) return;
  if (isSpecialMediaUrl(location.href)) {
    cs.root.classList.remove("bl-fullscreen-hidden");
    return;
  }
  const shouldHide = isLikelyFullscreenPlayback();
  cs.root.classList.toggle("bl-fullscreen-hidden", shouldHide);
  if (shouldHide) {
    closeCollectorModal();
    closeCreateFolderModal();
  }
}

export function startFullscreenWatch() {
  updateFloatingUiVisibility();
  window.addEventListener("fullscreenchange", updateFloatingUiVisibility);
  window.addEventListener("webkitfullscreenchange", updateFloatingUiVisibility);

  if (cs.fullscreenObserver) {
    cs.fullscreenObserver.disconnect();
    cs.fullscreenObserver = null;
  }
  const observerTarget = document.body || document.documentElement;
  if (observerTarget) {
    cs.fullscreenObserver = new MutationObserver(() => {
      updateFloatingUiVisibility();
    });
    cs.fullscreenObserver.observe(observerTarget, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  if (cs.fullscreenPollTimer !== null) {
    window.clearInterval(cs.fullscreenPollTimer);
    cs.fullscreenPollTimer = null;
  }
  cs.fullscreenPollTimer = window.setInterval(() => {
    updateFloatingUiVisibility();
  }, 1500);
}
