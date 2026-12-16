import type { Locale } from "@/stores/app-ui";

export const SETTINGS_MESSAGES: Record<string, Record<Locale, string>> = {
  "settings.title": {
    "zh-CN": "设置",
    "en-US": "Settings"
  },
  "settings.ai": {
    "zh-CN": "AI 设置",
    "en-US": "AI"
  },
  "settings.listener": {
    "zh-CN": "监听设置",
    "en-US": "Listener"
  },
  "settings.tagEnrichment": {
    "zh-CN": "标签补全",
    "en-US": "Tag Enrichment"
  },
  "settings.tagEnrichmentTitle": {
    "zh-CN": "标签补全速率",
    "en-US": "Tag enrichment rate"
  },
  "settings.tagEnrichmentDescription": {
    "zh-CN": "设置每批处理数量和批次间基础间隔。设置会保存在后台任务中，关闭管理页后仍然生效。",
    "en-US": "Set the number processed per batch and the base interval between batches. Settings persist in the background task after the manager is closed."
  },
  "settings.tagBatchSize": {
    "zh-CN": "每批视频数量",
    "en-US": "Videos per batch"
  },
  "settings.tagInterval": {
    "zh-CN": "批次基础间隔",
    "en-US": "Base batch interval"
  },
  "settings.tagEnrichmentLimits": {
    "zh-CN": "允许每批 {batchMin}-{batchMax} 条、间隔 {intervalMin}-{intervalMax} 秒。实际批次间隔会额外加入 0-10 秒随机抖动，单条请求也保留安全间隔；提高速率会增加触发 B 站风控的风险。",
    "en-US": "Allowed range: {batchMin}-{batchMax} videos and {intervalMin}-{intervalMax}s. The actual batch interval adds 0-10s of jitter and keeps a safe delay between requests; higher rates increase Bilibili risk-control exposure."
  },
  "settings.saveTagEnrichment": {
    "zh-CN": "保存补全速率",
    "en-US": "Save enrichment rate"
  },
  "settings.language": {
    "zh-CN": "语言",
    "en-US": "Language"
  },
  "settings.theme": {
    "zh-CN": "主题",
    "en-US": "Theme"
  },
  "settings.cardSize": {
    "zh-CN": "卡片大小",
    "en-US": "Card Size"
  },
  "settings.cardSizeTitle": {
    "zh-CN": "分别调整卡片宽度",
    "en-US": "Adjust card widths independently"
  },
  "settings.cardSizeDescription": {
    "zh-CN": "视频、评论收藏和专栏收藏分别使用独立宽度设置。",
    "en-US": "Videos, saved comments, and saved articles each use an independent width."
  },
  "settings.languageTitle": {
    "zh-CN": "界面语言",
    "en-US": "Interface language"
  },
  "settings.themeTitle": {
    "zh-CN": "界面主题",
    "en-US": "Interface theme"
  },
  "settings.light": {
    "zh-CN": "浅色",
    "en-US": "Light"
  },
  "settings.dark": {
    "zh-CN": "深色",
    "en-US": "Dark"
  },
  "settings.cardSizeHint": {
    "zh-CN": "每项输入 {min}-{max} 之间的像素值；数值越大，该类卡片每行显示的数量越少。",
    "en-US": "Enter {min}-{max}px for each type; larger values show fewer cards of that type per row."
  },
  "settings.saveAi": {
    "zh-CN": "保存 AI 设置",
    "en-US": "Save AI Settings"
  },
  "settings.saveListener": {
    "zh-CN": "保存监听设置",
    "en-US": "Save Listener Settings"
  },
  "settings.about": {
    "zh-CN": "关于",
    "en-US": "About"
  },
  "settings.aboutTitle": {
    "zh-CN": "BiliShelf",
    "en-US": "BiliShelf"
  },
  "settings.aboutDescription": {
    "zh-CN": "商店安装通常由浏览器自动更新；手动安装版本可通过 GitHub Releases 获取新版本。",
    "en-US": "Store installs are normally updated by the browser; manual installs can get new versions from GitHub Releases."
  },
  "settings.currentVersion": {
    "zh-CN": "当前版本",
    "en-US": "Current version"
  },
  "settings.updateChannel": {
    "zh-CN": "当前渠道",
    "en-US": "Update channel"
  },
  "settings.channel.chrome": {
    "zh-CN": "Chrome",
    "en-US": "Chrome"
  },
  "settings.channel.edge": {
    "zh-CN": "Edge",
    "en-US": "Edge"
  },
  "settings.channel.firefox": {
    "zh-CN": "Firefox",
    "en-US": "Firefox"
  },
  "settings.storeVersion": {
    "zh-CN": "商店版本",
    "en-US": "Store version"
  },
  "settings.githubVersion": {
    "zh-CN": "GitHub 版本",
    "en-US": "GitHub version"
  },
  "settings.notPublished": {
    "zh-CN": "未发布或未配置",
    "en-US": "Not published or configured"
  },
  "settings.sponsorThanks": {
    "zh-CN": "赞助感谢名单",
    "en-US": "Sponsor thanks"
  },
  "settings.sponsorThanksDescription": {
    "zh-CN": "感谢支持 BiliShelf 的用户。",
    "en-US": "Thank you to the users who support BiliShelf."
  },
  "settings.storeReady": {
    "zh-CN": "商店已发布",
    "en-US": "Available in store"
  },
  "settings.storePending": {
    "zh-CN": "商店审核中",
    "en-US": "Store review pending"
  },
  "settings.storePendingDescription": {
    "zh-CN": "GitHub 已有较新版本，商店渠道可能还在审核或同步。将优先打开商店，也可直接查看 GitHub Release。",
    "en-US": "GitHub has a newer version, while the store may still be reviewing or syncing it. The store is preferred, but you can open the GitHub Release directly."
  },
  "settings.updateAvailable": {
    "zh-CN": "发现新版本 {version}",
    "en-US": "Update available: {version}"
  },
  "settings.upToDateBadge": {
    "zh-CN": "已是最新",
    "en-US": "Up to date"
  },
  "settings.updateIgnoredBadge": {
    "zh-CN": "已忽略此版本",
    "en-US": "Skipped"
  },
  "settings.releaseNotes": {
    "zh-CN": "更新内容",
    "en-US": "Release notes"
  },
  "settings.publishedAt": {
    "zh-CN": "发布于 {time}",
    "en-US": "Published {time}"
  },
  "settings.downloadPackage": {
    "zh-CN": "下载安装包 (.zip)",
    "en-US": "Download ZIP"
  },
  "settings.skipVersion": {
    "zh-CN": "忽略此版本",
    "en-US": "Skip this version"
  },
  "settings.unskipVersion": {
    "zh-CN": "恢复提醒",
    "en-US": "Restore alert"
  },
  "settings.autoCheckUpdateTitle": {
    "zh-CN": "后台自动检查更新",
    "en-US": "Check for updates automatically"
  },
  "settings.autoCheckUpdateDesc": {
    "zh-CN": "每日静默检查 GitHub 与扩展商店版本，发现新版时在插件图标显示 NEW 提示。",
    "en-US": "Silently check GitHub and store channels daily and show a NEW badge when an update is available."
  },
  "settings.checkUpdate": {
    "zh-CN": "检查更新",
    "en-US": "Check for updates"
  },
  "settings.openStore": {
    "zh-CN": "打开扩展商店",
    "en-US": "Open extension store"
  },
  "settings.openGithubRelease": {
    "zh-CN": "打开 GitHub Release",
    "en-US": "Open GitHub Release"
  },
  "settings.openGithub": {
    "zh-CN": "GitHub 仓库",
    "en-US": "GitHub repository"
  },
  "settings.lastChecked": {
    "zh-CN": "上次检查：{time}",
    "en-US": "Last checked: {time}"
  },
  "settings.updateCheckFailed": {
    "zh-CN": "更新检查失败：{error}",
    "en-US": "Update check failed: {error}"
  },
  "webdav.title": {
    "zh-CN": "WebDAV",
    "en-US": "WebDAV"
  },
  "webdav.desc": {
    "zh-CN": "配置 WebDAV 后，可进行连通测试、上传备份、下载备份与远端恢复。",
    "en-US": "Configure WebDAV, then test connectivity and perform backup upload, download, and restore."
  },
  "webdav.enableTitle": {
    "zh-CN": "启用 WebDAV 备份",
    "en-US": "Enable WebDAV backup"
  },
  "webdav.enableDesc": {
    "zh-CN": "开启后即可使用上传和恢复入口。",
    "en-US": "Enable to use upload and restore actions."
  },
  "webdav.baseUrl": {
    "zh-CN": "服务器地址",
    "en-US": "Server URL"
  },
  "webdav.username": {
    "zh-CN": "用户名",
    "en-US": "Username"
  },
  "webdav.password": {
    "zh-CN": "密码 / 应用专用密码",
    "en-US": "Password / App password"
  },
  "webdav.passwordPlaceholderKeep": {
    "zh-CN": "留空表示保持现有密码",
    "en-US": "Leave blank to keep current password"
  },
  "webdav.remotePath": {
    "zh-CN": "远端目录",
    "en-US": "Remote directory"
  },
  "webdav.reload": {
    "zh-CN": "刷新状态",
    "en-US": "Reload"
  },
  "webdav.test": {
    "zh-CN": "连通测试",
    "en-US": "Test"
  },
  "webdav.upload": {
    "zh-CN": "上传备份",
    "en-US": "Upload backup"
  },
  "webdav.download": {
    "zh-CN": "下载备份",
    "en-US": "Download backup"
  },
  "webdav.restore": {
    "zh-CN": "远端恢复",
    "en-US": "Restore"
  },
  "webdav.statusTest": {
    "zh-CN": "最近测试：{time}",
    "en-US": "Last test: {time}"
  },
  "webdav.statusBackup": {
    "zh-CN": "最近备份：{time}",
    "en-US": "Last backup: {time}"
  },
  "webdav.statusRestore": {
    "zh-CN": "最近恢复：{time}",
    "en-US": "Last restore: {time}"
  }
};
