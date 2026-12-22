// @ts-check
/**
 * Keeps sharp working inside an editor on a Linux desktop. The CLI runs on the editor's own
 * Node.js, whose process already holds the system's glib, since Electron links to it. sharp's
 * native build brings a copy of its own, and the two clash: a recent system crashes on the
 * first image, an older one works with hundreds of errors on the way. sharp also publishes a
 * WebAssembly build with no glib, which it loads by itself when the native one does not load.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** What the native build's own script starts with once it is guarded. */
export const GUARD = `// Inside an editor on Linux this build clashes with the system's glib, which the editor has
// loaded, so sharp uses its WebAssembly build there. Any other Node.js uses this one.
if (process.versions.electron) throw new Error("sharp's native build is not used inside an editor");
`;

/**
 * Makes sharp's native build for a Linux desktop refuse to load in an Electron process, so
 * sharp falls back to its WebAssembly build. Leaving the native build out would not do: Node.js
 * would go on looking in the folders above and take one it finds there.
 *
 * @param {string} modules a `node_modules` folder
 * @returns {string[]} the native builds guarded, none where no Linux desktop build is installed
 * @throws when a build cannot be guarded, or the WebAssembly build of the same version is not
 *   beside it
 */
export function guardNative(modules) {
  const img = path.join(modules, '@img');
  const names = (existsSync(img) ? readdirSync(img) : []).filter((name) =>
    /^sharp-linux-(?:x64|arm64)$/.test(name),
  );
  for (const name of names) {
    const { version, exports } = manifestOf(path.join(img, name));
    const wasm = path.join(img, 'sharp-wasm32');
    if (!existsSync(wasm) || manifestOf(wasm).version !== version) {
      throw new Error(`@img/${name} has no @img/sharp-wasm32 ${version} beside it to fall back to`);
    }
    const entry = exports?.['./sharp.node'];
    if (typeof entry !== 'string' || !entry.endsWith('.cjs')) {
      throw new Error(`@img/${name} ${version} starts from ${entry}, not from a script`);
    }
    const file = path.join(img, name, entry);
    const script = readFileSync(file, 'utf8');
    if (!script.startsWith(GUARD)) writeFileSync(file, GUARD + script);
  }
  return names;
}

/**
 * @param {string} folder a package's folder
 * @returns {{ version: string, exports?: Record<string, unknown> }}
 */
function manifestOf(folder) {
  return JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'));
}
