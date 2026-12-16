import { normalizeVideoPartition } from "../shared/export-video-metadata.js";
import { invokeExtensionApi } from "../shared/extension-storage.js";
import { normalizeBiliSpaceUrl } from "../shared/library-export.js";
import {
  ALLOW_PAGE_CONTEXT_FALLBACK,
  BILI_ARCHIVE_TAGS_API,
  BILI_FETCH_TIMEOUT_MS,
  BILI_FOLDERS_API,
  BILI_META_API_GAP_JITTER_MS,
  BILI_META_API_GAP_MS,
  BILI_NAV_API,
  BILI_ORIGIN,
  BILI_VIEW_API,
  BLOCKED_SYSTEM_TAGS,
  PAGE_FETCH_MESSAGE_TYPE,
  REMOTE_FOLDERS_CACHE_TTL_MS,
} from "./constants.ts";
import {
  defaultBidirectionalSyncMeta,
  defaultFavoritesSyncJobMeta,
  defaultStage3ReconcileMeta,
  defaultTagEnrichmentMeta,
  defaultWebDavMeta,
  fetchWithTimeout,
  isRetryableStatus,
  isRiskControlError,
  normalizeBiliDeleteToLocalEnabled,
  normalizeBiliVideoUrl,
  normalizeBvidKey,
  normalizeCoverUrl,
  normalizeKey,
  normalizeText,
  now,
  parseRetryAfterMs,
  sleep,
  toAid,
  toInt,
  uniqueTextList,
} from "./helpers.ts";
import type {
  BiliApiResponse,
  BiliExtensionRequestOptions,
  CookieLike,
  CookiesApi,
  FetchSource,
  LocalState,
  SyncFetchStage,
  TabBridgePayload,
  TagRecord,
  VideoRecord,
} from "./types.ts";

export type RemoteFolder = {
  remoteId: number;
  title: string;
  mediaCount: number;
};

const biliCookieHeaderCache = new Map<
  string,
  { value: string; expiresAt: number }
>();
let nextBiliRequestAt = 0;
let biliRequestThrottleQueue: Promise<void> = Promise.resolve();
let remoteFoldersCache: { expiresAt: number; items: RemoteFolder[] } | null =
  null;

export class BiliRequestError extends Error {
  status: number;
  stage: SyncFetchStage;
  source: FetchSource;
  url: string;
  retryAfterMs: number | null;

  constructor(params: {
    status: number;
    stage: SyncFetchStage;
    source: FetchSource;
    url: string;
    message: string;
    retryAfterMs?: number | null;
  }) {
    super(params.message);
    this.name = "BiliRequestError";
    this.status = params.status;
    this.stage = params.stage;
    this.source = params.source;
    this.url = params.url;
    this.retryAfterMs = params.retryAfterMs ?? null;
  }
}

export function isBiliRequestError(error: unknown): error is BiliRequestError {
  return error instanceof BiliRequestError;
}

function stageLabel(stage: SyncFetchStage) {
  switch (stage) {
    case "nav":
      return "nav";
    case "folders":
      return "folders";
    case "folderVideos":
      return "folder-videos";
    default:
      return "unknown";
  }
}

export function toBiliRequestError(
  error: unknown,
  stage: SyncFetchStage,
  source: FetchSource,
  url: string,
) {
  if (error instanceof BiliRequestError) return error;
  return new BiliRequestError({
    status: 500,
    stage,
    source,
    url,
    message: error instanceof Error ? error.message : String(error),
  });
}

export function formatBiliRequestError(error: BiliRequestError) {
  return `[${stageLabel(error.stage)}][${error.source}] ${error.message}`;
}

function getBiliRequestGap(stage: SyncFetchStage) {
  if (stage === "folderVideos") {
    // Page loop already waits 500ms between pages, keep extra gap at 0.
    return 0;
  }
  return (
    BILI_META_API_GAP_MS +
    Math.floor(Math.random() * BILI_META_API_GAP_JITTER_MS)
  );
}

async function throttleBiliRequest(stage: SyncFetchStage) {
  const waitForTurn = biliRequestThrottleQueue;
  let release!: () => void;
  biliRequestThrottleQueue = new Promise<void>((resolve) => {
    release = resolve;
  });

  await waitForTurn;
  try {
    const nowTs = Date.now();
    const waitMs = Math.max(0, nextBiliRequestAt - nowTs);
    if (waitMs > 0) {
      await sleep(waitMs);
    }
    nextBiliRequestAt = Date.now() + getBiliRequestGap(stage);
  } finally {
    release();
  }
}

