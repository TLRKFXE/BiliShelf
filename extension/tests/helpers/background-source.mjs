import fs from "node:fs/promises";
import path from "node:path";

/**
 * Reads the background entrypoint together with all modular background files
 * under extension/background so source-level contract tests work across the split architecture.
 */
export async function readBackgroundModuleSources(extensionRoot) {
  const entrypointPath = path.join(extensionRoot, "entrypoints", "background.ts");
  const modulesDir = path.join(extensionRoot, "background");
  const moduleNames = (await fs.readdir(modulesDir))
    .filter((name) => name.endsWith(".ts"))
    .sort();
  const parts = await Promise.all([
    ...moduleNames.map((name) =>
      fs.readFile(path.join(modulesDir, name), "utf8"),
    ),
    fs.readFile(entrypointPath, "utf8"),
  ]);
  return parts.join("\n\n");
}
