import { SLOW_API_THRESHOLD_MS } from "./constants.ts";
import { normalizeText } from "./helpers.ts";
import { handleLibraryRoutes } from "./routes-library.ts";
import { handleReadOnlyApi } from "./routes-readonly.ts";
import {
  handlePreStateSyncAiRoutes,
  handleStateSyncAiRoutes,
} from "./routes-sync-ai.ts";
import { fail, ok, readState, withState } from "./state.ts";
import type { ApiResult, LocalApiRequest } from "./types.ts";

/**
 * Dispatches internal background API requests across fast read-only paths,
 * background task control routes, and serialized state mutations.
 */
export async function handleApi(request: LocalApiRequest): Promise<ApiResult> {
  const method = normalizeText(request.method || "GET").toUpperCase();
  const fullPath = normalizeText(request.path);
  const url = new URL(
    fullPath.startsWith("/")
      ? `https://local${fullPath}`
      : `https://local/${fullPath}`,
  );
  const path = url.pathname;
  const params = url.searchParams;
  const body = (request.body ?? {}) as Record<string, unknown>;
  const startedAt = Date.now();

  try {
    const preStateResult = await handlePreStateSyncAiRoutes(
      method,
      path,
      params,
      body,
    );
    if (preStateResult) return preStateResult;

    if (method === "GET") {
      const snapshot = await readState();
      const fastReadResult = handleReadOnlyApi(snapshot, path, params);
      if (fastReadResult) return fastReadResult;
    }

    try {
      return await withState(async (state) => {
        if (method === "GET" && path === "/health") {
          return ok({ ok: true });
        }

        const syncAiResult = await handleStateSyncAiRoutes(
          state,
          method,
          path,
          params,
          body,
        );
        if (syncAiResult) return syncAiResult;

        const libraryResult = await handleLibraryRoutes(
          state,
          method,
          path,
          params,
          body,
        );
        if (libraryResult) return libraryResult;

        return fail(404, `Route not found: ${method} ${path}`);
      }, method !== "GET");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Internal server error";
      return fail(500, message);
    }
  } finally {
    const elapsedMs = Date.now() - startedAt;
    if (elapsedMs > SLOW_API_THRESHOLD_MS) {
      console.warn(`[api] ${method} ${path} took ${elapsedMs}ms`);
    }
  }
}
