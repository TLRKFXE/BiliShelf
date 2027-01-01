import {
  fetchRemoteFoldersFromBilibili,
  getBiliCookieHeader,
  type RemoteFolder,
} from "./bili-client.ts";
import { normalizeText, now, sleep } from "./helpers.ts";
import { readState, withState } from "./state.ts";
import type { FolderRecord, LocalState, VideoRecord } from "./types.ts";

const XOR_CODE = 23442827791579n;
const MASK_CODE = 2251799813685247n;
const BASE = 58n;
const ALPHABET = "FcwAPNKTMug3GV5Lj7EJnHpWsx4tb8haYeviqBz6rkCy12mUSDQX9RdoZf";
const CHAR_MAP = new Map<string, bigint>(
  Array.from(ALPHABET).map((ch, idx) => [ch, BigInt(idx)]),
);

function bv2av(bvid: string): number | null {
  const trimmed = bvid.trim();
  if (trimmed.length !== 12 || !trimmed.startsWith("BV1")) return null;
  const chars = Array.from(trimmed);
  [chars[3], chars[9]] = [chars[9], chars[3]];
  [chars[4], chars[7]] = [chars[7], chars[4]];
  let tmp = 0n;
  for (let i = 3; i < chars.length; i += 1) {
    const val = CHAR_MAP.get(chars[i]);
    if (val === undefined) return null;
    tmp = tmp * BASE + val;
  }
  return Number((tmp & MASK_CODE) ^ XOR_CODE);
}

function parseCookieValue(cookieHeader: string, name: string): string {
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return part.slice(idx + 1).trim();
  }
  return "";
}

async function getBiliWriteAuth() {
  const cookieHeader = await getBiliCookieHeader(true);
  if (!cookieHeader) {
    throw new Error("未检测到 B 站登录态，请先在当前浏览器登录 bilibili.com。");
  }
  const csrf = parseCookieValue(cookieHeader, "bili_jct");
  const midRaw = parseCookieValue(cookieHeader, "DedeUserID");
  const mid = Number.parseInt(midRaw, 10);
  if (!csrf || !Number.isFinite(mid) || mid <= 0) {
    throw new Error("B 站登录凭证不完整（缺少 bili_jct 或 DedeUserID），请刷新 B 站页面后重试。");
  }
  return { cookieHeader, csrf, mid };
}

export type PushFolderPreviewItem = {
  folderId: number;
  name: string;
  description: string;
  action: "create" | "reuse";
  remoteMediaId: number | null;
  videoCount: number;
};

export type PushPreviewResult = {
  onlineFolderCount: number;
  totalMoves: number;
  totalFoldersToCreate: number;
  totalFoldersToReuse: number;
  totalBatches: number;
  estimatedSeconds: number;
  folders: PushFolderPreviewItem[];
};

export type PushToBiliPhase =
  | "idle"
  | "running"
  | "completed"
  | "stopped"
  | "failed";

export type PushToBiliStatus = {
  phase: PushToBiliPhase;
  isPublic: boolean;
  includeReview: boolean;
  totalFoldersToCreate: number;
  createdFolders: number;
  totalVideos: number;
  movedVideos: number;
  totalBatches: number;
  doneBatches: number;
  failedBatches: number;
  currentFolderName: string;
  lastError: string | null;
  startedAt: number | null;
  finishedAt: number | null;
};

type PlannedMove = {
  srcMediaId: number;
  tarFolderId: number;
  tarName: string;
  tarDesc: string;
  bvid: string;
  aid: number;
};

let pushStopRequested = false;
let pushRunPromise: Promise<void> | null = null;
let pushStatus: PushToBiliStatus = {
  phase: "idle",
  isPublic: false,
  includeReview: false,
  totalFoldersToCreate: 0,
  createdFolders: 0,
  totalVideos: 0,
  movedVideos: 0,
  totalBatches: 0,
  doneBatches: 0,
  failedBatches: 0,
  currentFolderName: "",
  lastError: null,
  startedAt: null,
  finishedAt: null,
};

export function getPushToBilibiliStatus(): PushToBiliStatus {
  return { ...pushStatus };
}