function getAllCookies(
  api: CookiesApi,
  details: { domain?: string; storeId?: string },
): Promise<CookieLike[]> {
  return new Promise<CookieLike[]>((resolve, reject) => {
    const getAll = api.getAll;
    if (!getAll) {
      resolve([]);
      return;
    }
    let settled = false;
    const finish = (cookies: unknown) => {
      if (settled) return;
      settled = true;
      resolve(Array.isArray(cookies) ? cookies : []);
    };

    try {
      const maybePromise = getAll.call(api, details, (cookies) => {
        void (
          globalThis as { chrome?: { runtime?: { lastError?: unknown } } }
        ).chrome?.runtime?.lastError;
        finish(cookies);
      });
      if (
        maybePromise &&
        typeof (maybePromise as Promise<CookieLike[]>).then === "function"
      ) {
        (maybePromise as Promise<CookieLike[]>)
          .then((cookies) => finish(cookies))
          .catch((error) => {
            if (settled) return;
            settled = true;
            reject(error);
          });
      }
    } catch (error) {
      if (settled) return;
      settled = true;
      reject(error);
    }
  });
}

async function findBilibiliTabContext() {
  const tabs = await invokeExtensionApi<chrome.tabs.Tab[] | undefined>(
    chrome.tabs,
    "query",
    [{ url: ["https://*.bilibili.com/*", "http://*.bilibili.com/*"] }],
  );
  const list = Array.isArray(tabs) ? tabs : [];
  return (
    list.find((tab) => tab.active && typeof tab.id === "number") ??
    list.find((tab) => typeof tab.id === "number") ??
    null
  );
}

async function getActiveBilibiliCookieStoreId() {
  try {
    const tab = await findBilibiliTabContext();
    const storeId = (tab as { cookieStoreId?: unknown } | null)?.cookieStoreId;
    return typeof storeId === "string" && storeId.trim() ? storeId.trim() : "";
  } catch {
    return "";
  }
}

export async function getBiliCookieHeader(forceRefresh = false) {
  const nowTs = Date.now();
  const storeId = await getActiveBilibiliCookieStoreId();
  const cacheKey = storeId || "default";
  const cached = biliCookieHeaderCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > nowTs) return cached.value;

  const cookiesApi =
    (globalThis as { chrome?: { cookies?: { getAll?: CookiesApi["getAll"] } } })
      .chrome?.cookies ??
    (
      globalThis as {
        browser?: { cookies?: { getAll?: CookiesApi["getAll"] } };
      }
    ).browser?.cookies;
  if (!cookiesApi?.getAll) {
    return "";
  }

  const cookies = await getAllCookies(
    cookiesApi,
    storeId ? { domain: "bilibili.com", storeId } : { domain: "bilibili.com" },
  );
  const validPairs = cookies
    .map((item) => ({
      name: normalizeText(item.name),
      value: normalizeText(item.value),
    }))
    .filter((item) => item.name && item.value);
  const hasSessData = validPairs.some((item) => item.name === "SESSDATA");
  if (!hasSessData) {
    return "";
  }

  const header = validPairs
    .map((item) => `${item.name}=${item.value}`)
    .join("; ");
  biliCookieHeaderCache.set(cacheKey, {
    value: header,
    expiresAt: nowTs + 90_000,
  });
  return header;
}

async function sendMessageToTab<T = unknown>(
  tabId: number,
  message: unknown,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      const runtimeError = chrome.runtime.lastError;
      if (runtimeError) {
        reject(
          new Error(runtimeError.message || "Failed to communicate with tab"),
        );
        return;
      }
      resolve((response ?? null) as T);
    });
  });
}

function isMissingReceiverError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return (
    message.includes("Receiving end does not exist") ||
    message.includes("Could not establish connection")
  );
}

export async function injectSyncBridgeScript(tabId: number) {
  if (typeof chrome.scripting?.executeScript === "function") {
    await invokeExtensionApi(chrome.scripting, "executeScript", [
      {
        target: { tabId },
        files: ["content-scripts/sync-bridge.js"],
      },
    ]);
    return;
  }

  const tabsApi =
    (
      globalThis as {
        browser?: { tabs?: { executeScript?: (...args: unknown[]) => unknown } };
      }
    ).browser?.tabs ??
    (chrome.tabs as
      | (typeof chrome.tabs & {
          executeScript?: (...args: unknown[]) => unknown;
        })
      | undefined);
  if (tabsApi?.executeScript) {
    await invokeExtensionApi(tabsApi, "executeScript", [
      tabId,
      { file: "content-scripts/sync-bridge.js" },
    ]);
    return;
  }

  throw new Error("chrome.scripting is unavailable");
}

