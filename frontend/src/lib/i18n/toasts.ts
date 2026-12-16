import type { Locale } from "@/stores/app-ui";

export const TOASTS_MESSAGES: Record<string, Record<Locale, string>> = {
  "toast.extensionUpdated": {
    "zh-CN": "插件已更新到 {version}",
    "en-US": "Extension updated to {version}"
  },
  "toast.extensionUpdatedDesc": {
    "zh-CN": "本次从 {previous} 更新，已准备好使用最新功能。",
    "en-US": "Updated from {previous}; the latest features are ready to use."
  },
  "toast.extensionUpdateAvailable": {
    "zh-CN": "发现新版本 {version}",
    "en-US": "Update available: {version}"
  },
  "toast.extensionUpToDate": {
    "zh-CN": "当前已是最新版本",
    "en-US": "You are up to date"
  },
  "toast.extensionUpdateCheckFail": {
    "zh-CN": "检查更新失败",
    "en-US": "Update check failed"
  },
  "toast.aiOrganizerLoadFail": {
    "zh-CN": "加载 AI 整理状态失败",
    "en-US": "Failed to load AI organizer status"
  },
  "toast.aiOrganizerPreviewFail": {
    "zh-CN": "加载分类预览失败",
    "en-US": "Failed to load organization preview"
  },
  "toast.aiOrganizerEditFail": {
    "zh-CN": "修改视频分类失败",
    "en-US": "Failed to update video classification"
  },
  "toast.aiOrganizerStarted": {
    "zh-CN": "AI 整理已在后台开始",
    "en-US": "AI organization started in the background"
  },
  "toast.aiOrganizerStartFail": {
    "zh-CN": "启动 AI 整理失败",
    "en-US": "Failed to start AI organization"
  },
  "toast.aiOrganizerPauseFail": {
    "zh-CN": "暂停 AI 整理失败",
    "en-US": "Failed to pause AI organization"
  },
  "toast.aiOrganizerResumeFail": {
    "zh-CN": "继续 AI 整理失败",
    "en-US": "Failed to resume AI organization"
  },
  "toast.aiOrganizerCancelFail": {
    "zh-CN": "停止 AI 整理失败",
    "en-US": "Failed to stop AI organization"
  },
  "toast.aiOrganizerApplied": {
    "zh-CN": "AI 分类方案已应用",
    "en-US": "AI organization plan applied"
  },
  "toast.aiOrganizerApplyFail": {
    "zh-CN": "应用 AI 分类方案失败",
    "en-US": "Failed to apply AI organization plan"
  },
  "toast.aiOrganizerUndone": {
    "zh-CN": "本次 AI 整理已撤销",
    "en-US": "AI organization was undone"
  },
  "toast.aiOrganizerUndoFail": {
    "zh-CN": "撤销 AI 整理失败",
    "en-US": "Failed to undo AI organization"
  },
  "toast.aiOrganizerBackupFail": {
    "zh-CN": "下载 AI 整理备份失败",
    "en-US": "Failed to download AI organizer backup"
  },
  "toast.loadFoldersFail": {
    "zh-CN": "加载收藏夹失败",
    "en-US": "Failed to load folders"
  },
  "toast.loadTagsFail": {
    "zh-CN": "加载标签失败",
    "en-US": "Failed to load tags"
  },
  "toast.loadVideosFail": {
    "zh-CN": "加载视频失败",
    "en-US": "Failed to load videos"
  },
  "toast.loadTrashFail": {
    "zh-CN": "加载回收站失败",
    "en-US": "Failed to load trash"
  },
  "toast.folderCreated": {
    "zh-CN": "收藏夹创建成功",
    "en-US": "Folder created"
  },
  "toast.folderUpdated": {
    "zh-CN": "收藏夹更新成功",
    "en-US": "Folder updated"
  },
  "toast.folderDeleted": {
    "zh-CN": "收藏夹已移入回收站",
    "en-US": "Folder moved to trash"
  },
  "toast.folderReordered": {
    "zh-CN": "收藏夹排序已更新",
    "en-US": "Folder order updated"
  },
  "toast.folderCreateFail": {
    "zh-CN": "创建收藏夹失败",
    "en-US": "Failed to create folder"
  },
  "toast.folderUpdateFail": {
    "zh-CN": "更新收藏夹失败",
    "en-US": "Failed to update folder"
  },
  "toast.folderDeleteFail": {
    "zh-CN": "删除收藏夹失败",
    "en-US": "Failed to delete folder"
  },
  "toast.folderReorderFail": {
    "zh-CN": "更新收藏夹排序失败",
    "en-US": "Failed to reorder folders"
  },
  "toast.tagNameRequired": {
    "zh-CN": "标签名称不能为空",
    "en-US": "Tag name is required"
  },
  "toast.tagCreated": {
    "zh-CN": "自定义标签创建成功",
    "en-US": "Custom tag created"
  },
  "toast.tagRefreshed": {
    "zh-CN": "标签已存在，已刷新列表",
    "en-US": "Tag already exists, refreshed list"
  },
  "toast.tagRenamed": {
    "zh-CN": "标签重命名成功",
    "en-US": "Tag renamed"
  },
  "toast.tagDeleted": {
    "zh-CN": "标签删除成功",
    "en-US": "Tag deleted"
  },
  "toast.tagCreateFail": {
    "zh-CN": "创建自定义标签失败",
    "en-US": "Failed to create custom tag"
  },
  "toast.tagRenameFail": {
    "zh-CN": "重命名标签失败",
    "en-US": "Failed to rename tag"
  },
  "toast.tagDeleteFail": {
    "zh-CN": "删除标签失败",
    "en-US": "Failed to delete tag"
  },
  "toast.selectVideosFirst": {
    "zh-CN": "请先选择视频",
    "en-US": "Please select videos first"
  },
  "toast.chooseTargetFolder": {
    "zh-CN": "请选择目标收藏夹",
    "en-US": "Please choose target folder"
  },
  "toast.moveNeedFolderContext": {
    "zh-CN": "移动操作需要在具体收藏夹下执行",
    "en-US": "Move requires current folder context"
  },
  "toast.batchMoved": {
    "zh-CN": "视频移动成功",
    "en-US": "Videos moved"
  },
  "toast.batchCopied": {
    "zh-CN": "视频复制成功",
    "en-US": "Videos copied"
  },
  "toast.batchMoveCopyFail": {
    "zh-CN": "批量移动/复制失败",
    "en-US": "Failed batch move/copy"
  },
  "toast.openSpecificFolder": {
    "zh-CN": "请先打开具体收藏夹",
    "en-US": "Open a specific folder first"
  },
  "toast.batchDeleteDone": {
    "zh-CN": "批量删除完成",
    "en-US": "Batch delete complete"
  },
  "toast.batchDeleteFail": {
    "zh-CN": "批量删除失败",
    "en-US": "Failed batch delete"
  },
  "toast.videoDeleted": {
    "zh-CN": "视频已移入回收站",
    "en-US": "Video moved to trash"
  },
  "toast.videoRemovedFromFolder": {
    "zh-CN": "视频已从当前收藏夹移除",
    "en-US": "Video removed from current folder"
  },
  "toast.videoDeleteFail": {
    "zh-CN": "删除视频失败",
    "en-US": "Failed to delete video"
  },
  "toast.selectFoldersFirst": {
    "zh-CN": "请先选择收藏夹",
    "en-US": "Please select folders first"
  },
  "toast.selectTrashVideosFirst": {
    "zh-CN": "请先选择视频",
    "en-US": "Please select videos first"
  },
  "toast.foldersRestored": {
    "zh-CN": "收藏夹恢复成功",
    "en-US": "Folders restored"
  },
  "toast.foldersPurged": {
    "zh-CN": "收藏夹已永久删除",
    "en-US": "Folders permanently deleted"
  },
  "toast.videosRestored": {
    "zh-CN": "视频恢复成功",
    "en-US": "Videos restored"
  },
  "toast.videosPurged": {
    "zh-CN": "视频已永久删除",
    "en-US": "Videos permanently deleted"
  },
  "toast.restoreFolderFail": {
    "zh-CN": "恢复收藏夹失败",
    "en-US": "Failed to restore folders"
  },
  "toast.purgeFolderFail": {
    "zh-CN": "永久删除收藏夹失败",
    "en-US": "Failed to delete folders"
  },
  "toast.restoreVideoFail": {
    "zh-CN": "恢复视频失败",
    "en-US": "Failed to restore videos"
  },
  "toast.purgeVideoFail": {
    "zh-CN": "永久删除视频失败",
    "en-US": "Failed to delete videos"
  },
  "toast.folderRestored": {
    "zh-CN": "收藏夹恢复成功",
    "en-US": "Folder restored"
  },
  "toast.folderPurged": {
    "zh-CN": "收藏夹已永久删除",
    "en-US": "Folder permanently deleted"
  },
  "toast.videoRestored": {
    "zh-CN": "视频恢复成功",
    "en-US": "Video restored"
  },
  "toast.videoPurged": {
    "zh-CN": "视频已永久删除",
    "en-US": "Video permanently deleted"
  },
  "toast.loadDetailFail": {
    "zh-CN": "加载视频详情失败",
    "en-US": "Failed to load video detail"
  },
  "toast.detailUpdated": {
    "zh-CN": "视频信息更新成功",
    "en-US": "Video info updated"
  },
  "toast.detailUpdateFail": {
    "zh-CN": "更新视频信息失败",
    "en-US": "Failed to update video info"
  },
  "toast.syncDone": {
    "zh-CN": "同步导入完成",
    "en-US": "Sync import completed"
  },
  "toast.syncSummary": {
    "zh-CN": "已同步收藏夹 {folders} 个，更新视频 {videos} 条",
    "en-US": "Synced {folders} folders and upserted {videos} videos"
  },
  "toast.syncUnavailable": {
    "zh-CN": "另有 {count} 条视频未由 B 站返回，通常是失效、私密或不可见视频；其余内容已同步。",
    "en-US": "{count} videos were not returned by Bilibili, usually because they are invalid, private, or unavailable. Other items were synced."
  },
  "toast.syncInvalidDetected": {
    "zh-CN": "识别到 {count} 条失效视频，已保留记录，不影响同步成功。",
    "en-US": "Detected {count} invalid videos. Their records were preserved and the sync still succeeded."
  },
  "toast.syncPartial": {
    "zh-CN": "部分收藏夹同步失败",
    "en-US": "Some folders failed to sync"
  },
  "toast.syncHiddenErrors": {
    "zh-CN": "其余 {count} 个错误已省略",
    "en-US": "{count} more errors omitted"
  },
  "toast.syncFail": {
    "zh-CN": "同步导入失败",
    "en-US": "Sync import failed"
  },
  "toast.syncStopFail": {
    "zh-CN": "停止同步失败",
    "en-US": "Failed to stop sync"
  },
  "toast.syncDismissFail": {
    "zh-CN": "关闭同步状态失败",
    "en-US": "Failed to dismiss sync status"
  },
  "toast.syncNoProgress": {
    "zh-CN": "本轮未拉取到可用数据，请确认已打开并登录 B 站页面后重试。",
    "en-US": "No usable data was fetched in this run. Open a logged-in Bilibili tab and retry."
  },
  "toast.syncLoadFoldersFail": {
    "zh-CN": "获取收藏夹列表失败",
    "en-US": "Failed to load sync folders"
  },
  "toast.syncPickOneFolder": {
    "zh-CN": "请先选择一个收藏夹再同步",
    "en-US": "Please select one folder before syncing"
  },
  "toast.syncContinueTitle": {
    "zh-CN": "同步进行中",
    "en-US": "Sync in progress"
  },
  "toast.syncContinue": {
    "zh-CN": "本轮已完成，已处理收藏夹 {done}/{total}，可继续点击“同步导入”完成剩余部分。",
    "en-US": "Current round completed ({done}/{total} folders). Click Sync Import again to continue."
  },
  "toast.syncResumeSaved": {
    "zh-CN": "已保存同步断点",
    "en-US": "Sync resume cursor saved"
  },
  "toast.syncResumeSavedDesc": {
    "zh-CN": "下次将从第 {page} 页继续，无需从头扫描。",
    "en-US": "Next run resumes from page {page} instead of rescanning from the beginning."
  },
  "toast.syncTagBackground": {
    "zh-CN": "已转入后台补全标签",
    "en-US": "Tag enrichment switched to background"
  },
  "toast.syncTagBackgroundDesc": {
    "zh-CN": "视频已优先完成同步，缺失标签将由后台分批补齐。",
    "en-US": "Video sync is prioritized first, and missing tags will be filled in background batches."
  },
  "toast.invalidVideoRecoveryDone": {
    "zh-CN": "已恢复 {recovered}/{total} 个无效视频",
    "en-US": "Recovered {recovered}/{total} invalid videos"
  },
  "toast.invalidVideoRecoveryPartial": {
    "zh-CN": "部分无效视频恢复失败 ({failed}/{total})",
    "en-US": "Some invalid videos failed to recover ({failed}/{total})"
  },
  "toast.invalidVideoRecoveryNotFound": {
    "zh-CN": "未找到 {notFound}/{total} 个无效视频",
    "en-US": "Could not find {notFound}/{total} invalid videos"
  },
  "toast.invalidVideoRecoveryFail": {
    "zh-CN": "无效视频恢复失败",
    "en-US": "Invalid video recovery failed"
  },
  "toast.tagEnrichPaused": {
    "zh-CN": "已暂停后台标签补全",
    "en-US": "Background tag enrichment paused"
  },
  "toast.tagEnrichResumed": {
    "zh-CN": "已恢复后台标签补全",
    "en-US": "Background tag enrichment resumed"
  },
  "toast.tagEnrichTriggered": {
    "zh-CN": "已触发一批后台标签补全",
    "en-US": "Triggered one background enrichment batch"
  },
  "toast.tagEnrichPauseFail": {
    "zh-CN": "暂停标签补全失败",
    "en-US": "Failed to pause tag enrichment"
  },
  "toast.tagEnrichResumeFail": {
    "zh-CN": "恢复标签补全失败",
    "en-US": "Failed to resume tag enrichment"
  },
  "toast.tagEnrichTriggerFail": {
    "zh-CN": "触发标签补全失败",
    "en-US": "Failed to trigger tag enrichment"
  },
  "toast.tagEnrichDismissFail": {
    "zh-CN": "关闭标签补全状态失败",
    "en-US": "Failed to dismiss tag enrichment status"
  },
  "toast.tagEnrichSettingsSaved": {
    "zh-CN": "标签补全速率已保存",
    "en-US": "Tag enrichment rate saved"
  },
  "toast.tagEnrichSettingsSaveFail": {
    "zh-CN": "保存标签补全速率失败",
    "en-US": "Failed to save tag enrichment rate"
  },
  "toast.syncSettingsSaved": {
    "zh-CN": "监听设置已保存",
    "en-US": "Sync settings saved"
  },
  "toast.aiSettingsSaved": {
    "zh-CN": "AI 设置已保存",
    "en-US": "AI settings saved"
  },
  "toast.aiSettingsSaveFail": {
    "zh-CN": "保存 AI 设置失败",
    "en-US": "Failed to save AI settings"
  },
  "toast.aiSettingsLoadFail": {
    "zh-CN": "加载 AI 设置失败",
    "en-US": "Failed to load AI settings"
  },
  "toast.aiSettingsTestDone": {
    "zh-CN": "AI 设置测试通过",
    "en-US": "AI settings test passed"
  },
  "toast.aiSettingsTestFail": {
    "zh-CN": "AI 设置测试失败",
    "en-US": "AI settings test failed"
  },
  "toast.folderAiLoadFail": {
    "zh-CN": "加载文件夹 AI 结果失败",
    "en-US": "Failed to load folder AI categories"
  },
  "toast.folderAiBrowserVideosLoadFail": {
    "zh-CN": "加载分类视频失败",
    "en-US": "Failed to load categorized videos"
  },
  "toast.folderAiAnalyzeDone": {
    "zh-CN": "收藏夹 AI 分类完成",
    "en-US": "Folder AI categorization completed"
  },
  "toast.folderAiAnalyzeFail": {
    "zh-CN": "收藏夹 AI 分类失败",
    "en-US": "Folder AI categorization failed"
  },
  "toast.folderAiCleared": {
    "zh-CN": "已清除文件夹 AI 结果",
    "en-US": "Folder AI categorization cleared"
  },
  "toast.folderAiClearFail": {
    "zh-CN": "清除文件夹 AI 结果失败",
    "en-US": "Failed to clear folder AI categories"
  },
  "toast.playbackStarted": {
    "zh-CN": "连续播放已开始",
    "en-US": "Playback started"
  },
  "toast.playbackStartedDesc": {
    "zh-CN": "已打开首个视频，并加入 {count} 个可播放视频。",
    "en-US": "Opened the first video and queued {count} playable videos."
  },
  "toast.playbackSkippedInvalid": {
    "zh-CN": "已跳过失效视频",
    "en-US": "Skipped invalid videos"
  },
  "toast.playbackSkippedInvalidDesc": {
    "zh-CN": "当前范围内有 {count} 个失效视频未加入播放队列。",
    "en-US": "{count} invalid videos were excluded from the playback queue."
  },
  "toast.playbackTruncated": {
    "zh-CN": "播放队列已截断",
    "en-US": "Playback queue truncated"
  },
  "toast.playbackTruncatedDesc": {
    "zh-CN": "当前最多只保留前 {count} 个可播放视频。",
    "en-US": "Only the first {count} playable videos were kept in the queue."
  },
  "toast.playbackStartFail": {
    "zh-CN": "开始连续播放失败",
    "en-US": "Failed to start playback"
  },
  "toast.syncSettingsSaveFail": {
    "zh-CN": "保存监听设置失败",
    "en-US": "Failed to save sync settings"
  },
  "toast.syncSettingsLoadFail": {
    "zh-CN": "加载监听设置失败",
    "en-US": "Failed to load sync settings"
  },
  "toast.webdavSettingsSaved": {
    "zh-CN": "WebDAV 配置已保存",
    "en-US": "WebDAV settings saved"
  },
  "toast.webdavSettingsSaveFail": {
    "zh-CN": "保存 WebDAV 配置失败",
    "en-US": "Failed to save WebDAV settings"
  },
  "toast.webdavSettingsLoadFail": {
    "zh-CN": "加载 WebDAV 配置失败",
    "en-US": "Failed to load WebDAV settings"
  },
  "toast.webdavTestDone": {
    "zh-CN": "WebDAV 连通测试通过",
    "en-US": "WebDAV connectivity test passed"
  },
  "toast.webdavTestFail": {
    "zh-CN": "WebDAV 连通测试失败",
    "en-US": "WebDAV connectivity test failed"
  },
  "toast.webdavUploadDone": {
    "zh-CN": "WebDAV 备份上传完成",
    "en-US": "WebDAV backup uploaded"
  },
  "toast.webdavUploadSummary": {
    "zh-CN": "视频 {videos} 条，关注 UP {followedUps} 个，标签 {tags} 个，评论 {comments} 条，专栏 {articles} 篇",
    "en-US": "{videos} videos, {followedUps} followed UPs, {tags} tags, {comments} comments, and {articles} articles"
  },
  "toast.webdavUploadFail": {
    "zh-CN": "WebDAV 上传失败",
    "en-US": "WebDAV upload failed"
  },
  "toast.webdavDownloadDone": {
    "zh-CN": "已下载 WebDAV 备份",
    "en-US": "WebDAV backup downloaded"
  },
  "toast.webdavDownloadFail": {
    "zh-CN": "下载 WebDAV 备份失败",
    "en-US": "Failed to download WebDAV backup"
  },
  "toast.webdavRestoreDone": {
    "zh-CN": "WebDAV 恢复完成",
    "en-US": "WebDAV restore completed"
  },
  "toast.webdavRestoreSummary": {
    "zh-CN": "写入视频 {videos} 条，关注 UP {followedUps} 个，收藏关系 {links} 条，标签绑定 {tags} 条，评论 {comments} 条，专栏 {articles} 篇",
    "en-US": "Imported {videos} videos, {followedUps} followed UPs, {links} folder links, {tags} tag links, {comments} comments, and {articles} articles"
  },
  "toast.webdavRestoreFail": {
    "zh-CN": "WebDAV 恢复失败",
    "en-US": "WebDAV restore failed"
  },
  "toast.autoInitPickFolder": {
    "zh-CN": "请至少选择一个收藏夹再开始初始化",
    "en-US": "Select at least one folder to start initialization"
  },
  "toast.followingUpsLoadFail": {
    "zh-CN": "加载关注 UP 失败",
    "en-US": "Failed to load following UPs"
  },
  "toast.followingUpsImportFail": {
    "zh-CN": "导入关注 UP 失败",
    "en-US": "Failed to import following UPs"
  },
  "toast.followingUpsImportDone": {
    "zh-CN": "关注 UP 导入完成",
    "en-US": "Following UP import completed"
  },
  "toast.autoInitCooling": {
    "zh-CN": "初始化进入冷却",
    "en-US": "Initialization entered cooldown"
  },
  "toast.autoInitCoolingDesc": {
    "zh-CN": "检测到风控（412），请在冷却结束后手动继续。",
    "en-US": "Risk-control detected (412). Resume manually after cooldown."
  },
  "toast.tagEnrichStopped": {
    "zh-CN": "标签补全任务已暂停，进度已保存",
    "en-US": "Tag enrichment paused with progress saved"
  },
  "toast.tagEnrichStarted": {
    "zh-CN": "标签补全任务已开始",
    "en-US": "Tag enrichment started"
  },
  "toast.tagEnrichNoPending": {
    "zh-CN": "当前没有待补全的标签",
    "en-US": "No tags are pending enrichment"
  },
  "toast.autoInitDone": {
    "zh-CN": "初始化同步完成",
    "en-US": "Initialization sync completed"
  },
  "toast.autoInitDoneDesc": {
    "zh-CN": "视频同步完成，累计写入 {videos} 条。可在“同步B站 > 补全标签”中按收藏夹补全标签。",
    "en-US": "Video sync finished with {videos} imported. Use Sync Bilibili > Tag enrichment to enrich selected folders."
  },
  "toast.autoInitFail": {
    "zh-CN": "初始化同步失败，请稍后重试",
    "en-US": "Initialization sync failed. Please retry later."
  },
  "toast.autoInitLockHeld": {
    "zh-CN": "初始化任务正在其它管理页运行，请关闭重复页面后重试。",
    "en-US": "Initialization is running in another manager tab. Close duplicate tabs and retry."
  },
  "toast.autoInitNeedResume": {
    "zh-CN": "当前收藏夹未同步完成，已保留断点",
    "en-US": "Current folder sync paused, checkpoint saved"
  },
  "toast.autoInitNeedResumeDesc": {
    "zh-CN": "可从第 {page} 页继续初始化，避免重复抓取。",
    "en-US": "Resume from page {page} to avoid re-fetching."
  },
  "toast.appLoadFail": {
    "zh-CN": "页面加载失败，请刷新重试",
    "en-US": "Page failed to load. Please refresh and retry."
  },
  "toast.exportDone": {
    "zh-CN": "导出完成",
    "en-US": "Export completed"
  },
  "toast.exportSummary": {
    "zh-CN": "导出视频 {videos} 条，关注 UP {followedUps} 个，标签 {tags} 个，评论 {comments} 条，专栏 {articles} 篇；完整数据请使用 JSON",
    "en-US": "Exported {videos} videos, {followedUps} followed UPs, {tags} tags, {comments} comments, and {articles} articles; use JSON for the complete backup"
  },
  "toast.exportFail": {
    "zh-CN": "导出失败",
    "en-US": "Export failed"
  },
  "toast.importDone": {
    "zh-CN": "导入完成",
    "en-US": "Import completed"
  },
  "toast.importSummary": {
    "zh-CN": "写入视频 {videos} 条，关注 UP {followedUps} 个，收藏关系 {links} 条，标签绑定 {tags} 条，评论 {comments} 条，专栏 {articles} 篇",
    "en-US": "Imported {videos} videos, {followedUps} followed UPs, {links} folder links, {tags} tag links, {comments} comments, and {articles} articles"
  },
  "toast.importFail": {
    "zh-CN": "导入失败",
    "en-US": "Import failed"
  },
  "toast.exportReminderTitle": {
    "zh-CN": "建议定期导出备份",
    "en-US": "Periodic backup is recommended"
  },
  "toast.exportReminderDesc": {
    "zh-CN": "你已有本地收藏数据，建议每 7 天导出一次 JSON 完整备份。",
    "en-US": "You have local saved data. Export a complete JSON backup every 7 days."
  },
  "toast.commentsLoadFail": {
    "zh-CN": "加载评论收藏失败",
    "en-US": "Failed to load saved comments"
  },
  "toast.commentDeleted": {
    "zh-CN": "评论收藏已移入回收站",
    "en-US": "Saved comment moved to trash"
  },
  "toast.commentDeleteFail": {
    "zh-CN": "删除评论收藏失败",
    "en-US": "Failed to delete saved comment"
  },
  "toast.articlesLoadFail": {
    "zh-CN": "加载专栏收藏失败",
    "en-US": "Failed to load saved articles"
  },
  "toast.articleDeleted": {
    "zh-CN": "专栏收藏已移入回收站",
    "en-US": "Saved article moved to trash"
  },
  "toast.articleDeleteFail": {
    "zh-CN": "删除专栏收藏失败",
    "en-US": "Failed to delete saved article"
  },
  "toast.selectTrashCommentsFirst": {
    "zh-CN": "请先选择评论收藏",
    "en-US": "Select saved comments first"
  },
  "toast.commentsRestored": {
    "zh-CN": "评论收藏恢复成功",
    "en-US": "Saved comments restored"
  },
  "toast.commentsPurged": {
    "zh-CN": "评论收藏已永久删除",
    "en-US": "Saved comments permanently deleted"
  },
  "toast.commentRestored": {
    "zh-CN": "评论收藏恢复成功",
    "en-US": "Saved comment restored"
  },
  "toast.commentPurged": {
    "zh-CN": "评论收藏已永久删除",
    "en-US": "Saved comment permanently deleted"
  },
  "toast.restoreCommentFail": {
    "zh-CN": "恢复评论收藏失败",
    "en-US": "Failed to restore saved comment"
  },
  "toast.purgeCommentFail": {
    "zh-CN": "永久删除评论收藏失败",
    "en-US": "Failed to permanently delete saved comment"
  },
  "toast.selectTrashArticlesFirst": {
    "zh-CN": "请先选择专栏收藏",
    "en-US": "Select saved articles first"
  },
  "toast.articlesRestored": {
    "zh-CN": "专栏收藏恢复成功",
    "en-US": "Saved articles restored"
  },
  "toast.articlesPurged": {
    "zh-CN": "专栏收藏已永久删除",
    "en-US": "Saved articles permanently deleted"
  },
  "toast.articleRestored": {
    "zh-CN": "专栏收藏恢复成功",
    "en-US": "Saved article restored"
  },
  "toast.articlePurged": {
    "zh-CN": "专栏收藏已永久删除",
    "en-US": "Saved article permanently deleted"
  },
  "toast.restoreArticleFail": {
    "zh-CN": "恢复专栏收藏失败",
    "en-US": "Failed to restore saved article"
  },
  "toast.purgeArticleFail": {
    "zh-CN": "永久删除专栏收藏失败",
    "en-US": "Failed to permanently delete saved article"
  },
  "toast.articleFolderUpdateFail": {
    "zh-CN": "更新专栏文件夹失败",
    "en-US": "Failed to update article folders"
  },
  "toast.articleFoldersLoadFail": {
    "zh-CN": "加载专栏文件夹失败",
    "en-US": "Failed to load article folders"
  },
  "toast.articleFolderCreated": {
    "zh-CN": "专栏文件夹已创建",
    "en-US": "Article folder created"
  },
  "toast.articleFolderUpdated": {
    "zh-CN": "专栏文件夹已更新",
    "en-US": "Article folder updated"
  },
  "toast.articleFolderDeleted": {
    "zh-CN": "专栏文件夹已删除",
    "en-US": "Article folder deleted"
  },
  "toast.articleFolderCreateFail": {
    "zh-CN": "创建专栏文件夹失败",
    "en-US": "Failed to create article folder"
  },
  "toast.articleFolderDeleteFail": {
    "zh-CN": "删除专栏文件夹失败",
    "en-US": "Failed to delete article folder"
  },
  "toast.articleFolderReorderFail": {
    "zh-CN": "更新专栏文件夹排序失败",
    "en-US": "Failed to reorder article folders"
  }
};
