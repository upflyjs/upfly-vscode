/**
 * The folder question. When a trusted workspace opens, each workspace folder holding watched
 * folders nobody answered for gets one question: a notice naming them, and a picker where each
 * comes ticked from evidence, a line naming one of its images, never from its name. The answer
 * goes into the project's `upfly.config.json`, or the workspace's state when the config cannot
 * hold it, and is trusted from then on. Unanswered, new images convert as before, a status bar
 * item waits, and the question shows again at the next opening. A watched folder that appears
 * later is asked for at its first new image. In a workspace VS Code does not trust, nothing is
 * asked until trust is granted.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import * as vscode from 'vscode';
import type { AuditImage, AuditResult } from './contract.js';
import type { FolderAnswers } from './folder-answers.js';
import { elsewhereText } from './folder-answers.js';
import {
  type Candidate,
  type Entry,
  type PickerItem,
  answerOf,
  candidates,
  folderQuestion,
  imageFolders,
  pickerItem,
  publicFolders,
  waitingText,
  watchedRoots,
} from './folders.js';
import type { Host } from './host.js';
import { gitIn, ignoredPaths, isRepository } from './new-images.js';
import { JSON_CONFIG_FILE } from './project-config.js';
import type { WaitingOriginals } from './waiting.js';
import { formatName } from './watch-batch.js';
import { watchEdit } from './watch-config.js';
import type { WatchPart } from './watch-ui.js';

/** What the folder question gives the rest of the extension: read by its tests. */
export interface FoldersPart {
  /** Each question shown when a workspace opened, as its text. */
  questions(): readonly string[];
  /** Each picker shown, as its rows. */
  pickers(): readonly (readonly PickerItem[])[];
  /** Answers every later picker with the folders the function ticks, or closes it on undefined. */
  answerPickers(answer: (rows: readonly PickerItem[]) => readonly string[] | undefined): void;
  /** Settles once the last look at the workspace, and any question it asked, is done. */
  checked(): Promise<void>;
  /** Looks at the workspace again, as its next opening does. */
  checkAgain(): Promise<void>;
  /** What the status bar item shows, or null while it is hidden. */
  statusBar(): { readonly text: string; readonly tooltip: string } | null;
}

/** A workspace folder's folders waiting for an answer, as last found. */
interface Pending {
  readonly folder: vscode.WorkspaceFolder;
  readonly shown: readonly Candidate[];
}

const COMMAND = 'upfly.chooseFolders';
const CHOOSE = 'Choose folders';
/** The state key of each workspace folder's folders of images, as last looked at. */
const SEEN_KEY = 'upfly.imageFolders';

/**
 * Registers the folder question, its status bar item and its command.
 *
 * @param context the extension's context, whose workspace state remembers the folders seen
 * @param host the shared runner and log
 * @param parts the watcher, the waiting originals, the kept answers, and the first start's
 *   notice, which the question waits for
 */
