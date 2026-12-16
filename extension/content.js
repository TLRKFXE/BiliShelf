import {
  isActionSyncPageUrl,
  isArticleUiUrl,
  isCollectorUiUrl,
} from "./utils/bili-action-sync.js";
import {
  bindNativeFavoriteActionListener,
  fetchBidirectionalSettings,
} from "./content/action-sync.js";
import { loadArticleFavorite } from "./content/collector-data.js";
import { injectUi, setupThemeSync } from "./content/collector-mount.js";
import { startCommentFavoriteWatch } from "./content/comment-favorites.js";
import {
  cs,
  resolveLocale,
  resolveQuickFavoriteShortcutPreference,
} from "./content/runtime-state.js";

async function bootstrap() {
  cs.activeLocale = await resolveLocale();
  if (!isActionSyncPageUrl(location.href)) return;
  const articleMode = isArticleUiUrl(location.href);
  cs.articleMode = articleMode;
  bindNativeFavoriteActionListener();
  void fetchBidirectionalSettings(true);
  if (articleMode) {
    cs.activeQuickFavoriteShortcut =
      await resolveQuickFavoriteShortcutPreference();
    injectUi();
    setupThemeSync();
    await loadArticleFavorite();
    void startCommentFavoriteWatch();
    return;
  }
  if (!isCollectorUiUrl(location.href)) return;
  cs.activeQuickFavoriteShortcut =
    await resolveQuickFavoriteShortcutPreference();
  injectUi();
  setupThemeSync();
  void startCommentFavoriteWatch();
}

void bootstrap();
