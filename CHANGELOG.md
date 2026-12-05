# Changelog

## 1.0.0

I rebuilt the extension on Upfly 3. It runs the `upfly` command line it carries, at the exact version it was built
and tested with, for every audit, search, plan and change. This version carries `upfly` and `upfly-mcp` 3.4.0.

### What is new

- New images in a watched folder are converted to WebP as they arrive, and the lines that already name one are
  rewritten. An image pasted or dropped in the Explorer keeps only its WebP, unless a line Upfly cannot rewrite
  still names it. One from outside the editor, such as an image a coding agent or a download writes, keeps its
  original until a line uses the WebP, as an `<img>` tag, a CSS `url()` or an import does, and none names the
  original, checked when a file naming the WebP is saved and when the folder opens; a comment naming the WebP is not
  enough. The status bar counts those originals; a click lists, folder by folder, the ones no line names, and removes
  them once you say yes. An image git brings in, by a pull, a clone, a checkout, a merge or a stash pop, is never
  converted. More than 50 at once are converted only after you say so. These conversions keep no backup and no Undo.
- When a workspace opens, Upfly lists the folders where new images arrive and asks where to convert them. A folder
  comes ticked when a line names one of its images or it holds none yet, never because of its name; a folder whose
  images no line names, such as the uploads an app saves, comes unticked, and so does such a folder inside a ticked
  one. The answer is kept in the `watch` part of `upfly.config.json`, or in VS Code for a project configured in
  `upfly.config.ts`. Until you answer, new images convert as before and Upfly asks again at the next opening. Upfly:
  Choose where new images are converted changes the answer.
- Without a `watch` part in `upfly.config.json`, every folder named `public` is watched, as before. `watch.folders`
  names others, `watch.skip` leaves some out (Stop watching this folder, on a folder in the Explorer, adds one),
  `watch.keepOriginals` keeps every original, and `"watch": { "outside": "replace" }` treats images from outside the
  editor as pastes. Upfly: Create config writes a starter `upfly.config.json`, as `npx upfly init` does, and never
  writes over a config that is there.
- A line naming one of those originals, or a missing image whose WebP is there, gets a quick fix in the
  Problems panel that names the WebP. Upfly never rewrites such a line by itself.
- Upfly: Audit workspace shows, for each workspace folder, every image with the code that uses it at file and line,
  what could be smaller, and what is broken, unused, possibly unused, copied or oversized. Upfly: Show report opens
  the full report, as `npx upfly audit --full` prints it.
- Where is this image used? lists every reference to an image, the other lines that name it, and what Optimize would
  do with it.
- Optimize, on the images you choose, and Upfly: Optimize workspace convert images to WebP and rewrite every
  reference Upfly can. Each shows its plan first, as a document; when an original to be removed sits in a folder
  your site serves, the plan says so, with a button that plans again keeping every original. Nothing changes until
  you choose Apply this plan. Optimize works over uncommitted changes and makes no commit; Optimize workspace needs a
  folder with no uncommitted changes and makes one commit.
- The review of the last run you applied: each changed line shows in your code with Accept and Undo, each file with
  Accept file, Undo file and a diff against the file before the run, and the Review list has the whole run. Undo
  brings back the original image a line names; a file changed since the run cannot be undone until it holds what the
  run left.
- Broken image references show in the Problems panel.
- Coding agents: in a workspace you trust, each folder with an Upfly config gets Upfly's MCP server, which the
  extension carries (`upfly-mcp`, the same version as the command line), unless you already added one named
  `upfly`. Upfly: Point coding agents at Upfly writes `AGENTS.md` and the Upfly skill into a folder. Upfly: Copy the
  MCP setup for Cursor or Windsurf copies the lines their own config files take.
- Every refusal of the command line reaches you in its own words, with the next step.
- In a workspace you have not trusted, Upfly runs none of the project's code, changes no file, watches no folder and
  registers no MCP server.
- One package per platform: Windows, macOS and Linux on x64 and arm64, and Alpine Linux on both.

### Changed from the old extension

- Requires VS Code 1.101 or later; an older VS Code keeps the old extension.
- On the first start after the update, when the old extension's settings or what it remembered are there, one
  notice says what changed; Upfly: What's new says the same at any time.
- A new image's code is updated with it, an image a git pull brings in is left alone, and an image from outside the
  editor keeps its original until no line needs it.
- Watched folders and keeping originals are set for each project in `upfly.config.json`. The old extension's
  settings (`upfly.enabled`, `upfly.watchTargets`, `upfly.storageMode` and the rest) no longer do anything; Upfly:
  Remove the old extension's settings takes them out.
- In a project whose `upfly.config.json` is the old extension's, Upfly stops, converting nothing, until that file is
  converted. Upfly: Convert the old extension's
  `upfly.config.json` rewrites it as Upfly 3's config, with the watched folders and the keep originals choice carried
  over, and keeps a copy of the old file in `.upfly`.
- Saving converted images in a separate folder has no equivalent, and converting to JPEG or PNG, or choosing a
  quality, is gone.
- Upload to S3, Google Cloud Storage and Cloudinary is not in this version; it comes back after 1.0.0 as its own
  feature. Install Specific Version in the Extensions view brings back the old extension meanwhile.