function buildPushPlanFromState(
  state: LocalState,
  onlineFolders: RemoteFolder[],
  options: { includeReview: boolean; selectedFolderIds?: number[]; batchSize?: number },
) {
  const batchSize = Math.min(20, Math.max(1, options.batchSize ?? 10));
  const selectedSet =
    Array.isArray(options.selectedFolderIds) && options.selectedFolderIds.length > 0
      ? new Set(options.selectedFolderIds)
      : null;

  const onlineByName = new Map<string, number>();
  for (const rf of onlineFolders) {
    onlineByName.set(normalizeText(rf.title), rf.remoteId);
  }

  const folders = new Map<number, FolderRecord>();
  for (const f of state.folders) {
    if (!f.deletedAt) folders.set(f.id, f);
  }

  const videos = new Map<number, VideoRecord>();
  for (const v of state.videos) {
    if (!v.deletedAt && !v.isInvalid) videos.set(v.id, v);
  }

  const vidSources = new Map<number, Array<{ folder: FolderRecord; remoteId: number }>>();
  const vidTargets = new Map<number, FolderRecord[]>();

  for (const item of state.folderItems) {
    const f = folders.get(item.folderId);
    const v = videos.get(item.videoId);
    if (!f || !v) continue;
    const fname = normalizeText(f.name);
    const resolvedRemoteId = f.remoteMediaId ?? onlineByName.get(fname) ?? null;

    if (resolvedRemoteId && f.origin !== "ai") {
      const list = vidSources.get(v.id) ?? [];
      list.push({ folder: f, remoteId: resolvedRemoteId });
      vidSources.set(v.id, list);
    } else {
      if (!options.includeReview && (fname === "待确认" || fname === "Review")) {
        continue;
      }
      const list = vidTargets.get(v.id) ?? [];
      list.push(f);
      vidTargets.set(v.id, list);
    }
  }

  const moves: PlannedMove[] = [];
  for (const [vid, targetList] of vidTargets.entries()) {
    const v = videos.get(vid);
    if (!v) continue;
    const aid = bv2av(v.bvid);
    if (!aid) continue;

    const sources = vidSources.get(vid);
    if (!sources || sources.length === 0) continue;
    const src =
      sources.find((s) => normalizeText(s.folder.name) === "默认收藏夹") ??
      sources[0];

    const target = targetList[0];
    if (!target) continue;
    if (selectedSet && !selectedSet.has(target.id)) continue;

    const tarName = normalizeText(target.name).slice(0, 20);
    if (!tarName || tarName === normalizeText(src.folder.name)) continue;

    const existingTarRemoteId =
      target.remoteMediaId ?? onlineByName.get(tarName) ?? null;
    if (existingTarRemoteId && existingTarRemoteId === src.remoteId) continue;

    moves.push({
      srcMediaId: src.remoteId,
      tarFolderId: target.id,
      tarName,
      tarDesc: normalizeText(target.description ?? "").slice(0, 200),
      bvid: v.bvid,
      aid,
    });
  }

  const grouped = new Map<
    string,
    {
      folderId: number;
      name: string;
      description: string;
      remoteMediaId: number | null;
      items: PlannedMove[];
    }
  >();

  for (const m of moves) {
    let entry = grouped.get(m.tarName);
    if (!entry) {
      const f = folders.get(m.tarFolderId);
      const remoteId = f?.remoteMediaId ?? onlineByName.get(m.tarName) ?? null;
      entry = {
        folderId: m.tarFolderId,
        name: m.tarName,
        description: m.tarDesc,
        remoteMediaId: remoteId,
        items: [],
      };
      grouped.set(m.tarName, entry);
    }
    entry.items.push(m);
  }

  let totalBatches = 0;
  let totalFoldersToCreate = 0;
  let totalFoldersToReuse = 0;
  const folderSummaries: PushFolderPreviewItem[] = [];

  for (const entry of grouped.values()) {
    const action: "create" | "reuse" = entry.remoteMediaId ? "reuse" : "create";
    if (action === "create") totalFoldersToCreate += 1;
    else totalFoldersToReuse += 1;

    const bySrc = new Map<number, number>();
    for (const it of entry.items) {
      bySrc.set(it.srcMediaId, (bySrc.get(it.srcMediaId) ?? 0) + 1);
    }
    for (const cnt of bySrc.values()) {
      totalBatches += Math.ceil(cnt / batchSize);
    }

    folderSummaries.push({
      folderId: entry.folderId,
      name: entry.name,
      description: entry.description,
      action,
      remoteMediaId: entry.remoteMediaId,
      videoCount: entry.items.length,
    });
  }

  folderSummaries.sort((a, b) => b.videoCount - a.videoCount);
  const estimatedSeconds = Math.round(totalFoldersToCreate * 2.8 + totalBatches * 4.0);

  return {
    preview: {
      onlineFolderCount: onlineFolders.length,
      totalMoves: moves.length,
      totalFoldersToCreate,
      totalFoldersToReuse,
      totalBatches,
      estimatedSeconds,
      folders: folderSummaries,
    } satisfies PushPreviewResult,
    grouped,
    batchSize,
  };
}

