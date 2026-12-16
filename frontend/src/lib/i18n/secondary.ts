import type { Locale } from "@/stores/app-ui";

export const SECONDARY_MESSAGES: Record<string, Record<Locale, string>> = {
  "followingUps.title": {
    "zh-CN": "关注 UP",
    "en-US": "Following UPs"
  },
  "followingUps.description": {
    "zh-CN": "导入当前 B 站账号关注列表后，可在这里快速搜索并打开 UP 主空间。",
    "en-US": "Import your current Bilibili following list, then search and open creator spaces quickly."
  },
  "followingUps.total": {
    "zh-CN": "{count} 个 UP",
    "en-US": "{count} UPs"
  },
  "followingUps.import": {
    "zh-CN": "导入关注",
    "en-US": "Import Following"
  },
  "followingUps.refresh": {
    "zh-CN": "刷新",
    "en-US": "Refresh"
  },
  "followingUps.searchPlaceholder": {
    "zh-CN": "搜索 UP 名称或 UID",
    "en-US": "Search name or UID"
  },
  "followingUps.empty": {
    "zh-CN": "还没有导入关注 UP",
    "en-US": "No following UPs imported yet"
  },
  "followingUps.emptyHint": {
    "zh-CN": "点击导入后，仅保存头像、昵称、UID 和空间链接。",
    "en-US": "Import saves only avatar, name, UID, and space link."
  },
  "followingUps.searchEmpty": {
    "zh-CN": "未找到匹配的 UP",
    "en-US": "No matching UP found"
  },
  "followingUps.openSpace": {
    "zh-CN": "进入空间",
    "en-US": "Open Space"
  },
  "followingUps.statusSummary": {
    "zh-CN": "已处理 {current}/{total}",
    "en-US": "Processed {current}/{total}"
  },
  "followingUps.dialogTitle": {
    "zh-CN": "导入关注 UP",
    "en-US": "Import Following UPs"
  },
  "followingUps.dialogDesc": {
    "zh-CN": "系统会顺序读取当前登录账号的关注列表，完成后生成本地快捷导航。",
    "en-US": "The extension reads the current account's following list sequentially and builds a local navigation directory."
  },
  "followingUps.dialogReadHint": {
    "zh-CN": "读取当前浏览器已登录的 B 站关注列表。",
    "en-US": "Reads the following list of the Bilibili account logged in to this browser."
  },
  "followingUps.dialogSaveHint": {
    "zh-CN": "仅保存头像、名称、UID 与空间链接。",
    "en-US": "Saves only avatar, name, UID, and space link."
  },
  "followingUps.dialogSafeHint": {
    "zh-CN": "不会关注、取关或修改任何 B 站数据。",
    "en-US": "Does not follow, unfollow, or modify any Bilibili data."
  },
  "followingUps.progress": {
    "zh-CN": "导入进度",
    "en-US": "Import progress"
  },
  "followingUps.importResult": {
    "zh-CN": "新增 {created}，更新 {updated}，失败 {failed}",
    "en-US": "Created {created}, updated {updated}, failed {failed}"
  },
  "followingUps.startImport": {
    "zh-CN": "开始导入",
    "en-US": "Start Import"
  },
  "followingUps.importing": {
    "zh-CN": "导入中",
    "en-US": "Importing"
  },
  "comments.title": {
    "zh-CN": "评论收藏",
    "en-US": "Saved Comments"
  },
  "comments.cardSize": {
    "zh-CN": "评论收藏卡片宽度",
    "en-US": "Saved comment card width"
  },
  "comments.total": {
    "zh-CN": "共 {count} 条",
    "en-US": "{count} comments"
  },
  "comments.search": {
    "zh-CN": "搜索",
    "en-US": "Search"
  },
  "comments.searchPlaceholder": {
    "zh-CN": "搜索正文、用户、来源标题或 BV 号",
    "en-US": "Search text, author, source title, or BV ID"
  },
  "comments.loading": {
    "zh-CN": "正在读取评论收藏...",
    "en-US": "Loading saved comments..."
  },
  "comments.empty": {
    "zh-CN": "暂无评论收藏",
    "en-US": "No saved comments"
  },
  "comments.emptyHint": {
    "zh-CN": "打开 B 站视频或专栏评论区，点击每条评论操作栏中的“收藏评论”；收藏内容仅保存在当前扩展。",
    "en-US": "Open comments on a Bilibili video or article and click Save comment in a comment's action row. Saved comments stay in this extension."
  },
  "comments.replyTo": {
    "zh-CN": "回复 {name}",
    "en-US": "Reply to {name}"
  },
  "comments.unknownTime": {
    "zh-CN": "时间未知",
    "en-US": "Unknown time"
  },
  "comments.imageAlt": {
    "zh-CN": "评论图片 {index}",
    "en-US": "Comment image {index}"
  },
  "comments.savedAt": {
    "zh-CN": "收藏于 {time}",
    "en-US": "Saved {time}"
  },
  "comments.unknownVideo": {
    "zh-CN": "来源内容未知",
    "en-US": "Unknown source content"
  },
  "comments.openSource": {
    "zh-CN": "查看原评论",
    "en-US": "Open Comment"
  },
  "comments.deleteTitle": {
    "zh-CN": "删除评论收藏？",
    "en-US": "Delete saved comment?"
  },
  "comments.deleteDescription": {
    "zh-CN": "将把 {author} 的这条本地评论收藏移入回收站，不会影响 B 站原评论。",
    "en-US": "This moves the local copy from {author} to trash and does not affect Bilibili."
  },
  "articles.title": {
    "zh-CN": "专栏收藏",
    "en-US": "Saved Articles"
  },
  "articles.cardSize": {
    "zh-CN": "专栏卡片宽度",
    "en-US": "Article card width"
  },
  "articles.total": {
    "zh-CN": "共 {count} 篇",
    "en-US": "{count} articles"
  },
  "articles.search": {
    "zh-CN": "搜索",
    "en-US": "Search"
  },
  "articles.searchPlaceholder": {
    "zh-CN": "搜索标题、作者、正文或专栏 ID",
    "en-US": "Search title, author, content, or opus ID"
  },
  "articles.allFolders": {
    "zh-CN": "全部文件夹",
    "en-US": "All folders"
  },
  "articles.folders": {
    "zh-CN": "专栏文件夹",
    "en-US": "Article folders"
  },
  "articles.folderCountTemplate": {
    "zh-CN": "{count} 篇专栏",
    "en-US": "{count} articles"
  },
  "articles.folderScope": {
    "zh-CN": "当前文件夹",
    "en-US": "Current folder"
  },
  "articles.classify": {
    "zh-CN": "归入文件夹",
    "en-US": "Classify into folders"
  },
  "articles.loading": {
    "zh-CN": "正在读取专栏收藏...",
    "en-US": "Loading saved articles..."
  },
  "articles.empty": {
    "zh-CN": "暂无专栏收藏",
    "en-US": "No saved articles"
  },
  "articles.emptyHint": {
    "zh-CN": "打开 B 站专栏页面，点击悬浮书签即可收藏。",
    "en-US": "Open a Bilibili article and click the floating bookmark to save it."
  },
  "articles.unknownAuthor": {
    "zh-CN": "未知作者",
    "en-US": "Unknown author"
  },
  "articles.unknownTime": {
    "zh-CN": "时间未知",
    "en-US": "Unknown time"
  },
  "articles.openSource": {
    "zh-CN": "查看原文",
    "en-US": "Open Article"
  },
  "articles.delete": {
    "zh-CN": "删除",
    "en-US": "Delete"
  },
  "articles.deleteTitle": {
    "zh-CN": "删除专栏收藏？",
    "en-US": "Delete saved article?"
  },
  "articles.deleteDescription": {
    "zh-CN": "将把“{title}”的本地专栏收藏移入回收站，不会影响 B 站原文。",
    "en-US": "This moves the local copy of “{title}” to trash and does not affect Bilibili."
  },
  "articles.deleteFolderTitle": {
    "zh-CN": "删除专栏文件夹？",
    "en-US": "Delete article folder?"
  },
  "articles.deleteFolderDescription": {
    "zh-CN": "只删除该专栏文件夹及其分类关系，不会删除其中收藏的专栏。",
    "en-US": "This removes only the article folder and its classification links, not the saved articles."
  }
};
