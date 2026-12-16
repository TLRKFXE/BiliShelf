import fs from "node:fs/promises";
import path from "node:path";

/**
 * Reads content.js together with all modular files under extension/content
 * so source-level contract tests cover the decomposed content script.
 */
export async function readContentModuleSources(extensionRoot) {
  const entrypointPath = path.join(extensionRoot, "content.js");
  const modulesDir = path.join(extensionRoot, "content");
  const moduleNames = (await fs.readdir(modulesDir))
    .filter((name) => name.endsWith(".js"))
    .sort();
  const parts = await Promise.all([
    ...moduleNames.map((name) =>
      fs.readFile(path.join(modulesDir, name), "utf8"),
    ),
    fs.readFile(entrypointPath, "utf8"),
  ]);
  return parts.join("\n\n").replace(/\r\n/g, "\n");
}
