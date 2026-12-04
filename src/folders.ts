/**
 * The folder question: which folders new images can arrive in, which of them the project's
 * answer already covers, how each one comes ticked, and the answer as the config's `watch`
 * lists. A folder comes ticked from evidence, never from its name: a line names one of its
 * images, or it holds none yet. A folder whose images no line names, such as uploads an app
 * saves and only a database names, comes unticked, and so does such a folder inside a ticked
 * one. Paths are relative to the project, with `/`, as the CLI writes them.
 */

import path from 'node:path';
import type { AuditImage } from './contract.js';
import { plural } from './format.js';
import { formatName } from './watch-batch.js';
import type { WatchedFolders } from './watch-paths.js';

/** A folder the question lists. */
export interface Candidate {
  /** Relative to the project, with `/`; `.` for the project itself. */
  readonly folder: string;
  /** A watched folder, or a folder inside one whose images no line names. */
  readonly kind: 'watched' | 'inside';
  /** For a folder inside, the watched folder that holds it. */
  readonly within?: string;
  /** How many images it holds, at any depth, as the audit found them. */
  readonly images: number;
  /** How many of them a line names. */
  readonly named: number;
  /** Whether it comes ticked: by the answer when there is one, else by the evidence. */
  readonly ticked: boolean;
  /** Whether the project's answer covers it already. */
  readonly answered: boolean;
}

/** A watched folder, and whether the project's answer covers it. */
export interface Root {
  readonly folder: string;
  readonly answered: boolean;
}

/** A folder entry, as `readdir` gives one. */
export interface Entry {
  readonly name: string;
  isDirectory(): boolean;
}

/** The folders never looked in: Upfly's own, git's, and dependencies. */
const NEVER_LOOKED_IN = new Set(['.upfly', '.git', 'node_modules']);

/**
 * Whether a line names the image itself: a path that spells out its file name, as a literal
 * path does, or a line that holds its name where Upfly follows no reference, such as a
 * root-relative path whose served folder the project does not say (the audit's
 * `possibly-dead`). A path built at run time, such as `/uploads/${user.avatar}`, names no
 * image of its own, so it is no evidence that the folder's images belong to the code.
 *
 * @param image the image, with each reference that links it and its findings
 */
export function namesImage(image: AuditImage): boolean {
  if (image.findings.includes('possibly-dead')) return true;
  const name = path.posix.basename(image.path);
  return image.references.some((reference) => decoded(reference.text).includes(name));
}

/**
 * Every folder named `public` in a project, at any depth, but in dependencies, git's folder
 * and Upfly's own, looked for only so deep and through so many folders. Each folder is read
 * in turn and the editor gets control back between reads, so a large project never holds it
 * up.
 *
 * @param entries a folder's entries, by its path relative to the project, `.` for the top
 * @param limits how deep to look, and through how many folders
 */
export async function publicFolders(
  entries: (dir: string) => Promise<readonly Entry[]>,
  limits: { depth: number; folders: number } = { depth: 10, folders: 20_000 },
): Promise<string[]> {
  const found: string[] = [];
  let looked = 0;
  const walk = async (dir: string, depth: number): Promise<void> => {
    if (depth > limits.depth || looked >= limits.folders) return;
    looked += 1;
    for (const entry of await entries(dir)) {
      if (!entry.isDirectory() || NEVER_LOOKED_IN.has(entry.name)) continue;
      const inner = dir === '.' ? entry.name : `${dir}/${entry.name}`;
      if (entry.name === 'public') found.push(inner);
      await walk(inner, depth + 1);
    }
  };
  await walk('.', 1);
  // In path order, as every system lists them alike.
  return found.sort();
}

/**
 * Each folder inside the watched ones that holds an image itself, so a later opening can tell
 * whether a folder of images appeared since the last look, looked for only so deep and
 * through so many folders, giving the editor control back between reads.
 *
 * @param entries a folder's entries, by its path relative to the project
 * @param roots the watched folders
 * @param limits how deep to look below each, and through how many folders in all
 */
