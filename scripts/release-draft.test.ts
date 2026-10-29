import { describe, expect, it } from 'vitest';
import { TARGETS } from './package.mjs';
import { changelogSection, packageProblems, releaseArgs, tagProblem } from './release-draft.mjs';

const VERSION = '1.0.0';
const ALL = Object.keys(TARGETS).map((target) => ({
  file: `upfly-vscode-${VERSION}-${target}.vsix`,
  version: VERSION,
}));

describe('packageProblems', () => {
  it('passes one package for each of the eight targets, all of one version', () => {
    expect(packageProblems(ALL)).toEqual([]);
  });

  it('names a target with no package', () => {
    const missing = ALL.filter((entry) => !entry.file.includes('alpine-arm64'));
    expect(packageProblems(missing)).toEqual(['no package for alpine-arm64']);
  });

  it('names a file that is no target of this version, and a package of another version', () => {
    const odd = [
      ...ALL.slice(1),
      { file: 'upfly-vscode-1.0.0-win32-ia32.vsix', version: VERSION },
      { file: `upfly-vscode-${VERSION}-win32-x64.vsix`, version: '0.9.0' },
    ];
    expect(packageProblems(odd)).toEqual([
      'upfly-vscode-1.0.0-win32-ia32.vsix is not the package of a target, upfly-vscode-<version>-<target>.vsix',
      'upfly-vscode-1.0.0-win32-x64.vsix says it is version 0.9.0, not 1.0.0 as the others do',
    ]);
  });

  it('says when there is no package at all', () => {
    expect(packageProblems([])).toEqual(['no package was found']);
  });
});

describe('tagProblem', () => {
  it("passes the tag v and the packages' version", () => {
    expect(tagProblem('v1.0.0', '1.0.0')).toBeNull();
  });

  it('refuses a tag naming another version, or one without the v', () => {
    expect(tagProblem('v1.0.1', '1.0.0')).toBe(
      "the tag v1.0.1 does not name the packages' version, 1.0.0: the tag must be v1.0.0",
    );
    expect(tagProblem('1.0.0', '1.0.0')).toBe(
      "the tag 1.0.0 does not name the packages' version, 1.0.0: the tag must be v1.0.0",
    );
  });

  it('refuses a development version, whatever the tag', () => {
    expect(tagProblem('v1.0.0-dev', '1.0.0-dev')).toBe(
      'the packages are version 1.0.0-dev, a development version: the release commit sets the version first',
    );
  });
});

describe('changelogSection', () => {
  const text = [
    '# Changelog',
    '',
    '## 1.0.0',
    '',
    'I rebuilt the extension.',
    '',
    '### What is new',
    '',
    '- One.',
    '',
    '## 0.0.5',
    '',
    'The old one.',
    '',
  ].join('\n');

  it("gives the version's section without its heading, up to the next version", () => {
    expect(changelogSection(text, '1.0.0')).toBe(
      'I rebuilt the extension.\n\n### What is new\n\n- One.',
    );
  });

  it('gives the last section up to the end of the file', () => {
    expect(changelogSection(text, '0.0.5')).toBe('The old one.');
  });

  it('gives null for a version the file has no section for, a longer one included', () => {
    expect(changelogSection(text, '1.0')).toBeNull();
    expect(changelogSection(text, '1.0.0-dev')).toBeNull();
  });
});

describe('releaseArgs', () => {
  it('makes a draft for the tag, titled with the version, its notes and the packages attached', () => {
    expect(releaseArgs('v1.0.0', '1.0.0', 'notes.md', ['a.vsix', 'b.vsix'])).toEqual([
      'release',
      'create',
      'v1.0.0',
      '--draft',
      '--verify-tag',
      '--title',
      'Upfly for VS Code 1.0.0',
      '--notes-file',
      'notes.md',
      'a.vsix',
      'b.vsix',
    ]);
  });
});
