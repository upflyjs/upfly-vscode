/**
 * The `watch` part of a project's `upfly.config.json`, read as data, and the edits that add a
 * folder to its `skip` list and write the answer to the folder question. The extension never
 * runs a config written as code (`upfly.config.ts`, `.js` and the rest), and no CLI command
 * prints the settings it holds, so a project configured that way is watched as if it had no
 * `watch` part, but for the choices the person made, which the workspace's state keeps.
 */

import { type FormattingOptions, applyEdits, modify } from 'jsonc-parser';
import { UPFLY_SCHEMA } from './convert-config.js';
import {
  CODE_CONFIG_FILES,
  type FolderFiles,
  JSON_CONFIG_FILE,
  isOldExtensionConfig,
  readConfigText,
} from './project-config.js';
import type { WatchedFolders } from './watch-paths.js';

/** Which config the project holds, as far as the watcher can read it. */
export type ConfigKind = 'none' | 'json' | 'code' | 'old' | 'unreadable';

/** How the watcher treats a project's new images. */
export interface WatchSettings extends WatchedFolders {
  readonly config: ConfigKind;
  /** The config file the CLI reads, relative to the project, or null when there is none. */
  readonly file: string | null;
  /** Keep each converted image's original beside it. */
  readonly keepOriginals: boolean;
  /** Convert an image from outside the editor as one pasted in it, its original removed. */
  readonly outsideReplace: boolean;
  /** The format images convert to. */
  readonly format: 'webp' | 'avif';
}

const DEFAULTS = {
  folders: null,
  skip: [],
  keepOriginals: false,
  outsideReplace: false,
  format: 'webp',
} as const;

/**
 * The watch settings of a project, from the config at its top.
 *
 * @param files the project folder's files
 */
export function watchSettings(files: FolderFiles): WatchSettings {
  const code = CODE_CONFIG_FILES.find((file) => files.exists(file));
  if (code !== undefined) return { ...DEFAULTS, config: 'code', file: code };
  if (!files.exists(JSON_CONFIG_FILE)) return { ...DEFAULTS, config: 'none', file: null };
  const text = files.read(JSON_CONFIG_FILE);
  const value = text === null ? undefined : readConfigText(text);
  if (text === null || !isRecord(value)) {
    return { ...DEFAULTS, config: 'unreadable', file: JSON_CONFIG_FILE };
  }
  if (isOldExtensionConfig(text)) return { ...DEFAULTS, config: 'old', file: JSON_CONFIG_FILE };
  const watch = isRecord(value.watch) ? value.watch : {};
  return {
    config: 'json',
    file: JSON_CONFIG_FILE,
    folders: Array.isArray(watch.folders) ? folderList(watch.folders) : null,
    skip: Array.isArray(watch.skip) ? folderList(watch.skip) : [],
    keepOriginals: watch.keepOriginals === true,
    outsideReplace: watch.outside === 'replace',
    format: value.format === 'avif' ? 'avif' : 'webp',
  };
}

/**
 * A folder as the CLI reads one from the config: with `/`, no leading `./` and no trailing
 * `/`, `.` for the project itself.
 *
 * @param written the folder as the config writes it
 * @returns the folder, or null when it is not inside the project
 */
export function normalFolder(written: string): string | null {
  const slashed = written.replace(/\\/g, '/');
  if (slashed.startsWith('/') || /^[A-Za-z]:/.test(slashed)) return null;
  const segments = slashed.split('/').filter((segment) => segment !== '' && segment !== '.');
  if (segments.includes('..')) return null;
  return segments.length === 0 ? '.' : segments.join('/');
}

/** What adding a folder to `watch.skip` comes to. */
export type SkipEdit =
  /** The config's new text. */
  | { readonly kind: 'write'; readonly text: string }
  /** The folder, or one holding it, is skipped already. */
  | { readonly kind: 'already'; readonly by: string }
  /** The config cannot hold the choice, so the workspace's own state keeps it, for this reason. */
  | { readonly kind: 'elsewhere'; readonly why: string }
  | { readonly kind: 'refused'; readonly message: string };

/**
 * Why the project's config cannot hold the person's choice of watched folders, as the end of a
 * sentence, or null when it can: a config written as code is never changed, the old
 * extension's is not Upfly 3's, and one that cannot be read is never written over.
 *
 * @param settings the project's watch settings
 */
export function unwritable(settings: WatchSettings): string | null {
  switch (settings.config) {
    case 'code':
      return `${settings.file} is written as code, which Upfly does not change`;
    case 'old':
      return "upfly.config.json is the old Upfly extension's, which Upfly 3 cannot read";
    case 'unreadable':
      return 'upfly.config.json could not be read as JSON';
    default:
      return null;
  }
}

/**
 * Adds a folder to `watch.skip` in `upfly.config.json`, keeping its comments and every other
 * setting as written, or writes a new config holding the `$schema` line `upfly init` writes
 * and the `watch` part only.
 *
 * @param text the config's text, or null when there is none or it could not be read
 * @param settings the project's watch settings, read from the same text
 * @param folder the folder, relative to the project with `/`
 */
