# Contributing

Thanks for looking. For anything bigger than a small fix, please open an issue first, so we agree on the change before
you spend time on it.

The extension is a thin layer. It runs the published `upfly` command line in a child process and shows what comes back.
How images are found, converted and undone lives in [upflyjs/upfly](https://github.com/upflyjs/upfly), so a change to any
of that belongs there.

## Running it

You need Node.js 22 or later.

```sh
npm install
npm run check              # lint, the comment check, types and unit tests
npm run test:integration   # the extension in a real VS Code, downloaded for the test
npm run test:untrusted     # the same in a workspace VS Code does not trust
npm run test:exit          # converts Upfly's own fixtures through the extension, then builds them
npm run test:watch-exit    # new images arriving in those fixtures, then their builds
npm run package -- linux-x64   # one package; the targets are listed in scripts/package.mjs
```

The exit tests, and the watcher's part of the integration tests, use the fixtures of Upfly's repository. Set
`UPFLY_FIXTURES` to the `fixtures` folder of a checkout of it, unless that checkout sits next to this one.

Run `npm run check` before each commit. A bug fix comes with a test that fails without it.

## Using AI

I use AI coding assistants as help on this project, and I read and test every change before it ships. You are welcome to
use them too. Please review the code before you send it, be ready to discuss it, and write the description in your own
words.
