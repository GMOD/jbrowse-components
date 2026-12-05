---
name: driving-the-app
description: How do you see or probe a change in the running app when no test reaches it? The blankest session, the dev server, probes against the built app, hosted configs and unreleased plugins, Desktop under xvfb, component previews, share links, probe corpora.
audience: internal
kind: operations
---

# Driving and probing the running app

For readiness gates and the capture library, read the `jbrowse-capture` skill
first; figure and tour specifics are in [FIGURE_CAPTURE.md](FIGURE_CAPTURE.md)
and `website/scripts/videos/CLAUDE.md`. This doc covers reaching a state, and
reading it back out, when no test does.

## Start from the blankest session

A full session spec hides which half is broken. The useful rung is
**`?config=<url>&session=spec-{"views":[]}`**: the config's assemblies and track
catalog load with zero views. It outranks both the config's `defaultSession` and
a `hubURL` still in the address bar (`SessionLoader.test.ts`).
`sessionSpec(cfg, { views: [] })` writes it.

Load a misbehaving config, demo or capture there and add back one track at a
time: a figure can still draw while a track it does not need is broken, and one
track on a blank session puts that error first on screen.

## The dev server serves current source

`products/jbrowse-web/scripts/start.ts`, run with `NODE_ENV=development node`
from that package (with `PORT=<n> BROWSER=none`), serves the app from source,
`test_data` included, and rebuilds on edit, so a puppeteer check of a source
change skips the build. `openJBrowse` from
`products/jbrowse-capture/src/index.ts` takes it as `instance`
(`instance: 'http://localhost:3000/'`,
`config: 'http://localhost:3000/test_data/volvox/config.json'`).

- The first compile takes a few minutes, and its `PackFileCacheStrategy …
  Expected end of object` warnings are noise; an edit lands in about a minute.
- A script importing the capture library lives in the repo: under
  `products/jbrowse-capture/src/`, or `products/jbrowse-web/browser-tests/tmp-*.ts`
  (gitignored). A scratchpad script cannot resolve workspace packages. Delete
  it after.
- **It can serve the old module across a `git checkout`.** Restart it for each
  A/B arm and put a positive marker in the probe, so a stale module cannot read
  as a null result.

## A probe against the built app

Check `products/jbrowse-web/browser-tests/suites` for a suite that enters the
mode first. If none does, write a ~40-line `browser-tests/tmp-<name>.ts` with
`startServerOnFreePort` + `setPort`, `navigateWithSessionSpec` and
`waitForDataLoaded`, and drive `window.JBrowseSession` (for example
`views[0].tracks[0].displays[0].facetByField('strand')`).

- **Read the model's derivation back beside the screenshot** (for lanes,
  `display.lanes.map(l => ({ key, label, maxY, regions: l.laidOutPileupMap.size }))`),
  then look at a crop (`convert … -crop 500x120+300+330 -resize 200%`): read
  direction per lane is invisible at full-page scale, and a mode no test enters
  can be wrong under a green suite and every golden.
- **Drive the real component, not a page shaped like it.** A standalone repro
  reproduces your model of the code and can answer backwards. A probe reporting
  an absence needs a control producing the presence on the same page.
- **A loading state over local `test_data` finishes before any screenshot**,
  and what you catch is the click's MUI transition (two radios checked at once).
  Hold it open with CDP `Network.emulateNetworkConditions` (latency 1500,
  throughput 20000), gate on the loading text with `waitForFunction`, then
  restore with latency 0 and throughput -1.
- **Without a browser**: from a display's `testEnv.ts`, mock the RPC data,
  `renderToString(renderSvg(display))` inside a white-backed `<svg>`,
  `rsvg-convert`, and read the PNG.
- **A zoom capture zooms and does not jump** (`view.zoomTo(view.bpPerPx * 2)`).
  A jump empties a multi-way display's features for a tick, so the next frame is
  a fresh election with no incumbents.

## Hosted configs and unreleased plugins

