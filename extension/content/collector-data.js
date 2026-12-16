import {
  COLLECTOR_LAST_FOLDER_IDS_STORAGE_KEY,
  createRememberedCollectorFolderIdsRecord,
  resolveRememberedCollectorFolderIds,
} from "../utils/collector-folder-memory.js";
import { buildQuickFavoriteToastMessage } from "../utils/quick-favorite.js";
import {
  clearSaveFeedback,
  closeCreateFolderModal,
  folderNamesFromSaveResult,
  renderCustomTagSuggestions,
  renderFolders,
  renderVideo,
  showSaveFeedback,
  syncCreateFolderCounter,
} from "./collector-views.js";
import { DEFAULT_COVER } from "./constants.js";
import { ensureAbsoluteUrl, parseTags } from "./dom-and-icons.js";
import {
  buildArticlePayloadFromDynamicDetail,
  fetchAudioDetail,
  fetchBangumiDetail,
  fetchDynamicArticleDetail,
  fetchVideoDetail,
  fetchVideoTags,
  firstNonEmptyText,
  mergeSystemTags,
  normalizeLocalContentKey,
  pickArticlePayload,
  pickBasePayload,
  pickSafeDescription,
  pickSpecialMetadata,
} from "./media-parsers.js";
import {
  cs,
  currentCollectorFolderIds,
  readLocalStorage,
  requestLocalApi,
  setFloatingFavoriteState,
  setStatus,
  syncFloatingButtonLabel,
  t,
  writeLocalStorage,
} from "./runtime-state.js";

export async function fetchFolders() {
  const data = await requestLocalApi(
    "GET",
    cs.articleMode ? "/article-folders" : "/folders",
  );
  return data?.items || [];
}

export async function fetchAllCustomTags() {
  const pageSize = 200;
  let page = 1;
  const tags = [];

  while (page <= 20) {
    const data = await requestLocalApi(
      "GET",
      `/tags?type=custom&page=${page}&pageSize=${pageSize}`,
    );
    const items = Array.isArray(data?.items) ? data.items : [];
    for (const item of items) {
      const name = String(item?.name || "").trim();
      if (name) tags.push(name);
    }
    const pagination = data?.pagination || {};
    const total = Number(pagination.total || items.length);
    const currentPage = Number(pagination.page || page);
    const currentPageSize = Number(pagination.pageSize || pageSize);
    if (items.length === 0 || currentPage * currentPageSize >= total) {
      break;
    }
    page += 1;
  }

  return [...new Set(tags)];
}

export function currentVideoLocalFolderIds() {
  return cs.currentVideoLocalFolders
    .map((folder) => Number(folder?.id))
    .filter((id) => Number.isInteger(id) && id > 0);
}

export function syncCurrentFavoriteUi() {
  const saved = cs.currentVideoLocalFolders.length > 0;
  setFloatingFavoriteState(saved);
}

export async function loadArticleFavorite() {
  cs.currentArticle = pickArticlePayload();
  cs.currentArticleFavorite = null;
  cs.currentArticleLocalFolders = [];
  if (!cs.currentArticle) {
    setFloatingFavoriteState(false);
    return;
  }
  const [detailItem, localState] = await Promise.all([
    fetchDynamicArticleDetail(cs.currentArticle.opusId).catch(() => null),
    requestLocalApi(
      "GET",
      `/articles/by-key?sourceKey=${encodeURIComponent(cs.currentArticle.sourceKey)}`,
    ).catch(() => null),
  ]);
  if (detailItem) {
    cs.currentArticle = buildArticlePayloadFromDynamicDetail(
      detailItem,
      cs.currentArticle,
    );
  }
  if (localState) {
    cs.currentArticleFavorite = localState;
    cs.currentArticleLocalFolders = Array.isArray(localState?.folderIds)
      ? localState.folderIds.map((id) => ({ id: Number(id) }))
      : [];
    cs.articleSaved = Boolean(localState?.sourceKey);
  } else {
    cs.articleSaved = false;
  }
  renderVideo(cs.currentArticle);
  setFloatingFavoriteState(cs.articleSaved);
}

