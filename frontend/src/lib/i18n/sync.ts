import type { Locale } from "@/stores/app-ui";

export const SYNC_MESSAGES: Record<string, Record<Locale, string>> = {
  "sync.dialogTitle": {
    "zh-CN": "同步B站",
    "en-US": "Sync Bilibili"
  },
  "sync.dialogDesc": {
    "zh-CN": "分别管理视频同步和标签补全；两项任务都会保存进度，可关闭管理页后继续执行。",
    "en-US": "Manage video sync and tag enrichment separately. Both persist progress and can continue after the manager closes."
  },
  "sync.videoTab": {
    "zh-CN": "同步视频",
    "en-US": "Sync videos"
  },
  "sync.tagTab": {
    "zh-CN": "补全标签",
    "en-US": "Enrich tags"
  },
  "sync.tagScopeTitle": {
    "zh-CN": "选择标签补全范围",
    "en-US": "Choose tag scope"
  },
  "sync.tagScopeDesc": {
    "zh-CN": "选择一个或多个本地收藏夹，只为其中尚未获取 B 站标签的视频补全。重复视频只处理一次。",
    "en-US": "Choose local folders and enrich only videos still missing Bilibili tags. Duplicate videos are processed once."
  },
  "sync.tagFolderCount": {
    "zh-CN": "已选 {selected} / {total} 个收藏夹",
    "en-US": "{selected} / {total} folders selected"
  },
  "sync.tagScopeVideoCount": {
    "zh-CN": "当前任务范围 {count} 个视频",
    "en-US": "{count} videos in current task"
  },
  "sync.folderCount": {
    "zh-CN": "已选 {selected} / {total}",
    "en-US": "Selected {selected} / {total}"
  },
  "sync.reloadFolders": {
    "zh-CN": "重新获取收藏夹",
    "en-US": "Reload folders"
  },
  "sync.chunkSizeTitle": {
    "zh-CN": "每批导入数量",
    "en-US": "Chunk size per round"
  },
  "sync.chunkSizeOption": {
    "zh-CN": "{count} 条/批",
    "en-US": "{count} per round"
  },
  "sync.autoChunkHint": {
    "zh-CN": "系统会按“每批数量”自动分批导入，并在批次之间自动等待，直到该收藏夹导入完成。",
    "en-US": "Import runs in chunks automatically with wait intervals between rounds until this folder is done."
  },
  "sync.queueHint": {
    "zh-CN": "已选收藏夹会按当前列表顺序逐个同步，系统会根据收藏夹体量和页面响应自动调速，以尽量降低风控概率。",
    "en-US": "Selected folders are synced one by one in the current list order, with wait times adjusted automatically based on folder size and response speed."
  },
  "sync.includeTagEnrichmentHint": {
    "zh-CN": "在视频同步过程中同时抓取 B 站标签（更完整但更慢）。也可以在“补全标签”中单独发起任务。",
    "en-US": "Fetch Bilibili tags during video sync (more complete but slower), or start a separate job from Tag enrichment."
  },
  "sync.tagEnrichDisabledHint": {
    "zh-CN": "主同步默认不抓取 archive-tags；需要时可切换到“补全标签”，选择本地收藏夹并独立发起任务。",
    "en-US": "Archive-tags are skipped during video sync. Open Tag enrichment, select local folders, and start a separate job when needed."
  },
  "sync.resumeHint": {
    "zh-CN": "检测到上次中断进度：将从第 {page} 页继续导入。",
    "en-US": "Detected previous progress: import will resume from page {page}."
  },
  "sync.singleFolderHint": {
    "zh-CN": "为稳定性考虑，当前一次仅允许同步一个收藏夹。",
    "en-US": "For stability, only one folder can be synced per run."
  },
  "sync.loadingFolders": {
    "zh-CN": "正在获取收藏夹列表...",
    "en-US": "Loading folder list..."
  },
  "sync.emptyFolders": {
    "zh-CN": "未获取到可同步收藏夹。",
    "en-US": "No syncable folders found."
  },
  "sync.remoteVideoCount": {
    "zh-CN": "B 站收藏 {count} 条",
    "en-US": "{count} videos on Bilibili"
  },
  "sync.startImport": {
    "zh-CN": "开始同步",
    "en-US": "Start sync"
  },
  "sync.statusTitle": {
    "zh-CN": "同步任务",
    "en-US": "Sync job"
  },
  "sync.openMonitor": {
    "zh-CN": "打开监控",
    "en-US": "Open monitor"
  },
  "sync.statusReady": {
    "zh-CN": "等待开始",
    "en-US": "Ready to start"
  },
  "sync.currentWork": {
    "zh-CN": "当前进度",
    "en-US": "Current progress"
  },
  "sync.preparing": {
    "zh-CN": "正在准备收藏夹",
    "en-US": "Preparing folders"
  },
  "sync.page": {
    "zh-CN": "第 {page} 页",
    "en-US": "Page {page}"
  },
  "sync.retryAt": {
    "zh-CN": "可恢复时间 {time}，剩余约 {seconds} 秒。",
    "en-US": "Resume available at {time}, about {seconds}s remaining."
  },
  "sync.resumeNow": {
    "zh-CN": "继续同步",
    "en-US": "Resume sync"
  },
  "sync.restart": {
    "zh-CN": "重新开始",
    "en-US": "Restart"
  },
  "sync.stop": {
    "zh-CN": "停止同步",
    "en-US": "Stop sync"
  },
  "sync.stopping": {
    "zh-CN": "正在停止",
    "en-US": "Stopping"
  },
  "sync.scanned": {
    "zh-CN": "已扫描",
    "en-US": "Scanned"
  },
  "sync.upserted": {
    "zh-CN": "已写入",
    "en-US": "Upserted"
  },
  "sync.linked": {
    "zh-CN": "新增关系",
    "en-US": "New links"
  },
  "sync.skipped": {
    "zh-CN": "跳过项",
    "en-US": "Skipped"
  },
  "sync.unresolved": {
    "zh-CN": "未解析",
    "en-US": "Unresolved"
  },
  "sync.unavailable": {
    "zh-CN": "B站未返回",
    "en-US": "Not returned"
  },
  "sync.unavailableHint": {
    "zh-CN": "有 {count} 条未由 B 站返回，通常是失效、私密或不可见视频；其余内容已同步，本轮未执行删除。",
    "en-US": "{count} entries were not returned by Bilibili, usually because they are invalid, private, or unavailable. Other items were synced; no deletions were applied."
  },
  "sync.invalidDetected": {
    "zh-CN": "已识别失效",
    "en-US": "Invalid videos"
  },
  "sync.invalidDetectedHint": {
    "zh-CN": "B站返回的数据中识别到 {count} 条失效视频；已保留其收藏记录，不影响本次同步成功。",
    "en-US": "Bilibili returned {count} invalid videos. Their saved records were preserved and do not prevent this sync from succeeding."
  },
  "sync.dismissStatus": {
    "zh-CN": "关闭本次状态",
    "en-US": "Dismiss this status"
  },
  "sync.tag.waitingForVideoSync": {
    "zh-CN": "标签任务已加入队列。为减少风控风险，将在视频同步结束后自动开始。",
    "en-US": "The tag task is queued and will start automatically after video sync to reduce risk-control exposure."
  },
  "sync.incomplete": {
    "zh-CN": "未完成夹",
    "en-US": "Incomplete"
  },
  "sync.diagnostics": {
    "zh-CN": "需要处理的项目",
    "en-US": "Items requiring attention"
  },
  "sync.phase.idle": {
    "zh-CN": "空闲",
    "en-US": "Idle"
  },
  "sync.phase.running": {
    "zh-CN": "同步中",
    "en-US": "Running"
  },
  "sync.phase.paused": {
    "zh-CN": "已暂停",
    "en-US": "Paused"
  },
  "sync.phase.waiting": {
    "zh-CN": "等待重试",
    "en-US": "Waiting"
  },
  "sync.phase.failed": {
    "zh-CN": "需要重试",
    "en-US": "Retry needed"
  },
  "sync.phase.completed": {
    "zh-CN": "已完成",
    "en-US": "Completed"
  },
  "autoInit.dialogTitle": {
    "zh-CN": "首次初始化同步",
    "en-US": "Initial setup sync"
  },
  "autoInit.dialogDesc": {
    "zh-CN": "请选择你要初始化同步的收藏夹。系统会按串行方式逐个导入，先完成视频入库。",
    "en-US": "Select favorite folders for initial sync. Folders will be imported serially with videos first."
  },
  "autoInit.folderCount": {
    "zh-CN": "已选 {selected} / {total}",
    "en-US": "Selected {selected} / {total}"
  },
  "autoInit.reloadFolders": {
    "zh-CN": "刷新收藏夹",
    "en-US": "Reload folders"
  },
  "autoInit.warning": {
    "zh-CN": "建议先勾选你最常用的收藏夹。收藏量极大的收藏夹可稍后再加，能降低风控概率并提升首轮速度。",
    "en-US": "Start with frequently used folders first. Very large folders can be added later to reduce risk-control and improve first-run speed."
  },
  "autoInit.loadingFolders": {
    "zh-CN": "正在加载收藏夹...",
    "en-US": "Loading folders..."
  },
  "autoInit.emptyFolders": {
    "zh-CN": "未获取到可同步收藏夹。",
    "en-US": "No syncable folders found."
  },
  "autoInit.remoteVideoCount": {
    "zh-CN": "B 站收藏 {count} 条",
    "en-US": "{count} videos on Bilibili"
  },
  "autoInit.later": {
    "zh-CN": "稍后再说",
    "en-US": "Later"
  },
  "autoInit.start": {
    "zh-CN": "开始初始化",
    "en-US": "Start initialization"
  },
  "autoInit.progressTitle": {
    "zh-CN": "初始化进度",
    "en-US": "Initialization progress"
  },
  "autoInit.statusIdle": {
    "zh-CN": "未开始",
    "en-US": "Idle"
  },
  "autoInit.statusRunning": {
    "zh-CN": "第一阶段同步中",
    "en-US": "Phase 1 syncing"
  },
  "autoInit.statusCooldown": {
    "zh-CN": "风控冷却中",
    "en-US": "Cooling down after risk-control"
  },
  "autoInit.statusFailed": {
    "zh-CN": "已暂停，等待续传",
    "en-US": "Paused, waiting to resume"
  },
  "autoInit.statusCompleted": {
    "zh-CN": "同步完成",
    "en-US": "Sync completed"
  },
  "autoInit.statusCompletedWithUnavailable": {
    "zh-CN": "同步完成，{count} 条视频疑似失效、私密或不可见",
    "en-US": "Sync completed; {count} videos appear invalid, private, or unavailable"
  },
  "autoInit.cooldownRemain": {
    "zh-CN": "预计 {time} 后可续传",
    "en-US": "Resume available in {time}"
  },
  "autoInit.openPicker": {
    "zh-CN": "重新选择收藏夹",
    "en-US": "Choose folders again"
  },
  "autoInit.resume": {
    "zh-CN": "继续初始化",
    "en-US": "Resume initialization"
  },
  "autoInit.phase1Title": {
    "zh-CN": "阶段1：视频关系同步",
    "en-US": "Phase 1: Video relation sync"
  },
  "autoInit.phase1Summary": {
    "zh-CN": "已入库 {imported}，已扫描 {scanned}，预计总量 {target}",
    "en-US": "Imported {imported}, scanned {scanned}, estimated total {target}"
  },
  "autoInit.phase2Title": {
    "zh-CN": "阶段2：标签后台补全",
    "en-US": "Phase 2: Background tag enrichment"
  },
  "autoInit.phase2Summary": {
    "zh-CN": "待补 {missing}，上轮处理 {processed}，补全 {bound}",
    "en-US": "Missing {missing}, last batch processed {processed}, bound {bound}"
  },
  "sync.tagEnrichTitle": {
    "zh-CN": "标签补全任务",
    "en-US": "Tag enrichment job"
  },
  "sync.reloadTagEnrich": {
    "zh-CN": "刷新状态",
    "en-US": "Refresh status"
  },
  "sync.tagEnrichStatus": {
    "zh-CN": "待补标签视频 {missing} 条，上轮处理 {processed} 条，补全标签 {bound} 个",
    "en-US": "{missing} videos still missing tags; last batch processed {processed}, bound {bound} tags"
  },
  "sync.pauseTagEnrich": {
    "zh-CN": "暂停补全",
    "en-US": "Pause enrichment"
  },
  "sync.resumeTagEnrich": {
    "zh-CN": "恢复补全",
    "en-US": "Resume enrichment"
  },
  "sync.runTagEnrichNow": {
    "zh-CN": "立即执行",
    "en-US": "Run now"
  },
  "sync.startTagEnrich": {
    "zh-CN": "开始",
    "en-US": "Start"
  },
  "sync.stopTagEnrich": {
    "zh-CN": "停止",
    "en-US": "Stop"
  },
  "sync.interruptTagEnrich": {
    "zh-CN": "中断任务",
    "en-US": "Cancel task"
  },
  "sync.tag.phase.idle": {
    "zh-CN": "未开始",
    "en-US": "Idle"
  },
  "sync.tag.phase.running": {
    "zh-CN": "执行中",
    "en-US": "Running"
  },
  "sync.tag.phase.waiting": {
    "zh-CN": "等待中",
    "en-US": "Waiting"
  },
  "sync.tag.phase.paused": {
    "zh-CN": "已暂停",
    "en-US": "Paused"
  },
  "sync.tag.phase.completed": {
    "zh-CN": "已完成",
    "en-US": "Completed"
  },
  "sync.tag.phase.failed": {
    "zh-CN": "失败",
    "en-US": "Failed"
  },
  "sync.tag.phaseDetail.idle": {
    "zh-CN": "当前没有运行中的标签任务",
    "en-US": "No tag task is active"
  },
  "sync.tag.phaseDetail.running": {
    "zh-CN": "正在读取当前批次",
    "en-US": "Fetching the current batch"
  },
  "sync.tag.phaseDetail.waiting": {
    "zh-CN": "当前批次已保存，等待下次执行",
    "en-US": "Current batch saved; waiting for the next run"
  },
  "sync.tag.phaseDetail.paused": {
    "zh-CN": "任务进度已保存",
    "en-US": "Task progress is saved"
  },
  "sync.tag.phaseDetail.completed": {
    "zh-CN": "本轮标签队列已处理完毕",
    "en-US": "The current tag queue is complete"
  },
  "sync.tag.phaseDetail.failed": {
    "zh-CN": "任务需要重新开始",
    "en-US": "The task needs to be started again"
  },
  "sync.tag.progress": {
    "zh-CN": "已处理 {processed}/{total}，剩余 {missing}",
    "en-US": "Processed {processed}/{total}; {missing} remaining"
  },
  "sync.tag.succeeded": {
    "zh-CN": "成功视频",
    "en-US": "Succeeded"
  },
  "sync.tag.empty": {
    "zh-CN": "空标签",
    "en-US": "No tags"
  },
  "sync.tag.failed": {
    "zh-CN": "失败请求",
    "en-US": "Failures"
  },
  "sync.tag.bound": {
    "zh-CN": "绑定标签",
    "en-US": "Tags bound"
  },
  "sync.tag.lastBatch": {
    "zh-CN": "本批尝试",
    "en-US": "Last batch"
  },
  "sync.tag.nextRun": {
    "zh-CN": "下次执行：{time}（约 {seconds} 秒）",
    "en-US": "Next run: {time} (about {seconds}s)"
  },
  "sync.settings.title": {
    "zh-CN": "B 站动作监听",
    "en-US": "Bilibili Action Sync Settings"
  },
  "sync.settings.desc": {
    "zh-CN": "仅监听 B 站收藏动作，并将增删、移动、复制等变更对账到本地。",
    "en-US": "Only monitor Bilibili favorite actions and reconcile them into local folders (add/remove/move/copy)."
  },
  "sync.settings.biliToLocalTitle": {
    "zh-CN": "B 站 -> 插件：同步收藏动作",
    "en-US": "Sync Bilibili favorite actions to local"
  },
  "sync.settings.biliToLocalDesc": {
    "zh-CN": "检测到 B 站原生收藏动作后，自动按远端收藏夹状态对账到本地。",
    "en-US": "When native favorite actions are detected on Bilibili pages, this video is reconciled to match remote favorite folders."
  },
  "sync.settings.biliDeleteToLocalTitle": {
    "zh-CN": "B 站取消收藏 / 移出时同步到插件",
    "en-US": "Sync Bilibili removals and unfavorites to local"
  },
  "sync.settings.biliDeleteToLocalDesc": {
    "zh-CN": "默认开启：B 站端取消收藏或移出收藏夹时同步移出本地关联；关闭则保留插件内的本地备份，仅同步新增收藏。",
    "en-US": "Enabled by default. When on, removing or unfavoriting on Bilibili removes local folder links; turn off to preserve local backups and sync additions only."
  },
  "sync.settings.localToBiliTitle": {
    "zh-CN": "插件 -> B 站：同步收藏动作",
    "en-US": "Sync local saves back to Bilibili"
  },
  "sync.settings.localToBiliDesc": {
    "zh-CN": "在插件中收藏时，尝试同步写回已绑定远端 media_id 的 B 站收藏夹。",
    "en-US": "When saving in floating panel, also write to mapped Bilibili favorite folders (folders with remote media_id only)."
  },
  "sync.settings.reload": {
    "zh-CN": "刷新设置",
    "en-US": "Reload"
  },
  "invalidVideoRecovery.dialogTitle": {
    "zh-CN": "无效视频信息恢复",
    "en-US": "Invalid video metadata recovery"
  },
  "invalidVideoRecovery.dialogDescription": {
    "zh-CN": "同步检测到 {count} 个无效视频，是否尝试从缓存恢复标题、封面与简介？",
    "en-US": "Detected {count} invalid videos during sync. Try recovering their title, cover, and description from cache?"
  },
  "invalidVideoRecovery.promptHint": {
    "zh-CN": "恢复将按顺序逐个处理，可能需要几分钟。",
    "en-US": "Recovery processes videos sequentially and may take a few minutes."
  },
  "invalidVideoRecovery.recovered": {
    "zh-CN": "已恢复",
    "en-US": "Recovered"
  },
  "invalidVideoRecovery.notFound": {
    "zh-CN": "未找到",
    "en-US": "Not found"
  },
  "invalidVideoRecovery.failed": {
    "zh-CN": "恢复失败",
    "en-US": "Failed"
  },
  "invalidVideoRecovery.progress": {
    "zh-CN": "已处理 {current}/{total} 个视频",
    "en-US": "Processed {current}/{total} videos"
  },
  "invalidVideoRecovery.start": {
    "zh-CN": "开始恢复",
    "en-US": "Start recovery"
  },
  "invalidVideoRecovery.running": {
    "zh-CN": "恢复中",
    "en-US": "Recovering"
  },
  "invalidVideoRecovery.later": {
    "zh-CN": "稍后再说",
    "en-US": "Later"
  },
  "invalidVideoRecovery.noCandidates": {
    "zh-CN": "暂无需要恢复的视频",
    "en-US": "No videos need recovery"
  },
  "invalidVideoRecovery.notStarted": {
    "zh-CN": "恢复任务未启动",
    "en-US": "Recovery task did not start"
  }
};
