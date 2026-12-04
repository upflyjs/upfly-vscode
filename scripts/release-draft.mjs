#!/usr/bin/env node
// @ts-check
/**
 * Attaches the packages CI built and tested to a draft GitHub release for the tag that was
 * pushed, so the release can be read before anyone else sees it. It checks first that there
 * is one package for each target, all of one version, that the tag names that version, and
 * that the CHANGELOG has a section for it, which becomes the release's notes. It publishes
 * nothing to a store, and never makes a release that is not a draft.
 *
 * Usage: `node scripts/release-draft.mjs <folder> --tag <tag>`, run where `gh` is signed in,
 * or `node scripts/release-draft.mjs <folder> --dry-run [--tag <tag>]`, which checks the same
 * and prints what it would run, writing nothing.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TARGETS, zipFile } from './package.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * What is wrong with a set of packages as one release: a target with no package, a file that
 * is not a target's package, a package of another version than the rest.
 *
 * @param {readonly { file: string, version: string }[]} packages each file's name and the
 *   version its own manifest gives
 * @returns {string[]} what is wrong, empty when nothing is
 */
export function packageProblems(packages) {
  if (packages.length === 0) return ['no package was found'];
  const versions = packages.map((entry) => entry.version);
  const version =
    versions
      .slice()
      .sort(
        (a, b) =>
          versions.filter((other) => other === b).length -
          versions.filter((other) => other === a).length,
      )[0] ?? '';
  const problems = [];
  const found = new Set();
  for (const entry of packages) {
    const target = Object.keys(TARGETS).find(
      (name) => entry.file.startsWith('upfly-vscode-') && entry.file.endsWith(`-${name}.vsix`),
    );
    if (target === undefined) {
      problems.push(
        `${entry.file} is not the package of a target, upfly-vscode-<version>-<target>.vsix`,
      );
    } else if (entry.version !== version) {
      problems.push(
        `${entry.file} says it is version ${entry.version}, not ${version} as the others do`,
      );
    } else if (entry.file !== `upfly-vscode-${version}-${target}.vsix`) {
      problems.push(`${entry.file} is version ${version}, which its name does not say`);
    } else {
      found.add(target);
    }
  }
  for (const target of Object.keys(TARGETS)) {
    if (!found.has(target) && !problems.some((problem) => problem.includes(`-${target}.vsix`))) {
      problems.unshift(`no package for ${target}`);
    }
  }
  return problems;
}

/**
 * Why a tag cannot release packages of a version, or null when it can: the tag is `v` and the
 * version, and the version is not a development one.
 *
 * @param {string} tag
 * @param {string} version
 */
export function tagProblem(tag, version) {
  if (version.includes('-')) {
    return `the packages are version ${version}, a development version: the release commit sets the version first`;
  }
  if (tag !== `v${version}`) {
    return `the tag ${tag} does not name the packages' version, ${version}: the tag must be v${version}`;
  }
  return null;
}

/**
 * A version's section of the CHANGELOG, without its heading, up to the next version's.
 *
 * @param {string} text the CHANGELOG
 * @param {string} version
 * @returns {string | null} the section, or null when there is none
 */
export function changelogSection(text, version) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `## ${version}`);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('## '));
  return (end === -1 ? rest : rest.slice(0, end)).join('\n').trim();
}

/**
 * The `gh` arguments that make the draft release.
 *
 * @param {string} tag
 * @param {string} version
 * @param {string} notes the file holding the release's notes
 * @param {readonly string[]} files the packages
 */
export function releaseArgs(tag, version, notes, files) {
  return [
    'release',
    'create',
    tag,
    '--draft',
    '--verify-tag',
    '--title',
    `Upfly for VS Code ${version}`,
    '--notes-file',
    notes,
    ...files,
  ];
}

/**
 * The `.vsix` files in a folder, each with the version its manifest gives.
 *
 * @param {string} folder
 */
export function packagesIn(folder) {
  return readdirSync(folder)
    .filter((name) => name.endsWith('.vsix'))
    .sort()
    .map((file) => {
      const manifest = JSON.parse(
        zipFile(readFileSync(path.join(folder, file)), 'extension/package.json').toString('utf8'),
      );
      return { file, version: String(manifest.version) };
    });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const tagAt = args.indexOf('--tag');
  const tag = tagAt === -1 ? undefined : args[tagAt + 1];
  const folder = args.find((arg, index) => !arg.startsWith('--') && index !== tagAt + 1);
  if (folder === undefined || (tag === undefined && !dryRun)) {
    process.stderr.write(
      'Usage: node scripts/release-draft.mjs <folder> --tag <tag>, or <folder> --dry-run [--tag <tag>]\n',
    );
    process.exit(2);
  }
  const packages = packagesIn(folder);
  const problems = packageProblems(packages);
  const version = packages[0]?.version ?? '';
  let notes = null;
  if (tag !== undefined && problems.length === 0) {
    const wrong = tagProblem(tag, version);
    if (wrong !== null) problems.push(wrong);
    notes = changelogSection(readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8'), version);
    if (notes === null) problems.push(`CHANGELOG.md has no section ## ${version}`);
  }
  for (const entry of packages) process.stdout.write(`${entry.file}: version ${entry.version}\n`);
  if (problems.length > 0) {
    process.stderr.write(`No release made: ${problems.join('; ')}.\n`);
    process.exit(1);
  }
  const files = packages.map((entry) => path.join(folder, entry.file));
  if (tag === undefined) {
    process.stdout.write(
      `The ${packages.length} packages make one release of version ${version}. No tag was named, so the tag and the CHANGELOG are checked when one is pushed.\n`,
    );
  } else if (dryRun) {
    process.stdout.write(
      `Would run: gh ${releaseArgs(tag, version, '<notes>', files).join(' ')}\nThe notes:\n${notes}\n`,
    );
  } else {
    const work = mkdtempSync(path.join(tmpdir(), 'upfly-release-'));
    try {
      const notesFile = path.join(work, 'notes.md');
      writeFileSync(notesFile, `${notes}\n`);
      const made = spawnSync('gh', releaseArgs(tag, version, notesFile, files), {
        stdio: 'inherit',
      });
      process.exitCode = made.status ?? 1;
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }
}
