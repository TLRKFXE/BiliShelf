import {
  appendSuggestedCustomTag,
  findMatchingCustomTagSuggestions,
} from "../utils/custom-tag-suggestions.js";
import { DEFAULT_COVER, LOCALE_ZH } from "./constants.js";
import { createEl, ensureAbsoluteUrl } from "./dom-and-icons.js";
import { cs, currentCollectorFolderIds, t } from "./runtime-state.js";

export function folderNamesFromIds(folderIds = []) {
  const idSet = new Set(folderIds.map((id) => Number(id)));
  return cs.allFolders
    .filter((folder) => idSet.has(folder.id))
    .map((folder) => folder.name)
    .filter(Boolean);
}

export function renderVideo(video) {
  if (!cs.videoTitleEl || !cs.videoMetaEl || !cs.videoCoverEl) return;

  if (!video) {
    cs.videoTitleEl.textContent = t("status.noVideoTitle");
    cs.videoMetaEl.textContent = t("status.noVideoDesc");
    cs.videoCoverEl.src = DEFAULT_COVER;
    return;
  }

  if (cs.articleMode) {
    cs.videoTitleEl.textContent = video.title || t("status.untitled");
    const idLabel = [
      `opus:${video.opusId || "-"}`,
      video.cvId || "",
      video.embeddedVideo?.bvid || "",
    ]
      .filter(Boolean)
      .join(" · ");
    cs.videoMetaEl.textContent = `${video.authorName || t("status.unknownUploader")} - ${idLabel}`;
  } else {
    cs.videoTitleEl.textContent = video.title || t("status.untitled");
    cs.videoMetaEl.textContent = `${video.uploader || t("status.unknownUploader")} - ${video.bvid || "-"}`;
  }
  cs.videoCoverEl.src = ensureAbsoluteUrl(video.coverUrl, DEFAULT_COVER);
}

export function renderSelectedCount() {
  if (!cs.selectedCountEl) return;
  cs.selectedCountEl.textContent = t("status.selectedCount", {
    count: cs.selectedFolderIds.size,
  });
}

export function renderCurrentFavoriteFolders() {
  if (!cs.currentFavoriteFoldersEl) return;
  const ids = new Set(currentCollectorFolderIds());
  const names = cs.allFolders
    .filter((folder) => ids.has(Number(folder.id)))
    .map((folder) => String(folder.name || "").trim())
    .filter(Boolean);
  cs.currentFavoriteFoldersEl.textContent =
    names.length > 0
      ? `${cs.activeLocale === LOCALE_ZH ? "已收藏到：" : "Saved in: "} ${names.join("、")}`
      : cs.activeLocale === LOCALE_ZH
        ? "当前内容尚未收藏到 BiliShelf"
        : "This content is not saved in BiliShelf";
  cs.currentFavoriteFoldersEl.dataset.saved =
    names.length > 0 ? "true" : "false";
}

export function renderCustomTagSuggestions() {
  if (!cs.customTagSuggestionsEl) return;
  cs.customTagSuggestionsEl.replaceChildren();

  const suggestions = findMatchingCustomTagSuggestions(
    cs.allCustomTags,
    cs.customTagsInput?.value || "",
    8,
  );

  cs.customTagSuggestionsEl.classList.toggle(
    "bl-hidden",
    suggestions.length === 0,
  );
  if (suggestions.length === 0) {
    return;
  }

  for (const suggestion of suggestions) {
    const chip = createEl("button", {
      className: "bl-tag-suggestion",
      attrs: {
        type: "button",
        "data-tag-suggestion": suggestion,
      },
      text: suggestion,
    });
    chip.addEventListener("click", () => {
      if (!cs.customTagsInput) return;
      cs.customTagsInput.value = appendSuggestedCustomTag(
        cs.customTagsInput.value || "",
        suggestion,
      );
      renderCustomTagSuggestions();
      cs.customTagsInput.focus();
    });
    cs.customTagSuggestionsEl.appendChild(chip);
  }
}