export async function refreshFloatingFavoriteStateFromPage(force = false) {
  const base = pickBasePayload();
  const contentKey = normalizeLocalContentKey(
    base?.contentKey || base?.bvid || "",
  );
  if (!contentKey) {
    cs.lastFloatingFavoriteBvid = "";
    setFloatingFavoriteState(false);
    return;
  }
  if (!force && contentKey === cs.lastFloatingFavoriteBvid) return;
  cs.lastFloatingFavoriteBvid = contentKey;
  const requestId = ++cs.floatingFavoriteRequestId;
  cs.floatingBtn?.setAttribute("data-favorite-state", "loading");
  syncFloatingButtonLabel();
  try {
    const folders = await fetchCurrentVideoLocalFoldersByBvid(contentKey);
    if (requestId !== cs.floatingFavoriteRequestId) return;
    if (normalizeLocalContentKey(cs.currentVideo?.bvid || "") === contentKey) {
      cs.currentVideoLocalFolders = folders;
    }
    setFloatingFavoriteState(folders.length > 0);
  } catch {
    if (requestId === cs.floatingFavoriteRequestId) {
      cs.floatingBtn?.setAttribute("data-favorite-state", "idle");
      syncFloatingButtonLabel();
    }
  }
}

export async function fetchCurrentVideoLocalFoldersByBvid(bvid) {
  const normalizedContentKey = normalizeLocalContentKey(bvid || "");
  if (!normalizedContentKey) return [];
  const result = await requestLocalApi(
    "GET",
    `/videos/by-bvid?bvid=${encodeURIComponent(normalizedContentKey)}`,
  );
  return Array.isArray(result?.folders) ? result.folders : [];
}

export async function refreshCurrentVideoLocalFolders() {
  const contentKey = normalizeLocalContentKey(
    cs.currentVideo?.contentKey || cs.currentVideo?.bvid || "",
  );
  if (!contentKey) {
    cs.currentVideoLocalFolders = [];
    syncCurrentFavoriteUi();
    return;
  }
  try {
    cs.currentVideoLocalFolders =
      await fetchCurrentVideoLocalFoldersByBvid(contentKey);
  } catch {
    cs.currentVideoLocalFolders = [];
  }
  cs.lastFloatingFavoriteBvid = contentKey;
  syncCurrentFavoriteUi();
}

export async function createFolder(payload) {
  return requestLocalApi(
    "POST",
    cs.articleMode ? "/article-folders" : "/folders",
    payload,
  );
}

