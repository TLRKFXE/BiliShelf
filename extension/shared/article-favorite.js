const MAX_TITLE_LENGTH = 300;
const MAX_SUMMARY_LENGTH = 1200;
const MAX_CONTENT_LENGTH = 12000;

function text(value, max = 20000) {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

function safeUrl(value, fallback = "") {
  const raw = text(value, 2000);
  if (!raw) return fallback;
  const normalized = raw.startsWith("//") ? `https:${raw}` : raw;
  try {
    const url = new URL(normalized);
    if (url.protocol !== "http:" && url.protocol !== "https:") return fallback;
    if (url.protocol === "http:" && /(^|\.)hdslb\.com$/i.test(url.hostname)) {
      url.protocol = "https:";
    }
    return url.toString();
  } catch {
    return fallback;
  }
}

function normalizeFolderIds(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item) && item > 0)
    .map((item) => Math.trunc(item)))];
}

function normalizeBvidToken(value) {
  const match = text(value, 64).match(/(BV[0-9A-Za-z]{10})/i);
  const token = match?.[1] || "";
  return token ? `${token.slice(0, 2).toUpperCase()}${token.slice(2)}` : "";
}

export function normalizeOpusId(value) {
  const match = text(value, 100).match(/(?:opus:|\/opus\/)?(\d{6,30})/i);
  return match?.[1] || "";
}