export function registerFolders(
  context: vscode.ExtensionContext,
  host: Host,
  parts: {
    readonly watch: WatchPart;
    readonly waiting: WaitingOriginals;
    readonly answers: FolderAnswers;
    readonly noticeClosed: () => Promise<void>;
  },
): FoldersPart {
  const { watch, waiting, answers } = parts;
  const status = vscode.window.createStatusBarItem(
    'upfly.folders',
    vscode.StatusBarAlignment.Left,
    8,
  );
  status.name = 'Upfly folders to choose';
  status.command = COMMAND;
  const pending = new Map<string, Pending>();
  /** The watched folders each workspace folder had at the last look, by its URI. */
  const known = new Map<string, Set<string>>();
  /** Watched folders asked for at their first image this session, by workspace folder. */
  const askedLater = new Set<string>();
  const asked: string[] = [];
  const shownPickers: (readonly PickerItem[])[] = [];
  let pickerAnswer: ((rows: readonly PickerItem[]) => readonly string[] | undefined) | null = null;
  let started = false;
  let last: Promise<void> = Promise.resolve();
  /** Settles once the latest question is shown, not answered. */
  let asking: Promise<void> = Promise.resolve();

  /**
   * The folders of a workspace folder the question lists, ticked, with evidence from an audit
   * when something is unanswered or folders of images appeared since the last look.
   *
   * @param all whether to list every folder, answered ones too, to change an answer
   */
  async function survey(folder: vscode.WorkspaceFolder, all: boolean): Promise<Candidate[]> {
    const root = folder.uri.fsPath;
    const settings = watch.settingsOf(folder);
    const named = await publicFolders(entriesIn(root));
    const ignored = new Set(await ignoredOf(folder, named));
    const publics = named.filter((entry) => !ignored.has(entry));
    const there = (entry: { folder: string }) =>
      existsSync(path.join(root, ...entry.folder.split('/')));
    const key = folder.uri.toString();
    known.set(
      key,
      new Set(
        watchedRoots(publics, settings, true)
          .filter(there)
          .map((entry) => entry.folder),
      ),
    );
    const roots = watchedRoots(publics, settings, all).filter(there);
    if (roots.length === 0) return [];
    const images = await imageFolders(
      entriesIn(root),
      roots.map((entry) => entry.folder),
    );
    const seen = context.workspaceState.get<Record<string, string[]>>(SEEN_KEY) ?? {};
    const changed = (seen[key] ?? []).join('\n') !== images.join('\n');
    if (!all && !changed && roots.every((entry) => entry.answered)) {
      return candidates(roots, null, settings);
    }
    const evidence = await audit(folder);
    const found = candidates(roots, evidence, settings);
    const inside = found.filter((entry) => entry.kind === 'inside').map((entry) => entry.folder);
    // The watcher never converts what git ignores, so such a folder needs no answer.
    const unwatched = new Set(await ignoredOf(folder, inside));
    const shown = found.filter((entry) => !unwatched.has(entry.folder));
    // Only a look that left nothing unanswered is remembered, so an ignored question about a
    // folder inside a watched one shows again at the next opening.
    if (shown.every((entry) => entry.answered)) {
      await context.workspaceState.update(SEEN_KEY, { ...seen, [key]: images });
    }
    return shown;
  }

  /** Every image of the project with its references, or null when the audit gave none. */
  async function audit(folder: vscode.WorkspaceFolder): Promise<readonly AuditImage[] | null> {
    const outcome = await host.run(folder, 'audit', ['--include-images', '--no-probe'], {
      label: 'reading which images the code names',
      steadyLabel: true,
      lowPriority: true,
    });
    if (outcome.kind !== 'result') {
      host.log.info(
        `${folder.name}: the folders to choose come ticked as new images convert today, since the project could not be read.`,
      );
      return null;
    }
    return (outcome.result as AuditResult).images ?? null;
  }

  /** The paths git ignores, of those given; none without git, or when git cannot answer. */
  async function ignoredOf(
    folder: vscode.WorkspaceFolder,
    paths: readonly string[],
  ): Promise<string[]> {
    if (paths.length === 0) return [];
    const git = gitIn(folder.uri.fsPath);
    if ((await isRepository(git)) !== true) return [];
    try {
      return [...(await ignoredPaths(git, paths))];
    } catch {
      return [];
    }
  }

  /** Looks at the workspace folders given, then asks once for those with folders unanswered. */
  async function check(folders: readonly vscode.WorkspaceFolder[]): Promise<void> {
    if (!started) return;
    const found: Pending[] = [];
    for (const folder of folders) {
      if (folder.uri.scheme !== 'file') continue;
      const shown = await survey(folder, false);
      const key = folder.uri.toString();
      if (shown.some((entry) => !entry.answered)) {
        const entry = { folder, shown };
        pending.set(key, entry);
        found.push(entry);
      } else {
        pending.delete(key);
      }
    }
    showStatus();
    if (found.length > 0) ask(found);
  }

  /**
   * The notice for the folders waiting for an answer, whose button opens each picker. It
   * shows once the first start's notice is closed; left unanswered, nothing waits for it.
   */
  function ask(found: readonly Pending[]): void {
    asking = (async () => {
      await parts.noticeClosed();
      const text = questionFor(found);
      asked.push(text);
      host.log.info(text);
      void vscode.window.showInformationMessage(text, CHOOSE).then(async (choice) => {
        if (choice !== CHOOSE) return;
        for (const entry of found) {
          const current = pending.get(entry.folder.uri.toString());
          if (current !== undefined) await pick(current.folder, current.shown);
        }
      });
    })();
  }

  function questionFor(found: readonly Pending[]): string {
    const [only] = found;
    if (found.length === 1 && only !== undefined) {
      const format = watch.settingsOf(only.folder).format;
      return folderQuestion(
        only.folder.name,
        only.shown.filter((entry) => !entry.answered),
        format,
      );
    }
    const names = found.map((entry) => entry.folder.name);
    const format = found[0] === undefined ? 'webp' : watch.settingsOf(found[0].folder).format;
    return `Upfly converts each new image to ${formatName(format)} as it arrives. Choose the folders where it should, in ${names.slice(0, -1).join(', ')} and ${names.at(-1)}.`;
  }

  /**
   * The picker for one workspace folder; the answer is kept once the person accepts it.
   *
   * @returns whether the person answered
   */
  async function pick(
    folder: vscode.WorkspaceFolder,
    shown: readonly Candidate[],
  ): Promise<boolean> {
    const rows = shown.map(pickerItem);
    shownPickers.push(rows);
    const format = formatName(watch.settingsOf(folder).format);
    let chosen: readonly string[] | undefined;
    if (pickerAnswer !== null) {
      chosen = pickerAnswer(rows);
    } else {
      const picked = await vscode.window.showQuickPick(
        rows.map((row) => ({ ...row })),
        {
          canPickMany: true,
          ignoreFocusOut: true,
          title: `Upfly: where new images in ${folder.name} are converted to ${format}`,
          placeHolder: `A tick means each new image in that folder is converted to ${format}.`,
        },
      );
      chosen = picked?.map((row) => row.label);
    }
    if (chosen === undefined) return false;
    return keep(folder, shown, new Set(chosen));
  }

  /** Keeps an answer: in the config, or the workspace's state when the config cannot hold it. */
  async function keep(
    folder: vscode.WorkspaceFolder,
    shown: readonly Candidate[],
    picked: ReadonlySet<string>,
  ): Promise<boolean> {
    const key = folder.uri.toString();
    const settings = watch.settingsOf(folder);
    const answer = answerOf(shown, picked, settings);
    const file = path.join(folder.uri.fsPath, JSON_CONFIG_FILE);
    if (vscode.workspace.textDocuments.some((doc) => doc.isDirty && doc.uri.fsPath === file)) {
      host.refuse(
        {
          message: `upfly.config.json in ${folder.name} has changes not saved in the editor. Save or revert them first, then choose the folders again: Upfly writes the file on disk.`,
          next: null,
          actions: [],
        },
        () => undefined,
      );
      return false;
    }
    const edit = watchEdit(readText(file), settings, answer);
    let where = `upfly.config.json of ${folder.name}`;
    switch (edit.kind) {
      case 'refused':
        host.refuse({ message: edit.message, next: null, actions: [] }, () => undefined);
        return false;
      case 'elsewhere':
        await answers.set(key, answer);
        where = elsewhereText(edit.why);
        break;
      case 'write':
        writeFileSync(file, edit.text);
        break;
      default:
        break;
    }
    const left = shown.filter((entry) => !picked.has(entry.folder)).map((entry) => entry.folder);
    await leaveAlone(folder, left);
    pending.delete(key);
    showStatus();
    const told = answeredText(
      shown,
      picked,
      edit.kind === 'elsewhere' ? where : `Saved in ${where}.`,
    );
    host.log.info(told);
    void vscode.window.showInformationMessage(told);
    return true;
  }

  /**
   * What a folder left alone means at once: its originals no longer wait to be removed, so a
   * click on the count never offers them, and its images' entries leave the Problems panel.
   */
  async function leaveAlone(
    folder: vscode.WorkspaceFolder,
    folders: readonly string[],
  ): Promise<void> {
    if (folders.length === 0) return;
    const key = folder.uri.toString();
    const inside = (file: string) =>
      folders.some((entry) => entry === '.' || file.startsWith(`${entry}/`));
    const left = waiting.inFolder(key).filter((entry) => inside(entry.original));
    for (const entry of left) {
      host.log.info(
        `${folder.name}: ${entry.original} no longer waits to be removed: its folder is left alone.`,
      );
    }
    await waiting.remove(
      key,
      left.map((entry) => entry.original),
    );
    watch.forgetUnder(folder, folders);
  }

  /** The command: the picker for the folder named, the one waiting, or one the person picks. */
  async function choose(target?: unknown): Promise<boolean | undefined> {
    if (!vscode.workspace.isTrusted) {
      host.refuse(
        {
          message:
            'This workspace is not trusted, so Upfly changes no file in it. Trust the workspace to choose where new images are converted.',
          next: null,
          actions: [{ kind: 'trust', title: 'Manage Workspace Trust' }],
        },
        () => void vscode.commands.executeCommand('workbench.trust.manage'),
      );
      return undefined;
    }
    const folder = await folderFor(target);
    if (folder === undefined) return undefined;
    const shown = await survey(folder, true);
    if (shown.length === 0) {
      void vscode.window.showInformationMessage(
        `Upfly watches no folder in ${folder.name} for new images: it holds no folder named public, and its config names none.`,
      );
      return undefined;
    }
    return pick(folder, shown);
  }

  async function folderFor(target: unknown): Promise<vscode.WorkspaceFolder | undefined> {
    if (target instanceof vscode.Uri) return vscode.workspace.getWorkspaceFolder(target);
    const waitingFolders = [...pending.values()].map((entry) => entry.folder);
    const choices = waitingFolders.length > 0 ? waitingFolders : fileFolders();
    if (choices.length <= 1) return choices[0];
    return (
      await vscode.window.showQuickPick(
        choices.map((folder) => ({ label: folder.name, description: folder.uri.fsPath, folder })),
        { placeHolder: 'Choose where new images are converted in which folder?' },
      )
    )?.folder;
  }

  /** Asks for a watched folder that appeared since the last look, at its first new image. */
  function heard(folder: vscode.WorkspaceFolder, image: string): void {
    if (!started) return;
    const key = folder.uri.toString();
    const holder = image
      .split('/')
      .slice(0, -1)
      .map((_, index, parts) => parts.slice(0, index + 1).join('/'))
      .filter((entry) => entry.split('/').at(-1) === 'public')
      .at(-1);
    const roots = known.get(key);
    if (holder === undefined || roots === undefined || roots.has(holder)) return;
    const later = `${key}\0${holder}`;
    if (askedLater.has(later)) return;
    askedLater.add(later);
    last = last.then(async () => {
      const shown = await survey(folder, false);
      if (!shown.some((entry) => !entry.answered)) return;
      const entry = { folder, shown };
      pending.set(key, entry);
      showStatus();
      ask([entry]);
    });
  }

  function showStatus(): void {
    const waitingFolders = [...pending.values()].map((entry) => ({
      name: entry.folder.name,
      folders: entry.shown.filter((candidate) => !candidate.answered).map((c) => c.folder),
    }));
    if (!started || waitingFolders.length === 0) {
      status.hide();
      return;
    }
    const shown = waitingText(waitingFolders);
    status.text = shown.text;
    status.tooltip = shown.tooltip;
    status.show();
  }

  function start(): void {
    if (started) return;
    started = true;
    last = last
      .then(() => check(fileFolders()))
      .catch((error: unknown) => {
        host.log.warn(
          `Upfly could not look for the folders new images arrive in: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
  }

  context.subscriptions.push(
    status,
    vscode.commands.registerCommand(COMMAND, choose),
    vscode.workspace.onDidChangeWorkspaceFolders((event) => {
      if (started) last = last.then(() => check(event.added));
    }),
  );
  watch.onImageHeard(heard);
  if (vscode.workspace.isTrusted) start();
  else context.subscriptions.push(vscode.workspace.onDidGrantWorkspaceTrust(start));

  return {
    questions: () => asked,
    pickers: () => shownPickers,
    answerPickers: (answer) => {
      pickerAnswer = answer;
    },
    checked: () => last.then(() => asking),
    checkAgain: () => {
      last = last.then(() => check(fileFolders()));
      return last.then(() => asking);
    },
    statusBar: () =>
      status.text === '' || pending.size === 0 || !started
        ? null
        : { text: status.text, tooltip: typeof status.tooltip === 'string' ? status.tooltip : '' },
  };
}

/**
 * What the person is told once an answer is kept.
 *
 * @param shown the folders the picker listed
 * @param picked the folders ticked
 * @param where the sentence saying where the answer is kept
 */
function answeredText(
  shown: readonly Candidate[],
  picked: ReadonlySet<string>,
  where: string,
): string {
  const ticked = shown.filter((entry) => picked.has(entry.folder)).map((entry) => entry.folder);
  const left = shown.filter((entry) => !picked.has(entry.folder)).map((entry) => entry.folder);
  const parts = [
    ...(ticked.length > 0 ? [`Upfly converts new images in ${list(ticked)}`] : []),
    ...(left.length > 0 ? [`it leaves ${list(left)} alone`] : []),
  ];
  const said = parts.join(', and ');
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}. ${where}`;
}

function list(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** A folder's entries, by its path relative to the workspace folder, read without blocking. */
function entriesIn(root: string): (dir: string) => Promise<readonly Entry[]> {
  return async (dir) => {
    try {
      return await readdir(path.join(root, ...dir.split('/')), { withFileTypes: true });
    } catch {
      return [];
    }
  };
}

function readText(file: string): string | null {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/** The workspace folders on disk; a virtual folder has no files the CLI could read. */
function fileFolders(): readonly vscode.WorkspaceFolder[] {
  return (vscode.workspace.workspaceFolders ?? []).filter((folder) => folder.uri.scheme === 'file');
}
