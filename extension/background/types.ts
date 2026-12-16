import type { maskApiKeyStateForResponse } from "../shared/ai-provider.js";
import type {
  AiOrganizerAssignment,
  AiOrganizerConfig,
  AiOrganizerTaxonomyItem,
} from "../shared/ai-organizer.js";
import type {
  AiMeta as SharedAiMeta,
  AiProvider as SharedAiProvider,
  AiState,
  FolderAiAnalysisRecord as SharedFolderAiAnalysisRecord,
  VideoAiAnalysisRecord as SharedVideoAiAnalysisRecord,
} from "../shared/ai-state.js";
import type { FavoriteArticleRecord as SharedFavoriteArticleRecord } from "../shared/article-favorite.js";
import type { NormalizedFavoriteComment } from "../shared/comment-favorite.js";
import type {
  NormalizedFollowedUpRecord,
  StoredFollowedUpRecord,
} from "../shared/following-up.js";

export type FolderRecord = {
  id: number;
  name: string;
  description: string | null;
  groupName?: string | null;
  remoteMediaId: number | null;
  sortOrder: number;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
  origin?: "ai";
  organizerId?: string;
  taxonomyKey?: string;
};

export type VideoRecord = {
  id: number;
  bvid: string;
  title: string;
  coverUrl: string;
  uploader: string;
  uploaderSpaceUrl: string | null;
  description: string;
  partition: string;
  publishAt: number | null;
  bvidUrl: string;
  isInvalid: boolean;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
};

export type FolderItemRecord = {
  id: number;
  folderId: number;
  videoId: number;
  addedAt: number;
  origin?: "ai";
  organizerId?: string;
};

export type ArticleFolderRecord = {
  id: number;
  name: string;
  description: string | null;
  groupName?: string | null;
  sortOrder: number;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
};

export type TagRecord = {
  id: number;
  name: string;
  type: "system" | "custom";
  createdAt: number;
  archivedAt: number | null;
};

export type VideoTagRecord = {
  id: number;
  videoId: number;
  tagId: number;
};

export type FollowedUpRecord = StoredFollowedUpRecord;

export type FavoriteCommentRecord = NormalizedFavoriteComment & {
  id: number;
  savedAt: number;
  updatedAt: number;
  deletedAt: number | null;
};

export type FavoriteArticleRecord = SharedFavoriteArticleRecord & {
  id: number;
  deletedAt: number | null;
};

export type TagEnrichmentPhase =
  | "idle"
  | "running"
  | "waiting"
  | "paused"
  | "completed"
  | "failed";

export type TagEnrichmentErrorItem = {
  videoId: number;
  bvid: string;
  message: string;
  occurredAt: number;
};

export type TagEnrichmentMeta = {
  phase: TagEnrichmentPhase;
  paused: boolean;
  dismissedAt: number | null;
  selectedFolderIds: number[];
  waitingForVideoSync: boolean;
  batchSize: number;
  intervalSeconds: number;
  cursorAfterVideoId: number;
  total: number;
  totalMissing: number;
  processed: number;
  succeeded: number;
  empty: number;
  failed: number;
  tagsBound: number;
  lastBatchProcessed: number;
  lastBatchSucceeded: number;
  lastBatchEmpty: number;
  lastBatchFailed: number;
  lastBatchBound: number;
  startedAt: number | null;
  finishedAt: number | null;
  nextRunAt: number | null;
  retryAttempt: number;
  riskCount: number;
  lastRunAt: number | null;
  updatedAt: number;
  lastError: string | null;
  checkedEmptyVideoIds: number[];
  skippedVideoIds: number[];
  errors: TagEnrichmentErrorItem[];
};

export type BidirectionalSyncMeta = {
  biliToLocalEnabled: boolean;
  biliDeleteToLocalEnabled: boolean;
  localToBiliEnabled: boolean;
  updatedAt: number;
};

export type WebDavMeta = {
  enabled: boolean;
  baseUrl: string;
  username: string;
  password: string;
  remotePath: string;
  lastTestAt: number | null;
  lastTestOk: boolean;
  lastError: string | null;
  lastBackupAt: number | null;
  lastBackupFile: string | null;
  lastRestoreAt: number | null;
  updatedAt: number;
};

