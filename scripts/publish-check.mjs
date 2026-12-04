#!/usr/bin/env node
// @ts-check
/**
 * Checks, before the packages go to the stores, that a folder holds one package for each
 * target, all of the version the tag names, and none a development version, so the stores
 * get exactly the release the tag made. It writes nothing.
 *
 * Usage: `node scripts/publish-check.mjs <folder> --tag <tag>`
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageProblems, packagesIn, tagProblem } from './release-draft.mjs';

/**
 * What stops a set of packages from being published as the release a tag names.
 *
 * @param {readonly { file: string, version: string }[]} packages each file's name and the
 *   version its own manifest gives
 * @param {string} tag the release's tag, such as v1.0.0
 * @returns {string[]} what is wrong, empty when nothing is
 */
export function publishProblems(packages, tag) {
  const problems = packageProblems(packages);
  if (problems.length > 0) return problems;
  const wrong = tagProblem(tag, packages[0]?.version ?? '');
  return wrong === null ? [] : [wrong];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const tagAt = args.indexOf('--tag');
  const tag = tagAt === -1 ? undefined : args[tagAt + 1];
  const folder = args.find((arg, index) => !arg.startsWith('--') && index !== tagAt + 1);
  if (folder === undefined || tag === undefined) {
    process.stderr.write('Usage: node scripts/publish-check.mjs <folder> --tag <tag>\n');
    process.exit(2);
  }
  const packages = packagesIn(folder);
  for (const entry of packages) process.stdout.write(`${entry.file}: version ${entry.version}\n`);
  const problems = publishProblems(packages, tag);
  if (problems.length > 0) {
    process.stderr.write(`Nothing published: ${problems.join('; ')}.\n`);
    process.exit(1);
  }
  process.stdout.write(`The ${packages.length} packages are the release ${tag}.\n`);
}
