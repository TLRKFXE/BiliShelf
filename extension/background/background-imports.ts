import {
  mergeFollowedUpRecords,
  normalizeFollowedUpRecord,
} from "../shared/following-up.js";
import type { NormalizedFollowedUpRecord } from "../shared/following-up.js";
import {
  mergeRecoveredInvalidVideoFields,
  normalizeRecoveredInvalidVideoMetadata,
} from "../shared/invalid-video-recovery.js";
import {
  fetchBiliJson,
  formatBiliRequestError,
  isBiliRequestError,
} from "./bili-client.ts";
import {
  BILI_FOLLOWING_UPS_API,
  BILI_FOLLOWING_UPS_PAGE_GAP_MS,
  BILI_FOLLOWING_UPS_PAGE_SIZE,
  BILI_NAV_API,
  INVALID_VIDEO_RECOVERY_API,
  INVALID_VIDEO_RECOVERY_GAP_MS,
  INVALID_VIDEO_RECOVERY_TIMEOUT_MS,
} from "./constants.ts";
import {
  defaultFollowingUpImportStatus,
  defaultInvalidVideoRecoveryStatus,
  fetchWithTimeout,
  isRiskControlError,
  normalizeOutputBvid,
  normalizeText,
  now,
  sleep,
  toInt,
} from "./helpers.ts";
import { readState, withState } from "./state.ts";
import type {
  BiliFollowingUpsListData,
  FollowingUpImportStatus,
  InvalidVideoRecoveryStatus,
  LocalState,
  VideoRecord,
} from "./types.ts";

let invalidVideoRecoveryTask: Promise<void> | null = null;
let invalidVideoRecoveryStatus: InvalidVideoRecoveryStatus =
  defaultInvalidVideoRecoveryStatus();
let followingUpImportTask: Promise<void> | null = null;
let followingUpImportStatus: FollowingUpImportStatus =
  defaultFollowingUpImportStatus();

export function getInvalidVideoRecoveryStatus() {
  return { ...invalidVideoRecoveryStatus };
}

function updateInvalidVideoRecoveryStatus(
  patch: Partial<InvalidVideoRecoveryStatus>,
) {
  invalidVideoRecoveryStatus = {
    ...invalidVideoRecoveryStatus,
    ...patch,
  };
}

export function getFollowingUpImportStatus() {
  return { ...followingUpImportStatus };
}

function updateFollowingUpImportStatus(
  patch: Partial<FollowingUpImportStatus>,
) {
  followingUpImportStatus = {
    ...followingUpImportStatus,
    ...patch,
  };
}

async function importFollowingUpsToState(initialState: LocalState) {
  const baseFollowedUps = [...initialState.followedUps];
  const importedRecords: NormalizedFollowedUpRecord[] = [];
  let total = 0;
  let current = 0;
  let failed = 0;
  let page = 1;
  const nav = await fetchBiliJson<{ isLogin?: boolean; mid?: number }>(
    BILI_NAV_API,
    "nav",
  );
  const vmid = String(nav.mid ?? 0);

  while (true) {
    const query = new URLSearchParams({
      vmid,
      pn: String(page),
      ps: String(BILI_FOLLOWING_UPS_PAGE_SIZE),
      order: "desc",
    });

    let payload: BiliFollowingUpsListData;
    try {
      payload = await fetchBiliJson<BiliFollowingUpsListData>(
        `${BILI_FOLLOWING_UPS_API}?${query.toString()}`,
        "followings",
      );
    } catch (error) {
      failed += 1;
      const message = isBiliRequestError(error)
        ? formatBiliRequestError(error)
        : error instanceof Error
          ? error.message
          : String(error);
      const isRisk = isBiliRequestError(error)
        ? error.status === 412 || isRiskControlError(message)
        : isRiskControlError(message);
      updateFollowingUpImportStatus({
        running: true,
        total,
        current,
        failed,
        lastError: message,
      });
      if (isRisk) {
        break;
      }
      break;
    }

    const rows = payload.list ?? payload.items ?? payload.cards ?? [];
    const totalCandidate = toInt(payload.total, total);
    if (totalCandidate > 0) {
      total = totalCandidate;
    }
    if (rows.length === 0) {
      break;
    }

    const normalizedPageRecords = rows
      .map((item) => normalizeFollowedUpRecord(item))
      .filter((item): item is NormalizedFollowedUpRecord => !!item);

    importedRecords.push(...normalizedPageRecords);
    current = importedRecords.length;

    await withState((state) => {
      const merged = mergeFollowedUpRecords(
        baseFollowedUps,
        importedRecords,
        now(),
      );
      state.followedUps = merged.records;
      updateFollowingUpImportStatus({
        running: true,
        total: Math.max(total, current),
        current,
        created: merged.created,
        updated: merged.updated,
        failed,
        lastError: null,
      });
    }, true);

    if (rows.length < BILI_FOLLOWING_UPS_PAGE_SIZE) {
      break;
    }

    page += 1;
    await sleep(BILI_FOLLOWING_UPS_PAGE_GAP_MS);
  }

  await withState((state) => {
    const merged = mergeFollowedUpRecords(
      baseFollowedUps,
      importedRecords,
      now(),
    );
    state.followedUps = merged.records;
    updateFollowingUpImportStatus({
      running: true,
      total: Math.max(total, current),
      current,
      created: merged.created,
      updated: merged.updated,
      failed,
      lastError: followingUpImportStatus.lastError,
    });
  }, true);
}

