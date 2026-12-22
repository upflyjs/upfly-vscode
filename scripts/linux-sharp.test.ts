import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { guardNative } from './linux-sharp.mjs';

describe('guardNative', () => {
  let work = '';
  let modules = '';

  beforeEach(() => {
    work = mkdtempSync(path.join(tmpdir(), 'upfly-linux-sharp-'));
    modules = path.join(work, 'node_modules');
  });
  afterEach(() => {
    rmSync(work, { recursive: true, force: true });
  });

  /** A stand-in for one of sharp's platform packages, whose build only says its own name. */
  function build(name: string, { version = '0.35.6', entry = 'index.cjs' } = {}): void {
    const folder = path.join(modules, '@img', name);
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      path.join(folder, 'package.json'),
      JSON.stringify({ name: `@img/${name}`, version, exports: { './sharp.node': `./${entry}` } }),
    );
    writeFileSync(path.join(folder, entry), `module.exports = '${name}';\n`);
  }

  /** What loading the native build gives in a plain Node.js, or in one inside Electron. */
  function loaded(inside: 'node' | 'electron', name = 'sharp-linux-x64'): string {
    const versions =
      "Object.defineProperty(process, 'versions', { value: { ...process.versions, electron: '43.8.13' } });";
    const load = `try { console.log(require('@img/${name}/sharp.node')); } catch (error) { console.log('refused'); }`;
    const { stdout } = spawnSync(
      process.execPath,
      ['-e', inside === 'electron' ? versions + load : load],
      { cwd: work, encoding: 'utf8' },
    );
    return stdout.trim();
  }

  it('keeps the native build out of an Electron process, and in every other Node.js', () => {
    build('sharp-linux-x64');
    build('sharp-wasm32');
    expect(loaded('electron')).toBe('sharp-linux-x64');

    expect(guardNative(modules)).toEqual(['sharp-linux-x64']);

    expect(loaded('electron')).toBe('refused');
    expect(loaded('node')).toBe('sharp-linux-x64');
  });

  it('guards the build for arm64 too', () => {
    build('sharp-linux-arm64');
    build('sharp-wasm32');
    guardNative(modules);
    expect(loaded('electron', 'sharp-linux-arm64')).toBe('refused');
  });

  it('changes nothing the second time', () => {
    build('sharp-linux-x64');
    build('sharp-wasm32');
    guardNative(modules);
    const file = path.join(modules, '@img', 'sharp-linux-x64', 'index.cjs');
    const once = readFileSync(file, 'utf8');
    expect(guardNative(modules)).toEqual(['sharp-linux-x64']);
    expect(readFileSync(file, 'utf8')).toBe(once);
  });

  it('leaves alone a folder with no native build for a Linux desktop', () => {
    build('sharp-win32-x64');
    build('sharp-linuxmusl-x64');
    expect(guardNative(modules)).toEqual([]);
    expect(loaded('electron', 'sharp-win32-x64')).toBe('sharp-win32-x64');
    expect(loaded('electron', 'sharp-linuxmusl-x64')).toBe('sharp-linuxmusl-x64');
  });

  it('refuses when the WebAssembly build, which sharp then falls back to, is not beside it', () => {
    build('sharp-linux-x64');
    expect(() => guardNative(modules)).toThrow(/no @img\/sharp-wasm32 0\.35\.6 beside it/);
  });

  it('refuses a WebAssembly build of another version', () => {
    build('sharp-linux-x64');
    build('sharp-wasm32', { version: '0.35.5' });
    expect(() => guardNative(modules)).toThrow(/no @img\/sharp-wasm32 0\.35\.6 beside it/);
  });

  it('refuses a native build that does not start from a script', () => {
    build('sharp-linux-x64', { entry: 'sharp.node' });
    build('sharp-wasm32');
    expect(() => guardNative(modules)).toThrow(/starts from \.\/sharp\.node/);
  });
});
