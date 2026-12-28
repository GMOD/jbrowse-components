---
name: driving-the-app
description: How do you see, probe or capture a change in the running app? The blankest session, the dev server, probes, hosted configs, share links; figure callouts, steps that act on nothing, reshoots, blank captures; Desktop under xvfb, vite previews and selenium figures.
audience: internal
kind: operations
---

# Driving, probing and capturing the app

For readiness gates and the capture library, read the `jbrowse-capture` skill
first; tour specifics are in `website/scripts/videos/CLAUDE.md`.

## Probe

Reaching a state, and reading it back out, when no test does.

### Start from the blankest session

A full session spec hides which half is broken. The useful rung is
**`?config=<url>&session=spec-{"views":[]}`**: the config's assemblies and track
catalog load with zero views. It outranks both the config's `defaultSession` and
a `hubURL` still in the address bar (`readLinkSession.test.ts`).
`sessionSpec(cfg, { views: [] })` writes it.

Load a misbehaving config, demo or capture there and add back one track at a
time: a figure can still draw while a track it does not need is broken, and one
track on a blank session puts that error first on screen.

### The dev server serves current source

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

### A probe against the built app

Check `products/jbrowse-web/browser-tests/suites` for a suite that enters the
mode first. If none does, write a ~40-line `browser-tests/tmp-<name>.ts` with
`startServerOnFreePort` + `setPort`, `navigateWithSessionSpec` and
`waitForDataLoaded`, and drive `window.JBrowseSession` (for example
`views[0].tracks[0].displays[0].facetByField('strand')`).

- **A probe checks no build staleness**, unlike the figure generator: it draws
  whatever its URL serves, and a changed default renders a plausible old picture
  with no error. Rebuild, or use the dev server.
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

