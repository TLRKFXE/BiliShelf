import {
  resolveExtensionRuntime,
  sendExtensionRuntimeMessage,
} from "../extension-runtime.js";

const API_BASE = "/api";
const LOCAL_API_MESSAGE = "BILISHELF_LOCAL_API";
const EXTENSION_REQUEST_TIMEOUT_DEFAULT_MS = 30_000;
const EXTENSION_REQUEST_TIMEOUT_SYNC_MS = 900_000;
const EXTENSION_REQUEST_TIMEOUT_SYNC_FOLDERS_MS = 90_000;
const EXTENSION_REQUEST_TIMEOUT_TAG_ENRICH_MS = 60_000;
const EXTENSION_REQUEST_TIMEOUT_WEBDAV_MS = 180_000;
const EXTENSION_REQUEST_TIMEOUT_AI_CATEGORIES_MS = 180_000;

type LocalApiRequest = {
  method: string;
  path: string;
  body?: unknown;
};

type LocalApiResponse<T = unknown> = {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
};

function shouldUseLocalExtensionApi() {
  if (import.meta.env.VITE_RUNTIME_TARGET === "extension") return true;
  const runtime = resolveExtensionRuntime();
  if (!runtime) return false;
  return (
    window.location.protocol === "chrome-extension:" ||
    window.location.protocol === "moz-extension:"
  );
}

export function isExtensionLocalApiRuntime() {
  return shouldUseLocalExtensionApi();
}

function parseRequestBody(init?: RequestInit): unknown {
  if (!init?.body) return undefined;
  if (typeof init.body === "string") {
    try {
      return JSON.parse(init.body);
    } catch {
      return init.body;
    }
  }
  return init.body;
}

function resolveExtensionRequestTimeout(path: string, method: string) {
  if (
    method === "POST" &&
    /^\/folders\/\d+\/ai-(categories|analysis)$/.test(path)
  ) {
    return EXTENSION_REQUEST_TIMEOUT_AI_CATEGORIES_MS;
  }
  if (path === "/sync/bilibili" && method === "POST") {
    return EXTENSION_REQUEST_TIMEOUT_SYNC_MS;
  }
  if (path === "/sync/bilibili/folders" && method === "POST") {
    return EXTENSION_REQUEST_TIMEOUT_SYNC_FOLDERS_MS;
  }
  if (path.startsWith("/sync/bilibili/tag-enrichment/")) {
    return EXTENSION_REQUEST_TIMEOUT_TAG_ENRICH_MS;
  }
  if (path.startsWith("/backup/webdav/")) {
    return EXTENSION_REQUEST_TIMEOUT_WEBDAV_MS;
  }
  return EXTENSION_REQUEST_TIMEOUT_DEFAULT_MS;
}

function requestThroughExtension<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const transport = resolveExtensionRuntime();
  if (!transport) {
    throw new Error("Extension runtime is unavailable");
  }

  const payload: LocalApiRequest = {
    method: (init?.method || "GET").toUpperCase(),
    path,
    body: parseRequestBody(init),
  };

  const message = {
    type: LOCAL_API_MESSAGE,
    request: payload,
  };
  const timeoutMs = resolveExtensionRequestTimeout(path, payload.method);

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finish = (handler: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      handler();
    };
    const timer = window.setTimeout(() => {
      finish(() =>
        reject(
          new Error(`Extension API request timeout (${payload.method} ${path})`),
        ),
      );
    }, timeoutMs);

    const handleResponse = (response?: unknown) => {
      const result = (response ?? {}) as LocalApiResponse<T>;
      if (result.ok) {
        finish(() => resolve(result.data as T));
        return;
      }

      finish(() =>
        reject(
          new Error(result.error || `Request failed: ${result.status ?? 500}`),
        ),
      );
    };

    sendExtensionRuntimeMessage(transport, message)
      .then(handleResponse)
      .catch((error) => finish(() => reject(error)));
  });
}

function extractErrorMessage(rawText: string) {
  if (!rawText) return "Request failed";

  try {
    const parsed = JSON.parse(rawText) as { message?: string };
    return parsed.message ?? rawText;
  } catch {
    return rawText;
  }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (shouldUseLocalExtensionApi()) {
    return requestThroughExtension<T>(path, init);
  }

  const headers = new Headers(init?.headers ?? {});
  if (init?.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    headers,
    ...init,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      extractErrorMessage(text) || `Request failed: ${response.status}`,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
