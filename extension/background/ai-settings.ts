import {
  applyFolderCategoryAttempt,
  buildFolderCategorizationInput,
  runFolderAiCategories,
} from "../shared/ai-analysis.js";
import {
  categorizeFolderVideo,
  requestAiJson,
} from "../shared/ai-category-runtime.js";
import { maskApiKeyStateForResponse } from "../shared/ai-provider.js";
import { normalizeAiProviderBaseUrl } from "../shared/ai-provider-settings.js";
import { normalizeAiProvider, normalizeAiState } from "../shared/ai-state.js";
import { normalizeText, now } from "./helpers.ts";
import { fail, ok, withState } from "./state.ts";
import type {
  AiMeta,
  AiSettingsResponse,
  FolderAiAnalysisRecord,
  LocalState,
  VideoAiAnalysisRecord,
} from "./types.ts";

export function normalizeAiBaseUrl(rawUrl: unknown) {
  const text = normalizeText(rawUrl);
  if (!text) return "";
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    throw new Error("AI base URL is invalid");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("AI base URL must start with http:// or https://");
  }
  return parsed.toString().replace(/\/+$/, "");
}

export function ensureAiMeta(state: LocalState) {
  const normalized = normalizeAiState(state.ai, now());
  state.ai = normalized;
  state.ai.provider = normalizeAiProvider(state.ai.provider);
  state.ai.customProviderName = normalizeText(state.ai.customProviderName);
  state.ai.baseUrl = normalizeText(state.ai.baseUrl);
  state.ai.apiKey = String(state.ai.apiKey ?? "");
  state.ai.model = normalizeText(state.ai.model);
  state.ai.enabled = Boolean(state.ai.enabled);
  return state.ai;
}

export function getAiSettings(meta: AiMeta): AiSettingsResponse {
  return maskApiKeyStateForResponse(meta);
}

export function applyAiSettingsPatch(
  meta: AiMeta,
  body: Record<string, unknown>,
) {
  let configChanged = false;

  if (Object.prototype.hasOwnProperty.call(body, "provider")) {
    meta.provider = normalizeAiProvider(body.provider);
    configChanged = true;
  }
  if (Object.prototype.hasOwnProperty.call(body, "customProviderName")) {
    meta.customProviderName = normalizeText(body.customProviderName);
    configChanged = true;
  }
  if (Object.prototype.hasOwnProperty.call(body, "baseUrl")) {
    meta.baseUrl = normalizeAiProviderBaseUrl(
      meta.provider,
      normalizeAiBaseUrl(body.baseUrl),
    );
    configChanged = true;
  }
  if (Object.prototype.hasOwnProperty.call(body, "apiKey")) {
    meta.apiKey = String(body.apiKey ?? "").trim();
    configChanged = true;
  }
  if (Object.prototype.hasOwnProperty.call(body, "model")) {
    meta.model = normalizeText(body.model);
    configChanged = true;
  }
  if (Object.prototype.hasOwnProperty.call(body, "enabled")) {
    meta.enabled = Boolean(body.enabled);
  }

  if (configChanged) {
    meta.lastTestAt = null;
    meta.lastTestOk = false;
    meta.lastError = null;
  }
}

export function validateAiSettings(meta: AiMeta) {
  if (!meta.baseUrl) {
    throw new Error("AI base URL is required");
  }
  if (!meta.model) {
    throw new Error("AI model is required");
  }
  if (!meta.apiKey) {
    throw new Error("AI API key is required");
  }
}

export function getFolderAiAnalysis(state: LocalState, folderId: number) {
  const folderRecord = ensureAiMeta(state).folderAnalyses.find(
    (item) => item.folderId === folderId,
  );
  if (!folderRecord) return null;
  return {
    ...folderRecord,
    videos: ensureAiMeta(state).videoAnalyses.filter(
      (item) => item.folderId === folderId,
    ),
  };
}