### Hosted configs and unreleased plugins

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
  (NCBI's ortholog API answers 429 to two captures).

### A share link

A bug report's `session=share-<id>&password=<pw>` reads without a browser:
`curl 'https://share.jbrowse.org/api/v1/load?sessionId=<id>'` gives
`{"session": "<b64>"}`; `openssl enc -d -aes-256-cbc -md md5 -a -A -k <pw>`
decrypts it (crypto-js's OpenSSL format, `packages/core/src/util/aes.ts`); the
result is url-safe base64 of deflate (swap `-`/`_` for `+`/`/`, pad, then
`zlib.inflateSync`). Its `sessionTracks` name the adapter URIs, so
`tabix -h <uri> <region>` pulls the records the user saw.

## Figures

**A figure that looks wrong is a harness bug until the render is ruled out.** The
web harness is `website/scripts/generate-screenshots.ts`; the desktop figures
come from a selenium harness over the packaged Electron app (§"Desktop
figures"). Publishing goes through the figure store
([HOSTING.md](HOSTING.md) §"Figure and media stores").

### Where a callout lands

Never hand-measure a callout position: every annotation `anchor`s, and a click
anchors too (`AnnotationAnchor` in
`products/jbrowse-capture/src/annotationOverlay.ts`). Prefer `trackId`+`loc`
(or `view`+`loc` on a synteny row, collapsed to its ruler or not), then
`graphNode`, `selector`, `text`.

Each of these produces a plausible figure rather than an error:

- **A label that points at something is one annotation**: `leader: true` on a
  `text` annotation, since a separate arrow can only guess the pill's width.
- **A caption parked in a corner or margin points at nothing**; anchoring
  relocates it. Anchor a caption and its tail both or neither.
- **A callout or click on a feature, record or row names it**
  (`{ trackId, feature }`, `{ trackId, row }`, `{ chord: '<label>' }`) rather
  than a `fracY`, which lands on another row once a band is added above it. A
  chord's feature id is parse order and drifts; its label does not. A `row` also
  names a faceted LinearMarkDisplay's panel by its chip, and its `loc` on a
  variant track in columns layout lands on the variant's column, not its
  genomic x. A callout that says what a sample carries states it
  (`genotype: '1/1'`), and the capture fails when the track draws another.
- **A plotted value is `{ trackId, loc, score }`**, the drawn point or bar end
  nearest `score`, not a `fracY` worked out from the axis.
- **A multi-way synteny lane is `{ trackId, lane: '<lane name or label>' }`**,
  a lane name being an assembly or a copy lane's `{grape}chr9`, not a `fracY`,
  which lands on another lane once the lane order or count changes. Its `loc`
  is the view's column, as every `loc` is, not a position in the lane's own
  genome.
- **A domain of an MSA view is `{ domain: '<feature name>' }`**, the topmost
  row on screen that has one, not a pixel off `msa_canvas`.
- **A `graphNode` anchor names a node id of the file the track reads.** A walk
  file's ids drop the rGFA's `s` and name merged nodes `ins:<from>:<len>:<to>`
  or `<a>~<b>`, so moving a track off the segment index re-anchors every
  callout on it; `website/scripts/probe-graph-nodes.ts <spec>` prints the drawn
  ids.
- **A still graph figure that must hold the whole cut states `frame: 'cut'`**:
  `frame: 'view'` lets content outside the window run past the pane by design.
- Prefer a session `highlights` entry to a callout: its `label` lands in every
  linked view and travels with the figure's live link.
- **A spec track's `filter` replaces the config's whole list** (`plot.test.ts`,
  "a plot's filter list is written whole"), so a spec adding one jexl rule to a
  `geneLike` track draws everything the config filtered out. Write the config's
  entries too (`['geneLike', "jexl:…"]`, as `website/scripts/specs/ui.ts`
  does); nothing compares a spec's filter with its track's.
- A display setting or dragged height lands on the track's shared display config,
  so a track open in two views draws one height and one sort in both. The panels
  of a breakpoint split view each keep their own `height`, ignore one the
  session set in another view or in the settings editor, and share the rest,
  `heightMode` and `records.height` included.
- Adding a view shifts `anchor.view` indexes, and a callout anchors to the wrong
  panel without an error.
- Give a session `highlights[].color` an opaque hex: an alpha below 1 renders
  protein3d's spheres dark maroon.
- A PDB entry's first assembly can be one chain, and a component-id mark draws the
  ligand of every chain, so query every assembly and name one copy by residue
  (`A:402`).
- A late color depends on the plugin's ready marker; a fixed `delay` shot green
  folds in a different panel each run.

#### Steps that report success and act on nothing

- **A `type` step aimed at a MUI Autocomplete by its label text types nowhere**
  and the run reports ✓ over an empty field: the text lookup takes the smallest
  element carrying the text, which takes no focus. Give the input a testid
  through `slotProps.htmlInput` and type by selector (`group-by-attribute` in
  `videos/ui.ts`); `press Escape` folds the suggestion list without closing a
  dialog.
- **A `hover: { text }` on a canvas feature captures a blank canvas** the same
  way; anchor it with `track` + `locus`.
- **A `checkbox` or `radio` menu row keeps `CascadingMenu` open** over its
  result. Dismiss the menu before touching the view (`leaveMenu(row)` in a
  tour); put `cut` on the wait, not the click.
- **An action can write a second setting**, so a later click can change nothing
  and report success; a radio already selected before the click is the tell.

### Sizing, readiness and staleness

- Size a figure from the run's `CONTENT CLIPPED BELOW THE FOLD` /
  `blank below the last content` report, not off the PNG. Neither sees a display
  overflowing its own fixed height; `heightMode: 'grow'` exposes a pileup's.
- A spec timing out at readiness is slow or broken: raise `readyTimeout` or fix
  the display, never add a sleep. `DISPLAYS NOT PAINTED AT CAPTURE` names a
  frame that may be blank.
- **An empty capture is the generator's readiness race**: gate on a
  data-derived DOM signal ([DISPLAYCHROME.md](DISPLAYCHROME.md) §"Wait
  signals").
- `--cover` proves every type still paints, never that a figure is current.
  After rebuilding hosted data, `python3 website/scripts/report-stale-figures.py`
  lists the figures shot before a file they draw changed.
- **A renamed UI string needs `--filter`**: an unfiltered sweep's 0.5% diff
  gate is wider than one word in a 3000 px figure. A `mode: 'compose'` figure
  recomposes from its parts, so filter on the parts.

#### Reading a reshoot

- **Review the PNG the run wrote**, not `website/static/img/` in the primary,
  which holds the last published copy, and write or check a caption only
  against a figure whose Read showed the image, not "[media removed]". Fetch
  the figure it replaced from the store by its `figures.lock` hash
  ([HOSTING.md](HOSTING.md) §"Figure and media stores") and read the two side
  by side.
- **A run's `updated` list and `figures.ts status` "modified" are not "stale"**:
  the first is relative to that run's disk, and `--filter` implies `--force`, so
  every matched PNG is rewritten. Copy the published set aside after `figures
  pull`, shoot, and `compare -metric AE -fuzz 5% old new diff.png` per file. Read
  `diff.png` for any nonzero count: antialiasing is specks along existing edges,
  a real change is a cluster, and a new line of label text is only a few
  thousand pixels. Publish only what moved (HOSTING.md).
- **Judge a reshoot against a baseline shoot, not the published copy**, which
  mixes every commit and hosted-data change since its last publish: shoot the
  same names from a worktree at the pre-change sha. A multi-region pileup's row
  order can differ between two shoots of one build, so shoot the baseline twice
  before blaming a row shuffle; a graph pane differing between shoots minutes
  apart usually means the hosted plugin's `latest/` moved.

#### Verifying

`node website/scripts/generate-screenshots.ts --check --filter <spec> --exact
--localport <free port>` renders twice and touches no committed file. Always
pass `--localport`: another run holding the default port shows up as a blank
page and a ready-gate timeout long before `EADDRINUSE`. A callout drawn wholly
outside the frame fails the run; one partly clipped at an edge does not, except a text label, which fails if any
of it is cut. Two labels overlapping, or an arrow through another callout's label,
also fail; the overlay cannot see labels the app draws, such as Mol*'s residue
labels, so an arrowhead on one of those still needs a look at the PNG.

- **Before a bulk publish, grep `agent-docs/handoffs/` for each figure name**
  and drop any another session declined; a diff gate says a figure changed, not
  that it is right.

### A lost WebGL context

- **A figure whose page logs a context loss is shot again, then fails**, and a
  tour fails at once, since the frame may hold a blank canvas
  ([ARCHITECTURAL_LIMITS.md](ARCHITECTURAL_LIMITS.md) §"The WebGL2 context budget").
- **Concurrency is the lever.** A sweep runs several browsers at once
  (`--concurrency`), each with its own contexts, so a figure stacking GPU
  displays loses them under a sweep and keeps them alone. Run such a spec on its
  own.

### A build older than the checkout draws the old app

The generator diffs `build/`'s source snapshot against the checkout, rebuilds a
stale local build and reports what it cannot rebuild. What it does not catch:

- **An app behind `--port`** that serves no stamped build is `NO BUILD
  PROVENANCE` and captured anyway unless `--strict-build`.
- **Graph figures render the hosted plugin, not the checkout.** They load
  `jbrowse.org/plugins/jbrowse-plugin-graphgenomeviewer/latest/`, and `pnpm
  check-live-configs` refuses any other URL; a release reaches `latest/` only
  through the store step, so check the hosted `latest/package.json` before
  calling a fix unreleased. A store step that moves the graph plugin stales every
  graph figure at once, and nothing in this repo changes: each shoot records the
  release a graph figure or tour drew in `website/scripts/graph-figures.json`,
  and `pnpm check-graph-figures` (network; jb-shoot runs it after a publish)
  names the ones behind `latest/` and prints their reshoot lines. A config that
  names the plugin as a store ref (`storePlugin`, as `demos/hprc` does) loads
  the store's current build, which moves with `latest/`; a config pinned to a
  release, such as the paper's 10.6.0, is never behind.

### Notebook figures

- **A `mode: 'notebook'` figure runs the page's own python fence** under
  JupyterLab, so edit the fence on the page, never a copy in the spec. After an
  edit check-specs fails until the figure is reshot: `notebook-figures.json`
  holds the run key of the fence each figure drew, and `jb-shoot --publish`
  brings it back with `figures.lock`.
- The first shoot on a machine builds the spec's venv under
  `~/.cache/jbrowse-notebook-figures/`, minutes of pip; later ones reuse it.
- `click` is CSS px from the output's top left. A click the output does not
  answer (its images unchanged) fails the capture rather than shooting the
  frame before it.

## Desktop

### A command line under xvfb

With no window on screen:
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

### One component, or the whole renderer, under vite

This beats packaging by an hour: a throwaway vite root in `products/jbrowse-desktop/__debug_output__/`
(gitignored, deps resolve) plus puppeteer.

- The vite config imports nothing: `vite` and `@vitejs/plugin-react` are
  transitive and unresolvable from the root. Export a plain object with
  `esbuild: { jsx: 'automatic' }` and run vite by its `.pnpm` path.
- `src/ipc.ts` destructures `ipcRenderer` at module scope, so stub
  `window.require` in a `<script>` in index.html; a `resolve.alias` does not
  match the raw specifier.

### Desktop figures

`products/jbrowse-desktop/test/screenshots.ts` drives the packaged Electron app
over selenium and writes `website/static/img/desktop-*.png`
(`pnpm screenshots:headless --only desktop-blat,desktop-ispcr`;
`pnpm screenshots:build` packages first).

ada has no xvfb. There, push `--ozone-platform=headless` and
`--ozone-override-screen-size=1920,1200` into `chromeArgs` in `test/harness.ts`
for the run; without the size the window is 1x1.

**It renders the packaged app, so a code change needs
`pnpm package:linux:no-installer` first.** A stale binary fails with errors from
bugs already fixed in source.

`--only <substring>[,...]` decides which files a run may write; the harness has
no content-stable gate, so it is all that keeps a regen from re-encoding every
other figure. **Bundled data first, network last**: opening a genome after an
hg19 session was torn down hangs the import form with the assembly stuck
`initialized: false` and no error. Under heavy
load the first volvox open can report the same while showing volvox loaded; a
quieter box passes.

- **`waitForAppReady`** (`test/harness.ts`) reads the web generator's signals
  (`products/jbrowse-capture/src/waits.ts`). **They must stay clear for a settle
  window, not read clear once**: a display's fetch autorun is debounced, so right
  after a navigation every signal reads ready and the capture gets a blank canvas.

#### Selenium traps

- **The implicit wait dominates a run.** `setTimeouts({ implicit: 30000 })` makes
  every `findElements` that returns nothing cost 30 seconds. Existence checks go
  through `countElements`; keep new waits off `findElements`.
- **`sendKeys` appends to what the app already put in a field.** `UrlChooser`
  is uncontrolled, so a URL typed into a field add-track already filled
  concatenates onto it and 404s. `clearInput` first, or stop typing what the
  app now fills. An input the app swaps as soon as the text classifies can
  unmount mid-word (`AddGenomePane` cutting `.fa.gz` to `.fa`).
