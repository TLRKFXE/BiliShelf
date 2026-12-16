import type { Locale } from "@/stores/app-ui";

export const AI_MESSAGES: Record<string, Record<Locale, string>> = {
  "ai.settings.title": {
    "zh-CN": "AI 设置",
    "en-US": "AI Settings"
  },
  "ai.settings.desc": {
    "zh-CN": "AI 功能仅保存在扩展本地运行时中，不会写入 backend。",
    "en-US": "AI settings are stored in the extension runtime only and are not added to backend."
  },
  "ai.settings.enableTitle": {
    "zh-CN": "启用 AI 整理",
    "en-US": "Enable AI organization"
  },
  "ai.settings.enableDesc": {
    "zh-CN": "开启后可对全部视频或当前收藏夹生成可预览、可撤销的 AI 分类方案。",
    "en-US": "Create previewable and reversible AI organization plans for the full library or current folder."
  },
  "ai.settings.provider": {
    "zh-CN": "提供商",
    "en-US": "Provider"
  },
  "ai.settings.customProvider": {
    "zh-CN": "自定义运营商",
    "en-US": "Custom Provider"
  },
  "ai.settings.customProviderName": {
    "zh-CN": "运营商名称",
    "en-US": "Provider Name"
  },
  "ai.settings.baseUrl": {
    "zh-CN": "Base URL",
    "en-US": "Base URL"
  },
  "ai.settings.model": {
    "zh-CN": "模型",
    "en-US": "Model"
  },
  "ai.settings.apiKey": {
    "zh-CN": "API Key",
    "en-US": "API Key"
  },
  "ai.settings.baseUrlPlaceholder": {
    "zh-CN": "例如：https://api.openai.com/v1",
    "en-US": "For example: https://api.openai.com/v1"
  },
  "ai.settings.modelPlaceholder": {
    "zh-CN": "例如：gpt-4.1-mini",
    "en-US": "For example: gpt-4.1-mini"
  },
  "ai.settings.customProviderNamePlaceholder": {
    "zh-CN": "例如：My Custom Provider",
    "en-US": "For example: My Custom Provider"
  },
  "ai.settings.apiKeyPlaceholder": {
    "zh-CN": "输入新的 API Key",
    "en-US": "Enter a new API key"
  },
  "ai.settings.apiKeyPlaceholderKeep": {
    "zh-CN": "留空表示保持当前 API Key",
    "en-US": "Leave blank to keep the current API key"
  },
  "ai.settings.reload": {
    "zh-CN": "刷新状态",
    "en-US": "Reload"
  },
  "ai.settings.test": {
    "zh-CN": "测试设置",
    "en-US": "Test settings"
  },
  "ai.settings.refreshModels": {
    "zh-CN": "刷新模型列表",
    "en-US": "Refresh models"
  },
  "ai.settings.baseUrlAuto": {
    "zh-CN": "官方运营商地址已自动填入。",
    "en-US": "Official provider base URL is filled automatically."
  },
  "ai.settings.modelsBuiltin": {
    "zh-CN": "当前使用内置推荐模型。",
    "en-US": "Using built-in recommended models."
  },
  "ai.settings.modelsRemote": {
    "zh-CN": "当前使用实时获取的模型列表。",
    "en-US": "Using models fetched live from the provider."
  },
  "ai.settings.modelsHintNeedKey": {
    "zh-CN": "填入 API Key 后可刷新实时模型列表。",
    "en-US": "Enter an API key to refresh live model options."
  },
  "ai.settings.modelsHintCustom": {
    "zh-CN": "自定义运营商会按 OpenAI-compatible 的方式获取模型列表。",
    "en-US": "Custom providers fetch model lists using the OpenAI-compatible flow."
  },
  "ai.settings.modelsEmpty": {
    "zh-CN": "当前没有可选模型，请先刷新模型列表。",
    "en-US": "No models are available yet. Refresh the model list first."
  },
  "ai.settings.statusTest": {
    "zh-CN": "最近测试：{time}",
    "en-US": "Last test: {time}"
  },
  "ai.organizer.title": {
    "zh-CN": "AI 整理",
    "en-US": "AI Organizer"
  },
  "ai.organizer.settingsRequired": {
    "zh-CN": "请先启用 AI 并完成提供商、模型和 API Key 设置。",
    "en-US": "Enable AI and configure a provider, model, and API key first."
  },
  "ai.organizer.phase.idle": {
    "zh-CN": "未开始",
    "en-US": "Idle"
  },
  "ai.organizer.phase.planning": {
    "zh-CN": "设计分类",
    "en-US": "Planning"
  },
  "ai.organizer.phase.classifying": {
    "zh-CN": "分类中",
    "en-US": "Classifying"
  },
  "ai.organizer.phase.waiting": {
    "zh-CN": "等待重试",
    "en-US": "Waiting"
  },
  "ai.organizer.phase.paused": {
    "zh-CN": "已暂停",
    "en-US": "Paused"
  },
  "ai.organizer.phase.ready": {
    "zh-CN": "等待确认",
    "en-US": "Ready"
  },
  "ai.organizer.phase.failed": {
    "zh-CN": "失败",
    "en-US": "Failed"
  },
  "ai.organizer.phase.cancelled": {
    "zh-CN": "已取消",
    "en-US": "Cancelled"
  },
  "ai.organizer.phase.completed": {
    "zh-CN": "已应用",
    "en-US": "Applied"
  },
  "ai.organizer.phase.undone": {
    "zh-CN": "已撤销",
    "en-US": "Undone"
  },
  "ai.organizer.phaseDetail.planning": {
    "zh-CN": "正在根据收藏内容设计文件夹体系。",
    "en-US": "Designing a folder taxonomy from the library."
  },
  "ai.organizer.phaseDetail.classifying": {
    "zh-CN": "正在分批归类视频，结果会持续保存。",
    "en-US": "Classifying videos in persisted batches."
  },
  "ai.organizer.phaseDetail.waiting": {
    "zh-CN": "请求失败，后台将在退避后自动重试。",
    "en-US": "A request failed and will retry after backoff."
  },
  "ai.organizer.phaseDetail.paused": {
    "zh-CN": "任务已暂停，可随时继续。",
    "en-US": "The task is paused and can be resumed."
  },
  "ai.organizer.phaseDetail.ready": {
    "zh-CN": "方案已完成，请检查分类和低置信度项目。",
    "en-US": "The plan is ready. Review categories and low-confidence items."
  },
  "ai.organizer.phaseDetail.failed": {
    "zh-CN": "任务已停止自动重试；可查看错误后继续，已完成批次不会丢失。",
    "en-US": "Automatic retries stopped. Review the error and resume without losing completed batches."
  },
  "ai.organizer.phaseDetail.completed": {
    "zh-CN": "AI 分类已应用，可一键撤销本次变更。",
    "en-US": "AI organization was applied and can be undone."
  },
  "ai.organizer.pause": {
    "zh-CN": "暂停",
    "en-US": "Pause"
  },
  "ai.organizer.resume": {
    "zh-CN": "继续",
    "en-US": "Resume"
  },
  "ai.organizer.retry": {
    "zh-CN": "重试",
    "en-US": "Retry"
  },
  "ai.organizer.cancel": {
    "zh-CN": "停止",
    "en-US": "Stop"
  },
  "ai.organizer.start": {
    "zh-CN": "开始整理",
    "en-US": "Start"
  },
  "ai.organizer.restart": {
    "zh-CN": "放弃方案并重新整理",
    "en-US": "Discard and Restart"
  },
  "ai.organizer.startOver": {
    "zh-CN": "重新开始",
    "en-US": "Start Over"
  },
  "ai.organizer.viewStatus": {
    "zh-CN": "查看状态",
    "en-US": "View Status"
  },
  "ai.organizer.reviewPlan": {
    "zh-CN": "检查方案",
    "en-US": "Review Plan"
  },
  "ai.organizer.retryCountdown": {
    "zh-CN": "约 {seconds} 秒后自动重试。",
    "en-US": "Automatic retry in about {seconds} seconds."
  },
  "ai.organizer.apply": {
    "zh-CN": "应用方案",
    "en-US": "Apply Plan"
  },
  "ai.organizer.undo": {
    "zh-CN": "撤销本次整理",
    "en-US": "Undo Organization"
  },
  "ai.organizer.progress": {
    "zh-CN": "已分类 {processed}/{total}",
    "en-US": "Classified {processed}/{total}"
  },
  "ai.organizer.total": {
    "zh-CN": "视频",
    "en-US": "Videos"
  },
  "ai.organizer.folders": {
    "zh-CN": "文件夹",
    "en-US": "Folders"
  },
  "ai.organizer.lowConfidence": {
    "zh-CN": "待确认",
    "en-US": "Review"
  },
  "ai.organizer.skipped": {
    "zh-CN": "跳过失效",
    "en-US": "Invalid skipped"
  },
  "ai.organizer.taxonomy": {
    "zh-CN": "分类体系",
    "en-US": "Taxonomy"
  },
  "ai.organizer.preview": {
    "zh-CN": "视频分类预览",
    "en-US": "Video Preview"
  },
  "ai.organizer.reviewFolder": {
    "zh-CN": "待确认",
    "en-US": "Needs review"
  },
  "ai.organizer.estimatedChanges": {
    "zh-CN": "预计新增 {added} 条 AI 关系，移除 {removed} 条旧 AI 关系；手动和 B站关系不变。",
    "en-US": "Estimated: add {added} AI relationships and remove {removed} old AI relationships. Manual and Bilibili relationships stay unchanged."
  },
  "ai.organizer.onlyLowConfidence": {
    "zh-CN": "仅看待确认",
    "en-US": "Review items only"
  },
  "ai.organizer.suggested": {
    "zh-CN": "AI 建议：{folder}",
    "en-US": "AI suggestion: {folder}"
  },
  "ai.organizer.previewEmpty": {
    "zh-CN": "当前筛选下没有视频。",
    "en-US": "No videos match this filter."
  },
  "ai.organizer.scope": {
    "zh-CN": "整理范围",
    "en-US": "Scope"
  },
  "ai.organizer.scopeAll": {
    "zh-CN": "全部视频",
    "en-US": "All videos"
  },
  "ai.organizer.scopeFolder": {
    "zh-CN": "当前：{folder}",
    "en-US": "Current: {folder}"
  },
  "ai.organizer.folderCount": {
    "zh-CN": "期望文件夹数",
    "en-US": "Folder count"
  },
  "ai.organizer.confidence": {
    "zh-CN": "待确认阈值",
    "en-US": "Review threshold"
  },
  "ai.organizer.confidenceLoose": {
    "zh-CN": "宽松 55%",
    "en-US": "Loose 55%"
  },
  "ai.organizer.confidenceBalanced": {
    "zh-CN": "均衡 65%",
    "en-US": "Balanced 65%"
  },
  "ai.organizer.confidenceStrict": {
    "zh-CN": "严格 75%",
    "en-US": "Strict 75%"
  },
  "ai.organizer.referenceFolders": {
    "zh-CN": "参考现有文件夹",
    "en-US": "Reference existing folders"
  },
  "ai.organizer.referenceFoldersDesc": {
    "zh-CN": "AI 会参考现有名称和规模，但不会修改原文件夹关系。",
    "en-US": "AI considers existing names and sizes without modifying their relationships."
  },
  "ai.organizer.instructions": {
    "zh-CN": "整理要求",
    "en-US": "Instructions"
  },
  "ai.organizer.instructionsPlaceholder": {
    "zh-CN": "例如：编程内容按语言区分；音乐不要按歌手拆得太细。",
    "en-US": "For example: split programming by language; keep music categories broad."
  },
  "ai.organizer.downloadBackup": {
    "zh-CN": "下载原始备份",
    "en-US": "Download Original Backup"
  },
  "ai.organizer.replaceTitle": {
    "zh-CN": "开始新的 AI 整理？",
    "en-US": "Start a new AI organization?"
  },
  "ai.organizer.replaceDesc": {
    "zh-CN": "新的任务会替换当前方案及其撤销入口，但不会修改已存在的手动或 B站分类。",
    "en-US": "The new task replaces the displayed plan and its undo entry without changing manual or Bilibili categories."
  },
  "ai.organizer.cancelTitle": {
    "zh-CN": "停止 AI 整理？",
    "en-US": "Stop AI organization?"
  },
  "ai.organizer.cancelDesc": {
    "zh-CN": "已完成的批次会保留，但当前任务不会继续请求 API。",
    "en-US": "Completed batches remain saved, but the task stops making API requests."
  },
  "ai.organizer.applyTitle": {
    "zh-CN": "应用 AI 分类方案？",
    "en-US": "Apply the AI plan?"
  },
  "ai.organizer.applyDesc": {
    "zh-CN": "将为 {videos} 个视频创建约 {folders} 个 AI 文件夹；原手动和 B站关系保持不变。",
    "en-US": "Create about {folders} AI folders for {videos} videos while preserving manual and Bilibili relationships."
  },
  "ai.organizer.undoTitle": {
    "zh-CN": "撤销本次 AI 整理？",
    "en-US": "Undo this AI organization?"
  },
  "ai.organizer.undoDesc": {
    "zh-CN": "仅撤销本次 AI 文件夹和关系，不覆盖之后的手动收藏操作。",
    "en-US": "Only this run's AI folders and relationships are reverted; later manual actions are preserved."
  },
  "ai.organizer.settingsChangeTitle": {
    "zh-CN": "更改当前任务的 AI 配置？",
    "en-US": "Change AI settings for the current task?"
  },
  "ai.organizer.settingsChangeDesc": {
    "zh-CN": "当前整理任务使用固定的提供商和模型。更改后任务会暂停并要求恢复原配置或开始新任务。",
    "en-US": "The current organizer task uses a fixed provider and model. Changing them pauses progress until the original setting is restored or a new task starts."
  },
  "ai.browser.title": {
    "zh-CN": "AI 分类浏览",
    "en-US": "AI Category Browser"
  },
  "ai.browser.unknownFolder": {
    "zh-CN": "未知收藏夹",
    "en-US": "Unknown Folder"
  },
  "ai.browser.videoCount": {
    "zh-CN": "{count} 个视频",
    "en-US": "{count} videos"
  },
  "ai.browser.categoryCount": {
    "zh-CN": "{count} 个分类",
    "en-US": "{count} categories"
  },
  "ai.browser.backToManager": {
    "zh-CN": "返回管理页",
    "en-US": "Back To Manager"
  },
  "ai.browser.backToOverview": {
    "zh-CN": "返回分类总览",
    "en-US": "Back To Overview"
  },
  "ai.browser.emptyResult": {
    "zh-CN": "当前收藏夹暂无 AI 分类结果。",
    "en-US": "No AI category result for this folder yet."
  },
  "ai.browser.emptyOverview": {
    "zh-CN": "当前分类结果为空。",
    "en-US": "No categorized videos available."
  },
  "ai.browser.emptyCategory": {
    "zh-CN": "该分类暂无可展示的视频。",
    "en-US": "No videos available in this category."
  },
  "ai.browser.footerHint": {
    "zh-CN": "这是一次性的临时分类视图，不会修改原收藏夹结构。",
    "en-US": "This is a temporary one-time category view and does not modify the original folders."
  },
  "ai.category.animation": {
    "zh-CN": "动画",
    "en-US": "Animation"
  },
  "ai.category.music": {
    "zh-CN": "音乐",
    "en-US": "Music"
  },
  "ai.category.dance": {
    "zh-CN": "舞蹈",
    "en-US": "Dance"
  },
  "ai.category.game": {
    "zh-CN": "游戏",
    "en-US": "Game"
  },
  "ai.category.knowledge": {
    "zh-CN": "知识",
    "en-US": "Knowledge"
  },
  "ai.category.tech": {
    "zh-CN": "科技",
    "en-US": "Tech"
  },
  "ai.category.sports": {
    "zh-CN": "运动",
    "en-US": "Sports"
  },
  "ai.category.car": {
    "zh-CN": "汽车",
    "en-US": "Car"
  },
  "ai.category.life": {
    "zh-CN": "生活",
    "en-US": "Life"
  },
  "ai.category.food": {
    "zh-CN": "美食",
    "en-US": "Food"
  },
  "ai.category.animal": {
    "zh-CN": "动物",
    "en-US": "Animal"
  },
  "ai.category.fashion": {
    "zh-CN": "时尚",
    "en-US": "Fashion"
  },
  "ai.category.ent": {
    "zh-CN": "娱乐",
    "en-US": "Entertainment"
  },
  "ai.category.cinephile": {
    "zh-CN": "影视",
    "en-US": "Cinephile"
  },
  "ai.category.news": {
    "zh-CN": "资讯",
    "en-US": "News"
  },
  "ai.category.other": {
    "zh-CN": "其他",
    "en-US": "Other"
  }
};
