import {
  buildArticlePayloadFromDynamicDetail,
  buildArticleSourceKey,
  normalizeCvId,
  normalizeOpusId,
} from "../shared/article-favorite.js";
import {
  extractAidFromAny,
  extractAudioId,
  extractBangumiSeasonId,
  extractCvId,
  extractOpusId,
  normalizeBvidToken,
} from "../utils/bili-action-sync.js";
import {
  BILI_AUDIO_INFO_APIS,
  BILI_BANGUMI_SEASON_API,
  BILI_DYNAMIC_DETAIL_API,
  BILI_TAG_API,
  BILI_VIEW_API,
} from "./constants.js";
import {
  attrOf,
  ensureAbsoluteUrl,
  normalizeDescription,
  textOf,
} from "./dom-and-icons.js";

export { buildArticlePayloadFromDynamicDetail };

export function normalizeLocalContentKey(value) {
  const bvid = normalizeBvidToken(value);
  return (
    bvid ||
    String(value || "")
      .trim()
      .toLowerCase()
  );
}

export function resolveSpecialMediaFromUrl(rawUrl) {
  const bangumiSeasonId = extractBangumiSeasonId(rawUrl);
  if (bangumiSeasonId) {
    return {
      mediaKind: "bangumi",
      mediaId: bangumiSeasonId,
      contentKey: `bilishelf:bangumi:${bangumiSeasonId}`,
    };
  }
  const audioId = extractAudioId(rawUrl);
  if (audioId) {
    return {
      mediaKind: "audio",
      mediaId: audioId,
      contentKey: `bilishelf:audio:${audioId}`,
    };
  }
  return null;
}

export function pickBasePayload() {
  const canonical = attrOf('link[rel="canonical"]', "href") || location.href;
  const specialMedia =
    resolveSpecialMediaFromUrl(location.href) ||
    resolveSpecialMediaFromUrl(canonical);
  const canonicalBvid = normalizeBvidToken(
    canonical.match(/\/video\/(BV[0-9A-Za-z]+)/i)?.[1] || "",
  );
  const pathnameBvid = normalizeBvidToken(
    location.pathname.match(/\/(BV[0-9A-Za-z]+)/i)?.[1] || "",
  );
  const queryBvid = normalizeBvidToken(
    new URLSearchParams(location.search).get("bvid"),
  );
  const linkBvid = normalizeBvidToken(
    [...document.querySelectorAll("a[href*='/video/BV']")]
      .map((element) => element.getAttribute?.("href") || "")
      .find((href) => /\/video\/BV[0-9A-Za-z]{10}/i.test(href)) || "",
  );
  const detectedBvid =
    canonicalBvid || pathnameBvid || queryBvid || linkBvid;
  const detectedAid =
    extractAidFromAny(location.href) ||
    extractAidFromAny(canonical) ||
    extractAidFromAny(new URLSearchParams(location.search).get("oid"));
  const canonicalUrl = ensureAbsoluteUrl(canonical, location.href);
  const contentKey = specialMedia?.contentKey || detectedBvid;
  const mediaKind = specialMedia?.mediaKind || "video";
  const mediaId =
    specialMedia?.mediaId ||
    detectedBvid ||
    (detectedAid ? `av${detectedAid}` : "");

  const uploaderHref =
    attrOf(".up-name", "href") ||
    attrOf(".up-name--text", "href") ||
    attrOf('a[href*="space.bilibili.com"]', "href");
  const normalizedUploaderHref = uploaderHref
    ? ensureAbsoluteUrl(
        uploaderHref.startsWith("//") ? `https:${uploaderHref}` : uploaderHref,
        "",
      )
    : "";

  return {
    bvid: contentKey,
    aid: specialMedia ? null : detectedAid || null,
    mediaKind,
    mediaId,
    contentKey,
    bvidUrl: specialMedia
      ? ensureAbsoluteUrl(location.href, canonicalUrl)
      : detectedBvid
        ? `https://www.bilibili.com/video/${detectedBvid}/`
        : canonicalUrl,
    title:
      attrOf('meta[property="og:title"]', "content") ||
      document.title.replace(/_bilibili$/i, "").trim(),
    uploader: textOf(".up-name") || textOf(".up-name--text") || "",
    uploaderSpaceUrl: normalizedUploaderHref,
    coverUrl:
      attrOf('meta[property="og:image"]', "content") ||
      attrOf('meta[itemprop="image"]', "content") ||
      "",
  };
}

export function pickDescriptionFromDom() {
  const selectors = [
    "#v_desc .desc-info-text",
    ".desc-info-text",
    ".desc-info .desc",
    ".video-desc-container .basic-desc-info",
    ".basic-desc-info",
    ".video-desc-container",
  ];

  for (const selector of selectors) {
    const text = document.querySelector(selector)?.textContent?.trim();
    if (text) return text;
  }
  return "";
}