export async function previewPushToBilibili(options: {
  includeReview?: boolean;
  selectedFolderIds?: number[];
}): Promise<PushPreviewResult> {
  const [state, onlineFolders] = await Promise.all([
    readState(),
    fetchRemoteFoldersFromBilibili(true),
  ]);
  const { preview } = buildPushPlanFromState(state, onlineFolders, {
    includeReview: Boolean(options.includeReview),
    selectedFolderIds: options.selectedFolderIds,
  });
  return preview;
}

async function createOnlineFolder(
  title: string,
  intro: string,
  csrf: string,
  isPublic: boolean,
): Promise<number> {
  const body = new URLSearchParams({
    title: title.slice(0, 20),
    intro: intro.slice(0, 200),
    privacy: isPublic ? "0" : "1",
    csrf,
  });
  const resp = await fetch("https://api.bilibili.com/x/v3/fav/folder/add", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    },
    body: body.toString(),
  });
  if (resp.status === 412) {
    throw new Error("触发 B 站 412 风控，已自动停止，请等待 10–15 分钟后重试。");
  }
  const data = (await resp.json()) as {
    code?: number;
    message?: string;
    data?: { id?: number };
  };
  if (data.code !== 0 || !data.data?.id) {
    throw new Error(
      `创建收藏夹「${title}」失败 (code=${data.code}): ${data.message || "未知错误"}`,
    );
  }
  return Number(data.data.id);
}

async function moveOnlineBatch(
  srcMediaId: number,
  tarMediaId: number,
  aids: number[],
  mid: number,
  csrf: string,
): Promise<{ ok: boolean; code: number; message: string }> {
  const body = new URLSearchParams({
    src_media_id: String(srcMediaId),
    tar_media_id: String(tarMediaId),
    mid: String(mid),
    resources: aids.map((aid) => `${aid}:2`).join(","),
    platform: "web",
    csrf,
  });
  const resp = await fetch("https://api.bilibili.com/x/v3/fav/resource/move", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    },
    body: body.toString(),
  });
  if (resp.status === 412) {
    return { ok: false, code: 412, message: "HTTP 412 风控拦截" };
  }
  const data = (await resp.json()) as { code?: number; message?: string };
  const code = Number(data.code ?? -1);
  return { ok: code === 0, code, message: String(data.message ?? "") };
}

function randomDelayMs(minMs: number, maxMs: number) {
  return Math.floor(minMs + Math.random() * (maxMs - minMs));
}

