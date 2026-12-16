export const LOCAL_API_MESSAGE = "BILISHELF_LOCAL_API";
export const BILI_VIEW_API = "https://api.bilibili.com/x/web-interface/view";
export const BILI_TAG_API = "https://api.bilibili.com/x/tag/archive/tags";
export const BILI_DYNAMIC_DETAIL_API =
  "https://api.bilibili.com/x/polymer/web-dynamic/v1/detail";
export const BILI_BANGUMI_SEASON_API =
  "https://api.bilibili.com/pgc/view/web/season";
export const BILI_AUDIO_INFO_APIS = [
  "https://www.bilibili.com/audio/music-service-c/web/song/info",
  "https://api.bilibili.com/audio/music-service-c/web/song/info",
];
export const DEFAULT_COVER =
  "https://i0.hdslb.com/bfs/archive/placeholder.jpg";

export const BUTTON_POS_STORAGE_KEY = "bili_like_button_pos_v3";
export const BUTTON_SIDE_STORAGE_KEY = "bili_like_button_side_v3";
export const LEGACY_BUTTON_POS_STORAGE_KEY = "bili_like_button_pos_v2";
export const LEGACY_BUTTON_SIDE_STORAGE_KEY = "bili_like_button_side_v2";
export const BUTTON_MIN_MARGIN = 12;
export const THEME_STORAGE_KEY = "bili_like_ext_theme";
export const LOCALE_STORAGE_KEY = "bili_like_locale";

export const THEME_AUTO = "auto";
export const THEME_LIGHT = "light";
export const THEME_DARK = "dark";
export const LOCALE_ZH = "zh-CN";
export const LOCALE_EN = "en-US";
export const LOCAL_API_TIMEOUT_MS = 45_000;
export const BIDIRECTIONAL_SETTINGS_CACHE_MS = 30_000;
export const BILI_SYNC_PULL_DEBOUNCE_MS = 1800;
export const COMMENT_SCAN_INTERVAL_MS = 2_000;

