# How new images are handled

The [README](../README.md) has the short version. This page has the exact rules, for when you want to know why Upfly
did something, or why it didn't.

## Which folders

When a workspace opens, Upfly lists the folders where new images arrive and asks where to convert them. Unless your
`upfly.config.json` names others, that is every folder named `public`, at any depth.

- A folder comes ticked when a line of your code names one of its images, or when it holds no image yet.
- A folder whose images no line names comes unticked, and the list says why. So does such a folder inside a ticked one,
  like `public/uploads`.

Your answer goes into the `watch` part of the project's `upfly.config.json`: the folders you tick into `folders`, the
others into `skip`. A teammate who pulls the project isn't asked again.

Until you answer, new images in those folders convert, the status bar says the folders are waiting for your choice, and
Upfly asks again the next time the workspace opens. A folder named `public` that appears later is asked about when its
first image arrives. If your config already lists the folders to watch, the images in a new `public` folder wait for
your answer.

To change your mind, run **Upfly: Choose where new images are converted**, or right-click a folder in the Explorer and
choose **Stop watching this folder**.

Upfly never watches `.git`, `node_modules`, its own `.upfly` folder or anything git ignores, and never touches a path in
`.upflyignore`.

## What happens to the original

**An image you paste or drop in the Explorer** keeps only its WebP, unless a line Upfly can't rewrite still names the
original. Then both stay.

**An image from outside the editor** keeps its original next to the WebP, because a line written a minute later may
still name it. Upfly removes that original once two things are true:

1. A line uses the WebP, as an `<img>` tag, a CSS `url()` or an import does. A comment or a sentence that mentions it is
   not enough.
2. No line names the original.

It checks when you save a file that names the WebP, and when the folder opens. The status bar counts the originals still
kept. Click the count to see, folder by folder, the ones no line names. Upfly removes them only when you say yes.

Set `"keepOriginals": true` to keep every original, or `"outside": "replace"` to treat images from outside the editor
like pasted ones.

None of these conversions keep a backup, so there is no Undo, and an original that is gone stays gone. They also stay
out of the review, which shows the last run you started yourself.

## Images from git

An image git brings in is never converted. A pull, a clone, a checkout, a merge or a stash pop brings files git already
has, and Upfly only converts images git has never stored.

In a folder without git, every image that arrives counts as new, except an original that `npx upfly undo` has just put
back.

## Many images at once

When more than 50 images arrive together, Upfly asks before converting them. While it works, the status bar shows how
many are left, and a click cancels.

## Lines that still name an original

A line that names one of the originals Upfly kept gets a hint in the Problems panel, with a quick fix that switches the
path to the WebP and changes nothing else. A path to an image that is gone, when its WebP is there, gets the same quick
fix. Upfly never makes that change by itself.

## Projects configured in TypeScript or JavaScript

Upfly never edits a config written as code, like `upfly.config.ts`. In those projects your answer about folders, and
**Stop watching this folder**, are kept in VS Code for that workspace instead.