export function renderFolders(keyword = "") {
  if (!cs.folderListEl) return;
  const lower = keyword.trim().toLowerCase();
  const visible = cs.allFolders.filter((folder) =>
    folder.name.toLowerCase().includes(lower),
  );
  const grouped = new Map();
  for (const folder of visible) {
    const key = String(folder.groupName || "").trim();
    const bucket = grouped.get(key) || [];
    bucket.push(folder);
    grouped.set(key, bucket);
  }
  const currentFolderIds = new Set(currentCollectorFolderIds());
  const groupedVisible = [...grouped.entries()].sort(
    ([left, leftFolders], [right, rightFolders]) => {
      if (!left && right) return 1;
      if (left && !right) return -1;
      const leftHasCurrent = leftFolders.some((folder) =>
        currentFolderIds.has(Number(folder.id)),
      );
      const rightHasCurrent = rightFolders.some((folder) =>
        currentFolderIds.has(Number(folder.id)),
      );
      if (leftHasCurrent !== rightHasCurrent) return leftHasCurrent ? -1 : 1;
      return left.localeCompare(right, cs.activeLocale);
    },
  );

  cs.folderListEl.replaceChildren();
  if (visible.length === 0) {
    cs.folderListEl.appendChild(
      createEl("div", { className: "bl-empty", text: t("status.noFolders") }),
    );
    renderSelectedCount();
    renderCurrentFavoriteFolders();
    return;
  }

  for (const [groupKey, folders] of groupedVisible) {
    const collapsed = cs.collapsedFolderGroups.has(groupKey);
    const groupHeader = createEl("div", { className: "bl-folder-group" });
    const groupLabel = createEl("span", {
      text:
        groupKey || (cs.activeLocale === LOCALE_ZH ? "未分组" : "Ungrouped"),
    });
    const groupToggle = createEl("button", {
      className: "bl-folder-group-toggle",
      attrs: {
        type: "button",
        "aria-expanded": collapsed ? "false" : "true",
        "aria-label": collapsed
          ? t("status.expandFolderGroup")
          : t("status.collapseFolderGroup"),
      },
      text: collapsed ? "▸" : "▾",
    });
    groupToggle.addEventListener("click", () => {
      if (collapsed) cs.collapsedFolderGroups.delete(groupKey);
      else cs.collapsedFolderGroups.add(groupKey);
      renderFolders(keyword);
    });
    groupHeader.append(groupLabel, groupToggle);
    cs.folderListEl.appendChild(groupHeader);
    if (collapsed) continue;

    folders.sort((left, right) => {
      const leftCurrent = currentFolderIds.has(Number(left.id));
      const rightCurrent = currentFolderIds.has(Number(right.id));
      if (leftCurrent !== rightCurrent) return leftCurrent ? -1 : 1;
      return String(left.name || "").localeCompare(
        String(right.name || ""),
        cs.activeLocale,
      );
    });
    for (const folder of folders) {
      const node = createEl("label", {
        className: currentFolderIds.has(Number(folder.id))
          ? "bl-folder-item is-active"
          : "bl-folder-item",
      });
      const checkbox = createEl("input", {
        attrs: {
          type: "checkbox",
          "data-folder-id": String(folder.id),
        },
      });
      checkbox.checked = cs.selectedFolderIds.has(folder.id);
      const content = createEl("div", { className: "bl-folder-content" }, [
        createEl("p", { className: "bl-folder-name", text: folder.name }),
        createEl("p", {
          className: "bl-folder-meta",
          text: t(
            cs.articleMode ? "status.articlesCount" : "status.videosCount",
            {
              count: folder.itemCount ?? 0,
            },
          ),
        }),
      ]);
      node.appendChild(checkbox);
      node.appendChild(content);

      checkbox?.addEventListener("change", (event) => {
        const target = event.target;
        const id = Number(target?.dataset?.folderId);
        if (!Number.isInteger(id)) return;
        if (target.checked) cs.selectedFolderIds.add(id);
        else cs.selectedFolderIds.delete(id);
        renderSelectedCount();
      });

      cs.folderListEl.appendChild(node);
    }
  }

  renderSelectedCount();
  renderCurrentFavoriteFolders();
}

export function syncCreateFolderCounter() {
  if (cs.folderNameCountEl) {
    const length = (cs.folderModalNameInput?.value || "").trim().length;
    cs.folderNameCountEl.textContent = `${length}/20`;
  }

  if (cs.folderDescCountEl) {
    const length = (cs.folderModalDescInput?.value || "").length;
    cs.folderDescCountEl.textContent = `${length}/200`;
  }
}