async function findBilibiliTabId() {
  const tab = await findBilibiliTabContext();
  return typeof tab?.id === "number" ? tab.id : null;
}

async function fetchBiliJsonViaPageContext<T>(
  url: string,
  stage: SyncFetchStage,
): Promise<T> {
  const tabId = await findBilibiliTabId();
  if (!tabId) {
    throw new BiliRequestError({
      status: 428,
      stage,
      source: "page",
      url,
      message:
        "No Bilibili tab found for page-context request. Open any Bilibili page and retry.",
    });
  }

  let result: TabBridgePayload;
  try {
    result = await sendMessageToTab<TabBridgePayload>(tabId, {
      type: PAGE_FETCH_MESSAGE_TYPE,
      url,
    });
  } catch (error) {
    if (!isMissingReceiverError(error)) {
      throw new BiliRequestError({
        status: 403,
        stage,
        source: "page",
        url,
        message: error instanceof Error ? error.message : String(error),
      });
    }
    try {
      await injectSyncBridgeScript(tabId);
    } catch (injectError) {
      throw new BiliRequestError({
        status: 403,
        stage,
        source: "page",
        url,
        message:
          injectError instanceof Error
            ? injectError.message
            : "Failed to inject page bridge script",
      });
    }
    result = await sendMessageToTab<TabBridgePayload>(tabId, {
      type: PAGE_FETCH_MESSAGE_TYPE,
      url,
    });
  }

  if (!result || result.ok !== true) {
    const status = Number(result?.status ?? 500);
    const errorMessage =
      normalizeText(result?.error) ||
      `Bilibili page-context request failed (${status})`;
    throw new BiliRequestError({
      status,
      stage,
      source: "page",
      url,
      message: errorMessage,
    });
  }

  const payload = result.payload as BiliApiResponse<T>;
  if (!payload || typeof payload !== "object") {
    throw new BiliRequestError({
      status: Number(result.status || 500),
      stage,
      source: "page",
      url,
      message: "Bilibili page-context response is invalid",
    });
  }

  if (payload.code !== 0) {
    throw new BiliRequestError({
      status: Number(result.status || 500),
      stage,
      source: "page",
      url,
      message:
        payload.message || payload.msg || "Bilibili API returned non-zero code",
    });
  }

  return payload.data;
}

export async function fetchBiliJsonByExtension<T>(
  url: string,
  stage: SyncFetchStage,
  options: BiliExtensionRequestOptions = {},
): Promise<T> {
  const maxAttempts = stage === "folderVideos" ? 1 : 3;
  let lastError: BiliRequestError | null = null;
  let manualCookieHeader = await getBiliCookieHeader();
  if (!manualCookieHeader) {
    throw new BiliRequestError({
      status: 401,
      stage,
      source: "extension",
      url,
      message:
        "SESSDATA cookie is missing. Please login to Bilibili in this browser.",
    });
  }
  let allowManualCookieHeader = true;
  const method = options.method ?? "GET";

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const headers: Record<string, string> = {
        Accept: "application/json, text/plain, */*",
        Referer: `${BILI_ORIGIN}/`,
        Origin: BILI_ORIGIN,
      };
      if (options.headers) {
        for (const [key, value] of Object.entries(options.headers)) {
          headers[key] = value;
        }
      }
      if (allowManualCookieHeader && manualCookieHeader) {
        headers.Cookie = manualCookieHeader;
      }
      await throttleBiliRequest(stage);
      const response = await fetchWithTimeout(
        url,
        {
          method,
          credentials: "include",
          headers,
          body: options.body ?? undefined,
        },
        BILI_FETCH_TIMEOUT_MS,
      );

      if (!response.ok) {
        const retryAfterMs = parseRetryAfterMs(
          response.headers.get("Retry-After"),
        );
        if (response.status === 401 || response.status === 403) {
          manualCookieHeader = await getBiliCookieHeader(true);
        }
        if (response.status === 412) {
          throw new BiliRequestError({
            status: response.status,
            stage,
            source: "extension",
            url,
            message: `Bilibili API request failed (${response.status})`,
            retryAfterMs,
          });
        }
        if (attempt < maxAttempts && isRetryableStatus(response.status)) {
          const backoff = 420 * attempt + Math.floor(Math.random() * 240);
          await sleep(backoff);
          continue;
        }
        throw new BiliRequestError({
          status: response.status,
          stage,
          source: "extension",
          url,
          message: `Bilibili API request failed (${response.status})`,
          retryAfterMs,
        });
      }

      const payload = (await response.json()) as BiliApiResponse<T>;
      if (payload.code !== 0) {
        throw new BiliRequestError({
          status: payload.code === -412 ? 412 : response.status,
          stage,
          source: "extension",
          url,
          message:
            payload.message ||
            payload.msg ||
            "Bilibili API returned non-zero code",
        });
      }

      return payload.data;
    } catch (error) {
      const rawMessage =
        error instanceof Error ? error.message : String(error ?? "");
      if (
        allowManualCookieHeader &&
        rawMessage.toLowerCase().includes("unsafe header") &&
        rawMessage.toLowerCase().includes("cookie")
      ) {
        allowManualCookieHeader = false;
        if (attempt < maxAttempts) continue;
      }
      const timeoutLike = rawMessage.toLowerCase().includes("timeout");
      lastError = timeoutLike
        ? new BiliRequestError({
            status: 504,
            stage,
            source: "extension",
            url,
            message: "Bilibili API request timeout",
          })
        : toBiliRequestError(error, stage, "extension", url);
      if (lastError.status === 412) {
        break;
      }
      if (attempt < maxAttempts) {
        const backoff = 420 * attempt + Math.floor(Math.random() * 240);
        await sleep(backoff);
        continue;
      }
    }
  }

  throw (
    lastError ||
    new BiliRequestError({
      status: 500,
      stage,
      source: "extension",
      url,
      message: "Bilibili API request failed",
    })
  );
}

