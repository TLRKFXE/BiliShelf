import type { ComputedRef, Ref } from "vue";

export type TranslateFn = (
  key: string,
  vars?: Record<string, string | number>,
) => string;

export type NotifySuccessFn = (title: string, description?: string) => void;

export type NotifyErrorFn = (
  title: string,
  error?: unknown,
  fallback?: string,
) => void;

export type OpenConfirmDialogFn = (options: {
  title?: string;
  description?: string;
  confirmText?: string;
  variant?: "default" | "destructive";
}) => Promise<boolean>;

export type SettingsSection =
  | "ai"
  | "listener"
  | "tags"
  | "language"
  | "theme"
  | "cards"
  | "about";

export type FeatureFlags = {
  aiCategoriesEnabled: boolean;
  extensionLocalApiRuntime: boolean;
  aiOrganizerEnabled: boolean;
  tagSyncEnabled: boolean;
  bilibiliListenerSettingsEnabled: boolean;
};

export type RouteFlags = {
  trashMode: ComputedRef<boolean>;
  followingUpsMode: ComputedRef<boolean>;
  commentsMode: ComputedRef<boolean>;
  articlesMode: ComputedRef<boolean>;
};

export type SyncStateRefs = {
  syncingImport: Ref<boolean>;
  exportingLibrary: Ref<boolean>;
  importingLibrary: Ref<boolean>;
  syncDialogOpen: Ref<boolean>;
};

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
) {
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1200);
}

export function sleepMs(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
