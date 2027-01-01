import { request } from "./client";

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

export async function previewPushToBilibili(options?: {
  includeReview?: boolean;
  selectedFolderIds?: number[];
}) {
  return request<PushPreviewResult>("/sync/bilibili/push/preview", {
    method: "POST",
    body: JSON.stringify(options ?? {}),
  });
}

export async function fetchPushToBilibiliStatus() {
  return request<PushToBiliStatus>("/sync/bilibili/push/status");
}

export async function startPushToBilibili(options?: {
  isPublic?: boolean;
  includeReview?: boolean;
  selectedFolderIds?: number[];
}) {
  return request<PushToBiliStatus>("/sync/bilibili/push/start", {
    method: "POST",
    body: JSON.stringify(options ?? {}),
  });
}

export async function stopPushToBilibili() {
  return request<PushToBiliStatus>("/sync/bilibili/push/stop", {
    method: "POST",
  });
}
