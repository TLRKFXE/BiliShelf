const SVG_NS = "http://www.w3.org/2000/svg";

export function attrOf(selector, attr) {
  const value = document.querySelector(selector)?.getAttribute(attr);
  return value ? value.trim() : "";
}

export function textOf(selector) {
  const value = document.querySelector(selector)?.textContent;
  return value ? value.trim() : "";
}

export function setAttributes(el, attrs) {
  if (!attrs) return;
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    el.setAttribute(key, String(value));
  }
}

export function appendChildren(parent, children) {
  if (!children?.length) return;
  for (const child of children) {
    if (child === null || child === undefined) continue;
    parent.appendChild(
      typeof child === "string" ? document.createTextNode(child) : child,
    );
  }
}

export function createEl(tag, options = {}, children = []) {
  const el = document.createElement(tag);
  if (options.id) el.id = options.id;
  if (options.className) el.className = options.className;
  if (options.text !== undefined) el.textContent = options.text;
  setAttributes(el, options.attrs);
  appendChildren(el, children);
  return el;
}

export function createSvgEl(tag, attrs = {}, children = []) {
  const el = document.createElementNS(SVG_NS, tag);
  setAttributes(el, attrs);
  appendChildren(el, children);
  return el;
}

export function createBrandMarkSvg() {
  return createSvgEl("svg", { viewBox: "0 0 128 128", fill: "none" }, [
    createSvgEl("rect", {
      x: "6",
      y: "6",
      width: "116",
      height: "116",
      rx: "30",
      fill: "#18232D",
    }),
    createSvgEl("rect", {
      x: "23",
      y: "36",
      width: "75",
      height: "46",
      rx: "10",
      fill: "#344550",
    }),
    createSvgEl("rect", {
      x: "30",
      y: "28",
      width: "75",
      height: "48",
      rx: "10",
      fill: "#F7F9FA",
    }),
    createSvgEl("path", {
      d: "M59 42.5V61.5L75 52L59 42.5Z",
      fill: "#18232D",
    }),
    createSvgEl("path", {
      d: "M84 20H103V63L93.5 56.5L84 63V20Z",
      fill: "#F36F98",
    }),
    createSvgEl("rect", {
      x: "22",
      y: "87",
      width: "84",
      height: "10",
      rx: "5",
      fill: "#4CCBBB",
    }),
    createSvgEl("rect", {
      x: "31",
      y: "103",
      width: "66",
      height: "5",
      rx: "2.5",
      fill: "#F7F9FA",
    }),
  ]);
}

export function createFloatingButtonSvg() {
  return createSvgEl(
    "svg",
    { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      createSvgEl("path", {
        d: "M7 4.75C7 3.78 7.78 3 8.75 3h6.5C16.22 3 17 3.78 17 4.75V21l-5-3.2L7 21V4.75Z",
        stroke: "currentColor",
        "stroke-width": "1.8",
        "stroke-linejoin": "round",
      }),
    ],
  );
}

export function createCheckSvg() {
  return createSvgEl(
    "svg",
    { viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    [
      createSvgEl("path", {
        d: "M3.5 8.2 6.6 11l5.9-6.2",
        stroke: "currentColor",
        "stroke-width": "2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    ],
  );
}

export function ensureAbsoluteUrl(input, fallback = "") {
  const value = (input || "").trim();
  if (!value) return fallback;

  const normalized = value.startsWith("//") ? `https:${value}` : value;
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

export function normalizeDescription(input) {
  const noisePatterns = [
    /播放量/i,
    /弹幕量/i,
    /点赞数/i,
    /投币数/i,
    /收藏人数/i,
    /转发人数/i,
    /相关视频/i,
    /弹幕列表/i,
    /\b\d+(?:\.\d+)?万\b/i,
    /\b\d+(?:\.\d+)?亿\b/i,
  ];

  const sourceLines = (input || "").replace(/\r\n/g, "\n").split("\n");
  const lines = sourceLines
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !noisePatterns.some((pattern) => pattern.test(line)));

  return lines.join("\n\n").slice(0, 2000);
}

export function parseTags(raw) {
  return [
    ...new Set(
      (raw || "")
        .split(/[,\s]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}
