import { describe, expect, it } from 'vitest';
import { TARGETS } from './package.mjs';
import { publishProblems } from './publish-check.mjs';

const all = (version: string) =>
  Object.keys(TARGETS).map((target) => ({
    file: `upfly-vscode-${version}-${target}.vsix`,
    version,
  }));

describe('publishProblems', () => {
  it('passes the eight packages of the version the tag names', () => {
    expect(publishProblems(all('1.0.0'), 'v1.0.0')).toEqual([]);
  });

  it('refuses a missing package, another version than the tag, and a development version', () => {
    expect(publishProblems(all('1.0.0').slice(1), 'v1.0.0')).toEqual(['no package for win32-x64']);
    expect(publishProblems(all('1.0.0'), 'v1.0.1')).toEqual([
      "the tag v1.0.1 does not name the packages' version, 1.0.0: the tag must be v1.0.0",
    ]);
    expect(publishProblems(all('1.0.0-dev'), 'v1.0.0-dev')).toEqual([
      'the packages are version 1.0.0-dev, a development version: the release commit sets the version first',
    ]);
  });
});
