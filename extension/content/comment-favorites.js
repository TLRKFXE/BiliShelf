import {
  normalizeFavoriteComment,
  parseBilibiliCount,
  parseCommentPublishedAt,
} from "../shared/comment-favorite.js";
import { COMMENT_SCAN_INTERVAL_MS } from "./constants.js";
import { createEl, ensureAbsoluteUrl } from "./dom-and-icons.js";
import { pickArticlePayload, pickBasePayload } from "./media-parsers.js";
import { cs, requestLocalApi, showToast, t } from "./runtime-state.js";

let commentScanTimer = 0;
let savedCommentKeys = new Set();
const commentFavoriteButtons = new Set();

const COMMENT_COMPONENT_SELECTOR = [
  "bili-comments",
  "bili-comments-header-renderer",
  "bili-comment-thread-renderer",
  "bili-comment-thread",
  "bili-comment-renderer",
  "bili-comment-reply-renderer",
  "bili-comment-replies-renderer",
  "bili-comment-action-buttons-renderer",
  "bili-comment-user-info",
  "bili-comment-user-info-renderer",
  "bili-comment-pictures-renderer",
  "bili-rich-text",
  "bili-avatar",
].join(",");
const COMMENT_CANDIDATE_SELECTOR = [
  ".root-reply-container",
  ".reply-item",
  ".reply-item[data-rpid]",
  ".reply-item[data-id]",
  ".sub-reply-item",
  ".sub-reply-container",
  ".reply-wrap",
  ".root-reply",
  ".sub-reply",
  "[class*='root-reply-container']",
  "[class*='reply-item']",
  "[class*='reply-wrap']",
  "bili-comment-renderer",
  "bili-comment-reply-renderer",
].join(",");

function getComposedParent(element) {
  if (element?.parentElement) return element.parentElement;
  const rootNode = element?.getRootNode?.();
  return rootNode?.host || null;
}

function collectElementSearchRoots(element) {
  const roots = [element];
  const queue = [element];
  const seen = new Set(roots);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current?.shadowRoot && !seen.has(current.shadowRoot)) {
      seen.add(current.shadowRoot);
      roots.push(current.shadowRoot);
      queue.push(current.shadowRoot);
    }
    for (const child of current?.querySelectorAll?.(
      COMMENT_COMPONENT_SELECTOR,
    ) || []) {
      if (child.shadowRoot && !seen.has(child.shadowRoot)) {
        seen.add(child.shadowRoot);
        roots.push(child.shadowRoot);
        queue.push(child.shadowRoot);
      }
    }
  }
  return roots;
}

function queryCommentElement(element, selectors) {
  const roots = collectElementSearchRoots(element);
  for (const selector of selectors) {
    for (const rootNode of roots) {
      const found = rootNode.querySelector?.(selector);
      if (found) return found;
    }
  }
  return null;
}

