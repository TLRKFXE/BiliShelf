import type {
  AiOrganizerConfig,
  AiOrganizerPreviewItem,
  AiOrganizerStatus,
  AiProvider,
  AiSettings,
  AiSettingsModelsResponse,
  FolderAiCategories,
  Pagination,
} from "../../types";
import { request } from "./client";
import type { ExportLibraryResult } from "./backup-and-update";

export async function fetchAiSettings() {
  return request<AiSettings>("/ai/settings");
}

export async function fetchAiOrganizerStatus() {
  return request<AiOrganizerStatus>("/ai/organizer/status");
}

export async function startAiOrganizer(
  payload: Partial<AiOrganizerConfig> & { replaceExisting?: boolean },
) {
  return request<AiOrganizerStatus>("/ai/organizer/start", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function pauseAiOrganizer() {
  return request<AiOrganizerStatus>("/ai/organizer/pause", { method: "POST" });
}

export async function resumeAiOrganizer() {
  return request<AiOrganizerStatus>("/ai/organizer/resume", { method: "POST" });
}

export async function cancelAiOrganizer() {
  return request<AiOrganizerStatus>("/ai/organizer/cancel", { method: "POST" });
}

export async function applyAiOrganizer() {
  return request<AiOrganizerStatus>("/ai/organizer/apply", { method: "POST" });
}

export async function undoAiOrganizer() {
  return request<AiOrganizerStatus>("/ai/organizer/undo", { method: "POST" });
}

export async function fetchAiOrganizerPreview(options?: {
  page?: number;
  pageSize?: number;
  lowConfidence?: boolean;
}) {
  const params = new URLSearchParams();
  params.set("page", String(options?.page ?? 1));
  params.set("pageSize", String(options?.pageSize ?? 30));
  if (options?.lowConfidence) params.set("lowConfidence", "1");
  return request<{
    items: AiOrganizerPreviewItem[];
    pagination: Pagination;
  }>(`/ai/organizer/preview?${params.toString()}`);
}

export async function downloadAiOrganizerBackup() {
  return request<ExportLibraryResult>("/ai/organizer/backup");
}

export async function updateAiOrganizerAssignment(payload: {
  videoId: number;
  folderKey: string;
}) {
  return request<AiOrganizerStatus>("/ai/organizer/assignments", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function updateAiSettings(payload: {
  provider?: AiProvider;
  customProviderName?: string;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  enabled?: boolean;
}) {
  return request<AiSettings>("/ai/settings", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function testAiSettings(payload?: {
  provider?: AiProvider;
  customProviderName?: string;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  enabled?: boolean;
}) {
  return request<AiSettings>("/ai/settings/test", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export async function fetchFolderAiCategories(folderId: number) {
  return request<FolderAiCategories | null>(
    `/folders/${folderId}/ai-categories`,
  );
}

export async function runFolderAiCategories(folderId: number) {
  return request<FolderAiCategories>(`/folders/${folderId}/ai-categories`, {
    method: "POST",
  });
}

export async function fetchAiSettingsModels(payload?: {
  provider?: AiProvider;
  customProviderName?: string;
  baseUrl?: string;
  apiKey?: string;
}) {
  return request<AiSettingsModelsResponse>("/ai/settings/models", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export async function clearFolderAiCategories(folderId: number) {
  return request<void>(`/folders/${folderId}/ai-categories`, {
    method: "DELETE",
  });
}
