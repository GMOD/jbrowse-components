---
name: launch-args
description: The traps in @jbrowse/launch-args, the one command-line grammar jb2export, jb2capture and JBrowse Desktop share. Read before adding a command-line flag or track modifier to any of the three.
kind: spec
---

# Launch arguments: one grammar for img, capture and Desktop

One command-line grammar for jbrowse-img (jb2export), jb2capture and JBrowse
Desktop, in `@jbrowse/launch-args` (GMOD/jbrowse-components#4303).

- **jb2capture drives the released instance of its own version**, so a spec key
  renamed on main fails against the instance a published capture loads until
  both ship together. Test capture against a build of main with `--instance`.
- **Chromium reorders a second launch's argv** in the `second-instance` event,
  switches first. The second instance sends its own `process.argv` and cwd as
  `requestSingleInstanceLock` data; `forwardedLaunch` reads it.
- **Unknown flags in Desktop's argv are Chromium or Electron switches**, which
  take values after `=`; `launchArgs` drops them before parsing, or a switch
  swallows the file after it. A jb2export-only flag goes with its value and the
  modifiers after it, all reported.
- **jb2export's integration tests run the built `esm/`** of every workspace
  package except the ones `products/jbrowse-img/src/resolve.ts` keeps on `src`;
  a stale one fails them with errors that look like real bugs. `pnpm build:esm`
  in `products/jbrowse-img` first.