function readCommentId(element) {
  let current = element;
  for (let depth = 0; current && depth < 8; depth += 1) {
    const propertyCandidates = [
      current.rpid,
      current.replyId,
      current.data?.rpid,
      current.data?.rpid_str,
      current.reply?.rpid,
      current.reply?.rpid_str,
      current.__data?.rpid,
      current.__data?.rpid_str,
    ];
    for (const candidate of propertyCandidates) {
      const match = String(candidate ?? "").match(/^(\d{3,32})$/);
      if (match) return match[1];
    }
    for (const attribute of [
      "data-rpid",
      "rpid",
      "data-reply-id",
      "data-id",
      "id",
    ]) {
      const value = current.getAttribute?.(attribute) || "";
      const match = String(value).match(/^\D*(\d{3,32})\D*$/);
      if (match) return match[1];
    }
    const directLink = queryCommentElement(current, [
      "a[href*='#reply']",
      "a[href*='comment_secondary_id']",
      "a[href*='comment_root_id']",
    ]);
    const href = directLink?.href || directLink?.getAttribute?.("href") || "";
    const secondaryMatch = href.match(/[?&]comment_secondary_id=(\d{3,32})/);
    if (secondaryMatch) return secondaryMatch[1];
    const hashMatch = href.match(/#reply(\d{3,32})/);
    if (hashMatch) return hashMatch[1];
    const rootMatch = href.match(/[?&]comment_root_id=(\d{3,32})/);
    if (rootMatch) return rootMatch[1];
    current = getComposedParent(current);
  }
  return "";
}

function readRootCommentId(element, fallbackRpid) {
  let current = element;
  for (let depth = 0; current && depth < 10; depth += 1) {
    for (const candidate of [
      current.rootRpid,
      current.rootId,
      current.data?.root,
      current.data?.root_str,
      current.reply?.root,
      current.reply?.root_str,
      current.__data?.root,
      current.__data?.root_str,
    ]) {
      const match = String(candidate ?? "").match(/^(\d{3,32})$/);
      if (match) return match[1];
    }
    if (
      current.matches?.("bili-comment-thread") ||
      (current.matches?.(".reply-item") &&
        !current.matches?.(".sub-reply-item"))
    ) {
      const id = readCommentId(current);
      if (id) return id;
    }
    current = getComposedParent(current);
  }
  return fallbackRpid;
}

function commentElementText(element, selectors) {
  return readCommentElementText(queryCommentElement(element, selectors));
}

function readCommentElementText(element) {
  if (!element) return "";
  const roots = collectElementSearchRoots(element);
  for (const root of roots) {
    const lightText = root.textContent?.trim() || "";
    if (lightText && root === element) return lightText;
    const shadowContent = root.querySelector?.(
      "#contents,#content,.contents,.content,[part='content']",
    );
    const nestedText = shadowContent?.textContent?.trim() || "";
    if (nestedText) return nestedText;
    if (root !== element && lightText) return lightText;
  }
  return "";
}

function readCommentImageUrl(image) {
  const source =
    image?.currentSrc ||
    image?.src ||
    image?.getAttribute?.("data-src") ||
    image?.getAttribute?.("data-original") ||
    String(image?.getAttribute?.("srcset") || "").split(/[\s,]+/)[0] ||
    "";
  return ensureAbsoluteUrl(source, "");
}

function collectCommentImages(...elements) {
  const urls = [];
  for (const element of elements.filter(Boolean)) {
    for (const rootNode of collectElementSearchRoots(element)) {
      for (const image of rootNode.querySelectorAll?.("img") || []) {
        const url = readCommentImageUrl(image);
        if (
          !url ||
          /\/bfs\/(?:emote|face|garb)\//i.test(url) ||
          /(?:avatar|user-face|userface)/i.test(url)
        ) {
          continue;
        }
        urls.push(url);
      }
      for (const styled of rootNode.querySelectorAll?.(
        "[style*='background-image']",
      ) || []) {
        const styleValue = styled.style?.backgroundImage || "";
        const match = styleValue.match(/url\(["']?([^"')]+)["']?\)/i);
        const url = ensureAbsoluteUrl(match?.[1] || "", "");
        if (url && !/\/bfs\/(?:emote|face|garb)\//i.test(url)) {
          urls.push(url);
        }
      }
    }
  }
  return [...new Set(urls)];
}

function buildFavoriteCommentFromElement(element) {
  const contentElement = queryCommentElement(element, [
    ".reply-content",
    ".sub-reply-content",
    "[class*='reply-content']",
    "bili-rich-text",
    "[part='content']",
    "#content",
    ".content",
  ]);
  const content = readCommentElementText(contentElement);
  const pictureElement = queryCommentElement(element, [
    "bili-comment-pictures-renderer",
    ".reply-pictures",
    ".comment-pictures",
    "[class*='reply-picture']",
    "[class*='comment-picture']",
  ]);
  const contentImageUrls = collectCommentImages(contentElement, pictureElement);
  if (!content && contentImageUrls.length === 0) return null;

  const authorLink = queryCommentElement(element, [
    "a.user-name[href*='space.bilibili.com']",
    "a[href*='space.bilibili.com']",
  ]);
  const authorName =
    commentElementText(element, [
      ".user-name",
      ".sub-user-name",
      "[class*='user-name']",
      "[part='user-name']",
    ]) || readCommentElementText(authorLink);
  const authorSpaceUrl = ensureAbsoluteUrl(authorLink?.href || "", "");
  const authorMid =
    authorSpaceUrl.match(/space\.bilibili\.com\/(\d+)/)?.[1] || "";
  const avatarElement = queryCommentElement(element, [
    "img.avatar",
    "img[class*='avatar']",
    "img[class*='face']",
  ]);
  const timeElement = queryCommentElement(element, [
    "time",
    ".reply-time",
    ".sub-reply-time",
    "[class*='reply-time']",
    "[class*='pubdate']",
    "[class*='time']",
  ]);
  const publishedAtText = timeElement?.textContent?.trim() || "";
  const publishedAtRaw =
    timeElement?.getAttribute?.("datetime") ||
    timeElement?.getAttribute?.("data-time") ||
    timeElement?.getAttribute?.("title") ||
    publishedAtText;
  const likeText = commentElementText(element, [
    "[class*='like'] [class*='count']",
    "[class*='like-count']",
    ".like",
  ]);
  const rpid = readCommentId(element);
  const rootRpid = readRootCommentId(element, rpid);
  const pageSource = cs.articleMode
    ? cs.currentArticle || pickArticlePayload()
    : cs.currentVideo || pickBasePayload();

  try {
    return normalizeFavoriteComment({
      rpid,
      rootRpid,
      bvid: cs.articleMode ? "" : pageSource?.bvid || "",
      videoTitle:
        pageSource?.title || document.title.replace(/_bilibili$/i, "").trim(),
      videoUrl:
        (cs.articleMode ? pageSource?.sourceUrl : pageSource?.bvidUrl) ||
        location.href,
      content,
      contentImageUrls,
      authorName,
      authorMid,
      authorAvatarUrl: ensureAbsoluteUrl(
        avatarElement?.currentSrc || avatarElement?.src || "",
        "",
      ),
      authorSpaceUrl,
      replyToName: commentElementText(contentElement, [
        ".at",
        "[class*='reply-to']",
      ]).replace(/^@/, ""),
      likeCount: parseBilibiliCount(likeText),
      publishedAt: parseCommentPublishedAt(publishedAtRaw),
      publishedAtText,
    });
  } catch {
    return null;
  }
}

function renderCommentFavoriteButton(button) {
  const saved = savedCommentKeys.has(button.dataset.commentSourceKey || "");
  button.textContent = saved
    ? `♥ ${t("button.savedComment")}`
    : `♡ ${t("button.favoriteComment")}`;
  button.title = saved
    ? t("button.unfavoriteComment")
    : t("button.favoriteComment");
  button.setAttribute("aria-pressed", saved ? "true" : "false");
  button.style.color = saved ? "#fb7299" : "var(--text2, #61666d)";
  button.style.borderColor = saved
    ? "rgba(251,114,153,.55)"
    : "rgba(128,128,128,.35)";
  button.style.background = saved
    ? "rgba(251,114,153,.1)"
    : "var(--bg1, rgba(255,255,255,.72))";
}

function syncCommentFavoriteButtons(sourceKey) {
  for (const button of [...commentFavoriteButtons]) {
    if (!button.isConnected) {
      commentFavoriteButtons.delete(button);
      continue;
    }
    if (!sourceKey || button.dataset.commentSourceKey === sourceKey) {
      renderCommentFavoriteButton(button);
    }
  }
}

async function toggleCommentFavorite(button, element) {
  const comment = buildFavoriteCommentFromElement(element);
  if (!comment) {
    showToast(t("toast.commentReadFail"), "err");
    return;
  }
  button.dataset.commentSourceKey = comment.sourceKey;
  button.disabled = true;
  try {
    const result = await requestLocalApi("POST", "/comments/toggle", comment);
    if (result?.saved) savedCommentKeys.add(comment.sourceKey);
    else savedCommentKeys.delete(comment.sourceKey);
    syncCommentFavoriteButtons(comment.sourceKey);
  } catch (error) {
    showToast(
      `${t("toast.commentSaveFail")}: ${error instanceof Error ? error.message : t("error.unknown")}`,
      "err",
    );
  } finally {
    button.disabled = false;
  }
}

function resolveCommentFavoritePlacement(element) {
  const actionRenderer = element.matches?.(
    "bili-comment-action-buttons-renderer",
  )
    ? element
    : queryCommentElement(element, ["bili-comment-action-buttons-renderer"]);
  const actionRoot = actionRenderer?.shadowRoot;
  if (actionRoot) {
    const replyAction = actionRoot.querySelector("#reply");
    const moreAction = actionRoot.querySelector("#more");
    const mountTarget =
      moreAction?.parentNode || replyAction?.parentNode || actionRoot;
    const insertBefore =
      moreAction?.parentNode === mountTarget
        ? moreAction
        : replyAction?.parentNode === mountTarget
          ? replyAction.nextSibling
          : null;
    return { mountTarget, insertBefore, embedded: true };
  }

  const actionContainer = queryCommentElement(element, [
    ".reply-info",
    ".sub-reply-info",
    ".reply-operation",
    ".reply-actions",
    "[class*='reply-info']",
    "[class*='reply-operation']",
    "[class*='reply-action']",
    "[class*='operation']",
    "[class*='actions']",
    "[part='footer']",
    ".footer",
    "[class*='footer']",
    "[class*='action']",
  ]);
  const fallbackContainer =
    actionContainer ||
    queryCommentElement(element, [
      ".reply-content-container",
      ".content-warp",
      ".root-reply",
      ".sub-reply-content",
      "[class*='reply-content-container']",
      "[part='content']",
    ]) ||
    element.shadowRoot ||
    element;
  const mountTarget = fallbackContainer.matches?.("button,a")
    ? fallbackContainer.parentNode
    : fallbackContainer;
  return {
    mountTarget,
    insertBefore: null,
    embedded: Boolean(actionContainer),
  };
}

function placeCommentFavoriteButton(button, placement) {
  const { mountTarget, insertBefore } = placement;
  if (!mountTarget) return false;
  if (
    button.parentNode !== mountTarget ||
    (insertBefore && button.nextSibling !== insertBefore)
  ) {
    mountTarget.insertBefore(button, insertBefore || null);
  }
  button.style.marginTop = placement.embedded ? "0" : "8px";
  return true;
}

function mountCommentFavoriteButton(element) {
  if (!element) return;

  const placement = resolveCommentFavoritePlacement(element);
  const mountedButton = element.__bilishelfCommentFavoriteButton;
  if (mountedButton?.isConnected) {
    placeCommentFavoriteButton(mountedButton, placement);
    return;
  }
  if (mountedButton) {
    commentFavoriteButtons.delete(mountedButton);
    element.__bilishelfCommentFavoriteButton = null;
  }
  const existingButton = queryCommentElement(element, [
    "[data-bilishelf-comment-favorite='true']",
  ]);
  if (existingButton) {
    element.__bilishelfCommentFavoriteButton = existingButton;
    commentFavoriteButtons.add(existingButton);
    placeCommentFavoriteButton(existingButton, placement);
    renderCommentFavoriteButton(existingButton);
    return;
  }
  const comment = buildFavoriteCommentFromElement(element);
  if (!placement.mountTarget) return;

  const button = createEl("button", {
    className: "bl-comment-favorite",
    attrs: {
      type: "button",
      "data-bilishelf-comment-favorite": "true",
      "data-comment-source-key": comment?.sourceKey || "",
    },
  });
  button.style.cssText = [
    "display:inline-flex",
    "align-items:center",
    "justify-content:center",
    "min-height:24px",
    "margin-left:8px",
    "margin-top:0",
    "padding:2px 8px",
    "border:1px solid rgba(128,128,128,.3)",
    "border-radius:6px",
    "font:500 12px/1.4 system-ui,sans-serif",
    "letter-spacing:0",
    "white-space:nowrap",
    "box-shadow:0 1px 3px rgba(0,0,0,.08)",
    "cursor:pointer",
    "transition:color .16s ease,border-color .16s ease,background .16s ease",
  ].join(";");
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    void toggleCommentFavorite(button, element);
  });
  element.__bilishelfCommentFavoriteButton = button;
  commentFavoriteButtons.add(button);
  placeCommentFavoriteButton(button, placement);
  renderCommentFavoriteButton(button);
}