export function writeFolderAiAnalysis(
  state: LocalState,
  snapshot:
    | (FolderAiAnalysisRecord & { videos: VideoAiAnalysisRecord[] })
    | null,
) {
  const aiMeta = ensureAiMeta(state);
  if (!snapshot) return null;

  aiMeta.folderAnalyses = aiMeta.folderAnalyses.filter(
    (item) => item.folderId !== snapshot.folderId,
  );
  aiMeta.videoAnalyses = aiMeta.videoAnalyses.filter(
    (item) => item.folderId !== snapshot.folderId,
  );
  aiMeta.folderAnalyses.push({
    folderId: snapshot.folderId,
    status: snapshot.status,
    lastError: snapshot.lastError,
    startedAt: snapshot.startedAt,
    finishedAt: snapshot.finishedAt,
    updatedAt: snapshot.updatedAt,
    provider: snapshot.provider,
    model: snapshot.model,
  });
  aiMeta.videoAnalyses.push(...snapshot.videos);
  aiMeta.updatedAt = now();
  return getFolderAiAnalysis(state, snapshot.folderId);
}

export async function runFolderAiCategoriesInState(
  state: LocalState,
  folderId: number,
) {
  const aiMeta = ensureAiMeta(state);
  if (!aiMeta.enabled) {
    throw new Error("AI categorization is disabled");
  }
  validateAiSettings(aiMeta);

  const input = buildFolderCategorizationInput(state, folderId);
  const folderRecord = (await runFolderAiCategories({
    folderId,
    input,
    provider: aiMeta.provider,
    model: aiMeta.model,
    now,
    classifyVideo: async (
      _context: unknown,
      video: (typeof input.videos)[number],
    ) => categorizeFolderVideo(aiMeta, input, video),
  })) as FolderAiAnalysisRecord & { videos: VideoAiAnalysisRecord[] };

  const previousAnalysis = getFolderAiAnalysis(state, folderId);
  return writeFolderAiAnalysis(
    state,
    applyFolderCategoryAttempt(previousAnalysis, folderRecord),
  );
}

function aiSettingsTestSignature(meta: AiMeta) {
  return JSON.stringify([meta.provider, meta.baseUrl, meta.model, meta.apiKey]);
}

export async function testAiSettingsOutsideStateQueue(
  body: Record<string, unknown>,
) {
  const prepared = await withState((state) => {
    const meta = ensureAiMeta(state);
    applyAiSettingsPatch(meta, body);
    meta.updatedAt = now();
    try {
      validateAiSettings(meta);
      return {
        valid: true as const,
        requestMeta: {
          provider: meta.provider,
          baseUrl: meta.baseUrl,
          model: meta.model,
          apiKey: meta.apiKey,
        },
        signature: aiSettingsTestSignature(meta),
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "AI settings test failed";
      meta.lastTestAt = now();
      meta.lastTestOk = false;
      meta.lastError = message;
      return {
        valid: false as const,
        error: message,
        settings: getAiSettings(meta),
      };
    }
  }, true);
  if (!prepared.valid) return fail(400, prepared.error);

  try {
    const result = await requestAiJson(
      prepared.requestMeta,
      'Return JSON only with schema: {"ok":true}.',
      { maxTokens: 128, temperature: 0 },
    );
    if (result?.ok !== true) {
      throw new Error(
        "AI test response did not match the expected JSON schema",
      );
    }
    const settings = await withState((state) => {
      const meta = ensureAiMeta(state);
      if (aiSettingsTestSignature(meta) !== prepared.signature) {
        throw new Error(
          "AI settings changed while the connection test was running",
        );
      }
      meta.lastTestAt = now();
      meta.lastTestOk = true;
      meta.lastError = null;
      return getAiSettings(meta);
    }, true);
    return ok(settings);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "AI settings test failed";
    await withState((state) => {
      const meta = ensureAiMeta(state);
      if (aiSettingsTestSignature(meta) === prepared.signature) {
        meta.lastTestAt = now();
        meta.lastTestOk = false;
        meta.lastError = message;
      }
    }, true);
    return fail(message.includes("changed while") ? 409 : 400, message);
  }
}
