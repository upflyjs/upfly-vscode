<p align="center">
  <img src="docs/images/banner.png" width="640" alt="Upfly: optimize your repo's images without breaking a reference.">
</p>

Drop an image into your project. Upfly converts it to WebP and updates the line of code that uses it.

It can do the same for the images you already have. For those it shows you a plan first, and nothing changes until
you approve it.

<p align="center">
  <img src="docs/images/drop.gif" width="864" alt="A photo dragged into public/images is converted to WebP as it arrives, and the line that uses it is updated">
</p>

## Why I built it

Converting an image is the easy part. The real work is every place that still names the old file: an `import` in a
component, a `src` in a page, a `url()` in a stylesheet. Miss one and the image is broken on your site.

Upfly finds those lines and updates them. When it can't be sure what a path points at, it leaves the line alone and
tells you why.

## Getting started

1. Install the extension and open your project.
2. Upfly asks which folders should convert new images. Tick the ones you want.
3. Click the Upfly icon in the Activity Bar and choose **Audit workspace** to see the images you already have.

<p align="center">
  <img src="docs/images/folders.png" alt="The folders where new images arrive, each ticked from what the code names">
</p>

If your app saves uploads in a folder like `public/uploads`, leave that one unticked. The paths to those files are in
your database, where Upfly can't see them.

## New images convert on their own

Paste an image into a folder you ticked, drag it in, or let another app save it there. Upfly converts it, updates the
lines that already name it, and tells you in the status bar how much smaller it got.

What happens to the original depends on where the image came from:

- **You pasted it or dragged it in.** Only the WebP stays, unless a line Upfly can't update still needs the original.
- **Something else wrote it,** like a download or a coding agent. The original stays next to the WebP, because the
  code that uses it may not be written yet. Once your code uses the WebP and nothing names the original, Upfly removes
  it. The status bar counts the originals still there, and a click lists the ones you can remove.
- **Git brought it in.** Nothing happens. A pull, a checkout or a merge never converts anything.

If more than 50 images arrive at once, Upfly asks before it starts.

There is no Undo for these conversions, so if you want to keep your originals, set `keepOriginals` to `true` in the
settings below. The exact rules are in [How new images are handled](docs/new-images.md).

## See every image you have

**Upfly: Audit workspace** lists every image with the lines that use it, and what needs attention: images that could
be smaller and by how much, broken paths, images nothing uses, copies, and very large files. Click a row to open the
file at that line.

<p align="center">
  <img src="docs/images/audit.gif" width="864" alt="Audit workspace: every image, what could be smaller, what is broken and what is unused, a row opening its line">
</p>

About to move or delete an image? Right-click it and choose **Where is this image used?**

## Convert the images you already have

Run **Upfly: Optimize workspace**, or right-click the images you want and choose **Optimize**. You get a plan first:
what converts, how much smaller it gets, every line that changes, and what Upfly leaves alone and why. When it looks
right, choose **Apply this plan**.

<p align="center">
  <img src="docs/images/optimize.gif" width="864" alt="Optimize workspace: the plan first, then each changed line with Accept and Undo">
</p>

Each changed line is then highlighted in your code, with the old path beside it and **Accept** and **Undo** above it.
You can undo one line, one file or the whole run, even after restarting VS Code. If you have edited a file since, Upfly
won't undo that file, or the whole run, until the file is back to how the run left it.

**Optimize workspace** needs a project with no uncommitted changes and makes one commit. **Optimize**, on the images
you picked, also works with uncommitted changes and commits nothing.

## Works with coding agents

Each folder with an Upfly config gets Upfly's MCP server, so the coding agents in VS Code can ask where an image is
used, and convert or move it without breaking the code around it. A tool changes files only when the agent asks it to
apply, and only in a workspace you trust.

Cursor and Windsurf read MCP servers from their own config file. **Upfly: Copy the MCP setup for Cursor or Windsurf**
copies the lines to paste there. **Upfly: Point coding agents at Upfly** adds instructions for agents to your project;
commit them and everyone on your team has them.

## Settings

The settings live in `upfly.config.json` in your project, so your whole team shares them. Your answer about folders is
saved there too, and **Upfly: Create config** writes a starter file.

```json
{
  "watch": {
    "folders": ["public", "src/assets"],
    "skip": ["public/uploads"],
    "keepOriginals": false
  }
}
```

| Setting | What it does |
|---|---|
| `watch.folders` | Where new images are converted. Without it, every folder named `public`. `[]` turns it off, and `["."]` watches the whole project. |
| `watch.skip` | Folders inside those to leave alone. |
| `watch.keepOriginals` | `true` keeps every original next to its WebP. |
| `watch.outside` | `"replace"` treats images from outside the editor like pasted ones, so their originals don't wait. |
| `format` | `"avif"` converts to AVIF instead of WebP. |

## Is it safe?

- Your existing images change only after you choose **Apply this plan**.
- An original is never removed while a line of your code still names it.
- In a workspace you haven't trusted, Upfly runs none of the project's code, changes no file and watches no folder.
- No network calls and no telemetry. Everything runs on your machine.

## Coming from the old extension?

This is the same extension, rebuilt on [Upfly 3](https://github.com/upflyjs/upfly). New images still convert on their
own, and now the code that uses them is updated too. A few things have changed:

- **Settings moved into your project.** The old `upfly.*` settings in VS Code no longer do anything. **Upfly: Remove the
  old extension's settings** clears them out.
- **An old `upfly.config.json` has to be converted once.** Until then Upfly converts nothing in that project. Run
  **Upfly: Convert the old extension's upfly.config.json**, and ask your teammates to update too: the old extension
  can't read the new file and goes back to its defaults, which remove originals.
- **Some options are gone:** saving into a separate folder, converting to JPEG or PNG, and choosing a quality.
- **Uploads to S3, Google Cloud Storage and Cloudinary are not in this version.** They come back after 1.0.0 as a
  feature of their own. If you need them now, right-click Upfly in the Extensions view, choose **Install Specific
  Version**, and pick one before 1.0.0.

## Requirements

VS Code 1.101 or later, and nothing else to install. In an editor built on an older Node.js, Upfly uses Node.js 22 or
later from your PATH.

On a Linux desktop, a whole-project run takes a few times longer than on Windows or macOS. The faster build of the
image library Upfly uses can crash inside VS Code there, so Upfly runs its WebAssembly build. You get the same images.

## Help

Found a bug, or want something Upfly doesn't do yet? [Open an issue](https://github.com/upflyjs/upfly-vscode/issues).

The extension runs the same engine as the [`upfly` command line](https://github.com/upflyjs/upfly), so `npx upfly` gives
you the same answers in a terminal or in CI. If you want to work on the extension itself, start with
[CONTRIBUTING.md](CONTRIBUTING.md).