export async function loadVideo() {
  setStatus(t("status.readingCurrentPage"), "info");
  const base = pickBasePayload();
  if (!base.contentKey && !base.aid) {
    cs.currentVideo = null;
    cs.currentVideoLocalFolders = [];
    renderVideo(null);
    setStatus(t("toast.detectBvidFail"), "err");
    return;
  }

  let detail = null;
  let apiSystemTags = [];
  if (base.mediaKind === "bangumi") {
    try {
      detail = await fetchBangumiDetail(base.mediaId);
    } catch {
      detail = null;
    }
  } else if (base.mediaKind === "audio") {
    try {
      detail = await fetchAudioDetail(base.mediaId);
    } catch {
      detail = null;
    }
  } else {
    try {
      detail = await fetchVideoDetail(base.bvid, base.aid);
    } catch {
      detail = null;
    }
    try {
      apiSystemTags = await fetchVideoTags(base.bvid);
    } catch {
      apiSystemTags = [];
    }
  }

  const specialMetadata =
    base.mediaKind === "video"
      ? {}
      : pickSpecialMetadata(detail, base.mediaKind);
  const rawPublishAt =
    base.mediaKind === "video" ? detail?.pubdate : specialMetadata.publishAt;
  const publishAt = Number.isFinite(Number(rawPublishAt))
    ? Math.trunc(
        Number(rawPublishAt) > 1e12
          ? Number(rawPublishAt)
          : Number(rawPublishAt) * 1000,
      )
    : null;

  cs.currentVideo = {
    bvid: (base.contentKey || base.bvid || detail?.bvid || "").trim(),
    aid:
      base.mediaKind === "video" &&
      typeof detail?.aid === "number" &&
      Number.isFinite(detail.aid)
        ? Math.trunc(detail.aid)
        : base.mediaKind === "video" && Number(base.aid) > 0
          ? Number(base.aid)
          : null,
    mediaKind: base.mediaKind,
    mediaId: base.mediaId,
    contentKey: base.contentKey || base.bvid || "",
    bvidUrl: ensureAbsoluteUrl(base.bvidUrl, location.href),
    title: (
      specialMetadata.title ||
      detail?.title ||
      base.title ||
      ""
    ).trim(),
    coverUrl: ensureAbsoluteUrl(
      specialMetadata.coverUrl || detail?.pic || base.coverUrl,
      DEFAULT_COVER,
    ),
    uploader:
      (
        specialMetadata.uploader ||
        detail?.owner?.name ||
        base.uploader ||
        ""
      ).trim() || t("status.unknownUploader"),
    uploaderSpaceUrl:
      base.mediaKind === "video" &&
      typeof detail?.owner?.mid === "number" &&
      Number.isFinite(detail.owner.mid)
        ? `https://space.bilibili.com/${Math.trunc(detail.owner.mid)}`
        : specialMetadata.uploaderSpaceUrl || base.uploaderSpaceUrl || "",
    description: pickSafeDescription(detail),
    partition: firstNonEmptyText(
      detail?.tname,
      detail?.type_name,
      base.mediaKind === "bangumi"
        ? "Bangumi"
        : base.mediaKind === "audio"
          ? "Audio"
          : "",
    ),
    publishAt,
    systemTags: mergeSystemTags(apiSystemTags, detail),
  };

  if (!cs.currentVideo.title) {
    cs.currentVideo = null;
    cs.currentVideoLocalFolders = [];
    renderVideo(null);
    setStatus(t("toast.videoLoadFail"), "err");
    return;
  }

  renderVideo(cs.currentVideo);
  await refreshCurrentVideoLocalFolders();
}

export async function loadFolders() {
  try {
    cs.allFolders = await fetchFolders();
    const idSet = new Set(cs.allFolders.map((folder) => folder.id));
    cs.selectedFolderIds = new Set(
      [...cs.selectedFolderIds].filter((id) => idSet.has(id)),
    );
    renderFolders(cs.folderSearchInput?.value || "");
  } catch (error) {
    setStatus(
      error instanceof Error ? error.message : t("toast.folderLoadFail"),
      "err",
    );
  }
}

export async function loadCustomTags() {
  try {
    cs.allCustomTags = await fetchAllCustomTags();
    renderCustomTagSuggestions();
  } catch {
    cs.allCustomTags = [];
    renderCustomTagSuggestions();
  }
}

export async function refreshCollectorData() {
  if (cs.articleMode) {
    await Promise.all([loadFolders(), loadArticleFavorite()]);
    return;
  }
  await Promise.all([loadVideo(), loadFolders(), loadCustomTags()]);
}