export async function startPushToBilibili(options: {
  isPublic?: boolean;
  includeReview?: boolean;
  selectedFolderIds?: number[];
}): Promise<PushToBiliStatus> {
  if (pushRunPromise && pushStatus.phase === "running") {
    return getPushToBilibiliStatus();
  }

  const { csrf, mid } = await getBiliWriteAuth();
  const [state, onlineFolders] = await Promise.all([
    readState(),
    fetchRemoteFoldersFromBilibili(true),
  ]);
  const { preview, grouped, batchSize } = buildPushPlanFromState(
    state,
    onlineFolders,
    {
      includeReview: Boolean(options.includeReview),
      selectedFolderIds: options.selectedFolderIds,
    },
  );

  pushStopRequested = false;
  pushStatus = {
    phase: preview.totalMoves === 0 ? "completed" : "running",
    isPublic: Boolean(options.isPublic),
    includeReview: Boolean(options.includeReview),
    totalFoldersToCreate: preview.totalFoldersToCreate,
    createdFolders: 0,
    totalVideos: preview.totalMoves,
    movedVideos: 0,
    totalBatches: preview.totalBatches,
    doneBatches: 0,
    failedBatches: 0,
    currentFolderName: "",
    lastError: null,
    startedAt: now(),
    finishedAt: preview.totalMoves === 0 ? now() : null,
  };

  if (preview.totalMoves === 0) {
    return getPushToBilibiliStatus();
  }

  pushRunPromise = (async () => {
    try {
      const targetIds = new Map<string, number>();

      // 1. Create missing folders and write back remoteMediaId
      for (const summary of preview.folders) {
        if (pushStopRequested) {
          pushStatus.phase = "stopped";
          pushStatus.finishedAt = now();
          return;
        }
        if (summary.remoteMediaId) {
          targetIds.set(summary.name, summary.remoteMediaId);
          continue;
        }
        pushStatus.currentFolderName = `创建: ${summary.name}`;
        const newId = await createOnlineFolder(
          summary.name,
          summary.description,
          csrf,
          Boolean(options.isPublic),
        );
        targetIds.set(summary.name, newId);
        pushStatus.createdFolders += 1;

        await withState((draft) => {
          const f = draft.folders.find((item) => item.id === summary.folderId);
          if (f) {
            f.remoteMediaId = newId;
            f.updatedAt = now();
          }
          return true;
        }, true);

        await sleep(randomDelayMs(2200, 3500));
      }

      // 2. Move videos batch by batch
      for (const summary of preview.folders) {
        if (pushStopRequested) {
          pushStatus.phase = "stopped";
          pushStatus.finishedAt = now();
          return;
        }
        const tarId = targetIds.get(summary.name);
        const entry = grouped.get(summary.name);
        if (!tarId || !entry) continue;

        pushStatus.currentFolderName = summary.name;
        const bySrc = new Map<number, PlannedMove[]>();
        for (const item of entry.items) {
          const arr = bySrc.get(item.srcMediaId) ?? [];
          arr.push(item);
          bySrc.set(item.srcMediaId, arr);
        }

        for (const [srcId, srcItems] of bySrc.entries()) {
          for (let i = 0; i < srcItems.length; i += batchSize) {
            if (pushStopRequested) {
              pushStatus.phase = "stopped";
              pushStatus.finishedAt = now();
              return;
            }
            const chunk = srcItems.slice(i, i + batchSize);
            const res = await moveOnlineBatch(
              srcId,
              tarId,
              chunk.map((c) => c.aid),
              mid,
              csrf,
            );
            pushStatus.doneBatches += 1;
            if (res.ok) {
              pushStatus.movedVideos += chunk.length;
            } else {
              pushStatus.failedBatches += 1;
              pushStatus.lastError = `「${summary.name}」移动失败 (code=${res.code}): ${res.message}`;
              if ([412, -352, -412, -509].includes(res.code)) {
                pushStatus.phase = "failed";
                pushStatus.finishedAt = now();
                return;
              }
            }
            await sleep(randomDelayMs(3000, 5000));
          }
        }
      }

      pushStatus.phase = "completed";
      pushStatus.currentFolderName = "";
      pushStatus.finishedAt = now();
    } catch (error) {
      pushStatus.phase = "failed";
      pushStatus.lastError =
        error instanceof Error ? error.message : String(error);
      pushStatus.finishedAt = now();
    } finally {
      pushRunPromise = null;
    }
  })();

  return getPushToBilibiliStatus();
}

export function stopPushToBilibili(): PushToBiliStatus {
  if (pushStatus.phase === "running") {
    pushStopRequested = true;
  }
  return getPushToBilibiliStatus();
}
