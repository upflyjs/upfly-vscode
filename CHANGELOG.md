# Changelog

## 1.0.0

I rebuilt the extension from zero on [Upfly 3](https://github.com/upflyjs/upfly). The old one converted your new images
and left your code as it was. This one updates the code too, and works on the images you already have. It carries
`upfly` and `upfly-mcp` 3.4.0.

### New

- New images convert to WebP as they arrive, and the lines that already name them are updated. When a project opens,
  Upfly asks which folders should do this and saves your answer in the project's `upfly.config.json`.
- The original of an image you paste goes once nothing needs it. The original of an image another app writes stays until
  your code uses the WebP, and the status bar counts the ones still there.
  [How new images are handled](https://github.com/upflyjs/upfly-vscode/blob/main/docs/new-images.md) has the exact rules.
- An image git brings in is never converted, and more than 50 at once convert only after you say so.
- Audit workspace shows every image with the lines that use it, what could be smaller, and what is broken, unused,
  copied or oversized. Show report opens the full report as text.
- Where is this image used?, on any image, lists every line that names it.
- Optimize and Optimize workspace convert the images you already have. You see a plan before anything changes, and
  afterwards you review each changed line, with Accept and Undo.
- Broken image references show in the Problems panel, with a quick fix when the image's WebP is there.
- Coding agents get Upfly's MCP server in each folder that has a config. There are commands to set up Cursor and
  Windsurf, and to add instructions for agents to a project.
- Create config writes a starter `upfly.config.json`.
- In a workspace you haven't trusted, Upfly runs none of the project's code, changes no file and watches no folder.
- Packages for Windows, macOS and Linux, on x64 and arm64, and for Alpine Linux.

### Changed from the old extension

- It needs VS Code 1.101 or later. An older VS Code keeps the old extension.
- Settings live in each project's `upfly.config.json`. The old `upfly.*` settings in VS Code no longer do anything, and
  Remove the old extension's settings clears them out.
- An `upfly.config.json` written for the old extension has to be converted once. Until then Upfly converts nothing in
  that project. Convert the old extension's upfly.config.json does it, and keeps a copy of the old file in `.upfly`.
- The first start after the update says what changed, and What's new shows it again.

### Gone

- Saving converted images into a separate folder, converting to JPEG or PNG, and choosing a quality.
- Uploads to S3, Google Cloud Storage and Cloudinary. They come back after 1.0.0 as a feature of their own. Until then,
  Install Specific Version in the Extensions view brings back the old extension.