export async function handleCreateFolder() {
  const name = (cs.folderModalNameInput?.value || "").trim();
  const description = (cs.folderModalDescInput?.value || "").trim();
  const groupName = (cs.folderModalGroupInput?.value || "").trim();
  if (!name) {
    setStatus(t("toast.folderNameRequired"), "err");
    return;
  }

  if (!cs.folderModalSaveBtn) return;
  cs.folderModalSaveBtn.disabled = true;

  try {
    const created = await createFolder({
      name,
      description: description || undefined,
      groupName: groupName || null,
    });

    cs.folderModalNameInput.value = "";
    cs.folderModalDescInput.value = "";
    cs.folderModalGroupInput.value = "";
    syncCreateFolderCounter();
    closeCreateFolderModal();

    await loadFolders();
    const createdId = Number(created?.id);
    if (Number.isInteger(createdId) && createdId > 0) {
      cs.selectedFolderIds.add(createdId);
    }
    renderFolders(cs.folderSearchInput?.value || "");
    setStatus(t("toast.folderCreatedSelected"), "ok");
  } catch (error) {
    const message = error instanceof Error ? error.message : t("error.unknown");
    const isConflict =
      message.includes("Folder name already exists") ||
      message.includes("Article folder name already exists") ||
      message.includes('statusCode":409');

    if (isConflict) {
      await loadFolders();
      const existing = cs.allFolders.find(
        (folder) => folder.name.trim().toLowerCase() === name.toLowerCase(),
      );
      if (existing) {
        cs.selectedFolderIds.add(existing.id);
      }
      closeCreateFolderModal();
      renderFolders(cs.folderSearchInput?.value || "");
      setStatus(t("toast.folderExistsSelected"), "ok");
    } else {
      setStatus(`${t("toast.folderCreateFail")}: ${message}`, "err");
    }
  } finally {
    cs.folderModalSaveBtn.disabled = false;
  }
}

export async function saveVideoWithFolderIds(folderIds, options = {}) {
  if (
    !cs.currentVideo?.bvid ||
    !cs.currentVideo?.title ||
    !cs.currentVideo?.bvidUrl
  ) {
    setStatus(t("toast.videoIncomplete"), "err");
    return;
  }
  const triggerButton = options.button || null;
  const wasSaved = cs.currentVideoLocalFolders.length > 0;
  if (triggerButton) {
    triggerButton.disabled = true;
    triggerButton.textContent = t("button.saving");
  }
  try {
    const payload = {
      ...cs.currentVideo,
      folderIds: [...folderIds],
      customTags: parseTags(cs.customTagsInput?.value || ""),
      systemTags: cs.currentVideo.systemTags || [],
      isInvalid: false,
    };
    const result = await requestLocalApi("POST", "/videos", payload);
    const addedFolderNames = folderNamesFromSaveResult(
      result,
      "addedFolderIds",
    );
    const existingFolderNames = folderNamesFromSaveResult(
      result,
      "existingFolderIds",
    );
    const removedFolderNames = folderNamesFromSaveResult(
      result,
      "removedFolderIds",
    );
    const toastMessage =
      addedFolderNames.length > 0 ||
      existingFolderNames.length > 0 ||
      removedFolderNames.length > 0
        ? buildQuickFavoriteToastMessage(
            {
              addedFolderNames,
              existingFolderNames,
              removedFolderNames,
            },
            t,
          )
        : t("toast.saved");

    cs.currentVideoLocalFolders = Array.isArray(result?.finalFolders)
      ? result.finalFolders
      : [];
    cs.selectedFolderIds = new Set(currentVideoLocalFolderIds());
    showSaveFeedback(result, toastMessage, wasSaved);
    try {
      await writeLocalStorage(
        createRememberedCollectorFolderIdsRecord([...folderIds]),
      );
    } catch {}
    syncCurrentFavoriteUi();
    renderFolders(cs.folderSearchInput?.value || "");
    await loadFolders();
    return result;
  } catch (error) {
    setStatus(
      `${t("toast.saveFail")}: ${error instanceof Error ? error.message : t("error.unknown")}`,
      "err",
    );
  } finally {
    if (triggerButton) {
      triggerButton.disabled = false;
      triggerButton.textContent = t("button.save");
    }
  }
}

export async function saveVideo() {
  if (!cs.saveBtn) return;
  return saveVideoWithFolderIds(cs.selectedFolderIds, { button: cs.saveBtn });
}

