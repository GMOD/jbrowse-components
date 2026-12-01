---
name: launch-args
description: How the shared launch grammar of jb2export, jb2capture and JBrowse Desktop is built in @jbrowse/launch-args (files, the bare-file rule, --view, --genome, track modifiers, the comparative views), and the traps in it. Read before adding a command-line flag or track modifier to any of the three.
kind: spec
---

# Launch arguments: one grammar for img, capture and Desktop

One command-line grammar for jbrowse-img (jb2export), jb2capture and JBrowse
Desktop, in `@jbrowse/launch-args` (GMOD/jbrowse-components#4303).

## Traps

- **jb2capture drives the released instance of its own version**, so a spec key
  renamed on main fails against the instance a published capture loads until
  both ship together. A release before `modifiers` (2026-10-22) drops a
  track's modifiers; test capture against a build of main with `--instance`.
- **jb2capture cannot open data files.** file:// fails for workers, and a
  loopback server hits Chrome's local-network-access checks; it refuses a bare
  file or a track-file flag naming jb2export and Desktop.

- **Chromium reorders a second launch's argv** in the `second-instance` event,
  switches first. The second instance sends its own `process.argv` and cwd as
  `requestSingleInstanceLock` data; `forwardedLaunch` reads it.
- **Unknown flags in Desktop's argv are Chromium or Electron switches**, which
  take values after `=`; `launchArgs` drops them before parsing, or a switch
  swallows the file after it. A jb2export-only flag goes with its value and the
  modifiers after it, all reported.
- **jb2export's integration tests run the built `esm/`** of every workspace
  package; a stale `packages/launch-args/esm` fails them with errors that look
  like real bugs. `pnpm build:esm` in `products/jbrowse-img` first.
- **A synteny figure's off-screen mate labels antialias differently between two
  checkouts of the same commit** (about 450 px on `yeast_synteny`). A baseline
  shoot run inside the branch's checkout matches; compare there.
