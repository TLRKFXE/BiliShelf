import type { Locale } from "@/stores/app-ui";
import { COMMON_MESSAGES } from "./i18n/common";
import { LIBRARY_MESSAGES } from "./i18n/library";
import { SETTINGS_MESSAGES } from "./i18n/settings";
import { SYNC_MESSAGES } from "./i18n/sync";
import { AI_MESSAGES } from "./i18n/ai";
import { SECONDARY_MESSAGES } from "./i18n/secondary";
import { TOASTS_MESSAGES } from "./i18n/toasts";

export const MANAGER_I18N: Record<string, Record<Locale, string>> = {
  ...COMMON_MESSAGES,
  ...LIBRARY_MESSAGES,
  ...SETTINGS_MESSAGES,
  ...SYNC_MESSAGES,
  ...AI_MESSAGES,
  ...SECONDARY_MESSAGES,
  ...TOASTS_MESSAGES,
};