function collectOpenCommentRoots() {
  const roots = [document];
  const queue = [document];
  const seen = new Set(roots);
  while (queue.length > 0) {
    const rootNode = queue.shift();
    for (const element of rootNode.querySelectorAll?.(
      COMMENT_COMPONENT_SELECTOR,
    ) || []) {
      if (!element.shadowRoot || seen.has(element.shadowRoot)) continue;
      seen.add(element.shadowRoot);
      roots.push(element.shadowRoot);
      queue.push(element.shadowRoot);
    }
  }
  return roots;
}

function scanCommentFavoriteButtons() {
  for (const rootNode of collectOpenCommentRoots()) {
    if (
      rootNode.host?.matches?.(
        "bili-comment-renderer,bili-comment-reply-renderer",
      )
    ) {
      mountCommentFavoriteButton(rootNode.host);
    }
    for (const element of rootNode.querySelectorAll?.(
      COMMENT_CANDIDATE_SELECTOR,
    ) || []) {
      mountCommentFavoriteButton(element);
    }
  }
  syncCommentFavoriteButtons();
}

export async function startCommentFavoriteWatch() {
  try {
    const result = await requestLocalApi("GET", "/comments/keys");
    savedCommentKeys = new Set(
      (Array.isArray(result?.items) ? result.items : [])
        .map((item) => String(item || ""))
        .filter(Boolean),
    );
  } catch {
    savedCommentKeys = new Set();
  }
  scanCommentFavoriteButtons();
  if (commentScanTimer) window.clearInterval(commentScanTimer);
  commentScanTimer = window.setInterval(
    scanCommentFavoriteButtons,
    COMMENT_SCAN_INTERVAL_MS,
  );
}