export function openCreateFolderModal() {
  if (!cs.modal) return;
  cs.modal.classList.remove("bl-hidden");
  cs.folderModalNameInput?.focus();
  syncCreateFolderCounter();
}

export function closeCreateFolderModal() {
  if (!cs.modal) return;
  cs.modal.classList.add("bl-hidden");
}

export function closeCollectorModal() {
  if (!cs.panel || !cs.panelBackdrop) return;
  if (
    cs.panel.classList.contains("bl-hidden") ||
    cs.panel.classList.contains("is-closing")
  ) {
    return;
  }
  cs.panel.classList.add("is-closing");
  cs.panelBackdrop.classList.add("is-closing");
  cs.panel.setAttribute("aria-hidden", "true");
  cs.floatingBtn?.setAttribute("aria-expanded", "false");
  cs.collectorCloseTimer = window.setTimeout(() => {
    cs.panel?.classList.add("bl-hidden");
    cs.panelBackdrop?.classList.add("bl-hidden");
    cs.panel?.classList.remove("is-closing");
    cs.panelBackdrop?.classList.remove("is-closing");
    cs.collectorCloseTimer = 0;
  }, 190);
  closeCreateFolderModal();
}

export function folderNamesFromSaveResult(result, key) {
  const folderIds = Array.isArray(result?.[key]) ? result[key] : [];
  const fromLoadedFolders = folderNamesFromIds(folderIds);
  if (fromLoadedFolders.length > 0) return fromLoadedFolders;
  const idSet = new Set(folderIds.map((id) => Number(id)));
  const finalFolders = Array.isArray(result?.finalFolders)
    ? result.finalFolders
    : [];
  return finalFolders
    .filter((folder) => idSet.has(Number(folder?.id)))
    .map((folder) => String(folder?.name || "").trim())
    .filter(Boolean);
}

export function clearSaveFeedback() {
  if (cs.saveFeedbackTimer) {
    window.clearTimeout(cs.saveFeedbackTimer);
    cs.saveFeedbackTimer = 0;
  }
  cs.saveFeedbackEl?.classList.add("bl-hidden");
}

export function showSaveFeedback(result, message, wasSaved) {
  if (!cs.saveFeedbackEl || !cs.saveFeedbackTitleEl || !cs.saveFeedbackMessageEl)
    return;
  const addedCount = Array.isArray(result?.addedFolderIds)
    ? result.addedFolderIds.length
    : 0;
  const existingCount = Array.isArray(result?.existingFolderIds)
    ? result.existingFolderIds.length
    : 0;
  const removedCount = Array.isArray(result?.removedFolderIds)
    ? result.removedFolderIds.length
    : 0;
  const saved = cs.articleMode
    ? cs.articleSaved
    : cs.currentVideoLocalFolders.length > 0;
  const title = cs.articleMode
    ? !saved
      ? t("status.articleRemovedTitle")
      : addedCount > 0 && !wasSaved
        ? t("status.articleSavedTitle")
        : addedCount > 0 || removedCount > 0
          ? t("status.articleUpdatedTitle")
          : existingCount > 0
            ? t("status.articleAlreadySavedTitle")
            : t("status.articleUpdatedTitle")
    : !saved
      ? t("status.favoriteRemovedTitle")
      : addedCount > 0 && !wasSaved
        ? t("status.favoriteSavedTitle")
        : addedCount > 0 || removedCount > 0
          ? t("status.favoriteUpdatedTitle")
          : existingCount > 0
            ? t("status.favoriteAlreadySavedTitle")
            : t("status.favoriteUpdatedTitle");
  cs.saveFeedbackTitleEl.textContent = title;
  cs.saveFeedbackMessageEl.textContent = message;
  cs.saveFeedbackEl.dataset.state = saved ? "saved" : "removed";
  cs.saveFeedbackEl.classList.remove("bl-hidden", "is-entering");
  void cs.saveFeedbackEl.offsetWidth;
  cs.saveFeedbackEl.classList.add("is-entering");
  if (cs.saveFeedbackTimer) window.clearTimeout(cs.saveFeedbackTimer);
  cs.saveFeedbackTimer = window.setTimeout(() => {
    cs.saveFeedbackEl?.classList.add("bl-hidden");
    cs.saveFeedbackTimer = 0;
  }, 5200);
}