export function pickDescriptionFromJsonLd() {
  const scripts = document.querySelectorAll(
    'script[type="application/ld+json"]',
  );
  for (const script of scripts) {
    const raw = script.textContent?.trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      const entries = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.["@graph"])
          ? parsed["@graph"]
          : [parsed];

      for (const item of entries) {
        const type = String(item?.["@type"] || "").toLowerCase();
        if (type.includes("video") && typeof item?.description === "string") {
          const desc = item.description.trim();
          if (desc) return desc;
        }
      }
    } catch {}
  }
  return "";
}

export function pickSafeDescription(detail) {
  const apiDesc = normalizeDescription(
    typeof detail?.desc === "string"
      ? detail.desc
      : typeof detail?.evaluate === "string"
        ? detail.evaluate
        : typeof detail?.description === "string"
          ? detail.description
          : typeof detail?.intro === "string"
            ? detail.intro
            : "",
  );
  if (apiDesc) return apiDesc;

  const jsonDesc = normalizeDescription(pickDescriptionFromJsonLd());
  if (jsonDesc) return jsonDesc;

  const domDesc = normalizeDescription(pickDescriptionFromDom());
  if (domDesc) return domDesc;

  return "";
}

export async function fetchVideoDetail(bvid, aid = 0) {
  const query = bvid
    ? `bvid=${encodeURIComponent(bvid)}`
    : `aid=${encodeURIComponent(String(aid))}`;
  const url = `${BILI_VIEW_API}?${query}`;
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`Bilibili API error ${response.status}`);
  }

  const body = await response.json();
  if (body?.code !== 0 || !body?.data) {
    throw new Error(body?.message || "Invalid video API response");
  }

  const data = body.data;
  if (data?.View?.data) return data.View.data;
  if (data?.View) return data.View;
  return data;
}

export async function fetchVideoTags(bvid) {
  const url = `${BILI_TAG_API}?bvid=${encodeURIComponent(bvid)}`;
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`Bilibili tags API error ${response.status}`);
  }

  const body = await response.json();
  if (body?.code !== 0 || !Array.isArray(body?.data)) {
    return [];
  }

  return body.data
    .map((item) =>
      typeof item?.tag_name === "string" ? item.tag_name.trim() : "",
    )
    .filter(Boolean);
}

export async function fetchSpecialApi(url) {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`Bilibili API error ${response.status}`);
  }
  const body = await response.json();
  if (body?.code !== undefined && body.code !== 0 && body.code !== "0") {
    throw new Error(body?.message || "Invalid Bilibili API response");
  }
  return body?.data ?? body?.result ?? body;
}

export async function fetchBangumiDetail(seasonId) {
  return fetchSpecialApi(
    `${BILI_BANGUMI_SEASON_API}?season_id=${encodeURIComponent(
      seasonId.replace(/^ss/i, ""),
    )}`,
  );
}