async function runFollowingUpImportTask() {
  const nav = await fetchBiliJson<{ isLogin?: boolean; mid?: number }>(
    BILI_NAV_API,
    "nav",
  );
  const mid = toInt(nav.mid ?? 0, 0);
  if (!nav.isLogin || mid <= 0) {
    throw new Error("Please login to Bilibili in current browser first");
  }

  updateFollowingUpImportStatus({
    running: true,
    total: 0,
    current: 0,
    created: 0,
    updated: 0,
    failed: 0,
    lastError: null,
  });

  const initialState = await readState();
  await importFollowingUpsToState(initialState);
}

export function startFollowingUpImportTask() {
  if (followingUpImportTask) {
    return false;
  }

  updateFollowingUpImportStatus({
    ...defaultFollowingUpImportStatus(),
    running: true,
  });

  followingUpImportTask = runFollowingUpImportTask()
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      updateFollowingUpImportStatus({
        running: false,
        lastError: message,
      });
    })
    .finally(() => {
      updateFollowingUpImportStatus({
        running: false,
      });
      followingUpImportTask = null;
    });

  return true;
}

async function fetchInvalidVideoRecoveryMetadataFromBiliPlus(
  video: Pick<VideoRecord, "bvid">,
) {
  const bvid = normalizeOutputBvid(normalizeText(video.bvid));
  if (!bvid) {
    return { kind: "not_found" as const };
  }

  const query = new URLSearchParams({ id: bvid });
  const response = await fetchWithTimeout(
    `${INVALID_VIDEO_RECOVERY_API}?${query.toString()}`,
    {
      headers: {
        Accept: "application/json, text/plain, */*",
      },
    },
    INVALID_VIDEO_RECOVERY_TIMEOUT_MS,
    "Invalid video recovery request",
  );

  if (!response.ok) {
    if (response.status === 404) {
      return { kind: "not_found" as const };
    }
    throw new Error(
      `Invalid video recovery request failed (${response.status})`,
    );
  }

  const payload = (await response.json()) as {
    code?: number;
    message?: string;
    data?: Record<string, unknown> | null;
  };

  if (payload?.code && payload.code !== 0 && !payload.data) {
    return { kind: "not_found" as const };
  }

  const providerData = payload?.data ?? null;
  const recovered = normalizeRecoveredInvalidVideoMetadata({
    title: typeof providerData?.title === "string" ? providerData.title : null,
    coverUrl: typeof providerData?.pic === "string" ? providerData.pic : null,
    description:
      typeof providerData?.description === "string"
        ? providerData.description
        : null,
  });

  if (!recovered.title && !recovered.coverUrl && !recovered.description) {
    return { kind: "not_found" as const };
  }

  return { kind: "ok" as const, recovered };
}

async function runInvalidVideoRecoveryTask(videoIds: number[]) {
  const dedupedVideoIds = Array.from(
    new Set(videoIds.map((id) => toInt(id)).filter((id) => id > 0)),
  );
  const targets = await withState((state) => {
    const targetIdSet = new Set(dedupedVideoIds);
    return state.videos
      .filter((video) => targetIdSet.has(video.id))
      .filter((video) => video.deletedAt === null && video.isInvalid)
      .map((video) => ({
        id: video.id,
        bvid: video.bvid,
      }));
  }, false);

  updateInvalidVideoRecoveryStatus({
    running: true,
    total: targets.length,
    current: 0,
    recovered: 0,
    notFound: 0,
    failed: 0,
    lastError: null,
  });

  for (const target of targets) {
    try {
      const result =
        await fetchInvalidVideoRecoveryMetadataFromBiliPlus(target);
      if (result.kind === "not_found") {
        updateInvalidVideoRecoveryStatus({
          current: invalidVideoRecoveryStatus.current + 1,
          notFound: invalidVideoRecoveryStatus.notFound + 1,
        });
        continue;
      }

      await withState((state) => {
        const video = state.videos.find(
          (item) => item.id === target.id && item.deletedAt === null,
        );
        if (!video || !video.isInvalid) return false;
        const merged = mergeRecoveredInvalidVideoFields(
          video,
          result.recovered,
        );
        if (merged.changed) {
          video.updatedAt = now();
        }
        return merged.changed;
      }, true);

      updateInvalidVideoRecoveryStatus({
        current: invalidVideoRecoveryStatus.current + 1,
        recovered: invalidVideoRecoveryStatus.recovered + 1,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      updateInvalidVideoRecoveryStatus({
        current: invalidVideoRecoveryStatus.current + 1,
        failed: invalidVideoRecoveryStatus.failed + 1,
        lastError: message,
      });
    }

    if (invalidVideoRecoveryStatus.current < invalidVideoRecoveryStatus.total) {
      await sleep(INVALID_VIDEO_RECOVERY_GAP_MS);
    }
  }
}

export async function startInvalidVideoRecoveryTask(videoIds: number[]) {
  if (invalidVideoRecoveryTask) return false;
  const dedupedVideoIds = Array.from(
    new Set(videoIds.map((id) => toInt(id)).filter((id) => id > 0)),
  );
  if (dedupedVideoIds.length === 0) {
    throw new Error("No invalid videos selected for recovery");
  }

  invalidVideoRecoveryTask = runInvalidVideoRecoveryTask(dedupedVideoIds)
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      updateInvalidVideoRecoveryStatus({
        running: false,
        lastError: message,
      });
    })
    .finally(() => {
      updateInvalidVideoRecoveryStatus({
        running: false,
      });
      invalidVideoRecoveryTask = null;
    });

  return true;
}