export const I18N = {
  "title.collector": {
    [LOCALE_ZH]: "BiliShelf 收藏助手",
    [LOCALE_EN]: "BiliShelf Collector",
  },
  "footer.credit": {
    [LOCALE_ZH]: "By TLRK · © 2026 TLRK · MIT License",
    [LOCALE_EN]: "By TLRK · © 2026 TLRK · MIT License",
  },
  "button.close": { [LOCALE_ZH]: "关闭", [LOCALE_EN]: "Close" },
  "button.save": { [LOCALE_ZH]: "保存", [LOCALE_EN]: "Save" },
  "button.saving": { [LOCALE_ZH]: "正在保存...", [LOCALE_EN]: "Saving..." },
  "button.newFolder": {
    [LOCALE_ZH]: "新建收藏夹",
    [LOCALE_EN]: "New Folder",
  },
  "button.newArticleFolder": {
    [LOCALE_ZH]: "新建专栏文件夹",
    [LOCALE_EN]: "New Article Folder",
  },
  "button.selectAll": { [LOCALE_ZH]: "全选", [LOCALE_EN]: "Select all" },
  "button.clear": { [LOCALE_ZH]: "清空", [LOCALE_EN]: "Clear" },
  "button.cancel": { [LOCALE_ZH]: "取消", [LOCALE_EN]: "Cancel" },
  "button.create": { [LOCALE_ZH]: "创建", [LOCALE_EN]: "Create" },
  "button.quickSave": {
    [LOCALE_ZH]: "快捷收藏",
    [LOCALE_EN]: "Quick favorite",
  },
  "button.previous": { [LOCALE_ZH]: "上一个", [LOCALE_EN]: "Previous" },
  "button.next": { [LOCALE_ZH]: "下一个", [LOCALE_EN]: "Next" },
  "button.showList": { [LOCALE_ZH]: "查看列表", [LOCALE_EN]: "Show queue" },
  "button.hideList": { [LOCALE_ZH]: "收起列表", [LOCALE_EN]: "Hide queue" },
  "button.collapse": { [LOCALE_ZH]: "收起", [LOCALE_EN]: "Collapse" },
  "button.expand": { [LOCALE_ZH]: "展开", [LOCALE_EN]: "Expand" },
  "button.openManager": {
    [LOCALE_ZH]: "回到管理页",
    [LOCALE_EN]: "Open manager",
  },
  "button.endPlayback": {
    [LOCALE_ZH]: "结束播放",
    [LOCALE_EN]: "End playback",
  },
  "button.favoriteComment": {
    [LOCALE_ZH]: "收藏评论",
    [LOCALE_EN]: "Save comment",
  },
  "button.savedComment": { [LOCALE_ZH]: "已收藏", [LOCALE_EN]: "Saved" },
  "button.unfavoriteComment": {
    [LOCALE_ZH]: "取消收藏",
    [LOCALE_EN]: "Remove saved comment",
  },
  "section.folders": { [LOCALE_ZH]: "收藏夹", [LOCALE_EN]: "Folders" },
  "section.articleFolders": {
    [LOCALE_ZH]: "专栏文件夹",
    [LOCALE_EN]: "Article Folders",
  },
  "section.customTags": {
    [LOCALE_ZH]: "自定义标签",
    [LOCALE_EN]: "Custom Tags",
  },
  "field.searchFolders": {
    [LOCALE_ZH]: "搜索收藏夹...",
    [LOCALE_EN]: "Search folders...",
  },
  "field.quickFavoriteSearch": {
    [LOCALE_ZH]: "搜索并选择收藏夹",
    [LOCALE_EN]: "Search and pick folders",
  },
  "field.customTags": {
    [LOCALE_ZH]: "自定义标签（逗号分隔）",
    [LOCALE_EN]: "Custom tags (comma separated)",
  },
  "status.noVideoTitle": {
    [LOCALE_ZH]: "未检测到视频",
    [LOCALE_EN]: "No video detected",
  },
  "status.noVideoDesc": {
    [LOCALE_ZH]: "请先打开一个 Bilibili 视频页面。",
    [LOCALE_EN]: "Open a Bilibili video page first.",
  },
  "status.unknownUploader": {
    [LOCALE_ZH]: "未知 UP 主",
    [LOCALE_EN]: "Unknown uploader",
  },
  "status.untitled": { [LOCALE_ZH]: "未命名视频", [LOCALE_EN]: "Untitled" },
  "status.coverAlt": { [LOCALE_ZH]: "视频封面", [LOCALE_EN]: "Video cover" },
  "status.selectedCount": {
    [LOCALE_ZH]: "已选 {count}",
    [LOCALE_EN]: "{count} selected",
  },
  "status.videosCount": {
    [LOCALE_ZH]: "{count} 个视频",
    [LOCALE_EN]: "{count} videos",
  },
  "status.articlesCount": {
    [LOCALE_ZH]: "{count} 篇专栏",
    [LOCALE_EN]: "{count} articles",
  },
  "status.noFolders": {
    [LOCALE_ZH]: "没有匹配的收藏夹",
    [LOCALE_EN]: "No folders found",
  },
  "status.expandFolderGroup": {
    [LOCALE_ZH]: "展开收藏夹分组",
    [LOCALE_EN]: "Expand folder group",
  },
  "status.collapseFolderGroup": {
    [LOCALE_ZH]: "收起收藏夹分组",
    [LOCALE_EN]: "Collapse folder group",
  },
  "status.favoriteButton": {
    [LOCALE_ZH]: "收藏视频",
    [LOCALE_EN]: "Save video",
  },
  "status.favoriteButtonSaved": {
    [LOCALE_ZH]: "该视频已收藏，点击管理",
    [LOCALE_EN]: "This video is saved. Click to manage",
  },
  "status.favoriteArticleButton": {
    [LOCALE_ZH]: "收藏专栏",
    [LOCALE_EN]: "Save article",
  },
  "status.favoriteArticleButtonSaved": {
    [LOCALE_ZH]: "该专栏已收藏，点击管理",
    [LOCALE_EN]: "This article is saved. Click to manage",
  },
  "status.articleSaved": {
    [LOCALE_ZH]: "专栏已收藏",
    [LOCALE_EN]: "Article saved",
  },
  "status.articleRemoved": {
    [LOCALE_ZH]: "已取消专栏收藏",
    [LOCALE_EN]: "Article removed",
  },
  "status.favoriteSavedTitle": {
    [LOCALE_ZH]: "收藏成功",
    [LOCALE_EN]: "Saved",
  },
  "status.favoriteAlreadySavedTitle": {
    [LOCALE_ZH]: "该视频已经收藏",
    [LOCALE_EN]: "This video is already saved",
  },
  "status.favoriteUpdatedTitle": {
    [LOCALE_ZH]: "收藏夹已更新",
    [LOCALE_EN]: "Folders updated",
  },
  "status.articleSavedTitle": {
    [LOCALE_ZH]: "专栏收藏成功",
    [LOCALE_EN]: "Article saved",
  },
  "status.articleAlreadySavedTitle": {
    [LOCALE_ZH]: "该专栏已经收藏",
    [LOCALE_EN]: "This article is already saved",
  },
  "status.articleUpdatedTitle": {
    [LOCALE_ZH]: "专栏文件夹已更新",
    [LOCALE_EN]: "Article folders updated",
  },
  "status.articleRemovedTitle": {
    [LOCALE_ZH]: "已取消专栏收藏",
    [LOCALE_EN]: "Article removed",
  },
  "status.favoriteRemovedTitle": {
    [LOCALE_ZH]: "已取消本地收藏",
    [LOCALE_EN]: "Removed from local library",
  },
  "status.quickFavoriteHint": {
    [LOCALE_ZH]: "快捷键 {shortcut}",
    [LOCALE_EN]: "Shortcut {shortcut}",
  },
  "modal.createFolder": {
    [LOCALE_ZH]: "新建收藏夹",
    [LOCALE_EN]: "Create Folder",
  },
  "modal.createArticleFolder": {
    [LOCALE_ZH]: "新建专栏文件夹",
    [LOCALE_EN]: "Create Article Folder",
  },
  "modal.name": { [LOCALE_ZH]: "名称", [LOCALE_EN]: "Name" },
  "modal.description": { [LOCALE_ZH]: "简介", [LOCALE_EN]: "Description" },
  "modal.group": { [LOCALE_ZH]: "分组", [LOCALE_EN]: "Group" },
  "modal.groupPlaceholder": {
    [LOCALE_ZH]: "例如：学习、娱乐（可选）",
    [LOCALE_EN]: "e.g. Learning, Entertainment (optional)",
  },
  "modal.folderNamePlaceholder": {
    [LOCALE_ZH]: "收藏夹名称",
    [LOCALE_EN]: "Folder name",
  },
  "modal.folderDescPlaceholder": {
    [LOCALE_ZH]: "收藏夹简介",
    [LOCALE_EN]: "Folder description",
  },
  "toast.detectBvidFail": {
    [LOCALE_ZH]: "无法从当前页面识别 BV 号",
    [LOCALE_EN]: "Cannot detect BV from current page",
  },
  "toast.videoLoadFail": {
    [LOCALE_ZH]: "视频信息读取失败",
    [LOCALE_EN]: "Load failed",
  },
  "toast.folderLoadFail": {
    [LOCALE_ZH]: "加载收藏夹失败",
    [LOCALE_EN]: "Load folders failed",
  },
  "toast.folderNameRequired": {
    [LOCALE_ZH]: "收藏夹名称不能为空",
    [LOCALE_EN]: "Folder name cannot be empty",
  },
  "toast.folderCreatedSelected": {
    [LOCALE_ZH]: "已创建并选中新收藏夹",
    [LOCALE_EN]: "Folder created and selected",
  },
  "toast.folderExistsSelected": {
    [LOCALE_ZH]: "已存在同名收藏夹，已自动选中",
    [LOCALE_EN]: "Folder already exists, selected it",
  },
  "toast.folderCreateFail": {
    [LOCALE_ZH]: "创建收藏夹失败",
    [LOCALE_EN]: "Create folder failed",
  },
  "toast.videoIncomplete": {
    [LOCALE_ZH]: "视频信息不完整，无法保存",
    [LOCALE_EN]: "Video info is incomplete",
  },
  "toast.articleIncomplete": {
    [LOCALE_ZH]: "专栏信息不完整，无法保存",
    [LOCALE_EN]: "Article info is incomplete",
  },
  "toast.articleFolderRequired": {
    [LOCALE_ZH]: "请至少选择一个专栏文件夹",
    [LOCALE_EN]: "Select at least one article folder",
  },
  "toast.saved": {
    [LOCALE_ZH]: "已保存到本地 BiliShelf",
    [LOCALE_EN]: "Saved to local BiliShelf",
  },
  "toast.savedAddedFolders": {
    [LOCALE_ZH]: "已加入收藏夹 {folders}",
    [LOCALE_EN]: "Added to folders: {folders}",
  },
  "toast.savedDuplicate": {
    [LOCALE_ZH]: "该视频已在收藏夹 {folders} 中",
    [LOCALE_EN]: "This video is already in folders: {folders}",
  },
  "toast.savedMixedFolders": {
    [LOCALE_ZH]: "已加入 {addedFolders}；原本已在 {existingFolders} 中",
    [LOCALE_EN]:
      "Added to {addedFolders}; already existed in {existingFolders}",
  },
  "toast.savedRemovedFolders": {
    [LOCALE_ZH]: "已从本地收藏夹移除 {folders}",
    [LOCALE_EN]: "Removed from local folders: {folders}",
  },
  "toast.savedWithBiliSync": {
    [LOCALE_ZH]: "已同步写回 B站收藏夹 {count} 个",
    [LOCALE_EN]: "Also synced to {count} Bilibili favorite folders",
  },
  "toast.savedWithBiliSyncWarning": {
    [LOCALE_ZH]: "本地已保存，但写回 B站失败",
    [LOCALE_EN]: "Saved locally, but Bilibili sync-back failed",
  },
  "toast.biliPullSynced": {
    [LOCALE_ZH]: "检测到B站收藏动作，已同步到本地",
    [LOCALE_EN]: "Detected Bilibili favorite action and synced locally",
  },
  "toast.saveFail": { [LOCALE_ZH]: "保存失败", [LOCALE_EN]: "Save failed" },
  "toast.commentSaveFail": {
    [LOCALE_ZH]: "评论收藏失败",
    [LOCALE_EN]: "Failed to save comment",
  },
  "toast.commentReadFail": {
    [LOCALE_ZH]: "暂时无法读取这条评论，请展开评论后重试",
    [LOCALE_EN]: "This comment could not be read. Expand it and try again",
  },
  "status.readingCurrentPage": {
    [LOCALE_ZH]: "正在读取当前页面...",
    [LOCALE_EN]: "Reading current page...",
  },
  "quickFavorite.title": {
    [LOCALE_ZH]: "快捷收藏",
    [LOCALE_EN]: "Quick favorite",
  },
  "playback.title": {
    [LOCALE_ZH]: "收藏夹连续播放",
    [LOCALE_EN]: "Folder playback",
  },
  "playback.progress": {
    [LOCALE_ZH]: "第 {current} / {total} 个",
    [LOCALE_EN]: "{current} / {total}",
  },
  "playback.folder": {
    [LOCALE_ZH]: "收藏夹 #{folderId}",
    [LOCALE_EN]: "Folder #{folderId}",
  },
  "playback.queueEmpty": {
    [LOCALE_ZH]: "当前播放队列为空",
    [LOCALE_EN]: "Playback queue is empty",
  },
  "playback.current": {
    [LOCALE_ZH]: "当前播放",
    [LOCALE_EN]: "Now playing",
  },
  "toast.extensionReloadRequired": {
    [LOCALE_ZH]: "扩展已更新，请刷新当前页面后再试",
    [LOCALE_EN]: "The extension was updated. Reload this page and try again.",
  },
  "error.unknown": { [LOCALE_ZH]: "未知错误", [LOCALE_EN]: "Unknown error" },
};

export function resolveLocaleFromBrowser() {
  const language = (
    chrome?.i18n?.getUILanguage?.() ||
    navigator.language ||
    LOCALE_EN
  ).toLowerCase();
  return language.startsWith("zh") ? LOCALE_ZH : LOCALE_EN;
}
