import {
  STABLE_CATEGORY_KEYS,
  normalizeClassificationPayload,
} from "./ai-provider.js";
import { formatAiProviderErrorMessage } from "./ai-provider-error.js";

function normalizeText(value) {
  return String(value ?? "").replace(/^\uFEFF/, "").trim();
}

function joinUrl(baseUrl, path) {
  const base = normalizeText(baseUrl).replace(/\/+$/, "");
  const nextPath = normalizeText(path).replace(/^\/+/, "");
  return `${base}/${nextPath}`;
}

function stripThinkingBlocks(rawText) {
  const stripped = rawText.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  return stripped || rawText;
}

function scanBalancedJsonValues(text) {
  const matches = [];
  for (let i = 0; i < text.length; i += 1) {
    const startChar = text[i];
    if (startChar !== "{" && startChar !== "[") continue;

    const stack = [startChar];
    let inString = false;
    let escaped = false;

    for (let j = i + 1; j < text.length; j += 1) {
      const ch = text[j];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === "{" || ch === "[") {
        stack.push(ch);
        continue;
      }
      if (ch === "}" || ch === "]") {
        const expected = ch === "}" ? "{" : "[";
        if (stack[stack.length - 1] !== expected) break;
        stack.pop();
        if (stack.length === 0) {
          const slice = text.slice(i, j + 1);
          try {
            const parsed = JSON.parse(slice);
            if (parsed && typeof parsed === "object") {
              matches.push({ parsed, length: slice.length });
              i = j;
            }
          } catch {}
          break;
        }
      }
    }
  }
  return matches;
}

const KNOWN_JSON_KEYS = [
  "folders",
  "categories",
  "taxonomy",
  "groups",
  "assignments",
  "items",
  "results",
  "classifications",
  "category",
  "data",
  "result",
];

function scoreJsonCandidate(candidate) {
  const value = candidate?.parsed;
  if (!value || typeof value !== "object") return 0;
  let score = candidate.length || 0;
  if (Array.isArray(value)) {
    if (value.some((entry) => entry && typeof entry === "object")) score += 50_000;
    return score;
  }
  for (const key of KNOWN_JSON_KEYS) {
    if (Object.prototype.hasOwnProperty.call(value, key)) {
      score += 100_000;
      break;
    }
  }
  return score;
}

function tryParseJsonCandidate(text) {
  const normalized = normalizeText(text);
  if (!normalized) return null;
  try {
    const direct = JSON.parse(normalized);
    if (direct && typeof direct === "object") return direct;
  } catch {}

  const candidates = scanBalancedJsonValues(normalized);
  if (candidates.length === 0) return null;
  candidates.sort((left, right) => scoreJsonCandidate(right) - scoreJsonCandidate(left));
  return candidates[0].parsed;
}