export async function saveArticleWithFolderIds(folderIds, options = {}) {
  if (!cs.currentArticle?.sourceKey || !cs.currentArticle?.title) {
    setStatus(t("toast.articleIncomplete"), "err");
    return;
  }
  const normalizedFolderIds = [...folderIds]
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
  if (normalizedFolderIds.length === 0 && !cs.articleSaved) {
    setStatus(t("toast.articleFolderRequired"), "err");
    return;
  }
  const triggerButton = options.button || null;
  const wasSaved = cs.articleSaved;
  if (triggerButton) {
    triggerButton.disabled = true;
    triggerButton.textContent = t("button.saving");
  }
  try {
    const result = await requestLocalApi("POST", "/articles", {
      ...cs.currentArticle,
      folderIds: normalizedFolderIds,
    });
    cs.articleSaved = Boolean(result?.saved);
    cs.currentArticleFavorite = result?.article || null;
    cs.currentArticleLocalFolders = Array.isArray(result?.finalFolders)
      ? result.finalFolders
      : [];
    const addedFolderNames = folderNamesFromSaveResult(
      result,
      "addedFolderIds",
    );
    const existingFolderNames = folderNamesFromSaveResult(
      result,
      "existingFolderIds",
    );
    const removedFolderNames = folderNamesFromSaveResult(
      result,
      "removedFolderIds",
    );
    const toastMessage =
      addedFolderNames.length > 0 ||
      existingFolderNames.length > 0 ||
      removedFolderNames.length > 0
        ? buildQuickFavoriteToastMessage(
            { addedFolderNames, existingFolderNames, removedFolderNames },
            t,
          )
        : cs.articleSaved
          ? t("status.articleSaved")
          : t("status.articleRemoved");
    cs.selectedFolderIds = new Set(currentCollectorFolderIds());
    showSaveFeedback(result, toastMessage, wasSaved);
    setFloatingFavoriteState(cs.articleSaved);
    await loadFolders();
    renderFolders(cs.folderSearchInput?.value || "");
    return result;
  } catch (error) {
    setStatus(
      `${t("toast.saveFail")}: ${error instanceof Error ? error.message : t("error.unknown")}`,
      "err",
    );
  } finally {
    if (triggerButton) {
      triggerButton.disabled = false;
      triggerButton.textContent = t("button.save");
    }
  }
}

export async function saveCollectorItem() {
  if (cs.articleMode) {
    return saveArticleWithFolderIds(cs.selectedFolderIds, {
      button: cs.saveBtn,
    });
  }
  return saveVideo();
}

export async function readRememberedCollectorFolderIds() {
  try {
    const result = await readLocalStorage([
      COLLECTOR_LAST_FOLDER_IDS_STORAGE_KEY,
    ]);
    return resolveRememberedCollectorFolderIds(
      result?.[COLLECTOR_LAST_FOLDER_IDS_STORAGE_KEY] ?? [],
      cs.allFolders,
    );
  } catch {
    return [];
  }
}

export async function openCollectorModal() {
  if (!cs.panel || !cs.panelBackdrop) return;
  if (cs.collectorCloseTimer) {
    window.clearTimeout(cs.collectorCloseTimer);
    cs.collectorCloseTimer = 0;
  }
  cs.panel.classList.remove("is-closing");
  cs.panelBackdrop.classList.remove("is-closing");
  cs.panelBackdrop.classList.remove("bl-hidden");
  cs.panel.classList.remove("bl-hidden");
  cs.panel.setAttribute("aria-hidden", "false");
  cs.floatingBtn?.setAttribute("aria-expanded", "true");
  clearSaveFeedback();
  if (cs.folderSearchInput) {
    cs.folderSearchInput.value = "";
  }
  if (cs.customTagsInput) {
    cs.customTagsInput.value = "";
  }
  cs.customTagsSection?.classList.toggle("bl-hidden", cs.articleMode);
  await refreshCollectorData();
  const { articleMode } = cs;
  const rememberedFolderIds = articleMode
    ? []
    : await readRememberedCollectorFolderIds();
  cs.selectedFolderIds = new Set([
    ...currentCollectorFolderIds(),
    ...rememberedFolderIds,
  ]);
  renderFolders("");
  renderCustomTagSuggestions();
  cs.folderSearchInput?.focus();
}