export type Stage3ReconcileMeta = {
  enabled: boolean;
  intervalMinutes: number;
  cursorAfterRemoteMediaId: number;
  nextRunAt: number | null;
  running: boolean;
  lastRunAt: number | null;
  lastError: string | null;
  lastRemoteMediaId: number | null;
  lastSummary: FavoritesSyncSummaryStatus;
};

export type SyncMeta = {
  tagEnrichment: TagEnrichmentMeta;
  bidirectionalSync: BidirectionalSyncMeta;
  webdav: WebDavMeta;
  stage3Reconcile: Stage3ReconcileMeta;
  favoritesJob: FavoritesSyncJobMeta;
};

export type AiProvider = SharedAiProvider;
export type AiMeta = SharedAiMeta;
export type FolderAiAnalysisRecord = SharedFolderAiAnalysisRecord;
export type VideoAiAnalysisRecord = SharedVideoAiAnalysisRecord;
export type AiSettingsResponse = ReturnType<typeof maskApiKeyStateForResponse>;

export type AiOrganizerStage =
  | "planning"
  | "classifying"
  | "ready"
  | "failed"
  | "cancelled"
  | "completed"
  | "undone";

export type AiOrganizerApplySummary = {
  foldersCreated: number;
  folderLinksAdded: number;
  folderLinksRemoved: number;
  lowConfidence: number;
};

export type AiOrganizerUndoRecord = {
  runId: string;
  previousFolders: FolderRecord[];
  previousItems: FolderItemRecord[];
  createdFolders: FolderRecord[];
  createdFolderIds: number[];
  createdItemIds: number[];
  appliedAt: number;
};

export type AiOrganizerTaskRecord = {
  version: 1;
  id: string;
  stage: AiOrganizerStage;
  paused: boolean;
  config: AiOrganizerConfig;
  sourceHash: string;
  sourceVideoIds: number[];
  sourceFolderName: string | null;
  total: number;
  skippedInvalid: number;
  previousAiRelationCount: number;
  cursor: number;
  taxonomy: AiOrganizerTaxonomyItem[];
  reviewFolderName: string;
  assignments: AiOrganizerAssignment[];
  invalidResults: number;
  provider: string;
  model: string;
  baseUrl: string;
  retryAttempt: number;
  nextRunAt: number | null;
  startedAt: number;
  updatedAt: number;
  finishedAt: number | null;
  appliedAt: number | null;
  undoneAt: number | null;
  lastError: string | null;
  snapshotKey: string;
  applySummary: AiOrganizerApplySummary | null;
  undo: AiOrganizerUndoRecord | null;
};

export type AiOrganizerSnapshotRecord = {
  version: 1;
  runId: string;
  createdAt: number;
  state: LocalState;
};

export type LocalState = {
  counters: {
    folder: number;
    articleFolder: number;
    video: number;
    folderItem: number;
    tag: number;
    videoTag: number;
    comment: number;
    article: number;
  };
  folders: FolderRecord[];
  articleFolders: ArticleFolderRecord[];
  videos: VideoRecord[];
  folderItems: FolderItemRecord[];
  tags: TagRecord[];
  videoTags: VideoTagRecord[];
  followedUps: FollowedUpRecord[];
  comments: FavoriteCommentRecord[];
  articles: FavoriteArticleRecord[];
  syncMeta: SyncMeta;
  ai: AiState;
};

export type VideoTagSummary = {
  tags: string[];
  systemTags: string[];
  customTags: string[];
};

export type LocalStateIndexes = {
  activeFoldersById: Map<number, FolderRecord>;
  activeVideoIds: Set<number>;
  videosById: Map<number, VideoRecord>;
  folderItemsByVideoId: Map<number, FolderItemRecord[]>;
  activeFolderIdsByVideoId: Map<number, Set<number>>;
  activeFolderItemCountByFolderId: Map<number, number>;
  tagSummaryByVideoId: Map<number, VideoTagSummary>;
  sortedActiveVideoIds: number[];
  sortedDeletedVideoIds: number[];
  sortedActiveVideoIdsByFolderId: Map<number, number[]>;
};

export type VideoListArgs = {
  includeDeleted: boolean;
  folderId?: number;
  tags?: string[];
  q?: string;
  title?: string;
  description?: string;
  uploader?: string;
  customTag?: string;
  systemTag?: string;
  from?: number | null;
  to?: number | null;
};

export type ApiResult = {
  ok: boolean;
  status: number;
  data?: unknown;
  error?: string;
};

