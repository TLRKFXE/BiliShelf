import type { Locale } from "@/stores/app-ui";

export const COMMON_MESSAGES: Record<string, Record<Locale, string>> = {
  "header.title": {
    "zh-CN": "BiliShelf 管理中心",
    "en-US": "BiliShelf Manager"
  },
  "locale.toggle": {
    "zh-CN": "EN",
    "en-US": "中文"
  },
  "theme.switchToLight": {
    "zh-CN": "切换到浅色模式",
    "en-US": "Switch to light mode"
  },
  "theme.switchToDark": {
    "zh-CN": "切换到深色模式",
    "en-US": "Switch to dark mode"
  },
  "header.subtitle": {
    "zh-CN": "一个用于替代 B 站原生收藏管理的浏览器扩展。",
    "en-US": "A local shelf for the Bilibili videos you want to keep."
  },
  "header.credit": {
    "zh-CN": "By TLRK · © 2026 TLRK · MIT License",
    "en-US": "By TLRK · © 2026 TLRK · MIT License"
  },
  "header.manageTags": {
    "zh-CN": "管理自定义标签",
    "en-US": "Manage Custom Tags"
  },
  "header.aiSettings": {
    "zh-CN": "AI 设置",
    "en-US": "AI Settings"
  },
  "header.aiOrganizer": {
    "zh-CN": "AI 整理",
    "en-US": "AI Organizer"
  },
  "header.syncSettings": {
    "zh-CN": "监听设置",
    "en-US": "Listener Settings"
  },
  "header.webdavSettings": {
    "zh-CN": "WebDAV",
    "en-US": "WebDAV Backup"
  },
  "header.syncImport": {
    "zh-CN": "同步 B 站",
    "en-US": "Sync Bilibili"
  },
  "header.dataTransfer": {
    "zh-CN": "导入/导出",
    "en-US": "Import / Export"
  },
  "header.dataTransferDesc": {
    "zh-CN": "JSON 完整备份包含视频、关注 UP、评论、专栏和收藏夹关系；CSV 仅适合交换视频表格。",
    "en-US": "JSON full backups include videos, followed UPs, comments, articles, and folder relations; CSV is for video tables."
  },
  "header.followingUps": {
    "zh-CN": "关注 UP",
    "en-US": "Following UPs"
  },
  "header.comments": {
    "zh-CN": "评论收藏",
    "en-US": "Saved Comments"
  },
  "header.articles": {
    "zh-CN": "专栏收藏",
    "en-US": "Saved Articles"
  },
  "header.groupContent": {
    "zh-CN": "内容收藏",
    "en-US": "Content"
  },
  "header.groupData": {
    "zh-CN": "数据与同步",
    "en-US": "Data & Sync"
  },
  "header.groupTools": {
    "zh-CN": "整理工具",
    "en-US": "Tools"
  },
  "header.syncing": {
    "zh-CN": "同步中...",
    "en-US": "Syncing..."
  },
  "header.moreActions": {
    "zh-CN": "更多",
    "en-US": "More"
  },
  "header.importData": {
    "zh-CN": "导入备份",
    "en-US": "Import Backup"
  },
  "header.exportBackup": {
    "zh-CN": "导出备份",
    "en-US": "Export Backup"
  },
  "header.exportDialogTitle": {
    "zh-CN": "选择导出格式",
    "en-US": "Choose export format"
  },
  "header.exportDialogDesc": {
    "zh-CN": "JSON 会完整包含视频、标签、评论和专栏收藏；CSV 仅包含视频数据。",
    "en-US": "JSON includes videos, tags, saved comments, and saved articles; CSV contains video data only."
  },
  "header.exportJson": {
    "zh-CN": "导出 JSON 完整备份",
    "en-US": "Export full JSON backup"
  },
  "header.exportJsonDescription": {
    "zh-CN": "包含视频、视频文件夹、关注 UP、评论、专栏及专栏文件夹。",
    "en-US": "Includes videos, video folders, followed UPs, comments, articles, and article folders."
  },
  "header.exportCsv": {
    "zh-CN": "导出 CSV（仅视频）",
    "en-US": "Export CSV (videos only)"
  },
  "header.exportCsvDescription": {
    "zh-CN": "仅用于查看或交换视频表格，不是完整备份。",
    "en-US": "For viewing or exchanging the video table only; this is not a full backup."
  },
  "header.exportCsvWarningTitle": {
    "zh-CN": "CSV 不包含完整数据",
    "en-US": "CSV does not contain all data"
  },
  "header.exportCsvWarningDescription": {
    "zh-CN": "CSV 不会导出关注 UP、评论收藏、专栏收藏、专栏文件夹及其关系。需要备份或迁移全部数据时，必须选择 JSON。",
    "en-US": "CSV excludes followed UPs, saved comments, saved articles, article folders, and their relations. Use JSON for complete backup or migration."
  },
  "header.openTrash": {
    "zh-CN": "打开回收站",
    "en-US": "Open Trash"
  },
  "header.backManager": {
    "zh-CN": "返回管理页",
    "en-US": "Back To Manager"
  },
  "mobile.browseFolders": {
    "zh-CN": "收藏夹",
    "en-US": "Folders"
  },
  "mobile.allVideos": {
    "zh-CN": "全部视频",
    "en-US": "All videos"
  },
  "mobile.resultCount": {
    "zh-CN": "{count} 条",
    "en-US": "{count}"
  },
  "mobile.folderDrawerTitle": {
    "zh-CN": "选择收藏夹",
    "en-US": "Choose a folder"
  },
  "mobile.folderDrawerDescription": {
    "zh-CN": "搜索或选择一个收藏夹来更新当前视频列表。",
    "en-US": "Search or choose a folder to update the current video list."
  },
  "mobile.scope": {
    "zh-CN": "当前范围",
    "en-US": "Current scope"
  },
  "view.manager": {
    "zh-CN": "视图：管理页",
    "en-US": "View: Manager"
  },
  "view.trash": {
    "zh-CN": "视图：回收站",
    "en-US": "View: Trash Bin"
  },
  "view.followingUps": {
    "zh-CN": "视图：关注 UP",
    "en-US": "View: Following UPs"
  },
  "view.comments": {
    "zh-CN": "视图：评论收藏",
    "en-US": "View: Saved Comments"
  },
  "view.articles": {
    "zh-CN": "视图：专栏收藏",
    "en-US": "View: Saved Articles"
  },
  "scope.trash": {
    "zh-CN": "范围：回收站",
    "en-US": "Scope: Recycle Bin"
  },
  "scope.followingUps": {
    "zh-CN": "范围：关注 UP 快捷导航",
    "en-US": "Scope: Following UP navigation"
  },
  "scope.folder": {
    "zh-CN": "当前收藏夹：{name}",
    "en-US": "Current Folder: {name}"
  },
  "common.page": {
    "zh-CN": "第 {page}/{totalPage} 页 · 共 {total}",
    "en-US": "Page {page}/{totalPage} · Total {total}"
  },
  "common.perPage": {
    "zh-CN": "每页",
    "en-US": "Per page"
  },
  "common.prev": {
    "zh-CN": "上一页",
    "en-US": "Prev"
  },
  "common.next": {
    "zh-CN": "下一页",
    "en-US": "Next"
  },
  "common.jump": {
    "zh-CN": "跳转",
    "en-US": "Jump"
  },
  "common.pageJumpPlaceholder": {
    "zh-CN": "页码",
    "en-US": "Page"
  },
  "common.cancel": {
    "zh-CN": "取消",
    "en-US": "Cancel"
  },
  "common.confirm": {
    "zh-CN": "确认",
    "en-US": "Confirm"
  },
  "common.apply": {
    "zh-CN": "应用",
    "en-US": "Apply"
  },
  "common.refresh": {
    "zh-CN": "刷新",
    "en-US": "Refresh"
  },
  "common.close": {
    "zh-CN": "关闭",
    "en-US": "Close"
  },
  "common.delete": {
    "zh-CN": "删除",
    "en-US": "Delete"
  },
  "common.create": {
    "zh-CN": "创建",
    "en-US": "Create"
  },
  "common.rename": {
    "zh-CN": "重命名",
    "en-US": "Rename"
  },
  "common.clear": {
    "zh-CN": "清空",
    "en-US": "Clear"
  },
  "common.restore": {
    "zh-CN": "恢复",
    "en-US": "Restore"
  },
  "common.deleteForever": {
    "zh-CN": "永久删除",
    "en-US": "Delete Forever"
  },
  "common.deleteSelected": {
    "zh-CN": "删除已选",
    "en-US": "Delete Selected"
  },
  "common.selectAll": {
    "zh-CN": "全选",
    "en-US": "Select All"
  },
  "common.selected": {
    "zh-CN": "已选 {count}",
    "en-US": "Selected {count}"
  },
  "common.videosCount": {
    "zh-CN": "{count} 个视频",
    "en-US": "{count} videos"
  },
  "common.requestFailed": {
    "zh-CN": "请求失败，请重试。",
    "en-US": "Request failed. Please retry."
  },
  "scope.comments": {
    "zh-CN": "范围：全部评论收藏",
    "en-US": "Scope: All saved comments"
  },
  "scope.articles": {
    "zh-CN": "范围：全部专栏收藏",
    "en-US": "Scope: All saved articles"
  },
  "scope.articleFolder": {
    "zh-CN": "专栏文件夹：{name}",
    "en-US": "Article folder: {name}"
  },
  "confirm.deleteFolder.title": {
    "zh-CN": "删除收藏夹？",
    "en-US": "Delete folder?"
  },
  "confirm.deleteFolder.desc": {
    "zh-CN": "该操作会将收藏夹及其视频移入回收站。",
    "en-US": "This moves folder and its videos to trash."
  },
  "confirm.deleteTag.title": {
    "zh-CN": "删除标签？",
    "en-US": "Delete tag?"
  },
  "confirm.deleteTag.desc": {
    "zh-CN": "确认删除标签“{name}”？",
    "en-US": "Delete tag \"{name}\"?"
  },
  "confirm.deleteVideoGlobal.title": {
    "zh-CN": "删除视频？",
    "en-US": "Delete video?"
  },
  "confirm.deleteVideoGlobal.desc": {
    "zh-CN": "该视频将移入回收站。",
    "en-US": "Move this video to trash."
  },
  "confirm.deleteVideoFolderOnly.title": {
    "zh-CN": "从当前收藏夹移除？",
    "en-US": "Remove from current folder?"
  },
  "confirm.deleteVideoFolderOnly.desc": {
    "zh-CN": "仅从当前收藏夹移除该视频。",
    "en-US": "Only remove this video from current folder."
  },
  "confirm.batchDeleteGlobal.title": {
    "zh-CN": "删除已选视频？",
    "en-US": "Delete selected videos?"
  },
  "confirm.batchDeleteGlobal.desc": {
    "zh-CN": "已选视频将移入回收站。",
    "en-US": "Move selected videos to trash."
  },
  "confirm.batchDeleteFolderOnly.title": {
    "zh-CN": "从当前收藏夹移除？",
    "en-US": "Remove from current folder?"
  },
  "confirm.batchDeleteFolderOnly.desc": {
    "zh-CN": "仅从当前收藏夹移除已选视频。",
    "en-US": "Only remove selected videos from current folder."
  },
  "confirm.purgeFolders.title": {
    "zh-CN": "永久删除收藏夹？",
    "en-US": "Permanently delete folders?"
  },
  "confirm.purgeFolders.desc": {
    "zh-CN": "该操作不可撤销。",
    "en-US": "This action cannot be undone."
  },
  "confirm.purgeVideos.title": {
    "zh-CN": "永久删除视频？",
    "en-US": "Permanently delete videos?"
  },
  "confirm.purgeVideos.desc": {
    "zh-CN": "该操作不可撤销。",
    "en-US": "This action cannot be undone."
  },
  "confirm.purgeFolderSingle.title": {
    "zh-CN": "永久删除该收藏夹？",
    "en-US": "Delete this folder forever?"
  },
  "confirm.purgeFolderSingle.desc": {
    "zh-CN": "该操作不可撤销。",
    "en-US": "This action cannot be undone."
  },
  "confirm.purgeVideoSingle.title": {
    "zh-CN": "永久删除该视频？",
    "en-US": "Delete this video forever?"
  },
  "confirm.purgeVideoSingle.desc": {
    "zh-CN": "该操作不可撤销。",
    "en-US": "This action cannot be undone."
  },
  "confirm.purgeComments.title": {
    "zh-CN": "永久删除已选评论收藏？",
    "en-US": "Permanently delete selected comments?"
  },
  "confirm.purgeComments.desc": {
    "zh-CN": "评论正文和图片信息将永久删除，此操作不可撤销。",
    "en-US": "Comment text and image data will be permanently deleted. This cannot be undone."
  },
  "confirm.purgeCommentSingle.title": {
    "zh-CN": "永久删除这条评论收藏？",
    "en-US": "Permanently delete this saved comment?"
  },
  "confirm.purgeCommentSingle.desc": {
    "zh-CN": "评论正文和图片信息将永久删除，此操作不可撤销。",
    "en-US": "Comment text and image data will be permanently deleted. This cannot be undone."
  },
  "confirm.purgeArticles.title": {
    "zh-CN": "永久删除已选专栏收藏？",
    "en-US": "Permanently delete selected articles?"
  },
  "confirm.purgeArticles.desc": {
    "zh-CN": "专栏数据及原文件夹关系将永久删除，此操作不可撤销。",
    "en-US": "Article data and original folder links will be permanently deleted. This cannot be undone."
  },
  "confirm.purgeArticleSingle.title": {
    "zh-CN": "永久删除这篇专栏收藏？",
    "en-US": "Permanently delete this saved article?"
  },
  "confirm.purgeArticleSingle.desc": {
    "zh-CN": "专栏数据及原文件夹关系将永久删除，此操作不可撤销。",
    "en-US": "Article data and original folder links will be permanently deleted. This cannot be undone."
  },
  "dialog.confirm.title": {
    "zh-CN": "请确认操作",
    "en-US": "Please confirm"
  },
  "dialog.renameTag.title": {
    "zh-CN": "重命名标签",
    "en-US": "Rename Tag"
  },
  "dialog.renameTag.placeholder": {
    "zh-CN": "请输入新标签名",
    "en-US": "Enter new tag name"
  },
  "dialog.renameTag.description": {
    "zh-CN": "重命名后会同步更新所有关联视频。",
    "en-US": "Renaming a tag updates all linked videos."
  },
  "dialog.renameTag.save": {
    "zh-CN": "保存标签",
    "en-US": "Save Tag"
  }
};
