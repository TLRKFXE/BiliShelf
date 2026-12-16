function getRuntimeLastError() {
  const err = globalThis.chrome?.runtime?.lastError;
  if (!err) return null;
  if (err instanceof Error) return err;
  const message =
    typeof err === "object" && err && "message" in err
      ? String(err.message || err)
      : String(err);
  return new Error(message || "Extension runtime error");
}

/**
 * Normalize callback-only (e.g. Firefox `chrome.*`) and Promise-returning
 * extension APIs so callers can unconditionally `await` the result.
 */
export function invokeExtensionApi(target, method, args = []) {
  const fn = target?.[method];
  if (typeof fn !== "function") {
    return Promise.reject(
      new Error(`Extension API ${String(method)} is unavailable`),
    );
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    const onCallback = (value) => {
      const runtimeError = getRuntimeLastError();
      if (runtimeError) {
        fail(runtimeError);
        return;
      }
      done(value);
    };
    try {
      const returned = fn.apply(target, [...args, onCallback]);
      if (returned && typeof returned.then === "function") {
        returned.then(done, fail);
      } else if (returned !== undefined) {
        done(returned);
      }
    } catch (error) {
      fail(error);
    }
  });
}

export function promisifyStorageArea(rawArea) {
  if (!rawArea || typeof rawArea.get !== "function") return undefined;
  return {
    get: async (keys) => {
      const result = await invokeExtensionApi(rawArea, "get", [keys]);
      return result && typeof result === "object" ? result : {};
    },
    set: async (items) => {
      await invokeExtensionApi(rawArea, "set", [items]);
    },
    remove: async (keys) => {
      await invokeExtensionApi(rawArea, "remove", [keys]);
    },
  };
}

export function getExtensionStorageArea() {
  const chromeArea = promisifyStorageArea(globalThis.chrome?.storage?.local);
  if (chromeArea) return chromeArea;
  const browserArea = globalThis.browser?.storage?.local;
  if (!browserArea || typeof browserArea.get !== "function") return undefined;
  return {
    get: async (keys) => {
      const result = await browserArea.get(keys);
      return result && typeof result === "object" ? result : {};
    },
    set: async (items) => {
      await browserArea.set(items);
    },
    remove: async (keys) => {
      await browserArea.remove(keys);
    },
  };
}
