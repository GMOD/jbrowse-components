---
name: figure-capture
description: Why does a committed web or desktop figure disagree with what you meant, and how do you regenerate one? Covers misplaced callouts, readiness races, blank captures, software-rasterized renders, and the selenium harness for the packaged Electron app.
audience: internal
kind: operations
---

# Capturing a figure

**A figure that looks wrong is a harness bug until the render is ruled out.** The
web harness is `website/scripts/generate-screenshots.ts`; the desktop figures
come from a separate selenium harness over the packaged Electron app ("Desktop
figures").

## Where a callout lands

Never hand-measure a callout position: every annotation `anchor`s, and a click
anchors too (`AnnotationAnchor` in
`products/jbrowse-capture/src/annotationOverlay.ts`). Prefer `trackId`+`loc`,
then `graphNode`, `selector`, `text`.

Each of these produces a plausible figure rather than an error:

- **A label that points at something is one annotation**: `leader: true` on a
  `text` annotation, since a separate arrow can only guess the pill's width.
- **A caption parked in a corner or margin points at nothing**; anchoring
  relocates it. Anchor a caption and its tail both or neither.
- **A callout or click on a feature, record or row names it**
  (`{ trackId, feature }`, `{ trackId, row }`, `{ chord: '<label>' }`) rather
  than a `fracY`, which lands on another row once a band is added above it. A
  chord's feature id is parse order and drifts; its label does not.
- Prefer a session `highlights` entry to a callout: its `label` lands in every
  linked view and travels with the figure's live link.
- Put a click that changes state in the session spec, since the figure's recipe
  command clicks nothing; `clicksOpen` / `clicksChange` name the exceptions.
- **A spec track's `filter` replaces the config's whole list** (`plot.test.ts`,
  "a plot's filter list is written whole"), so a spec adding one jexl rule to a
  `geneLike` track draws everything the config filtered out. Write the config's
  entries too (`['geneLike', "jexl:…"]`, as `website/scripts/specs/ui.ts`
  does); nothing compares a spec's filter with its track's.
- **A spec anchor that lands on the wrong thing: sweep the coordinate before
  tuning it**, on `website/scripts/probe-app-settled.ts`'s scaffold, dumping
  `[role="menuitem"]` per step. If no value works the hit test is wrong, not the
  anchor; read `display.contextMenuHit`.

### Steps that report success and act on nothing

- **A `type` step aimed at a MUI Autocomplete by its label text types nowhere**
  and the run reports ✓ over an empty field: the text lookup takes the smallest
  element carrying the text, which takes no focus. Give the input a testid
  through `slotProps.htmlInput` and type by selector (`group-by-attribute` in
  `videos/ui.ts`); `press Escape` folds the suggestion list without closing a
  dialog.
- **A `hover: { text }` on a canvas feature captures a blank canvas** the same
  way; anchor it with `track` + `locus`.
- **A triple-click does not replace a controlled MUI `TextField`'s value** in
  puppeteer: the re-render drops the selection and the next key inserts
  mid-string. Click, press End, then Backspace per character.

## Sizing, readiness and staleness

- Size a figure from the run's `CONTENT CLIPPED BELOW THE FOLD` /
  `blank below the last content` report, not off the PNG. Neither sees a display
  overflowing its own fixed height; `heightMode: 'grow'` exposes a pileup's.
- A spec timing out at readiness is slow or broken: raise `readyTimeout` or fix
  the display, never add a sleep. `DISPLAYS NOT PAINTED AT CAPTURE` names a
  frame that may be blank.
- `--cover` proves every type still paints, never that a figure is current.
  After rebuilding hosted data, `python3 website/scripts/report-stale-figures.py`
  lists the figures shot before a file they draw changed.
- **A renamed UI string leaves stale figures no grep finds**: a figure shows a
  menu row because its capture left the menu open. Template-match a crop of the
  old label against the corpus (every figure is shot at `DEVICE_SCALE_FACTOR`
  against one stylesheet; score near 97% of the template's pixels, since
  sub-pixel glyph placement moves a few), and sabotage the scanner before
  believing a zero. For tours, grep `website/static/media/**/*.vtt`.
- **Regenerating that figure needs `--filter`**: an unfiltered sweep's 0.5% diff
  gate is wider than one word in a 3000 px figure. A `mode: 'compose'` figure
  recomposes from its parts, so filter on the parts.

### Reading a reshoot

- **Review the PNG the run wrote**, not `website/static/img/` in the primary,
  which holds the last published copy, and write or check a caption only
  against a figure whose Read showed the image, not "[media removed]". Fetch
  the figure it replaced from the store by its `figures.lock` hash
  ([HOSTING.md](HOSTING.md) §"Figure and media stores", which also says why a
  shared primary takes a plain `pull`) and read the two side by side.
- **A run's `updated` list and `figures.ts status` "modified" are not "stale"**:
  the first is relative to that run's disk, and `--filter` implies `--force`, so
  every matched PNG is rewritten. Copy the published set aside after `figures
  pull`, shoot, and `compare -metric AE -fuzz 5% old new diff.png` per file. Read
  `diff.png` for any nonzero count: antialiasing is specks along existing edges,
  a real change is a cluster, and a new line of label text is only a few
  thousand pixels. Publish only what moved, `push --exact --filter`.
- **A whole view captured as its title bar over white**, with the model loaded
  and no page error, is usually a flaky capture. Retake once and record
  `page.on('console')` as well as `pageerror`; only a blank that repeats with
  an error is a bug.
- **To prove a setting paints nothing**, capture one spec with and without it
  against one build and compare `sha256sum`s. Put each arm in its own session or
  trackId, since a display config slot lives on the shared track config.
- **Judge a reshoot against a baseline shoot, not the published copy**, which
  mixes every commit and hosted-data change since its last publish: shoot the
  same names from a worktree at the pre-change sha. A multi-region pileup's row
  order can differ between two shoots of one build, so shoot the baseline twice
  before blaming a row shuffle; a graph pane differing between shoots minutes
  apart usually means the hosted plugin's `latest/` moved.
- **A hosted-UCSC-hub spec needing hg38 sequence stalls** on hgdownload's
  hg38.2bit; put it on a demo config whose sequence jbrowse.org serves
  (demos/cancer_sv's assembly block).

### Verifying

`node website/scripts/generate-screenshots.ts --check --filter <spec> --exact
--localport <free port>` renders twice and touches no committed file. Always
pass `--localport`: another run holding the default port shows up as a blank
page and a ready-gate timeout long before `EADDRINUSE`. A clean run does **not**
prove the callout is in the picture, since an anchor that resolves off-frame is
silent.

- **Before a bulk publish, grep `agent-docs/handoffs/` for each figure name**
  and drop any another session declined; a diff gate says a figure changed, not
  that it is right. When main moved a figure after your base, main's line wins
  in the `figures.lock` merge.
- **A figure red at its ready gate missed every reshoot and fixture bump
  meanwhile.** After repairing one, check what landed while it was red (a
  renumbering data move, commits saying "every X reshot").

## An empty capture is the generator's readiness race

**Gate on a data-derived DOM signal.** The color legend exists only once data has
been binned: set `readySelector: '[data-testid="floating-legend"]'`. It uses
puppeteer `waitForSelector({visible:true})`, so `displayPainted('<name>-display')`
fails it: GPU displays paint into a `position:absolute` canvas, so the
DisplayChrome element has height 0. Pick a drawn element.

## A lost WebGL context commits a blank canvas, and the run says nothing

- **A run that logs a context loss is not a run whose figures you may commit.**
  Grep the log for `context LOST` before `figures:push` and re-shoot the specs it
  names ([GPU_PORTABILITY.md](GPU_PORTABILITY.md) §"The WebGL2 context budget").
- **Concurrency is the lever.** A sweep runs several browsers at once
  (`--concurrency`), each with its own contexts, so a figure stacking GPU
  displays loses them under a sweep and keeps them alone. Run such a spec on its
  own.

## Slow figures are SwiftShader, not the app

To regenerate a slow figure use `--headed` (or `xvfb-run`) before raising
timeouts; capture geometry is unaffected. Switching the default would rewrite
every PNG once. A spec dying on data volume says something about SwiftShader,
not the product, and stays out of captions.

## A build older than the checkout draws the old app

The generator diffs `build/`'s source snapshot against the checkout, rebuilds a
stale local build and reports what it cannot rebuild. What it does not catch:

- **An app behind `--port`** that serves no stamped build is `NO BUILD
  PROVENANCE` and captured anyway unless `--strict-build`.
- **A `website/scripts/probe-*.ts` or ad-hoc puppeteer script checks no build
  staleness.** It draws whatever its URL serves, and a changed default renders a
  plausible old picture with no error. If a sweep ran stale anyway, `node
  website/scripts/figures.ts pull --force` in your worktree restores the corpus
  from `figures.lock` ([HOSTING.md](HOSTING.md) §"Figure and media stores" for a
  shared primary).
- **Graph figures render the hosted plugin, not the checkout.** They load
  `jbrowse.org/plugins/jbrowse-plugin-graphgenomeviewer/latest/`, and `pnpm
  check-live-configs` refuses any other URL; a release reaches `latest/` only
  through the store step, so check the hosted `latest/package.json` before
  calling a fix unreleased. A store step that moves the graph plugin stales every
  graph figure at once with nothing reporting it: sweep the figures whose session
  holds `GraphGenomeView` (`liveLinks.generated.ts`) intersected with
  `figures.lock`.

## Desktop figures

`products/jbrowse-desktop/test/screenshots.ts` drives the packaged Electron app
over selenium and writes `website/static/img/desktop-*.png`
(`pnpm screenshots:headless --only desktop-blat,desktop-ispcr`;
`pnpm screenshots:build` packages first).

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

- **`desktop-cli-config.png`** runs the real `@jbrowse/cli` (build it first) and
  opens that `config.json`. **It launches through a wrapper script**
  (`createDriver({ launchFile })`), because chromedriver re-emits every
  `chromeOptions.args` entry as a `--` switch. **Build a fresh config every run**:
  Desktop rewrites the opened file as its session file.
- **`waitForAppReady`** (`test/harness.ts`) reads the web generator's signals
  (`products/jbrowse-capture/src/waits.ts`). **They must stay clear for a settle
  window, not read clear once**: a display's fetch autorun is debounced, so right
  after a navigation every signal reads ready and the capture gets a blank canvas.

### Selenium traps

- **The implicit wait dominates a run.** `setTimeouts({ implicit: 30000 })` makes
  every `findElements` that returns nothing cost 30 seconds. Existence checks go
  through `countElements`; keep new waits off `findElements`.
- **Send a plain `.fa` only with its `.fai`.** Alone it becomes `FastaAdapter`,
  which indexes through the `indexFasta` IPC handler, and that step hangs
  silently often enough to fail a run.
- **`sendKeys` appends to what the app already put in a field.** `UrlChooser`
  is uncontrolled, so a URL typed into a field add-track already filled
  concatenates onto it and 404s. `clearInput` first, or stop typing what the
  app now fills. An input the app swaps as soon as the text classifies can
  unmount mid-word (`AddGenomePane` cutting `.fa.gz` to `.fa`).
- A track that cannot load says so in the view and nowhere else;
  `assertNoErrorBanners` (`test/harness.ts`) is the backstop, and a doubled URL
  in a 404 is the tell.
