# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

## [1.0.2] - 2026-12-16

### Added
- 升级自动更新检查机制：支持扩展图标 `NEW` 角标提醒、首次桌面通知提示、Popup 内更新横幅、Release Notes 更新内容预览、对应浏览器 `.zip` 直链下载、版本忽略（Skip）与后台自动检查开关。
- 新增基于 `extension/shared/extension-storage.js` 的跨端存储/API 兼容封装，统一适配 Chrome/Edge 回调风格与 Firefox `browser.*` Promise 风格（合入并完善 PR #25）。
- 拆分 B 站动态监听配置：支持独立开关「B 站取消收藏同步删除本地记录」（默认开启，Issue #21 / #23）。
- 新增 `.github/workflows/ci.yml`、`.github/workflows/release.yml`、Issue/PR 模板与 `scripts/bump-version.mjs` 版本号统一递进脚本。

### Changed
- 模块化拆解项目核心大文件：将 `extension/entrypoints/background.ts` 拆分为 `extension/background/*.ts` 领域模块与路由层，将 `extension/content.js` 拆分为 `extension/content/*.js` 功能模块，将 `frontend/src/App.vue` 拆分为 `frontend/src/composables/` 领域 Composables，并同步拆分 `manager-i18n.ts`、`api.ts` 与 `AiSettingsDialog.vue`。
- 精简 `README.md` / `README.en.md`，将历史版本记录统一迁移至 `CHANGELOG.md`。

### Fixed
- 修复 Issue #14：`t.bilibili.com/<ID>` 转发/图文动态统一识别为文章收藏并保留转发动态与嵌入视频信息，同时补全专栏 `cvId` 解析、存储、展示与导出。
- 修复 Issue #22：兼容 OpenAI-compatible 模型接口的推理字段与 Gemini thinking 分片、JSON 抽取、400/422 `response_format` 降级与 AI 整理重规划重试逻辑，并优化自定义服务商配置表单。
- 修复 Firefox MV2 兼容性问题：`injectSyncBridgeScript` 增加 `tabs.executeScript` 回退、`sync-bridge` 改用 JSON 字符串传递 `CustomEvent.detail` 规避 Xray 权限异常、`scheduleBackupReminderAlarm` 改为回调安全调用、修复管理端切换语言未通过 `writeExtensionStorage` 同步及 `innerHTML` 安全补丁扫描范围问题。
- 修复自动更新 jsDelivr 兜底地址在 4 段版本号下失效（`@latest` → `@main`）以及 Linux 环境下 `folder-playback-runtime` 测试环境变量超限（`E2BIG`）问题。

## [1.0.1.1] - 2026-10-04

### Added
1. 收藏夹分组：支持为收藏夹设置分组名称，并将收藏夹按分组管理；
2. 收藏夹分组折叠/展开：每个分组都支持独立收起或展开，新建分组显示在未分组之前。
3. 自定义标签管理支持搜索，以及按名称、使用次数、创建时间进行升序/降序排序；重复点击同一排序按钮可切换方向。
4. 扩展支持更多 B 站内容页面：Bangumi、音频、AV 号视频、动态视频等。
5. 支持 Firefox 浏览器多身份标签页（Multi-Account Containers）。
6. 关于页面增加赞助感谢名单。

### Improved
1. 悬浮收藏按钮会使用已收藏状态样式，并显示当前内容所属的 BiliShelf 收藏夹。
2. 特殊内容页面使用对应的元数据接口识别标题、封面、作者和时间，收藏后仍可正常查询和管理。
3. 更新检查改为从 README 读取商店版本、从 GitHub 最新 Release 读取 GitHub 版本，并增加 jsDelivr、GitHub 镜像和 Atom feed 回退。

### Fixed
1. 修复当前版本被错误显示为旧版本、以及使用过时硬编码版本触发错误更新提示的问题。
2. 修复收藏时间 `favoriteAt` 属性被覆写的问题。
3. 修复 DeepSeek 官方 API 的 provider 配置。

## [1.0] - 2026-09-29

### Added
1. 卡片自定义大小
2. AI 整理功能
3. 专栏收藏功能
4. 评论收藏功能（覆盖视频页、稍后再看页面、专栏页面）
5. 定期备份提醒
6. 更新检查

### Improved
1. 优化运行速度，以及视频同步、标签同步效率
2. 优化整体 UI/UX
3. 监听设置默认开启

### Fixed
1. 修复收藏夹区域和视频区域一起滚动而不是分开滚动的问题

## [0.1.5]

- 新增批量导入关注 UP 的能力，并增加独立「关注 UP」页面
- 修复导出时已删除视频的标签残留问题
- 修复部分 WebDAV 基础问题
- 优化管理中心基础样式
- 优化收藏时自定义标签的选择体验

## [0.1.4]

- 同步导入支持全选
- 同步后的收藏夹列表按 B 站原始顺序排列
- 导出增加 `folderCount`
- 增加失效视频查询/补全能力
- 增加快捷键收藏
- 增加收藏夹合集播放
- 增加通过取消勾选移除收藏关系的能力
- 增加记忆上一次收藏夹
- 优化导出字段顺序并兼容旧版本导入
- 优化 Toast、收藏反馈和整体 UI/UX
- 移除独立后端，仅保留插件内置实现

## [0.1.3]

- 修复 Firefox 无品牌构建不可用的问题
- 版本发布开始覆盖更多浏览器渠道

## [0.1.2]

- 优化大收藏量场景下的同步策略，降低风控触发概率
- 增加页码输入跳转
- 新增 WebDAV 支持
- 增加 B 站收藏动作监听并自动同步到管理中心
- 修复悬浮窗位置记忆
- 修复批处理栏与分页栏重叠
- 修复全屏层级问题
- 修复「稍后再看」页面悬浮按钮不显示

## [0.1.1]

- 导出信息优化，支持查看视频上传日期与收藏日期
- 视频详情卡片增加：
  - UP 主空间跳转
  - 手动补全/修改视频详情信息

## [0.1.0]

- 首个公开版本发布
