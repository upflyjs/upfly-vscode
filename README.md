<p align="center">
  <img src="docs/images/banner.png" width="640" alt="Upfly: optimize your repo's images without breaking a reference.">
</p>

Every image in your workspace, the code that uses it, and what could be smaller. A new image in a folder you choose
is converted to WebP as it arrives, with the code that names it updated. The images you already have convert when you
choose them, with the references to them rewritten: you read the plan before anything changes, and afterwards you
review each changed line, with Undo.

<p align="center">
  <img src="docs/images/drop.gif" width="864" alt="A photo dragged into public/images is converted to WebP as it arrives, and the line that uses it is updated">
</p>

I rebuilt this extension on [Upfly 3](https://github.com/upflyjs/upfly): it carries the `upfly` command line, whose
engine is `upfly-core`, and runs it for you, so the editor answers as `npx upfly` does in a terminal, and tells you
when your project installs another version of it. The `upfly` package at version 2 on npm is something else, an
Express middleware for image uploads, which the extension does not use. The old extension, version 0.0.x, is on the
`v0` branch.

## What it does

### See what you have

Upfly: Audit workspace reads each workspace folder and shows, in the Upfly view, every image with the code that uses
it, at file and line; what could be smaller, and by how much; and what is broken, unused, possibly unused, copied or
oversized. Choosing a row opens the file at its line. Upfly: Show report opens the full report, word for word as
`npx upfly audit --full` prints it. Broken references also go to the Problems panel.

<p align="center">
  <img src="docs/images/audit.gif" width="864" alt="Audit workspace: every image, what could be smaller, what is broken and what is unused, a row opening its line">
</p>

### Ask about one image

Right-click an image and choose Where is this image used? It lists every reference to the image, the other lines
that name it and why Upfly does not follow them, and what Optimize would do with it.

### New images, converted as they arrive

When an image arrives in a watched folder, Upfly converts it to WebP and rewrites the lines that already name it.
The status bar says what it did, such as "Upfly: hero.png converted to WebP, 82% smaller".

Which folders those are is your choice. When a workspace opens, Upfly lists the folders where new images arrive,
every folder named `public` unless your `upfly.config.json` names others, and asks where to convert them. A folder
comes ticked when a line of your code names one of its images, or when it holds no image yet. A folder whose images
no line names comes unticked, and says why; so does such a folder inside a ticked one, such as `public/uploads`. Your
answer goes into the `watch` part of the project's `upfly.config.json`, so a teammate who pulls the project is not
asked again. Until you answer, new images convert as before, the status bar says the folders wait for your choice,
and Upfly asks again the next time the workspace opens. A folder named `public` that appears later is asked about at
its first new image; once your config lists the folders to watch, its new images wait for your answer. Upfly: Choose
where new images are converted changes your answer at any time.

<p align="center">
  <img src="docs/images/folders.png" alt="The folders where new images arrive, each ticked from what the code names">
</p>

Upload folders: a folder where a running app saves uploads, such as `public/uploads`, looks to Upfly like any other
folder of images. The paths to those files are in a database, which Upfly cannot see, so no line in the project
names them. That is what the question is for: leave such a folder unticked, and Upfly converts nothing there and
never offers to remove anything in it.

- An image you paste or drop in the Explorer keeps only its WebP, unless a line Upfly cannot rewrite still names
  it: then the original stays too.
- An image that arrives from outside the editor, such as one a coding agent or a download writes, keeps its
  original beside the WebP, because a line written a minute later may still name the original. Upfly removes that
  original once a line uses the WebP, as an `<img>` tag, a CSS `url()` or an import does, and no line names the
  original. It checks when you save a file that names the WebP and when the folder opens. A comment or a sentence
  that names the WebP is not enough, since nothing brings the original back once it is gone. The status bar counts
  the originals still kept. Click the count to see, folder by folder, the ones no line names: Upfly removes them
  only when you say yes, and nothing brings them back.
- A line that names one of those originals gets a hint in the Problems panel with a quick fix, Use hero.webp,
  which changes that path and nothing else. A path that names an image no longer there, when its WebP is, gets the
  same quick fix. Upfly never rewrites such a line by itself.
- An image git brings in is never converted: a pull, a clone, a checkout, a merge or a stash pop brings bytes git
  already has, and Upfly converts only images git has never stored. In a folder without git, every image that
  arrives is new, but for an original `npx upfly undo` has just put back.
- When more than 50 images arrive at once, Upfly asks before converting them. While it converts, the status bar
  shows how many, and clicking it cancels.
- These conversions keep no backup and no Undo, and they are kept apart from the runs you start, so the review
  still shows your own last run.

Which folders are watched: without a `watch` part in the project's `upfly.config.json`, every folder named `public`,
at any depth, as the old extension did. Your answer to the question writes the folders you tick into `folders` and
the others into `skip`, and you can set them yourself:

```json
{
  "watch": {
    "folders": ["public", "src/assets"],
    "skip": ["public/vendor"],
    "keepOriginals": false
  }
}
```

`"folders": []` watches nothing, and `["."]` the whole project. Right-click a folder in the Explorer and choose Stop
watching this folder to add it to `skip`. `"keepOriginals": true` keeps every original beside its WebP, and
`"outside": "replace"` treats images from outside the editor as pastes, their originals removed at once. Upfly never
watches `.git`, `node_modules`, its own `.upfly` folder, or a path git ignores, and a path in `.upflyignore` is never
touched. In a project configured in `upfly.config.ts` or another config written as code, which Upfly never changes,
your answer and Stop watching this folder are kept in VS Code for that workspace instead.

Upfly: Create config writes a starter `upfly.config.json` into a folder, as `npx upfly init` does: the `$schema` line
that lets VS Code check the file, and the settings Upfly could work out, such as the folder your site is served
from. It never writes over a config that is there.

### Convert the images you have, with a plan first

Right-click one or more images and choose Optimize, or run Upfly: Optimize workspace. Upfly first shows the plan as
a document: what converts and how much smaller it gets, every line it will rewrite, before and after, and what it
leaves alone and why. When an original to be removed sits in a folder your site serves, where a link from outside
the project could name it, the plan says so, with a button that plans again keeping every original. Nothing changes
until you choose Apply this plan.

<p align="center">
  <img src="docs/images/optimize.gif" width="864" alt="Optimize workspace: the plan first, then each changed line with Accept and Undo">
</p>

- Optimize works over uncommitted changes and makes no commit.
- Optimize workspace needs a folder with no uncommitted changes, and commits the run as one commit.
- When a file the plan names changes before you apply, Upfly plans again and shows you the new plan instead.

### Review every change

After a run you applied, each line it changed is highlighted in your code, with the path it had before beside it and
Accept and Undo above it. Each file has Accept file, Undo file, and a diff against the file before the run, and the
Review list in the Upfly view has every line, every file and the whole run. Undo puts a line back as it was and
brings back the original image it names; Accept keeps the change. The review is of your last run. A file changed
after the run can no longer be undone, neither its lines nor the whole run, until it holds what the run left again,
and Upfly says so. The review stays until every change is accepted or undone, also after you close VS Code, and it
shows a run you started in a terminal too.

### Coding agents

In a workspace you trust, each folder with an Upfly config gets Upfly's MCP server, so the coding agents in VS Code
can call its tools: audit, check, refs, optimize, dedupe, move and undo. The tools change a file only when a call
sets `apply`, and refuse what the command line refuses, such as uncommitted changes. If you already added a server
named `upfly` yourself, the extension adds none, so no tool shows twice.

- Upfly: Point coding agents at Upfly writes the instructions agents read, `AGENTS.md` and the Upfly skill, into a
  folder you choose, and a config when it has none. Commit them, and every agent on the project gets them.
- Cursor and Windsurf take MCP servers only from their own config file. Upfly: Copy the MCP setup for Cursor or
  Windsurf copies the lines to paste there.

### When Upfly refuses

It says why in its own words and what to do next, with a button where there is one.

## If you used the old extension

This is the same extension, rebuilt on Upfly 3, so you got it as an update. The first time it starts after the
update, when it finds the old extension's settings or what the old extension remembered, it says what changed;
Upfly: What's new says the same at any time.

- New images in a watched folder are still converted automatically, now with the code that uses them updated, and
  images a git pull brings in are left alone. In a project whose `upfly.config.json` is still the old extension's,
  Upfly stops until you convert that file, as the next point says.
- Watched folders and keeping originals are set for each project, in the `watch` part of its `upfly.config.json`.
  The old settings (`upfly.enabled`, `upfly.watchTargets`, `upfly.storageMode` and the rest) no longer do anything;
  Upfly: Remove the old extension's settings takes them out of your settings.
- Upfly 3 cannot read an `upfly.config.json` written for the old extension, so it stops before reading that
  project, converting nothing, until the file is converted. Upfly: Convert the old extension's
  `upfly.config.json` rewrites it as Upfly 3's config, carrying over the watched folders and whether to keep the
  originals, and keeps a copy of the old file in `.upfly`. The Problems panel offers the same as a quick fix. A
  teammate still on the old extension cannot read the converted file and falls back to its own defaults, watching
  folders named `public` and removing each original it converts, so ask them to update too.
- Saving converted images in a separate folder has no equivalent: Upfly writes each converted image beside its
  original. Converting to JPEG or PNG, and choosing a quality, are gone too; Upfly converts to WebP, or to AVIF when
  the project's `upfly.config.json` says `"format": "avif"`.
- Upload to S3, Google Cloud Storage and Cloudinary is not in this version. It comes back after 1.0.0 as its own
  feature, which you turn on. Until then, you can go back to the old extension: in the Extensions view, right-click
  Upfly, choose Install Specific Version, and pick a version before 1.0.0.
- If you turned off automatic updates, you keep the old extension until you update it yourself.

## Safety

- The images you already have change only after you choose Apply this plan, and the last run you applied can be
  undone: a line, a file, or all of it, as long as no file it changed was edited since.
- New images convert on their own, as they did with the old extension, in the folders you choose. An original is
  removed only when no line names it: at once for an image you paste, and for one from outside the editor once a
  line uses its WebP, or when you say yes to the list a click on the count of kept originals shows.
- In a workspace you have not trusted, Upfly runs none of the project's code, changes no file and watches no folder,
  and coding agents get no Upfly server there.
- No network calls and no telemetry.

## Requirements

VS Code 1.101 or later, whose own Node.js runs Upfly; an older VS Code keeps the old extension. In an editor built
on an older Node.js, Upfly uses a Node.js 22 or later from your PATH, and tells you when there is none.

## Working on it

I use AI coding assistants as help on this project; I read and test every change before it ships.

```sh
npm install
npm run check              # lint, the comment check, typecheck, unit tests
npm run test:integration   # the extension in a real VS Code, downloaded for the test
npm run test:untrusted     # the same in a workspace VS Code does not trust
npm run test:exit          # converts Upfly's own fixtures through the extension, then builds them
npm run test:watch-exit    # new images arriving in Upfly's fixtures, then their builds
npm run package -- linux-x64   # one package; the targets are listed in scripts/package.mjs
```

The exit tests copy the fixtures of Upfly's repository: set `UPFLY_FIXTURES` to the `fixtures` folder of a checkout
of [upflyjs/upfly](https://github.com/upflyjs/upfly), unless that checkout sits beside this one.
