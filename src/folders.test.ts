import { describe, expect, it } from 'vitest';
import type { AuditImage } from './contract.js';
import {
  type Candidate,
  answerOf,
  candidates,
  folderQuestion,
  imageFolders,
  namesImage,
  pickerItem,
  publicFolders,
  waitingText,
  watchedRoots,
} from './folders.js';

/** An image of the audit, named by these paths as written. */
function image(path: string, ...written: string[]): AuditImage {
  return {
    path,
    bytes: 100,
    references: written.map((text) => ({ file: 'src/App.jsx', line: 1, text })),
    findings: [],
  };
}

const DEFAULT = { folders: null, skip: [] } as const;

describe('namesImage', () => {
  it('takes a path that spells out the image as naming it', () => {
    expect(namesImage(image('public/logo.png', '/logo.png'))).toBe(true);
    expect(namesImage(image('public/a b.png', '/a%20b.png'))).toBe(true);
  });

  it('takes an image whose name a line holds, though Upfly does not follow that line, as named', () => {
    const mentioned = { ...image('web/public/logo.png'), findings: ['possibly-dead' as const] };
    expect(namesImage(mentioned)).toBe(true);
    const unused = { ...image('api/public/uploads/a.png'), findings: ['dead' as const] };
    expect(namesImage(unused)).toBe(false);
  });

  it('takes a path built at run time, which names no image of its own, as naming none', () => {
    expect(namesImage(image('public/uploads/1699-abc.jpg', '/uploads/${u.avatar}'))).toBe(false);
    expect(namesImage(image('public/uploads/1699-abc.jpg'))).toBe(false);
  });
});

describe('publicFolders', () => {
  const tree: Record<string, string[]> = {
    '.': ['public/', 'web/', 'node_modules/', '.git/', 'README.md'],
    public: ['logo.png', 'uploads/'],
    'public/uploads': ['a.jpg'],
    web: ['public/', 'src/'],
    'web/public': [],
    'web/src': [],
    node_modules: ['pkg/'],
    'node_modules/pkg': ['public/'],
    '.git': ['public/'],
  };
  const entries = async (dir: string) =>
    (tree[dir] ?? []).map((name) => ({
      name: name.replace(/\/$/, ''),
      isDirectory: () => name.endsWith('/'),
    }));

  it('finds every folder named public at any depth, but in dependencies and git', async () => {
    expect(await publicFolders(entries)).toEqual(['public', 'web/public']);
  });

  it('looks no deeper than it is told', async () => {
    expect(await publicFolders(entries, { depth: 1, folders: 100 })).toEqual(['public']);
  });

  it('gives the editor back between folders, so a large project never holds it up', async () => {
    const read: string[] = [];
    const walk = publicFolders(async (dir) => {
      read.push(dir);
      await new Promise((resolve) => setTimeout(resolve, 0));
      return entries(dir);
    });
    expect(read).toEqual(['.']);
    expect(await walk).toEqual(['public', 'web/public']);
  });
});

describe('imageFolders', () => {
  const tree: Record<string, string[]> = {
    public: ['logo.png', 'uploads/', 'notes.txt', 'empty/'],
    'public/uploads': ['2026/'],
    'public/uploads/2026': ['a.JPG'],
    'public/empty': [],
  };
  const entries = async (dir: string) =>
    (tree[dir] ?? []).map((name) => ({
      name: name.replace(/\/$/, ''),
      isDirectory: () => name.endsWith('/'),
    }));

  it('lists each folder inside the watched ones that holds an image itself', async () => {
    expect(await imageFolders(entries, ['public'])).toEqual(['public', 'public/uploads/2026']);
  });
});