export type LocalApiRequest = {
  method: string;
  path: string;
  body?: unknown;
};

export type ExtensionReleaseChannel = "chrome" | "edge" | "firefox";

export type ExtensionReleaseEntry = {
  version: string | null;
  label: string | null;
  url: string | null;
  publishedAt?: number | null;
  releaseNotes?: string | null;
  assets?: Partial<Record<ExtensionReleaseChannel, string>>;
};

export type ExtensionReleaseDocument = {
  schemaVersion: number;
  github: ExtensionReleaseEntry;
  channels: Record<ExtensionReleaseChannel, ExtensionReleaseEntry>;
};

export type ExtensionUpdateNotice = {
  previousVersion: string;
  currentVersion: string;
  installedAt: number;
};

export type ExtensionUpdateState = {
  lastCheckedAt: number;
  lastError: string | null;
  release: ExtensionReleaseDocument | null;
  notice: ExtensionUpdateNotice | null;
  autoCheckEnabled: boolean;
  ignoredVersion: string | null;
  lastNotifiedVersion: string | null;
};

export type ExtensionUpdateStatus = {
  currentVersion: string;
  channel: ExtensionReleaseChannel;
  checkedAt: number | null;
  lastError: string | null;
  storeVersion: string | null;
  storeUrl: string | null;
  githubVersion: string | null;
  githubLabel: string | null;
  githubUrl: string;
  latestVersion: string;
  latestLabel: string;
  updateAvailable: boolean;
  ignored: boolean;
  ignoredVersion: string | null;
  hasActionableUpdate: boolean;
  autoCheckEnabled: boolean;
  publishedAt: number | null;
  releaseNotes: string | null;
  downloadUrl: string | null;
  storeUpdateAvailable: boolean;
  githubUpdateAvailable: boolean;
  storePending: boolean;
  preferredSource: "store" | "github";
  preferredUrl: string;
  repositoryUrl: string;
  releasesUrl: string;
  notice: ExtensionUpdateNotice | null;
};

export type FolderPlaybackQueueItem = {
  id: number | null;
  videoId: number | null;
  bvid: string | null;
  title: string | null;
  url: string | null;
  coverUrl: string | null;
  isInvalid: boolean;
};

export type FolderPlaybackSessionRecord = {
  folderId: number;
  queue: FolderPlaybackQueueItem[];
  currentIndex: number;
  createdAt: number;
  updatedAt: number;
};

export type FolderPlaybackRequest = {
  folderId?: unknown;
  q?: unknown;
  tags?: unknown;
  filters?: unknown;
  openTab?: unknown;
};

export type FolderPlaybackCursor = {
  videoId?: unknown;
  bvid?: unknown;
};

export type SyncFetchStage = "nav" | "folders" | "folderVideos" | "followings";
export type FetchSource = "extension" | "page";

export type TabBridgePayload = {
  ok: boolean;
  status: number;
  payload?: unknown;
  error?: string;
};

export type BiliExtensionRequestOptions = {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: BodyInit | null;
};

export type FavoritesSyncSummaryStatus = {
  foldersDetected: number;
  foldersSynced: number;
  videosProcessed: number;
  videosUpserted: number;
  skippedMissingBvid: number;
  unresolvedMissingBvid: number;
  unavailableRemoteVideos: number;
  incompleteFolders: number;
  folderLinksAdded: number;
  folderLinksRemoved: number;
  tagsBound: number;
  errorCount: number;
};

export type FavoritesSyncUnresolvedItem = {
  remoteFolderId: number;
  folder: string;
  aid: number | null;
  title: string;
  reason: string;
};

export type FavoritesSyncIncompleteFolder = {
  remoteFolderId: number;
  folder: string;
  expected: number;
  observed: number;
  reason: string;
};

export type FavoritesSyncUnavailableFolder = {
  remoteFolderId: number;
  folder: string;
  expected: number;
  observed: number;
  unavailable: number;
  reason: string;
};