export async function fetchBiliJson<T>(
  url: string,
  stage: SyncFetchStage,
): Promise<T> {
  let extErr: BiliRequestError | null = null;
  try {
    return await fetchBiliJsonByExtension<T>(url, stage);
  } catch (extensionError) {
    extErr = toBiliRequestError(extensionError, stage, "extension", url);
  }

  if (!ALLOW_PAGE_CONTEXT_FALLBACK) {
    throw (
      extErr ||
      new BiliRequestError({
        status: 500,
        stage,
        source: "extension",
        url,
        message: "Bilibili API request failed",
      })
    );
  }
  if (extErr.status === 412 || extErr.status === 401) {
    throw extErr;
  }

  try {
    return await fetchBiliJsonViaPageContext<T>(url, stage);
  } catch (pageError) {
    const pageErr = toBiliRequestError(pageError, stage, "page", url);
    if (!extErr) {
      throw pageErr;
    }
    throw new BiliRequestError({
      status: pageErr.status || extErr.status,
      stage,
      source: pageErr.source,
      url,
      message: `${formatBiliRequestError(extErr)} | fallback failed: ${formatBiliRequestError(pageErr)}`,
    });
  }
}

function pickRemoteFolderId(raw: Record<string, unknown>) {
  const id = toInt(raw.id ?? raw.media_id ?? 0, 0);
  return id > 0 ? id : 0;
}

export async function fetchRemoteFoldersFromBilibili(forceRefresh = false) {
  const nowTs = Date.now();
  if (
    !forceRefresh &&
    remoteFoldersCache &&
    remoteFoldersCache.expiresAt > nowTs
  ) {
    return remoteFoldersCache.items;
  }

  const nav = await fetchBiliJson<{ isLogin?: boolean; mid?: number }>(
    BILI_NAV_API,
    "nav",
  );
  const mid = toInt(nav.mid ?? 0, 0);
  if (!nav.isLogin || mid <= 0) {
    throw new Error("Please login to Bilibili in current browser first");
  }

  const folderData = await fetchBiliJson<{
    list?: Array<Record<string, unknown>>;
  }>(`${BILI_FOLDERS_API}?up_mid=${mid}`, "folders");
  const items = (folderData.list ?? [])
    .map((item) => ({
      remoteId: pickRemoteFolderId(item),
      title: normalizeText(item.title),
      mediaCount: toInt(
        (item as { media_count?: unknown }).media_count ?? 0,
        0,
      ),
    }))
    .filter((item) => item.remoteId > 0 && item.title) as RemoteFolder[];
  remoteFoldersCache = {
    items,
    expiresAt: nowTs + REMOTE_FOLDERS_CACHE_TTL_MS,
  };
  return items;
}

