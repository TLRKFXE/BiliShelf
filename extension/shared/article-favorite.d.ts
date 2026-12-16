export type EmbeddedVideoRecord = {
  bvid: string;
  aid: string;
  title: string;
  url: string;
  coverUrl: string;
};

export type FavoriteArticleRecord = {
  sourceKey: string;
  opusId: string;
  cvId: string;
  title: string;
  summary: string;
  content: string;
  coverUrl: string;
  authorName: string;
  authorMid: string;
  authorAvatarUrl: string;
  sourceUrl: string;
  origOpusId: string;
  origAuthorName: string;
  origAuthorMid: string;
  origContent: string;
  embeddedVideo: EmbeddedVideoRecord | null;
  folderIds: number[];
  savedAt: number;
  updatedAt: number;
};

export function normalizeOpusId(value: unknown): string;
export function normalizeCvId(value: unknown): string;
export function normalizeEmbeddedVideo(raw: unknown): EmbeddedVideoRecord | null;
export function buildArticleSourceKey(opusId: unknown): string;
export function buildArticlePayloadFromDynamicDetail(
  detailItem: unknown,
  fallback?: Record<string, unknown>,
): Record<string, unknown>;
export function normalizeFavoriteArticle(
  raw: unknown,
  fallbackTimestamp?: number,
): FavoriteArticleRecord;
export function normalizeStoredFavoriteArticle(
  raw: unknown,
  fallbackId?: number,
  fallbackTimestamp?: number,
): (FavoriteArticleRecord & { id: number }) | null;
