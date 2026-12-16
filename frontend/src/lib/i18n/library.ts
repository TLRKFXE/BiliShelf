import type { Locale } from "@/stores/app-ui";

export const LIBRARY_MESSAGES: Record<string, Record<Locale, string>> = {
  "batch.open": {
    "zh-CN": "批处理",
    "en-US": "Batch"
  },
  "batch.close": {
    "zh-CN": "关闭批处理",
    "en-US": "Close Batch"
  },
  "batch.selectPage": {
    "zh-CN": "全选当前页",
    "en-US": "Select Current Page"
  },
  "batch.clear": {
    "zh-CN": "清空选择",
    "en-US": "Clear Selection"
  },
  "batch.selected": {
    "zh-CN": "已选 {count} 个视频",
    "en-US": "Selected {count} videos"
  },
  "batch.targetFolder": {
    "zh-CN": "目标收藏夹",
    "en-US": "Target Folder"
  },
  "batch.removeCurrent": {
    "zh-CN": "从当前收藏夹移除",
    "en-US": "Remove From Current Folder"
  },
  "batch.copyTo": {
    "zh-CN": "复制到",
    "en-US": "Copy To"
  },
  "batch.moveTo": {
    "zh-CN": "移动到",
    "en-US": "Move To"
  },
  "batch.deleteTrash": {
    "zh-CN": "移入回收站",
    "en-US": "Delete To Trash"
  },
  "search.applyDateFilter": {
    "zh-CN": "应用日期筛选",
    "en-US": "Apply Date Filter"
  },
  "search.to": {
    "zh-CN": "至",
    "en-US": "to"
  },
  "video.cardSize": {
    "zh-CN": "视频卡片宽度",
    "en-US": "Video card width"
  },
  "trash.foldersTitle": {
    "zh-CN": "回收站收藏夹",
    "en-US": "Folders In Trash"
  },
  "trash.videosTitle": {
    "zh-CN": "回收站视频",
    "en-US": "Videos In Trash"
  },
  "trash.title": {
    "zh-CN": "回收站",
    "en-US": "Trash"
  },
  "trash.description": {
    "zh-CN": "分别管理已删除的收藏夹、视频、评论收藏和专栏收藏。恢复后将回到原数据列表。",
    "en-US": "Manage deleted folders, videos, saved comments, and saved articles. Restored items return to their original lists."
  },
  "trash.foldersTab": {
    "zh-CN": "收藏夹",
    "en-US": "Folders"
  },
  "trash.videosTab": {
    "zh-CN": "视频",
    "en-US": "Videos"
  },
  "trash.commentsTab": {
    "zh-CN": "评论",
    "en-US": "Comments"
  },
  "trash.articlesTab": {
    "zh-CN": "专栏",
    "en-US": "Articles"
  },
  "trash.commentsTitle": {
    "zh-CN": "回收站评论",
    "en-US": "Comments In Trash"
  },
  "trash.articlesTitle": {
    "zh-CN": "回收站专栏",
    "en-US": "Articles In Trash"
  },
  "trash.emptyFolders": {
    "zh-CN": "回收站中暂无收藏夹。",
    "en-US": "No folders in trash."
  },
  "trash.emptyVideos": {
    "zh-CN": "回收站中暂无视频。",
    "en-US": "No videos in trash."
  },
  "trash.emptyComments": {
    "zh-CN": "回收站中暂无评论收藏。",
    "en-US": "No saved comments in trash."
  },
  "trash.emptyArticles": {
    "zh-CN": "回收站中暂无专栏收藏。",
    "en-US": "No saved articles in trash."
  },
  "trash.commentImages": {
    "zh-CN": "包含 {count} 张图片",
    "en-US": "Includes {count} images"
  },
  "trash.restoreSelected": {
    "zh-CN": "恢复已选",
    "en-US": "Restore Selected"
  },
  "tools.manageTagsTitle": {
    "zh-CN": "管理自定义标签",
    "en-US": "Manage Custom Tags"
  },
  "tools.manageTagsDesc": {
    "zh-CN": "创建、重命名并删除自定义标签。",
    "en-US": "Create, rename and delete your custom tags."
  },
  "tools.newTagPlaceholder": {
    "zh-CN": "新建自定义标签",
    "en-US": "New custom tag"
  },
  "tools.searchTagsPlaceholder": {
    "zh-CN": "搜索标签名称",
    "en-US": "Search tag names"
  },
  "tools.sortTagsCreated": {
    "zh-CN": "按创建时间",
    "en-US": "Created recently"
  },
  "tools.sortTagsName": {
    "zh-CN": "按名称",
    "en-US": "By name"
  },
  "tools.sortTagsUsage": {
    "zh-CN": "按使用次数",
    "en-US": "By usage"
  },
  "tools.sortAscending": {
    "zh-CN": "升序",
    "en-US": "Ascending"
  },
  "tools.sortDescending": {
    "zh-CN": "降序",
    "en-US": "Descending"
  },
  "tools.tagUsage": {
    "zh-CN": "已关联 {count} 条",
    "en-US": "Linked {count}"
  },
  "tools.totalTags": {
    "zh-CN": "标签总数 {count}",
    "en-US": "Total tags {count}"
  },
  "tools.noCustomTag": {
    "zh-CN": "暂无自定义标签。",
    "en-US": "No custom tags yet."
  },
  "tools.noMatchingTag": {
    "zh-CN": "没有匹配的标签。",
    "en-US": "No matching tags."
  },
  "detail.title": {
    "zh-CN": "视频详情",
    "en-US": "Video Detail"
  },
  "detail.bv": {
    "zh-CN": "BV 号",
    "en-US": "BV"
  },
  "detail.videoTitle": {
    "zh-CN": "标题",
    "en-US": "Title"
  },
  "detail.uploader": {
    "zh-CN": "UP主",
    "en-US": "Uploader"
  },
  "detail.description": {
    "zh-CN": "简介",
    "en-US": "Description"
  },
  "detail.publishAt": {
    "zh-CN": "发布时间",
    "en-US": "Publish Time"
  },
  "detail.uploaderSpace": {
    "zh-CN": "UP 主空间链接",
    "en-US": "Uploader Space URL"
  },
  "detail.customTags": {
    "zh-CN": "自定义标签",
    "en-US": "Custom Tags"
  },
  "detail.bilibiliTags": {
    "zh-CN": "B站标签",
    "en-US": "Bilibili Tags"
  },
  "detail.customTagsInputPlaceholder": {
    "zh-CN": "多个标签用逗号分隔",
    "en-US": "Separate tags with commas"
  },
  "detail.systemTagsInputPlaceholder": {
    "zh-CN": "多个标签用逗号分隔",
    "en-US": "Separate tags with commas"
  },
  "detail.folders": {
    "zh-CN": "所属收藏夹",
    "en-US": "Folders"
  },
  "detail.aiTitle": {
    "zh-CN": "AI 分类",
    "en-US": "AI Category"
  },
  "detail.aiCategories": {
    "zh-CN": "AI 主分类",
    "en-US": "AI Category"
  },
  "detail.aiAnalyzedAt": {
    "zh-CN": "分类时间",
    "en-US": "Categorized At"
  },
  "detail.aiProviderModel": {
    "zh-CN": "提供商 / 模型",
    "en-US": "Provider / Model"
  },
  "detail.openOnBilibili": {
    "zh-CN": "在 B 站打开",
    "en-US": "Open on Bilibili"
  },
  "detail.openUploaderSpace": {
    "zh-CN": "打开 UP 主空间",
    "en-US": "Open uploader space"
  },
  "detail.manualComplete": {
    "zh-CN": "手动补全信息",
    "en-US": "Manual Complete Info"
  },
  "detail.manualEditHint": {
    "zh-CN": "可手动补全/修正老视频信息，便于后续检索统计。",
    "en-US": "Manually complete or fix metadata for old videos."
  },
  "detail.saveManual": {
    "zh-CN": "保存修改",
    "en-US": "Save Manual Changes"
  },
  "detail.saving": {
    "zh-CN": "保存中...",
    "en-US": "Saving..."
  },
  "folder.allVideos": {
    "zh-CN": "全部视频",
    "en-US": "All Videos"
  },
  "folder.unknown": {
    "zh-CN": "未知收藏夹",
    "en-US": "Unknown Folder"
  }
};