export type FavoritesSyncStatus = {
  running: boolean;
  startedAt: number | null;
  finishedAt: number | null;
  total: number;
  current: number;
  folderTitle: string;
  folderIndex: number;
  folderTotal: number;
  message: string;
  lastError: string | null;
  riskBlocked: boolean;
  phase: "idle" | "running" | "paused" | "waiting" | "failed" | "completed";
  nextRetryAt: number | null;
  retryAutomatic: boolean;
  retryReason: string | null;
  retryAttempt: number;
  riskCount: number;
  selectedRemoteFolderIds: number[];
  completedRemoteFolderIds: number[];
  currentFolderRemoteId: number | null;
  currentPage: number;
  resumePageByFolder: Record<string, number>;
  invalidVideosDetected: number;
  invalidVideoIds: number[];
  summary: FavoritesSyncSummaryStatus;
  errors: Array<{ folder: string; message: string }>;
  unresolvedItems: FavoritesSyncUnresolvedItem[];
  incompleteFolders: FavoritesSyncIncompleteFolder[];
  unavailableFolders: FavoritesSyncUnavailableFolder[];
};

export type FavoritesSyncJobPhase = "running" | "paused" | "waiting" | "failed";

export type FavoritesSyncRetryState = {
  attempt: number;
  nextRetryAt: number | null;
  automatic: boolean;
  reason: string | null;
  riskCount: number;
};

export type FavoritesSyncJob = {
  id: string;
  phase: FavoritesSyncJobPhase;
  selectedRemoteFolderIds: number[];
  currentFolderRemoteId: number | null;
  currentFolderTitle: string;
  currentFolderIndex: number;
  folderTotal: number;
  nextPage: number;
  seenBvidKeysByFolder: Record<string, string[]>;
  observedRowCountByFolder: Record<string, number>;
  deletionCandidatesByFolder: Record<string, string[]>;
  completedRemoteFolderIds: number[];
  startedAt: number;
  updatedAt: number;
  total: number;
  current: number;
  summary: FavoritesSyncSummaryStatus;
  invalidVideoIds: number[];
  errors: Array<{ folder: string; message: string }>;
  unresolvedItems: FavoritesSyncUnresolvedItem[];
  incompleteFolders: FavoritesSyncIncompleteFolder[];
  unavailableFolders: FavoritesSyncUnavailableFolder[];
  riskBlocked: boolean;
  lastError: string | null;
  retry: FavoritesSyncRetryState;
};

export type FavoritesSyncJobMeta = {
  active: FavoritesSyncJob | null;
  lastStatus: FavoritesSyncStatus;
  deletionCandidatesByFolder: Record<string, string[]>;
};

export type FavoritesSyncProgress = {
  total: number;
  current: number;
  folderTitle: string;
  folderIndex: number;
  folderTotal: number;
  message: string;
};

export type InvalidVideoRecoveryStatus = {
  running: boolean;
  total: number;
  current: number;
  recovered: number;
  notFound: number;
  failed: number;
  lastError: string | null;
};

export type FollowingUpImportStatus = {
  running: boolean;
  total: number;
  current: number;
  created: number;
  updated: number;
  failed: number;
  lastError: string | null;
};

export type CookieLike = { name?: unknown; value?: unknown };
export type CookiesGetAll = (
  details: { domain?: string; storeId?: string },
  callback?: (cookies: CookieLike[]) => void,
) => Promise<CookieLike[]> | void;
export type CookiesApi = {
  getAll?: CookiesGetAll;
};

export type BiliApiResponse<T> = {
  code: number;
  message?: string;
  msg?: string;
  data: T;
};

export type BiliFolderMediaListData = {
  medias?: Array<Record<string, unknown>>;
  has_more?: boolean;
  info?: {
    media_count?: number;
  };
};

export type BiliFollowingUpsListData = {
  list?: Array<Record<string, unknown>>;
  items?: Array<Record<string, unknown>>;
  cards?: Array<Record<string, unknown>>;
  total?: unknown;
};

export type ImportVideoRow = {
  bvid: string;
  title: string;
  coverUrl: string;
  uploader: string;
  uploaderSpaceUrl: string | null;
  description: string;
  publishAt: number | null;
  bvidUrl: string;
  isInvalid: boolean;
  addedAt: number;
  partition: string;
  folders: string[];
  folderGroups?: Record<string, string>;
  customTags: string[];
  systemTags: string[];
};

export type ImportCommentRow = NormalizedFavoriteComment & {
  savedAt: number;
  updatedAt: number;
};

export type ImportArticleRow = SharedFavoriteArticleRecord & {
  folderNames: string[];
  folderGroups?: Record<string, string>;
};

export type ImportFollowedUpRow = NormalizedFollowedUpRecord;

export type BackupReminderRecord = {
  lastBackupAt: number;
  lastReminderDay: string;
};