export async function resolveFavoriteMediaBvid(
  media: Record<string, unknown>,
): Promise<{
  bvid: string;
  aid: number | null;
  reason: string | null;
  riskBlocked: boolean;
  error?: unknown;
}> {
  const directBvid = normalizeText(media.bvid ?? media.bv_id);
  const aid = toAid(media.id ?? media.aid);
  if (directBvid) {
    return {
      bvid: directBvid,
      aid: aid || null,
      reason: null as string | null,
      riskBlocked: false,
    };
  }
  if (!aid) {
    return {
      bvid: "",
      aid: null,
      reason: "Remote favorite has neither BV id nor aid",
      riskBlocked: false,
    };
  }
  try {
    const detail = await fetchBiliJson<Record<string, unknown>>(
      `${BILI_VIEW_API}?aid=${encodeURIComponent(String(aid))}`,
      "folderVideos",
    );
    const resolvedBvid = normalizeText(detail.bvid);
    if (resolvedBvid) {
      return {
        bvid: resolvedBvid,
        aid,
        reason: null as string | null,
        riskBlocked: false,
      };
    }
    return {
      bvid: "",
      aid,
      reason: "Bilibili view response did not include a BV id",
      riskBlocked: false,
    };
  } catch (error) {
    return {
      bvid: "",
      aid,
      reason: isBiliRequestError(error)
        ? formatBiliRequestError(error)
        : error instanceof Error
          ? error.message
          : String(error),
      riskBlocked: isBiliRequestError(error)
        ? error.status === 412 ||
          isRiskControlError(formatBiliRequestError(error))
        : isRiskControlError(
            error instanceof Error ? error.message : String(error),
          ),
      error,
    };
  }
}