describe('watchedRoots', () => {
  const publics = ['public', 'web/public', 'api/public'];

  it('watches every folder named public, none answered, when the config names no folders', () => {
    expect(watchedRoots(publics, DEFAULT)).toEqual([
      { folder: 'public', answered: false },
      { folder: 'web/public', answered: false },
      { folder: 'api/public', answered: false },
    ]);
  });

  it('takes a folder in watch.skip as answered, and leaves it out unless asked to show it', () => {
    const settings = { folders: null, skip: ['api/public'] };
    expect(watchedRoots(publics, settings).map((root) => root.folder)).toEqual([
      'public',
      'web/public',
    ]);
    expect(watchedRoots(publics, settings, true).at(-1)).toEqual({
      folder: 'api/public',
      answered: true,
    });
  });

  it('takes the folders the config names as answered, and asks for a public folder outside them', () => {
    const settings = { folders: ['web/public', 'src/assets'], skip: [] };
    expect(watchedRoots(publics, settings)).toEqual([
      { folder: 'web/public', answered: true },
      { folder: 'src/assets', answered: true },
      { folder: 'public', answered: false },
      { folder: 'api/public', answered: false },
    ]);
  });

  it('asks nothing in a project whose config watches no folder', () => {
    expect(watchedRoots(publics, { folders: [], skip: [] })).toEqual([]);
  });

  it('takes a public folder inside a folder the config names as answered', () => {
    expect(watchedRoots(publics, { folders: ['.'], skip: [] })).toEqual([
      { folder: '.', answered: true },
    ]);
  });
});

describe('candidates', () => {
  const roots = [
    { folder: 'public', answered: false },
    { folder: 'web/public', answered: false },
    { folder: 'api/public', answered: false },
  ];
  const evidence = [
    image('public/logo.png', '/logo.png'),
    image('public/img/team.png', '/img/team.png'),
    image('public/uploads/2026/01/a.jpg'),
    image('public/uploads/2026/02/b.jpg'),
    image('public/old/c.png'),
    image('api/public/d.png'),
    image('src/hero.png', './hero.png'),
  ];
  const found = candidates(roots, evidence, DEFAULT);
  const byFolder = (folder: string) => found.find((entry) => entry.folder === folder);

  it('ticks a folder where a line names an image', () => {
    expect(byFolder('public')).toMatchObject({
      kind: 'watched',
      ticked: true,
      images: 5,
      named: 2,
    });
  });

  it('leaves unticked a folder holding images no line names', () => {
    expect(byFolder('api/public')).toMatchObject({ ticked: false, images: 1, named: 0 });
  });

  it('ticks a folder with no image yet', () => {
    expect(byFolder('web/public')).toMatchObject({ ticked: true, images: 0, named: 0 });
  });

  it('lists, unticked, the highest folders inside a ticked one whose images no line names', () => {
    expect(found.filter((entry) => entry.kind === 'inside')).toEqual([
      {
        folder: 'public/old',
        kind: 'inside',
        within: 'public',
        images: 1,
        named: 0,
        ticked: false,
        answered: false,
      },
      {
        folder: 'public/uploads',
        kind: 'inside',
        within: 'public',
        images: 2,
        named: 0,
        ticked: false,
        answered: false,
      },
    ]);
  });

  it('takes a folder inside as answered once the config lists it or skips it, ticked as answered', () => {
    const settings = { folders: ['public', 'public/old'], skip: ['public/uploads'] };
    const answered = candidates(roots, evidence, settings).filter((c) => c.kind === 'inside');
    expect(answered.map((entry) => [entry.folder, entry.answered, entry.ticked])).toEqual([
      ['public/old', true, true],
      ['public/uploads', true, false],
    ]);
  });

  it('ticks a watched folder as its answer says, whatever the evidence', () => {
    const answered = [
      { folder: 'api/public', answered: true },
      { folder: 'public', answered: true },
    ];
    const settings = { folders: ['api/public'], skip: ['public'] };
    expect(
      candidates(answered, evidence, settings)
        .filter((entry) => entry.kind === 'watched')
        .map((entry) => [entry.folder, entry.ticked]),
    ).toEqual([
      ['api/public', true],
      ['public', false],
    ]);
  });

  it('ticks every folder, and lists none inside, when the project could not be read', () => {
    expect(candidates(roots, null, DEFAULT).map((entry) => [entry.folder, entry.ticked])).toEqual([
      ['public', true],
      ['web/public', true],
      ['api/public', true],
    ]);
  });
});