export function normalizeCvId(value) {
  const raw = text(value, 200);
  if (!raw) return "";
  const cvMatch = raw.match(/(?:^|\/read\/|\b)cv(\d{1,20})(?=$|[/?#\s])/i);
  if (cvMatch?.[1]) return `cv${cvMatch[1]}`;
  if (/^\d{1,20}$/.test(raw)) return `cv${raw}`;
  return "";
}

export function normalizeEmbeddedVideo(raw) {
  if (!raw || typeof raw !== "object") return null;
  const source = raw;
  const bvid = normalizeBvidToken(source.bvid || source.url);
  const aidMatch = text(source.aid, 32).match(/^(?:av)?(\d{1,20})$/i);
  const aid = aidMatch?.[1] || "";
  if (!bvid && !aid) return null;
  const fallbackUrl = bvid
    ? `https://www.bilibili.com/video/${bvid}/`
    : `https://www.bilibili.com/video/av${aid}/`;
  return {
    bvid,
    aid,
    title: text(source.title, MAX_TITLE_LENGTH),
    url: safeUrl(source.url, fallbackUrl),
    coverUrl: safeUrl(source.coverUrl),
  };
}

export function buildArticleSourceKey(opusId) {
  const normalized = normalizeOpusId(opusId);
  return normalized ? `opus:${normalized}` : "";
}

function extractArchiveVideo(major) {
  const archive = major?.archive;
  if (!archive || typeof archive !== "object") return null;
  return normalizeEmbeddedVideo({
    bvid: archive.bvid,
    aid: archive.aid,
    title: archive.title,
    url: archive.jump_url,
    coverUrl: archive.cover,
  });
}

function extractDynamicNodeText(node) {
  if (!node || typeof node !== "object") return "";
  const modules = node.modules || {};
  const dynamic = modules.module_dynamic || {};
  const major = dynamic.major || {};
  const parts = [];
  const headline = text(major.article?.title || major.opus?.title, MAX_TITLE_LENGTH);
  if (headline) parts.push(headline);
  const body = text(
    dynamic.desc?.text || major.opus?.summary?.text || major.article?.desc,
    MAX_CONTENT_LENGTH,
  );
  if (body) parts.push(body);
  const archiveTitle = text(major.archive?.title, MAX_TITLE_LENGTH);
  if (archiveTitle) parts.push(`[视频] ${archiveTitle}`);
  const archiveDesc = text(major.archive?.desc, 1000);
  if (archiveDesc && archiveDesc !== body) parts.push(archiveDesc);
  return parts.join("\n").trim();
}

function extractDynamicNodeCover(node) {
  if (!node || typeof node !== "object") return "";
  const major = node.modules?.module_dynamic?.major || {};
  return safeUrl(
    major.article?.covers?.[0] ||
      major.opus?.pics?.[0]?.url ||
      major.draw?.items?.[0]?.src ||
      major.archive?.cover,
    "",
  );
}

function firstLineSnippet(raw, max = 80) {
  const first = text(raw, 400).split(/\r?\n/)[0]?.trim() || "";
  if (!first) return "";
  return first.length > max ? `${first.slice(0, max - 1)}…` : first;
}

export function buildArticlePayloadFromDynamicDetail(detailItem, fallback = {}) {
  const item = detailItem && typeof detailItem === "object" ? detailItem : null;
  const baseFallback = fallback && typeof fallback === "object" ? fallback : {};
  if (!item) return baseFallback;

  const opusId = normalizeOpusId(
    item.id_str || baseFallback.opusId || baseFallback.sourceKey || baseFallback.sourceUrl,
  );
  const modules = item.modules || {};
  const author = modules.module_author || {};
  const dynamic = modules.module_dynamic || {};
  const major = dynamic.major || {};

  const cvId =
    normalizeCvId(
      major.article?.id ||
        major.article?.jump_url ||
        major.opus?.jump_url ||
        (item.type === "DYNAMIC_TYPE_ARTICLE" ? item.basic?.rid_str : "") ||
        baseFallback.cvId,
    ) || "";

  const authorName = text(author.name, 160) || text(baseFallback.authorName, 160);
  const authorMid = text(author.mid, 64) || text(baseFallback.authorMid, 64);
  const authorAvatarUrl =
    safeUrl(author.face) || safeUrl(baseFallback.authorAvatarUrl);

  const mainText = text(
    dynamic.desc?.text || major.opus?.summary?.text || major.article?.desc,
    MAX_CONTENT_LENGTH,
  );
  const selfVideo = extractArchiveVideo(major);

  const orig = item.orig && typeof item.orig === "object" ? item.orig : null;
  const origOpusId = orig ? normalizeOpusId(orig.id_str) : "";
  const origAuthorName = orig ? text(orig.modules?.module_author?.name, 160) : "";
  const origAuthorMid = orig ? text(orig.modules?.module_author?.mid, 64) : "";
  const origContent = orig ? extractDynamicNodeText(orig) : "";
  const origVideo = orig ? extractArchiveVideo(orig.modules?.module_dynamic?.major) : null;
  const embeddedVideo = selfVideo || origVideo || normalizeEmbeddedVideo(baseFallback.embeddedVideo);

  const contentSections = [];
  if (mainText) contentSections.push(mainText);
  if (orig && (origAuthorName || origContent || origOpusId)) {
    const origHeader = `转发自 @${origAuthorName || "未知UP"}${origOpusId ? ` (opus:${origOpusId})` : ""}:`;
    contentSections.push(origContent ? `${origHeader}\n${origContent}` : origHeader);
  } else if (selfVideo?.title && !mainText.includes(selfVideo.title)) {
    contentSections.push(`[视频] ${selfVideo.title}`);
  }
  if (embeddedVideo?.url) {
    contentSections.push(
      `关联视频: ${embeddedVideo.title || embeddedVideo.bvid || `av${embeddedVideo.aid}`} (${embeddedVideo.url})`,
    );
  }

  const structuredContent = text(contentSections.join("\n\n"), MAX_CONTENT_LENGTH);
  const fallbackContent = text(baseFallback.content, MAX_CONTENT_LENGTH);
  const content =
    item.type === "DYNAMIC_TYPE_ARTICLE" && fallbackContent.length > structuredContent.length
      ? fallbackContent
      : structuredContent || fallbackContent;

  const explicitTitle = text(
    major.article?.title || major.opus?.title || major.archive?.title,
    MAX_TITLE_LENGTH,
  );
  const forwardTitle =
    orig && (origAuthorName || origContent)
      ? `转发 @${origAuthorName || "动态"}: ${firstLineSnippet(mainText || origContent, 64)}`
      : "";
  const title =
    explicitTitle ||
    firstLineSnippet(mainText, 80) ||
    forwardTitle ||
    text(baseFallback.title, MAX_TITLE_LENGTH) ||
    (authorName ? `${authorName} 的动态` : `Bilibili 动态 ${opusId}`);

  const summary =
    text(mainText || origContent || baseFallback.summary || content, MAX_SUMMARY_LENGTH) ||
    content.slice(0, 600);

  const coverUrl =
    extractDynamicNodeCover(item) ||
    (orig ? extractDynamicNodeCover(orig) : "") ||
    safeUrl(baseFallback.coverUrl) ||
    authorAvatarUrl;

  const sourceUrl = safeUrl(
    baseFallback.sourceUrl,
    opusId ? `https://www.bilibili.com/opus/${opusId}` : "",
  );

  return {
    ...baseFallback,
    sourceKey: opusId ? buildArticleSourceKey(opusId) : text(baseFallback.sourceKey, 100),
    opusId: opusId || text(baseFallback.opusId, 100),
    cvId,
    title,
    summary,
    content,
    coverUrl,
    authorName,
    authorMid,
    authorAvatarUrl,
    sourceUrl,
    origOpusId,
    origAuthorName,
    origAuthorMid,
    origContent,
    embeddedVideo,
  };
}

export function normalizeFavoriteArticle(raw, fallbackTimestamp = Date.now()) {
  const source = raw && typeof raw === "object" ? raw : {};
  const opusId = normalizeOpusId(source.opusId || source.sourceKey || source.sourceUrl);
  if (!opusId) throw new Error("Article opus id is required");
  const sourceKey = buildArticleSourceKey(opusId);
  const sourceUrl = safeUrl(source.sourceUrl, `https://www.bilibili.com/opus/${opusId}`);
  const cvFromSourceUrl = /\/read\/cv\d+/i.test(sourceUrl) ? normalizeCvId(sourceUrl) : "";
  const cvId = normalizeCvId(source.cvId) || cvFromSourceUrl;
  const title = text(source.title, MAX_TITLE_LENGTH) || `Bilibili 专栏 ${opusId}`;
  const content = text(source.content, MAX_CONTENT_LENGTH);
  const summary = text(source.summary, MAX_SUMMARY_LENGTH) || content.slice(0, 600);
  const savedAt = Math.max(0, Number(source.savedAt) || fallbackTimestamp);
  const updatedAt = Math.max(savedAt, Number(source.updatedAt) || savedAt);
  return {
    sourceKey,
    opusId,
    cvId,
    title,
    summary,
    content,
    coverUrl: safeUrl(source.coverUrl),
    authorName: text(source.authorName, 160),
    authorMid: text(source.authorMid, 64),
    authorAvatarUrl: safeUrl(source.authorAvatarUrl),
    sourceUrl,
    origOpusId: normalizeOpusId(source.origOpusId),
    origAuthorName: text(source.origAuthorName, 160),
    origAuthorMid: text(source.origAuthorMid, 64),
    origContent: text(source.origContent, MAX_CONTENT_LENGTH),
    embeddedVideo: normalizeEmbeddedVideo(source.embeddedVideo),
    folderIds: normalizeFolderIds(source.folderIds),
    savedAt,
    updatedAt,
  };
}

export function normalizeStoredFavoriteArticle(raw, fallbackId = 1, fallbackTimestamp = Date.now()) {
  try {
    const normalized = normalizeFavoriteArticle(raw, fallbackTimestamp);
    const id = Math.max(1, Number(raw?.id) || fallbackId);
    return { ...normalized, id };
  } catch {
    return null;
  }
}