export async function fetchAudioDetail(audioId) {
  const sid = audioId.replace(/^au/i, "");
  let lastError = null;
  for (const endpoint of BILI_AUDIO_INFO_APIS) {
    try {
      return await fetchSpecialApi(
        `${endpoint}?sid=${encodeURIComponent(sid)}`,
      );
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("Unable to load audio metadata");
}

export function firstNonEmptyText(...values) {
  for (const value of values) {
    const text = typeof value === "string" ? value.trim() : "";
    if (text) return text;
  }
  return "";
}

export function firstFiniteNumber(...values) {
  for (const value of values) {
    const number = Number(value);
    if (Number.isFinite(number) && number > 0) return number;
  }
  return null;
}

export function pickSpecialMetadata(detail, mediaKind) {
  const nested =
    mediaKind === "bangumi"
      ? [detail?.season, detail?.series, detail]
      : [detail?.song, detail?.music, detail?.data, detail];
  const title = firstNonEmptyText(
    ...nested.flatMap((item) => [
      item?.season_title,
      item?.song_title,
      item?.title,
      item?.name,
    ]),
  );
  const coverUrl = firstNonEmptyText(
    ...nested.flatMap((item) => [
      item?.cover,
      item?.cover_url,
      item?.pic,
      item?.image,
      item?.album?.cover,
    ]),
  );
  const uploader = firstNonEmptyText(
    ...nested.flatMap((item) => [
      item?.owner?.name,
      item?.up_info?.uname,
      item?.upper?.name,
      item?.artist?.name,
      item?.artist?.uname,
      item?.artist,
      item?.author,
      item?.uname,
    ]),
  );
  const uploaderSpaceUrl = firstNonEmptyText(
    ...nested.flatMap((item) => [
      item?.owner?.mid ? `https://space.bilibili.com/${item.owner.mid}` : "",
      item?.up_info?.mid
        ? `https://space.bilibili.com/${item.up_info.mid}`
        : "",
      item?.artist?.mid ? `https://space.bilibili.com/${item.artist.mid}` : "",
    ]),
  );
  const publishAt = firstFiniteNumber(
    ...nested.flatMap((item) => [
      item?.pubdate,
      item?.pubtime,
      item?.ctime,
      item?.created_at,
    ]),
  );
  return { title, coverUrl, uploader, uploaderSpaceUrl, publishAt };
}

export function mergeSystemTags(apiTags, detail) {
  const merged = [];

  for (const name of apiTags || []) {
    const value = String(name || "").trim();
    if (value && !merged.includes(value)) merged.push(value);
  }

  const typeName =
    typeof detail?.tname === "string" ? detail.tname.trim() : "";
  if (typeName && !merged.includes(typeName)) merged.push(typeName);

  return merged;
}

export function normalizeArticleText(value, max = 12000) {
  return String(value || "")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

export function extractCvIdFromPage(canonicalUrl = "") {
  const fromLocation = extractCvId(location.href) || extractCvId(canonicalUrl);
  if (fromLocation) return fromLocation;

  const copyrightRight = normalizeCvId(
    textOf(".opus-module-copyright__right") || textOf("[class*='copyright']"),
  );
  if (copyrightRight) return copyrightRight;

  const readLink = document.querySelector("a[href*='/read/cv']");
  const fromLink = extractCvId(readLink?.getAttribute("href") || "");
  if (fromLink) return fromLink;

  for (const script of document.querySelectorAll("script")) {
    const text = script.textContent || "";
    if (!text.includes("cv")) continue;
    const rightTextMatch = text.match(
      /"(?:right_text|jump_url)"\s*:\s*"[^"]*?(cv\d{1,20})/i,
    );
    if (rightTextMatch?.[1]) {
      return normalizeCvId(rightTextMatch[1]);
    }
  }
  return "";
}

export function pickArticlePayload() {
  const opusId = normalizeOpusId(extractOpusId(location.href));
  if (!opusId) return null;
  const isDynamicHost = location.hostname.toLowerCase() === "t.bilibili.com";
  const defaultSourceUrl = isDynamicHost
    ? `https://t.bilibili.com/${opusId}`
    : /^\/read\/cv/i.test(location.pathname)
      ? `https://www.bilibili.com/read/cv${opusId}`
      : `https://www.bilibili.com/opus/${opusId}`;
  const canonical = ensureAbsoluteUrl(
    attrOf('link[rel="canonical"]', "href"),
    defaultSourceUrl,
  );
  const cvId = extractCvIdFromPage(canonical);
  const contentSelectors = [
    ".opus-module-content",
    ".opus-module-content-inner",
    ".bili-dyn-content",
    ".dyn-card-opus",
    ".bili-rich-text",
    "article",
    "[class*='opus-module']",
    "main",
  ];
  let content = "";
  for (const selector of contentSelectors) {
    const element = document.querySelector(selector);
    const value = normalizeArticleText(
      element?.innerText || element?.textContent || "",
    );
    if (value.length > content.length) content = value;
  }
  const title = normalizeArticleText(
    attrOf('meta[property="og:title"]', "content") ||
      textOf("h1") ||
      document.title.replace(/_bilibili$/i, "").trim(),
    300,
  );
  const summary = normalizeArticleText(
    attrOf('meta[property="og:description"]', "content") || content,
    1200,
  );
  const authorLink =
    document.querySelector(".opus-module-author__name") ||
    document.querySelector(".bili-dyn-title__text") ||
    document.querySelector("a[href*='space.bilibili.com']");
  const authorSpaceLink =
    authorLink?.closest?.("a[href*='space.bilibili.com']") ||
    document.querySelector("a[href*='space.bilibili.com']");
  const authorSpaceUrl = ensureAbsoluteUrl(
    authorSpaceLink?.getAttribute("href") || "",
    "",
  );
  const authorMid =
    authorSpaceUrl.match(/space\.bilibili\.com\/(\d+)/)?.[1] || "";
  const authorName = normalizeArticleText(
    authorLink?.textContent ||
      textOf(".opus-author-name") ||
      textOf("[class*='author']"),
    160,
  );
  return {
    sourceKey: buildArticleSourceKey(opusId),
    opusId,
    cvId,
    title:
      title ||
      (isDynamicHost ? `Bilibili 动态 ${opusId}` : `Bilibili 专栏 ${opusId}`),
    summary,
    content,
    coverUrl: ensureAbsoluteUrl(
      attrOf('meta[property="og:image"]', "content") ||
        attrOf('meta[itemprop="image"]', "content"),
      "",
    ),
    authorName,
    authorMid,
    authorAvatarUrl: ensureAbsoluteUrl(
      document
        .querySelector("img[class*='avatar'], img[class*='face']")
        ?.getAttribute("src") || "",
      "",
    ),
    sourceUrl: canonical,
  };
}

export async function fetchDynamicArticleDetail(opusId) {
  const normalizedId = normalizeOpusId(opusId);
  if (!normalizedId) return null;
  const response = await fetch(
    `${BILI_DYNAMIC_DETAIL_API}?id=${encodeURIComponent(normalizedId)}`,
    { credentials: "include" },
  );
  if (!response.ok) return null;
  const body = await response.json();
  if (body?.code !== 0 || !body?.data?.item) return null;
  return body.data.item;
}