export function upsertVideoFromRemoteDetail(
  state: LocalState,
  detail: Record<string, unknown>,
) {
  const bvid = normalizeText(detail?.bvid);
  if (!bvid) return null;
  const timestamp = now();
  const existing = state.videos.find(
    (video) => normalizeBvidKey(video.bvid) === normalizeBvidKey(bvid),
  );
  const publishAtRaw = toInt(detail?.pubdate, 0);
  const publishAt = publishAtRaw > 0 ? publishAtRaw * 1000 : null;
  const partition = normalizeVideoPartition(detail?.tname);
  const owner = (detail?.owner || {}) as { name?: unknown; mid?: unknown };
  const uploader = normalizeText(owner.name) || "Unknown uploader";
  const uploaderMid = toInt(owner.mid, 0);
  const video: VideoRecord = existing || {
    id: state.counters.video++,
    bvid,
    title: normalizeText(detail?.title) || bvid,
    coverUrl: normalizeCoverUrl(detail?.pic),
    uploader,
    uploaderSpaceUrl: normalizeBiliSpaceUrl(uploaderMid),
    description: normalizeText(detail?.desc),
    partition,
    publishAt,
    bvidUrl: normalizeBiliVideoUrl("", bvid),
    isInvalid: false,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  video.bvid = bvid;
  video.title = normalizeText(detail?.title) || bvid;
  video.coverUrl = normalizeCoverUrl(detail?.pic);
  video.uploader = uploader;
  video.uploaderSpaceUrl = normalizeBiliSpaceUrl(uploaderMid);
  video.description = normalizeText(detail?.desc);
  video.partition = partition;
  video.publishAt = publishAt;
  video.bvidUrl = normalizeBiliVideoUrl("", bvid);
  video.isInvalid = false;
  video.deletedAt = null;
  video.updatedAt = timestamp;

  if (!existing) {
    state.videos.push(video);
  }
  return video;
}

export function extractMediaTagNames(media: Record<string, unknown>) {
  const names: string[] = [];
  const fromPayload = Array.isArray(media.tags) ? media.tags : [];
  for (const rawTag of fromPayload) {
    const candidate =
      typeof rawTag === "string"
        ? rawTag
        : ((
            rawTag as { tag_name?: string; tag_name_v2?: string; name?: string }
          ).tag_name ??
          (rawTag as { tag_name?: string; tag_name_v2?: string; name?: string })
            .tag_name_v2 ??
          (rawTag as { tag_name?: string; tag_name_v2?: string; name?: string })
            .name);
    const tagName = normalizeText(candidate);
    if (!tagName) continue;
    const lowered = tagName.toLowerCase();
    if (BLOCKED_SYSTEM_TAGS.has(lowered)) continue;
    if (!names.some((item) => normalizeKey(item) === lowered)) {
      names.push(tagName);
    }
  }

  const partition = normalizeText(media.tname);
  if (partition && !BLOCKED_SYSTEM_TAGS.has(partition.toLowerCase())) {
    if (!names.some((item) => normalizeKey(item) === normalizeKey(partition))) {
      names.push(partition);
    }
  }

  return names;
}

export async function fetchArchiveTagNames(bvid: string) {
  const data = await fetchBiliJson<Array<Record<string, unknown>>>(
    `${BILI_ARCHIVE_TAGS_API}?bvid=${encodeURIComponent(bvid)}`,
    "folderVideos",
  );
  const names = (Array.isArray(data) ? data : [])
    .map((item) =>
      normalizeText(
        (item as { tag_name?: string; tag_name_v2?: string; name?: string })
          .tag_name ??
          (item as { tag_name?: string; tag_name_v2?: string; name?: string })
            .tag_name_v2 ??
          (item as { tag_name?: string; tag_name_v2?: string; name?: string })
            .name,
      ),
    )
    .filter(Boolean)
    .filter((name) => !BLOCKED_SYSTEM_TAGS.has(name.toLowerCase()));
  return uniqueTextList(names);
}

export function ensureSystemTagByName(state: LocalState, rawName: unknown) {
  const name = normalizeText(rawName);
  if (!name) return null;
  if (BLOCKED_SYSTEM_TAGS.has(name.toLowerCase())) return null;

  const existing = state.tags.find(
    (tag) =>
      tag.archivedAt === null && normalizeKey(tag.name) === normalizeKey(name),
  );
  if (existing) return existing;

  const created: TagRecord = {
    id: state.counters.tag++,
    name,
    type: "system",
    createdAt: now(),
    archivedAt: null,
  };
  state.tags.push(created);
  return created;
}

export function getSystemTagIdSet(state: LocalState) {
  return new Set(
    state.tags
      .filter((tag) => tag.archivedAt === null && tag.type === "system")
      .map((tag) => tag.id),
  );
}

export function getVideoIdSetWithSystemTags(state: LocalState) {
  const systemTagIds = getSystemTagIdSet(state);
  return new Set(
    state.videoTags
      .filter((relation) => systemTagIds.has(relation.tagId))
      .map((relation) => relation.videoId),
  );
}

export function ensureTagEnrichmentMeta(state: LocalState) {
  if (!state.syncMeta) {
    state.syncMeta = {
      tagEnrichment: defaultTagEnrichmentMeta(),
      bidirectionalSync: defaultBidirectionalSyncMeta(),
      webdav: defaultWebDavMeta(),
      stage3Reconcile: defaultStage3ReconcileMeta(),
      favoritesJob: defaultFavoritesSyncJobMeta(),
    };
  }
  if (!state.syncMeta.tagEnrichment) {
    state.syncMeta.tagEnrichment = defaultTagEnrichmentMeta();
  }
  if (!state.syncMeta.webdav) {
    state.syncMeta.webdav = defaultWebDavMeta();
  }
  if (!state.syncMeta.stage3Reconcile) {
    state.syncMeta.stage3Reconcile = defaultStage3ReconcileMeta();
  }
  return state.syncMeta.tagEnrichment;
}

export function ensureBidirectionalSyncMeta(state: LocalState) {
  if (!state.syncMeta) {
    state.syncMeta = {
      tagEnrichment: defaultTagEnrichmentMeta(),
      bidirectionalSync: defaultBidirectionalSyncMeta(),
      webdav: defaultWebDavMeta(),
      stage3Reconcile: defaultStage3ReconcileMeta(),
      favoritesJob: defaultFavoritesSyncJobMeta(),
    };
  }
  if (!state.syncMeta.bidirectionalSync) {
    state.syncMeta.bidirectionalSync = defaultBidirectionalSyncMeta();
  }
  state.syncMeta.bidirectionalSync.biliDeleteToLocalEnabled =
    normalizeBiliDeleteToLocalEnabled(
      state.syncMeta.bidirectionalSync.biliDeleteToLocalEnabled,
    );
  if (!state.syncMeta.webdav) {
    state.syncMeta.webdav = defaultWebDavMeta();
  }
  if (!state.syncMeta.stage3Reconcile) {
    state.syncMeta.stage3Reconcile = defaultStage3ReconcileMeta();
  }
  // Local->Bilibili write-back has been retired; keep it hard-disabled in persisted state.
  state.syncMeta.bidirectionalSync.localToBiliEnabled = false;
  return state.syncMeta.bidirectionalSync;
}