describe('answerOf', () => {
  const shown: Candidate[] = [
    { folder: 'web/public', kind: 'watched', images: 2, named: 1, ticked: true, answered: false },
    { folder: 'api/public', kind: 'watched', images: 3, named: 0, ticked: false, answered: false },
  ];

  it('writes the ticked folders to watch.folders and the others to watch.skip', () => {
    expect(answerOf(shown, new Set(['web/public']), DEFAULT)).toEqual({
      folders: ['web/public'],
      skip: ['api/public'],
    });
  });

  it('keeps every folder named public watched when none is ticked, so a new one is asked about', () => {
    expect(answerOf(shown, new Set(), DEFAULT)).toEqual({
      folders: null,
      skip: ['web/public', 'api/public'],
    });
  });

  it('lists a ticked folder inside a watched one too, so it reads as answered', () => {
    const inside: Candidate[] = [
      { folder: 'public', kind: 'watched', images: 3, named: 1, ticked: true, answered: false },
      {
        folder: 'public/uploads',
        kind: 'inside',
        within: 'public',
        images: 2,
        named: 0,
        ticked: false,
        answered: false,
      },
    ];
    expect(answerOf(inside, new Set(['public', 'public/uploads']), DEFAULT)).toEqual({
      folders: ['public', 'public/uploads'],
      skip: [],
    });
    expect(answerOf(inside, new Set(['public']), DEFAULT)).toEqual({
      folders: ['public'],
      skip: ['public/uploads'],
    });
  });

  it('does not skip a folder that holds one ticked inside it', () => {
    const inside: Candidate[] = [
      { folder: 'public', kind: 'watched', images: 3, named: 1, ticked: true, answered: false },
      {
        folder: 'public/img',
        kind: 'inside',
        within: 'public',
        images: 2,
        named: 0,
        ticked: false,
        answered: false,
      },
    ];
    expect(answerOf(inside, new Set(['public/img']), DEFAULT)).toEqual({
      folders: ['public/img'],
      skip: [],
    });
  });

  it('changes an earlier answer, keeping the folders the question did not show', () => {
    const settings = { folders: ['web/public', 'src/assets'], skip: ['api/public', 'docs'] };
    const again = shown.map((entry) => ({ ...entry, answered: true }));
    expect(answerOf(again, new Set(['api/public']), settings)).toEqual({
      folders: ['src/assets', 'api/public'],
      skip: ['docs', 'web/public'],
    });
  });
});

describe('the words', () => {
  const two: Candidate[] = [
    { folder: 'web/public', kind: 'watched', images: 2, named: 1, ticked: true, answered: false },
    { folder: 'api/public', kind: 'watched', images: 3, named: 0, ticked: false, answered: false },
  ];

  it('asks once for a workspace folder, naming the folders found', () => {
    expect(folderQuestion('shop', two, 'webp')).toBe(
      'Upfly converts each new image to WebP as it arrives. Choose the folders of shop where it should: web/public and api/public.',
    );
    expect(folderQuestion('shop', two.slice(0, 1), 'avif')).toBe(
      'Upfly converts each new image to AVIF as it arrives. Should it convert new images in web/public (in shop)?',
    );
  });

  it('says what each folder holds, and why one came unticked', () => {
    const [named, unnamed] = two;
    expect(pickerItem(named as Candidate)).toEqual({
      label: 'web/public',
      description: '2 images, 1 of them named in the code',
      picked: true,
    });
    expect(pickerItem(unnamed as Candidate)).toEqual({
      label: 'api/public',
      description: '3 images, none named in the code',
      detail: 'Unticked: no line names an image here, as with uploads that only a database names.',
      picked: false,
    });
  });

  it('says when every image of a folder is named, one or several', () => {
    const all = {
      folder: 'web/public',
      kind: 'watched' as const,
      named: 1,
      images: 1,
      ticked: true,
      answered: false,
    };
    expect(pickerItem(all).description).toBe('1 image, named in the code');
    expect(pickerItem({ ...all, images: 3, named: 3 }).description).toBe(
      '3 images, all named in the code',
    );
  });

  it('says a folder is empty, and where a folder inside one is', () => {
    expect(
      pickerItem({
        folder: 'public/uploads',
        kind: 'inside',
        within: 'public',
        images: 0,
        named: 0,
        ticked: true,
        answered: false,
      }).description,
    ).toBe('inside public, no image yet');
  });

  it('shows an earlier answer as it was given', () => {
    expect(pickerItem({ ...(two[1] as Candidate), answered: true, ticked: false }).detail).toBe(
      'Left alone, as chosen before.',
    );
  });

  it('says in the status bar that folders wait for a choice', () => {
    expect(waitingText([{ name: 'shop', folders: ['web/public', 'api/public'] }])).toEqual({
      text: '$(question) Upfly: choose folders',
      tooltip:
        'Upfly asks where new images are converted. Not answered yet: web/public and api/public, in shop. Click to choose.',
    });
  });
});
