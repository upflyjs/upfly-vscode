/**
 * The answers to the folder question that a project's config cannot hold: a config written as
 * code, which Upfly never changes, the old extension's, and one that cannot be read. They live
 * in the workspace's state, so they outlast a restart, and the watcher honours them as it does
 * the `watch` part of `upfly.config.json`. Once the config can hold answers, it alone decides.
 */

import type { WatchSettings } from './watch-config.js';
import type { WatchedFolders } from './watch-paths.js';

/** Where the answers are kept in the workspace's state. */
export const ANSWERS_KEY = 'upfly.folderAnswers';

/** The part of VS Code's workspace state the answers use. */
export interface AnswerStore {
  get<T>(key: string): T | undefined;
  update(key: string, value: unknown): Thenable<void>;
}

/** The answers kept in the workspace's state, by workspace folder. */
export class FolderAnswers {
  /** @param store the workspace's state */
  constructor(private readonly store: AnswerStore) {}

  /**
   * The answer kept for a workspace folder, or undefined when there is none.
   *
   * @param folder the folder's URI
   */
  get(folder: string): WatchedFolders | undefined {
    const value = this.all()[folder];
    return isAnswer(value) ? value : undefined;
  }

  /**
   * Keeps an answer for a workspace folder, in place of the one before.
   *
   * @param folder the folder's URI
   * @param answer the watched and skipped folders
   */
  async set(folder: string, answer: WatchedFolders): Promise<void> {
    await this.store.update(ANSWERS_KEY, { ...this.all(), [folder]: answer });
  }

  /**
   * Adds a folder to the kept answer's skip list, as Stop watching does.
   *
   * @param folder the workspace folder's URI
   * @param skipped the folder no longer watched, relative to it with `/`
   */
  async skip(folder: string, skipped: string): Promise<void> {
    const before = this.get(folder) ?? { folders: null, skip: [] };
    if (before.skip.includes(skipped)) return;
    await this.set(folder, { ...before, skip: [...before.skip, skipped] });
  }

  private all(): Record<string, unknown> {
    const value = this.store.get<unknown>(ANSWERS_KEY);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }
}

/**
 * A project's watch settings with the answer kept in the workspace's state, when its config
 * cannot hold one; otherwise the settings as the config gives them.
 *
 * @param settings the settings read from the project's config
 * @param kept the answer kept for the project, if any
 */
export function withAnswer(
  settings: WatchSettings,
  kept: WatchedFolders | undefined,
): WatchSettings {
  if (kept === undefined || settings.config === 'json' || settings.config === 'none') {
    return settings;
  }
  return { ...settings, folders: kept.folders, skip: kept.skip };
}

/**
 * The sentence that tells the person where a choice the config cannot hold is kept.
 *
 * @param why why the config cannot hold it, as `unwritable` says
 */
export function elsewhereText(why: string): string {
  return `Upfly keeps this choice in VS Code for this workspace, since ${why}: someone who opens the project on another computer is asked again.`;
}

function isAnswer(value: unknown): value is WatchedFolders {
  if (typeof value !== 'object' || value === null) return false;
  const answer = value as Record<string, unknown>;
  const folders = answer.folders;
  return (folders === null || isList(folders)) && isList(answer.skip);
}

function isList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}
