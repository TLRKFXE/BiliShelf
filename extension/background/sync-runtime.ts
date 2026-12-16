import type { ApiResult, LocalState } from "./types.ts";

export const syncRuntime = {
  favoritesSyncTask: null as Promise<void> | null,
  favoritesSyncStartPending: false,
  favoritesSyncStopRequested: false,
  favoritesSyncWorkingState: null as LocalState | null,
  tagEnrichmentTask: null as Promise<void> | null,
  tagEnrichmentStopRequested: false,
  stage3ReconcileTask: null as Promise<void> | null,
  folderAiCategoryTask: null as Promise<ApiResult> | null,
  folderAiCategoryFolderId: null as number | null,
};