- **A config naming an `esmUrl` plugin stalls on the trust dialog**, which
  renders outside `#root`, so a probe reports `#root stayed empty` and a
  capture "found no census", with no console error. Seed
  `localStorage['jbrowse-trusted-plugins']` with the plugin URL in
  `evaluateOnNewDocument`, as `trustCapturePlugins`
  (`website/scripts/screenshot-page.ts`) does; that list names the repo copy's
  URL, so diff a hosted config against `demos/<name>` before blaming the build.
  A config on the app's own origin skips the prompt, and under the dev server
  so does any loopback config (`configNeedsNoPrompt` in
  `products/jbrowse-web/src/trustedPlugins.ts`).
- **The https app blocks a config served from localhost** (mixed content,
  refused before the request leaves). Use the http dev server as `--instance`,
  and put a config from another origin in `test_data/<scratch>/` on the dev
  server's own origin (the plugin's `esmUrl` may stay cross-origin), rewrite
  its relative `uri`s as absolute, and delete it before committing.
- **An unreleased plugin in a real figure session**: copy the hosted
  `ucsc/hg38/config.json` and rewrite every relative path against its URL, not
  only `uri` keys (a relative `chromSizes` breaks the assembly, and every
  coordinate mapping in the plugins then computes nothing, silently). Point the
  plugin entries at `esmUrl: http://localhost:<port>/<dir>/<name>.esm.js` with
  each plugin's whole `dist/` copied there, and serve with `npx serve --cors`.
  Decode the figure's session from `liveLinks.generated.ts`, edit it, and load
  `?config=…&session=encoded-…` on the dev server. Pass `--concurrency 1`
  (NCBI's ortholog API answers 429 to two captures) and `--localport`.

## Desktop

**What a Desktop command line opens**, with no window on screen:
`pnpm build` in `products/jbrowse-desktop`, then a script importing
`test/mcpHarness.ts` by absolute path. `serveRendererBuild()`, spawn the
electron binary with `['.', '--no-sandbox', '--ozone-platform=x11', ...args]`,
`cwd` at the desktop root, `detached: true`, env `DEV_SERVER_URL` and
`WAYLAND_DISPLAY: ''`, under `xvfb-run -a`. Then `waitForBridge`,
`startMcpClient`, `initialize`, and poll `run_javascript` with
`await jb.waitReady(20000)`; `callAll('screenshot', {})` returns base64.

- Without the ozone switch and the empty `WAYLAND_DISPLAY`, Electron opens its
  window on the desktop's Wayland session instead of xvfb. A covered window
  there gets no frames, and a view created meanwhile stays `initializing`.
  `launchApp` in `test/mcpHarness.ts` sets both.
- Pass data files as absolute paths; a data-folder `cwd` fails as "bridge
  socket never came up".
- One app holds the per-user bridge socket: `killGroup(app)` between launches.
- A fresh worktree's first `require('electron')` downloads the binary and that
  launch fails; rerun. If the download fails, point
  `ELECTRON_OVERRIDE_DIST_PATH` at the primary's
  `node_modules/.pnpm/electron@<ver>_*/node_modules/electron/dist`.

**One component, or the whole renderer, under vite** beats packaging by an
hour: a throwaway vite root in `products/jbrowse-desktop/__debug_output__/`
(gitignored, deps resolve) plus puppeteer.

- The vite config imports nothing: `vite` and `@vitejs/plugin-react` are
  transitive and unresolvable from the root. Export a plain object with
  `esbuild: { jsx: 'automatic' }` and run vite by its `.pnpm` path.
- `src/ipc.ts` destructures `ipcRenderer` at module scope, so stub
  `window.require` in a `<script>` in index.html; a `resolve.alias` does not
  match the raw specifier.

## A share link

A bug report's `session=share-<id>&password=<pw>` reads without a browser:
`curl 'https://share.jbrowse.org/api/v1/load?sessionId=<id>'` gives
`{"session": "<b64>"}`; `openssl enc -d -aes-256-cbc -md md5 -a -A -k <pw>`
decrypts it (crypto-js's OpenSSL format, `packages/core/src/util/aes.ts`); the
result is url-safe base64 of deflate (swap `-`/`_` for `+`/`/`, pad, then
`zlib.inflateSync`). Its `sessionTracks` name the adapter URIs, so
`tabix -h <uri> <region>` pulls the records the user saw.