function extractJsonObject(rawText) {
  const direct = normalizeText(rawText);
  if (!direct) {
    throw new Error("AI response was empty");
  }

  const primary = stripThinkingBlocks(direct);
  for (const source of primary === direct ? [primary] : [primary, direct]) {
    try {
      const parsed = JSON.parse(source);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {}

    const fencedBlocks = [];
    for (const match of source.matchAll(/```(json)?\s*([\s\S]*?)```/gi)) {
      const isJsonFence = Boolean(match[1]);
      const body = normalizeText(match[2]);
      if (body) fencedBlocks.push({ isJsonFence, body });
    }
    fencedBlocks.sort((left, right) => Number(right.isJsonFence) - Number(left.isJsonFence));
    for (const block of fencedBlocks) {
      const parsed = tryParseJsonCandidate(block.body);
      if (parsed) return parsed;
    }

    const scanned = tryParseJsonCandidate(source);
    if (scanned) return scanned;
  }

  throw new Error("AI response did not contain JSON");
}

function extractOpenAiLikeText(payload) {
  const extractValue = (value) => {
    if (typeof value === "string") return normalizeText(value);
    if (Array.isArray(value)) {
      const nonThinking = value.filter(
        (item) =>
          !(
            item &&
            typeof item === "object" &&
            (item.type === "thinking" || item.type === "reasoning")
          ),
      );
      const target = nonThinking.length > 0 ? nonThinking : value;
      return target.map((item) => extractValue(item)).filter(Boolean).join("\n");
    }
    if (!value || typeof value !== "object") return "";
    if (typeof value.text === "string") return normalizeText(value.text);
    if (typeof value.output_text === "string") return normalizeText(value.output_text);
    if (value.content !== undefined) return extractValue(value.content);
    return "";
  };

  const choices = Array.isArray(payload.choices) ? payload.choices : [];
  for (const choice of choices) {
    if (!choice || typeof choice !== "object") continue;
    const toolArgs = choice.message?.tool_calls?.[0]?.function?.arguments;
    const text =
      extractValue(choice.message?.content) ||
      extractValue(toolArgs) ||
      extractValue(choice.content) ||
      extractValue(choice.text) ||
      extractValue(choice.message?.reasoning_content);
    if (text) return text;
  }
  const topLevel = extractValue(payload.output_text) || extractValue(payload.output);
  if (topLevel) return topLevel;
  return extractValue(payload.result) || extractValue(payload.response);
}

function extractClaudeText(payload) {
  if (!Array.isArray(payload.content)) return "";
  const textParts = payload.content
    .filter((item) => item && typeof item === "object" && "text" in item)
    .map((item) => normalizeText(item.text))
    .filter(Boolean);
  if (textParts.length > 0) return textParts.join("\n");
  const toolInput = payload.content.find(
    (item) => item && typeof item === "object" && item.type === "tool_use" && item.input,
  )?.input;
  return toolInput ? JSON.stringify(toolInput) : "";
}

function extractGeminiText(payload) {
  const candidate = Array.isArray(payload.candidates) ? payload.candidates[0] : null;
  const content =
    candidate && typeof candidate === "object" && candidate !== null
      ? candidate.content
      : null;
  const parts =
    content && typeof content === "object" && content !== null ? content.parts : null;
  if (!Array.isArray(parts)) return "";
  const answerParts = parts.filter(
    (item) => item && typeof item === "object" && item.thought !== true,
  );
  const selected = answerParts.length > 0 ? answerParts : parts;
  return selected
    .map((item) =>
      item && typeof item === "object" && "text" in item
        ? normalizeText(item.text)
        : "",
    )
    .filter(Boolean)
    .join("\n");
}

export async function requestAiJson(meta, prompt, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const signal = options.signal;
  const requestedMaxTokens = Number(options.maxTokens);
  const requestedTemperature = Number(options.temperature);
  const maxTokens = Math.min(
    16384,
    Math.max(128, Number.isFinite(requestedMaxTokens) ? requestedMaxTokens : 2048),
  );
  const temperature = Math.min(
    1,
    Math.max(0, Number.isFinite(requestedTemperature) ? requestedTemperature : 0.1),
  );

  let response;
  let responseText = null;
  if (meta.provider === "gemini") {
    const generationConfig = {
      maxOutputTokens: maxTokens,
      temperature,
      responseMimeType: "application/json",
    };
    if (/^gemini-(?:[3-9]|\d{2,})(?:[.-]|$)/i.test(meta.model)) {
      generationConfig.thinkingConfig = { thinkingLevel: "LOW" };
    }
    response = await fetchImpl(
      `${joinUrl(meta.baseUrl, `models/${encodeURIComponent(meta.model)}:generateContent`)}?key=${encodeURIComponent(meta.apiKey)}`,
      {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: prompt }],
            },
          ],
          generationConfig,
        }),
      },
    );
  } else if (meta.provider === "claude") {
    response = await fetchImpl(joinUrl(meta.baseUrl, "messages"), {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": meta.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: meta.model,
        max_tokens: maxTokens,
        temperature,
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
      }),
    });
  } else {
    const requestBody = {
      model: meta.model,
      max_tokens: maxTokens,
      temperature,
      messages: [
        {
          role: "system",
          content:
            "Return JSON only. Do not include markdown fences or extra prose.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      response_format: { type: "json_object" },
    };
    const requestUrl = joinUrl(meta.baseUrl, "chat/completions");
    const requestInit = {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${meta.apiKey}`,
      },
      body: JSON.stringify(requestBody),
    };
    response = await fetchImpl(requestUrl, requestInit);
    responseText = await response.text();
    // Some OpenAI-compatible gateways expose JSON mode but reject the
    // response_format field for newer or vendor-specific models. Retry once
    // with the same prompt so those models still get a chance to answer.
    if (
      !response.ok &&
      (response.status === 400 || response.status === 422) &&
      requestBody.response_format
    ) {
      const fallbackBody = { ...requestBody };
      delete fallbackBody.response_format;
      response = await fetchImpl(requestUrl, {
        ...requestInit,
        body: JSON.stringify(fallbackBody),
      });
      responseText = await response.text();
    }
  }

  if (responseText === null) responseText = await response.text();
  if (!response.ok) {
    throw new Error(formatAiProviderErrorMessage(response.status, responseText));
  }

  let payload = {};
  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      return extractJsonObject(responseText);
    }
  }
  if (payload?.error && typeof payload.error === "object") {
    throw new Error(formatAiProviderErrorMessage(response.status || 400, responseText));
  }

  const text =
    meta.provider === "gemini"
      ? extractGeminiText(payload)
      : meta.provider === "claude"
        ? extractClaudeText(payload)
        : extractOpenAiLikeText(payload);

  return extractJsonObject(text);
}

export async function categorizeFolderVideo(meta, input, video, options = {}) {
  const allowedCategoryKeys = STABLE_CATEGORY_KEYS.join(", ");
  const payload = await requestAiJson(
    meta,
    [
      "You analyze one video inside a folder and return JSON only.",
      `Allowed category keys (choose exactly one): ${allowedCategoryKeys}`,
      'Return schema: {"category":"<one allowed category key>"}',
      `Folder: ${input.folderName}`,
      `Video title: ${video.title}`,
      `Uploader: ${video.uploader}`,
      `Description: ${video.description || "-"}`,
      `Custom tags: ${video.customTags.join(", ") || "-"}`,
      `System tags: ${video.systemTags.join(", ") || "-"}`,
    ].join("\n"),
    options,
  );
  return normalizeClassificationPayload(payload);
}
