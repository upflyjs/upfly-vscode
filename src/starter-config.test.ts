import { describe, expect, it } from 'vitest';
import type { InitResult } from './contract.js';
import { starterText } from './starter-config.js';

const written: InitResult = {
  type: 'result',
  command: 'init',
  exitCode: 0,
  file: 'upfly.config.json',
  config: { $schema: './node_modules/upfly/schema/config.json', publicDirs: ['public'] },
  reasons: [
    {
      setting: 'publicDirs',
      value: 'public',
      why: 'a folder named public beside package.json, where a site built with a framework serves files from',
    },
    { setting: 'exclude', value: null, why: 'nothing to leave out was found' },
  ],
};

describe('starterText', () => {
  it('says the config was written, then each setting and why, as the CLI gave them', () => {
    expect(starterText('shop', written)).toEqual({
      told: 'Upfly wrote upfly.config.json in shop, with the settings it could work out. The Upfly output says why each one is there.',
      logged: [
        'Upfly wrote upfly.config.json in shop:',
        '  publicDirs public: a folder named public beside package.json, where a site built with a framework serves files from',
        '  exclude, not written: nothing to leave out was found',
      ].join('\n'),
    });
  });

  it('says a config was there already and was kept, when the CLI wrote none', () => {
    expect(starterText('shop', { ...written, file: null, config: null, reasons: [] }).told).toBe(
      'shop has an Upfly config already, which Upfly left as it is.',
    );
  });
});