export function skipEdit(text: string | null, settings: WatchSettings, folder: string): SkipEdit {
  const by = settings.skip.find(
    (skip) => skip === '.' || skip === folder || folder.startsWith(`${skip}/`),
  );
  if (by !== undefined) return { kind: 'already', by };
  const why = unwritable(settings);
  if (why !== null) return { kind: 'elsewhere', why };
  if (settings.config === 'none') {
    const config = { $schema: UPFLY_SCHEMA, watch: { skip: [folder] } };
    return { kind: 'write', text: `${JSON.stringify(config, null, 2)}\n` };
  }
  const value = text === null ? undefined : readConfigText(text);
  if (text === null || !isRecord(value)) {
    return { kind: 'elsewhere', why: 'upfly.config.json could not be read as JSON' };
  }
  const watch = value.watch;
  const skip = isRecord(watch) ? watch.skip : undefined;
  if ((watch !== undefined && !isRecord(watch)) || (skip !== undefined && !Array.isArray(skip))) {
    return refused(
      'watch.skip in upfly.config.json is not a list of folders, so Upfly does not change it. Correct it, then try again.',
    );
  }
  const formattingOptions = formattingOf(text);
  const edits = !isRecord(watch)
    ? // After the $schema line, so the edit reformats no line the person wrote.
      modify(
        text,
        ['watch'],
        { skip: [folder] },
        { formattingOptions, getInsertionIndex: afterSchema },
      )
    : skip === undefined
      ? modify(text, ['watch', 'skip'], [folder], {
          formattingOptions,
          getInsertionIndex: () => 0,
        })
      : modify(text, ['watch', 'skip', -1], folder, { formattingOptions, isArrayInsertion: true });
  return { kind: 'write', text: applyEdits(text, edits) };
}

/** What writing the answer to the folder question comes to. */
export type WatchEdit =
  /** The config's new text. */
  | { readonly kind: 'write'; readonly text: string }
  /** The config says this already. */
  | { readonly kind: 'same' }
  /** The config cannot hold the answer, so the workspace's own state keeps it, for this reason. */
  | { readonly kind: 'elsewhere'; readonly why: string }
  | { readonly kind: 'refused'; readonly message: string };

/**
 * Writes the folders the person chose into `watch.folders` and `watch.skip` of
 * `upfly.config.json`, keeping its comments and every other setting as written, or writes a
 * new config holding the `$schema` line and the `watch` part only. `folders` is written only
 * when the answer has it, so a config without it keeps every folder named public watched.
 *
 * @param text the config's text, or null when there is none or it could not be read
 * @param settings the project's watch settings, read from the same text
 * @param answer the watched and skipped folders the answer comes to
 */
export function watchEdit(
  text: string | null,
  settings: WatchSettings,
  answer: WatchedFolders,
): WatchEdit {
  const why = unwritable(settings);
  if (why !== null) return { kind: 'elsewhere', why };
  const wanted = {
    ...(answer.folders === null ? {} : { folders: answer.folders }),
    ...(answer.skip.length === 0 ? {} : { skip: answer.skip }),
  };
  const value = text === null ? undefined : readConfigText(text);
  if (settings.config === 'none' || text === null || !isRecord(value)) {
    if (settings.config !== 'none') {
      return { kind: 'elsewhere', why: 'upfly.config.json could not be read as JSON' };
    }
    const config = { $schema: UPFLY_SCHEMA, watch: wanted };
    return { kind: 'write', text: `${JSON.stringify(config, null, 2)}\n` };
  }
  const lists = watchLists(value.watch);
  if (lists === null) {
    return {
      kind: 'refused',
      message:
        'watch in upfly.config.json does not list its folders as Upfly 3 reads them, so Upfly does not change it. Correct it, then try again.',
    };
  }
  const sameFolders =
    answer.folders === null
      ? lists.folders === null
      : lists.folders !== null && sameList(lists.folders, answer.folders);
  const sameSkip = sameList(lists.skip, answer.skip);
  if (sameFolders && sameSkip) return { kind: 'same' };
  const formattingOptions = formattingOf(text);
  if (!isRecord(value.watch)) {
    const edits = modify(text, ['watch'], wanted, {
      formattingOptions,
      getInsertionIndex: afterSchema,
    });
    return { kind: 'write', text: applyEdits(text, edits) };
  }
  let edited = text;
  const set = (key: string, list: readonly string[]) => {
    edited = applyEdits(edited, modify(edited, ['watch', key], list, { formattingOptions }));
  };
  if (!sameSkip) set('skip', answer.skip);
  if (!sameFolders && answer.folders !== null) set('folders', answer.folders);
  return { kind: 'write', text: edited };
}

/**
 * The folders of a config's `watch` part, as the CLI reads them: `folders` null when unset, or
 * null for the whole part when it, or one of its lists, has another shape.
 */
function watchLists(watch: unknown): { folders: string[] | null; skip: string[] } | null {
  if (watch === undefined) return { folders: null, skip: [] };
  if (!isRecord(watch)) return null;
  const { folders, skip } = watch;
  if (folders !== undefined && !Array.isArray(folders)) return null;
  if (skip !== undefined && !Array.isArray(skip)) return null;
  return {
    folders: folders === undefined ? null : folderList(folders),
    skip: skip === undefined ? [] : folderList(skip),
  };
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((entry, index) => entry === b[index]);
}

function refused(message: string): SkipEdit {
  return { kind: 'refused', message };
}

/** The file's own line endings and indentation, so an edit matches what is there. */
function formattingOf(text: string): FormattingOptions {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const indent = /^([ \t]+)\S/m.exec(text)?.[1] ?? '  ';
  return indent.startsWith('\t')
    ? { insertSpaces: false, tabSize: 1, eol }
    : { insertSpaces: true, tabSize: indent.length, eol };
}

function afterSchema(properties: string[]): number {
  const at = properties.indexOf('$schema');
  return at === -1 ? 0 : at + 1;
}

/** The folders of a list in the config, each as the CLI reads it, those outside the project left out. */
function folderList(written: readonly unknown[]): string[] {
  return written
    .filter((entry): entry is string => typeof entry === 'string')
    .map(normalFolder)
    .filter((entry): entry is string => entry !== null);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
