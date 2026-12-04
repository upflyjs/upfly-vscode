import { describe, expect, it } from 'vitest';
import { ANSWERS_KEY, FolderAnswers, elsewhereText, withAnswer } from './folder-answers.js';
import type { WatchSettings } from './watch-config.js';

/** The workspace's state, in memory. */
function memory() {
  const values = new Map<string, unknown>();
  return {
    get: <T>(key: string) => values.get(key) as T | undefined,
    update: async (key: string, value: unknown) => {
      values.set(key, value);
    },
    values,
  };
}

const SITE = 'file:///work/site';

function settings(config: WatchSettings['config'], extra: Partial<WatchSettings> = {}) {
  return {
    config,
    file: config === 'code' ? 'upfly.config.ts' : 'upfly.config.json',
    folders: null,
    skip: [],
    keepOriginals: false,
    outsideReplace: false,
    format: 'webp',
    ...extra,
  } as WatchSettings;
}

describe('FolderAnswers', () => {
  it('keeps an answer for a workspace folder in the workspace state, and gives it back', async () => {
    const state = memory();
    const answers = new FolderAnswers(state);
    await answers.set(SITE, { folders: ['web/public'], skip: ['api/public'] });
    expect(new FolderAnswers(state).get(SITE)).toEqual({
      folders: ['web/public'],
      skip: ['api/public'],
    });
    expect(state.values.has(ANSWERS_KEY)).toBe(true);
  });

  it('adds a folder to the kept skip list, once', async () => {
    const answers = new FolderAnswers(memory());
    await answers.skip(SITE, 'public/uploads');
    await answers.skip(SITE, 'public/uploads');
    expect(answers.get(SITE)).toEqual({ folders: null, skip: ['public/uploads'] });
  });

  it('gives nothing back for a folder never answered, or a stored value it cannot read', () => {
    const state = memory();
    state.values.set(ANSWERS_KEY, { [SITE]: { folders: 'web', skip: 3 } });
    expect(new FolderAnswers(state).get(SITE)).toBeUndefined();
    expect(new FolderAnswers(memory()).get(SITE)).toBeUndefined();
  });
});

describe('withAnswer', () => {
  const kept = { folders: ['web/public'], skip: ['api/public'] };

  it('honours an answer kept for a project whose config is written as code', () => {
    expect(withAnswer(settings('code'), kept)).toMatchObject(kept);
  });

  it("honours it beside the old extension's config and an unreadable one", () => {
    expect(withAnswer(settings('old'), kept)).toMatchObject(kept);
    expect(withAnswer(settings('unreadable'), kept)).toMatchObject(kept);
  });

  it('leaves it aside once upfly.config.json can hold the answer itself', () => {
    const json = settings('json', { folders: ['public'], skip: [] });
    expect(withAnswer(json, kept)).toBe(json);
    const none = settings('none');
    expect(withAnswer(none, kept)).toBe(none);
  });
});

describe('elsewhereText', () => {
  it('says in one sentence where the choice is kept, and why', () => {
    expect(elsewhereText('upfly.config.ts is written as code, which Upfly does not change')).toBe(
      'Upfly keeps this choice in VS Code for this workspace, since upfly.config.ts is written as code, which Upfly does not change: someone who opens the project on another computer is asked again.',
    );
  });
});