export async function imageFolders(
  entries: (dir: string) => Promise<readonly Entry[]>,
  roots: readonly string[],
  limits: { depth: number; folders: number } = { depth: 10, folders: 5_000 },
): Promise<string[]> {
  const found = new Set<string>();
  let looked = 0;
  const walk = async (dir: string, depth: number): Promise<void> => {
    if (depth > limits.depth || looked >= limits.folders) return;
    looked += 1;
    for (const entry of await entries(dir)) {
      const inner = dir === '.' ? entry.name : `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!NEVER_LOOKED_IN.has(entry.name)) await walk(inner, depth + 1);
      } else if (IMAGE_NAME.test(entry.name)) found.add(dir);
    }
  };
  for (const root of roots) await walk(root, 1);
  return [...found].sort();
}

/** A file name the CLI reads as an image. */
const IMAGE_NAME = /\.(avif|gif|jpe?g|png|svg|tiff?|webp)$/i;

/**
 * The watched folders the question is about. Without `watch.folders`, every folder named
 * `public`, none answered; with it, the folders it names, answered, and every folder named
 * `public` outside them, which the answer did not cover. A folder in `watch.skip` is answered
 * and left out, unless the question shows every folder to change an answer. `"folders": []`
 * watches nothing, so it asks about nothing.
 *
 * @param publics the folders named `public` in the project
 * @param settings the project's watched and skipped folders
 * @param all whether to show the skipped folders too
 */
export function watchedRoots(
  publics: readonly string[],
  settings: WatchedFolders,
  all = false,
): Root[] {
  const { folders, skip } = settings;
  if (folders !== null && folders.length === 0) return [];
  const listed = (folders ?? []).map((folder) => ({ folder, answered: true }));
  const outside = publics
    .filter((folder) => !(folders ?? []).some((named) => holds(named, folder)))
    .map((folder) => ({ folder, answered: false }));
  const roots = [...listed, ...outside];
  return all
    ? roots.map((root) => (covered(skip, root.folder) ? { ...root, answered: true } : root))
    : roots.filter((root) => !covered(skip, root.folder));
}

/**
 * The folders the question lists, each ticked: by the answer when the project has one for
 * it, else by the evidence. Inside each watched folder that a line names an image of, also
 * the highest folders whose images no line names. Without evidence, every watched folder
 * comes ticked, as new images convert today, and none inside is found.
 *
 * @param roots the watched folders
 * @param evidence every image of the project with its references, or null when the audit
 *   gave none
 * @param settings the project's watched and skipped folders
 */
export function candidates(
  roots: readonly Root[],
  evidence: readonly AuditImage[] | null,
  settings: WatchedFolders,
): Candidate[] {
  const listed = new Set(settings.folders ?? []);
  const answer = (folder: string, answered: boolean, otherwise: boolean): boolean =>
    answered ? !covered(settings.skip, folder) : otherwise;
  const found: Candidate[] = [];
  for (const root of roots) {
    const own = (evidence ?? []).filter((image) => deepestRoot(roots, image.path) === root.folder);
    const named = own.filter(namesImage).length;
    const evident = evidence === null || own.length === 0 || named > 0;
    found.push({
      folder: root.folder,
      kind: 'watched',
      images: own.length,
      named,
      ticked: answer(root.folder, root.answered, evident),
      answered: root.answered,
    });
    if (evidence === null || named === 0 || covered(settings.skip, root.folder)) continue;
    for (const inside of unnamedInside(root.folder, own)) {
      const answered = listed.has(inside.folder) || covered(settings.skip, inside.folder);
      found.push({
        folder: inside.folder,
        kind: 'inside',
        within: root.folder,
        images: inside.images,
        named: 0,
        ticked: answer(inside.folder, answered, false),
        answered,
      });
    }
  }
  return found;
}

/**
 * The project's `watch` lists once the person answered: each folder shown and ticked in
 * `folders`, each other one in `skip`, unless a folder ticked inside it would be skipped
 * with it. With nothing ticked and no `folders` yet, `folders` stays unset, so every folder
 * named `public` stays watched and a new one is asked about. Folders the question did not
 * show keep their place.
 *
 * @param shown the folders the question listed
 * @param picked the folders the person ticked
 * @param settings the project's watched and skipped folders before the answer
 */
export function answerOf(
  shown: readonly Candidate[],
  picked: ReadonlySet<string>,
  settings: WatchedFolders,
): WatchedFolders {
  const ticked = shown.filter((entry) => picked.has(entry.folder)).map((entry) => entry.folder);
  const unticked = shown
    .filter((entry) => !picked.has(entry.folder))
    .map((entry) => entry.folder)
    .filter((folder) => !ticked.some((inner) => inner !== folder && holds(folder, inner)));
  // Entries already there keep their place unless the answer changed them.
  const shownSet = new Set(shown.map((entry) => entry.folder));
  const stays = (changed: readonly string[]) => (folder: string) =>
    !shownSet.has(folder) || changed.includes(folder);
  return {
    folders:
      settings.folders === null && ticked.length === 0
        ? null
        : unique([...(settings.folders ?? []).filter(stays(ticked)), ...ticked]),
    skip: unique([...settings.skip.filter(stays(unticked)), ...unticked]),
  };
}

/**
 * The question shown when a workspace folder opens with folders nobody answered for.
 *
 * @param project the workspace folder's name
 * @param unanswered the folders not answered for
 * @param format the format new images convert to
 */
export function folderQuestion(
  project: string,
  unanswered: readonly Candidate[],
  format: 'webp' | 'avif',
): string {
  const lead = `Upfly converts each new image to ${formatName(format)} as it arrives.`;
  const [only] = unanswered;
  if (unanswered.length === 1 && only !== undefined) {
    return `${lead} Should it convert new images in ${only.folder} (in ${project})?`;
  }
  return `${lead} Choose the folders of ${project} where it should: ${list(unanswered.map((entry) => entry.folder))}.`;
}

/** One row of the picker. */
export interface PickerItem {
  readonly label: string;
  readonly description: string;
  readonly detail?: string;
  readonly picked: boolean;
}

/**
 * A folder's row in the picker: what it holds, and why it came unticked when it did.
 *
 * @param entry the folder
 */
export function pickerItem(entry: Candidate): PickerItem {
  const holdsText =
    entry.images === 0
      ? 'no image yet'
      : entry.named === 0
        ? `${plural(entry.images, 'image')}, none named in the code`
        : entry.named < entry.images
          ? `${plural(entry.images, 'image')}, ${entry.named} of them named in the code`
          : entry.images === 1
            ? '1 image, named in the code'
            : `${entry.images} images, all named in the code`;
  const where = entry.within === undefined ? '' : `inside ${entry.within}, `;
  const detail = entry.answered
    ? entry.ticked
      ? undefined
      : 'Left alone, as chosen before.'
    : entry.ticked
      ? undefined
      : 'Unticked: no line names an image here, as with uploads that only a database names.';
  return {
    label: entry.folder,
    description: `${where}${holdsText}`,
    ...(detail === undefined ? {} : { detail }),
    picked: entry.ticked,
  };
}

/**
 * The status bar's words while folders wait for a choice.
 *
 * @param waiting each workspace folder's name and its folders not answered for
 */
export function waitingText(waiting: readonly { name: string; folders: readonly string[] }[]): {
  text: string;
  tooltip: string;
} {
  const parts = waiting.map((entry) => `${list(entry.folders)}, in ${entry.name}`);
  return {
    text: '$(question) Upfly: choose folders',
    tooltip: `Upfly asks where new images are converted. Not answered yet: ${parts.join('; ')}. Click to choose.`,
  };
}

/** The deepest watched folder holding a path, or null when none does. */
function deepestRoot(roots: readonly Root[], file: string): string | null {
  let best: string | null = null;
  for (const root of roots) {
    if (holds(root.folder, file) && (best === null || root.folder.length > best.length)) {
      best = root.folder;
    }
  }
  return best;
}

/**
 * The highest folders inside a watched one whose images, at any depth, no line names.
 *
 * @param root the watched folder
 * @param images its images
 */
function unnamedInside(
  root: string,
  images: readonly AuditImage[],
): { folder: string; images: number }[] {
  const counts = new Map<string, { images: number; named: number }>();
  for (const image of images) {
    const named = namesImage(image);
    for (const folder of foldersBetween(root, image.path)) {
      const count = counts.get(folder) ?? { images: 0, named: 0 };
      count.images += 1;
      if (named) count.named += 1;
      counts.set(folder, count);
    }
  }
  const unnamed = (folder: string): boolean => {
    const count = counts.get(folder);
    return count !== undefined && count.named === 0;
  };
  return [...counts.entries()]
    .filter(([folder]) => unnamed(folder) && !unnamed(path.posix.dirname(folder)))
    .map(([folder, count]) => ({ folder, images: count.images }))
    .sort((a, b) => (a.folder < b.folder ? -1 : a.folder > b.folder ? 1 : 0));
}

/** The folders between a watched folder and a file in it, the watched one left out. */
function foldersBetween(root: string, file: string): string[] {
  const inner = root === '.' ? file : file.slice(root.length + 1);
  const parts = inner.split('/').slice(0, -1);
  return parts.map((_, index) => {
    const below = parts.slice(0, index + 1).join('/');
    return root === '.' ? below : `${root}/${below}`;
  });
}

/** Whether a folder, `.` for the project, holds a path or is it. */
function holds(folder: string, relative: string): boolean {
  return folder === '.' || relative === folder || relative.startsWith(`${folder}/`);
}

/** Whether a skip list covers a folder. */
function covered(skip: readonly string[], folder: string): boolean {
  return skip.some((skipped) => holds(skipped, folder));
}

/** Names joined as a sentence lists them: `a`, `a and b`, `a, b and c`. */
function list(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
