---
name: test-infrastructure
description: Browser and unit tests and WebGPU CI, which suites `pnpm test-related` misses, running jest by hand, and the jsdom, MST and fixture shapes that pass while testing nothing. Read when running or writing tests.
audience: internal
kind: operations
---

# Test Infrastructure

Browser tests (Puppeteer) are in `products/jbrowse-web/browser-tests/`, whose
README covers running, goldens and adding a suite. Unit tests (Jest) sit beside
their source as `*.test.ts`.

## Browser tests

**Look at `__snapshots__/<backend>/<name>.diff.png` before believing a golden's
diff percentage and before running `-u`.** Goldens never run in CI and carry
drift from unrelated commits, so a percentage alone attributes nothing; check
whether your change can reach those pixels. The directory is untracked: git
holds `browser-tests/snapshots.lock`, and the bytes live in the `jb2-snapshots/`
store. Read [CROSS_BACKEND_GATE.md](CROSS_BACKEND_GATE.md) before widening the
blocking cross-backend gate.

### WebGPU

- **A webgpu run is the Firefox run, so some tests fail in it that have nothing
  to do with rendering**: SVG Export (the download behavior only CDP sets),
  FetchCancellation (`page.createCDPSession()` is Chrome-only) and
  TransferListDiagnostics (reads Chrome's `DataCloneError` wording). Read the
  names before chasing any. None are goldens, so `--update-snapshots` leaves
  them alone.
- **WebGPU is verifiable here**: `runner.ts --backend=webgpu` runs on Firefox
  Nightly. `--backend=all --gate-only` is the cheapest GPU oracle, and a webgpu
  snapshot failure is usually a stale golden.
- **The webgpu window has to stay in the foreground.** A backgrounded headed
  Firefox throttles rAF, and `page.waitForFunction` polls on rAF by default, so
  the wait burns its whole timeout on a test that is not broken. Pass `polling:
  'mutation'`. Wall-clock numbers from a backgrounded run are untrustworthy.

### A fractional dpr needs Chrome's real device scale

**Puppeteer's `deviceScaleFactor` emulation misrenders a fractional dpr.** It
lays the page out on whole CSS px and scales the result. At dpr 1.5 a canvas on
an odd CSS px lands half a device px off, so its cells blur and the overlays
over it smear: SVG lines across three device rows, HTML boxes as one full row
and a half.

- **Element screenshots smear too.** Puppeteer rounds the clip to whole CSS
  px, and Firefox re-renders it a fraction of a device px off. Cut the
  element's device px from a viewport screenshot (`probe-variant-device-grid.ts`'s
  `cropToElement`).
- **`chromeAtDpr`** (`@jbrowse/browser-test-utils`) gives the launch args and
  viewport for a real scale. `probe-overlay-device-origin.ts --emulate-dpr` is
  the control that reproduces the smear.
- **`@jbrowse/capture`'s `dpr` is still emulated**, so a figure takes an
  integer dpr; emulation at dpr 2 draws crisp too.

## Unit tests

**A jbrowse-web suite that boots no app goes in
`products/jbrowse-web/src/schemaTests`**, which runs in the default project;
one that creates a session or a view stays in `src/tests`, which runs in CI
only. `schemaTests/PlotExamples.test.ts` requires a top-level display
key to be one kind (slot, object, list) and one `plot` flag on every display
declaring it, so match the kind (`git grep -n "^\s*<key>: "` over the schemas)
before naming or reshaping one, and run it on the first reshaping commit.

**A `*.ci.test.*` suite is remote-only too**: one that needs a tool a dev box may
lack (`rScriptRun.ci.test.ts`, which its own `R export` workflow runs), or the
exhaustive tier of something a fast suite already samples. `npx jest <path>`
still runs one, as does `pnpm test-related --with-remote`.

### What `pnpm test-related` misses

It selects a suite when a file the suite loaded or read through `fs` on its last
run changed, or a directory it listed gained or lost a file
(`scripts/test-related.ts`). It cannot see:

- **A file a suite reads in a subprocess.**
- **A suite with no recorded run**, for which the static import graph stands in:
  that finds no suite that scans the repo through `fs`.
- **A mark rule, color object or preset before `pnpm autogen` copies it** into
  the CLI's `markRules/`: the CLI suites read the copies. Run
  `products/jbrowse-cli/src/commands/validate` by name after autogen;
  `markDisplays.test.ts` there wants a case reaching every rule.
- **An SVG export path**: jbrowse-web's export snapshots are a remote project,
  so grep `products/jbrowse-web/src/tests/__snapshots__/` for the markup you
  changed.

### Running jest by hand

- **From the repo root only.** From a package directory jest misses the root
  `babel.config.cjs`, so an ordinary `foo()!.bar` fails to parse and reads as a
  defect in the file.
- **A variadic flag eats the paths after it.** `--reporters`,
  `--selectProjects` and `--ignoreProjects` written space-separated take every
  later positional as a value: the run dies naming a path, or runs the whole
  project, and with `-u` rewrites its snapshots. Use the `=` form or put the
  paths first. "Ran all test suites in N projects" is the tell. A `schemaTests`
  suite needs no project flag.

- **A microtask-only loop hangs jest past its own `testTimeout`**, whose timer
  never gets a turn: a MobX reaction that renavigates the view, or a mocked
  `ReadableStream` whose `pull` enqueues synchronously. Give a mocked `pull` a
  macrotask (`await new Promise(r => setImmediate(r))`).

### A display harness is `createDisplayTestEnvironment`

One builder in `@jbrowse/display-test-utils`; a plugin's `testEnv.ts` names its
track type, display type and the two factories. **Don't hand-roll one, and don't
mute `console.error` in one**: it is the channel every display-contract check
reports on.

- **`displayConfig`** carries display config **slots**. The builder writes them
  into the track config's own `displays` entry and references it by id, because
  a slot name on a display's *session* snapshot is dropped silently
  (ARCHITECTURE.md, "where a display's state lives"). `displaySnapshot` on
  `createDisplay` is the MST-property half: a slot name there is discarded, so
  a test expecting the slot unset passes with nothing exercised. Change a slot
  after creation with `setConf`.
- **A test states its world as data**: `createLoadedDisplay({ config,
  regions, view })` in a kit-based plugin's `testEnv.ts`,
  `createTestAlignmentsDisplay` in alignments. `config` is the display config
  as config.json writes it, each region carries what its fetch answered under
  the name of what it holds (`groups`, `features`, `sources`, `data`), and
  `view` is `{ bpPerPx, offsetPx }`. A setter call stays only for the action a
  test is about. Read a setter before stating its slot instead: `setHeight`
  clamps and `setHeightMode` resets the scroll, which a config value does not.
  Build parallel arrays from records (`junctionData`), not by hand.
- **Reach a menu row with `findMenuItem` / `clickMenuItem`** from
  `@jbrowse/display-test-utils`, not an inline `'label' in i &&` find:
  `clickMenuItem` throws on a missing row, where `?.onClick?.()` passes the
  next assertion for the wrong reason. Both search submenus too, so when a
  test is about where a row sits, scope it with `menuSubItems` or assert the
  top-level labels.
- **`baseLinearDisplayConfigSchema` is a default export.** A named import hands
  `ConfigurationSchema` an undefined base, so slots read `undefined` (the byte
  gate's budget is `NaN`) and the lost `displayId` identifier surfaces as
  "Failed to resolve reference". When a slot reads wrong, print
  `getSnapshot(display.configuration)` first.
- **A fixed sleep after `createDisplay()` rides the first fetch's late
  settle**, which bumps `fetchGeneration` and reruns the fetch autorun, so the
  assertion passes on that run rather than the one the action provoked, and a
  sabotage of the autorun's own reads stays green. Poll for quiet (no fetch in
  flight and no new RPC across a full debounce window) and set an explicit
  `jest.setTimeout`.

## Wait signals

**Do not** wait on `LoadingOverlay` text: it keeps the literal `"Loading"` in the
DOM at `opacity:0`, so a `textContent` check is always true.

- `data-testid="loading-overlay"` **absent** → data finished **fetching**
  (`waitForLoadingToComplete`). `waitForDataLoaded` waits instead for
  capture's `waitForAppSettled`, and throws when it times out.
- `data-display-drawn="true"` → canvas finished **painting**. Don't hand-write the
  conjunction: `displayPainted(base)` / `displaySettled(base)` from
  `@jbrowse/capture`, `findDisplayPainted` / `findAnyDisplayPainted` in jest, which
  report which half failed ([DISPLAYCHROME.md](DISPLAYCHROME.md)).

## jbrowse-web suites

- **Name the tracks a suite opens** with `volvoxConfigWithTracks(['...'])`
  (`products/jbrowse-web/src/tests/util.tsx`), which stops it paying for the
  rest. Don't trim a suite that reads the track list itself: categories, filter
  text, counts, picking a track by name, asserting what is *not* shown.
- **`fireEvent.click`, not `userEvent.click`**, except at a focus guard
  (`GridBookmarkWidget`'s hotkeys) and MUI Autocomplete.

- **Don't enable jest-image-snapshot's obsolete reporter**
  (`JEST_IMAGE_SNAPSHOT_TRACK_OBSOLETE` with the reporter): it deletes every
  `-snap.png` in a touched directory that the run did not write, filtered runs
  included.

## Does a green suite cover it

- **The only end-to-end jsdom layer is `products/jbrowse-web/src/tests`**,
  which `pnpm test` leaves to CI. Unit suites mock the seam under test, so a
  sabotage can stay green across every core and plugin suite and redden one
  jbrowse-web file. Before calling a mechanism uncovered, grep jbrowse-web tests
  and `browser-tests/` for the call (`await executeX(`), not the import, and run
  that suite with the sabotage.
- **Sabotage the code before trusting a green check.** Checks here have passed
  because the React Compiler stood in for the memo (`NO_RC=1`,
  [TOOLCHAIN.md](TOOLCHAIN.md)), because a census sampled only the quiet page,
  because every copy agreed and all were wrong, because every example passed
  the input that skips the branch, because a sweep modelled the ideal geometry
  and not the vertex expressions, because a parity test sampled where both
  sides agree, and because a filename named a property its tests never touched.
- **`session.getTrackById` resolves from several stores**: the track list,
  `sessionTracks`, each assembly's and temporary assembly's `sequence`, a
  connection's `tracks` and persisted connection-track configs, plus inline
  display configs (ADR-084). An id none of them has resolves to the track
  listing it in `aliases` (`canonicalTrackId`). A change to config reads or
  writes gets a probe writing through each, asserting the read-back and where it
  was saved. A display snapshot without `configuration:
  '<trackId>-<DisplayType>'` gets an inline config, so the probe passes on both
  arms.
- **A hand-built hub fixture holds only the types its author expected.** The
  hosted `https://jbrowse.org/ucsc/hg38/config.json` carries two-assembly
  `SyntenyTrack`s that an embedded LGV registers no type for. A change to how a
  hub config or catalog resolves gets a browser check against the hosted hub
  through the rebuilt bundle, and the fixture gets one entry of an unregistered
  type.
- **A grow-only ratchet stays green after an improvement.** Run the `check-*` or
  `audit-*` script before and after, and lower the baseline; take the number
  from the script, not from a handoff. `audit-config-read-types.ts --write` also
  rewrites `agent-docs/measurements/config-read-*.json`, which docs embed.
- **A converged twin owes a corpus pair.** Two readers of one format, or a site
  moved onto a shared filename predicate, are held together only by
  `adapterCorpus.test.ts` and `fileNameCorpus.test.ts`
  (`products/jbrowse-web/src/schemaTests`), so a convergence or a one-twin fix
  adds its entry there.
- **A mirror test spells the constant it copies.** After unifying one, grep for
  the old literal, and make the survivor importable (`//! export-consts` for a
  shader constant, ADR-051).

## Tests that pass while testing nothing

jsdom and React Testing Library:

- **Zero rects disarm pointer handlers.** jsdom runs no layout, so a handler
  that measures before it arms returns early and every "nothing happened"
  assertion passes. Assert the plain gesture works in the same file first;
  stub rects as `dragIntegration.test.tsx`'s `stubGeometry` does
  (`config/jest/pointerEvents.js` shims `PointerEvent` and capture).
- **`fireEvent.mouseOver` enters every ancestor**, across portals too, where a
  real pointer stops at the lowest common ancestor. Fire the realistic pair,
  `mouseOut` with a `relatedTarget` (`CascadingMenu.test.tsx`, "cancels it on
  the event a pointer crossing portals really sends").
- **The first `rerender()` after `render()` replaces the DOM node**, and a
  plain `useState` can come back at its initial value. Drive the change through
  an observable (`poster.test.tsx`); assert `isConnected` at the moment of use
  plus a call count (`canvasIdentity.test.tsx`), not `not.toBe(before)`.
- **`el.value = 'x'` never reaches `onChange`**: React's value tracker ignores
  it. Call `HTMLInputElement.prototype`'s `value` setter, then dispatch a
  bubbling `input` event.
- **An open MUI popover sets `aria-hidden` on the rest of the dialog**, so
  `getByRole` finds nothing after a `PopoverPicker` swatch pick while `getByText`
  still works.

MST and MobX:

- **A `.create()`d root fires `afterCreate` only**, never `afterAttach`, so a
  session mixin's autoruns are missing in a test that creates the composed
  model as the root. Hang it off a parent model and read it back, as every
  product does.
- **A snapshot key no prop declares vanishes at `create`**, with no warning.
  Declare a prop (`types.frozen<T>()` for opaque data) and test the round-trip;
  `packages/product-core/src/heldNodesSurviveTheSession.test.ts` is the canary.
- **`{ ...mstNode }` keeps props and volatiles, never view getters**, while a
  plain-object fixture's getters do spread. A helper typed over a duck model
  needs one test on a real display (`createDisplay` in
  `model.coupling.test.ts`).
- **`view.setNewView` is a jump**: it settles the coarse blocks on every call,
  so a pan driven by it re-fires anything keyed on `settledDynamicBlocks` each
  frame. Drive pan frames with `view.scrollTo`.
- **MobX swallows a throw inside an `autorun` or `observer` body** and logs it;
  the contract gate fails the test on that line. A test that mocks
  `console.error` leaves the gate, so assert with `onReactionError` there.

Fixtures:

- **A probe over a real hosted BAM** cannot use a `UriLocation` (the jsdom fetch
  is mocked), so download the slice and use `LocalPathLocation`; reads without
  MD tags need `getSubAdapter: async () => ({ dataAdapter: {} })` plus any
  sequence config.

## Troubleshooting

- **A test counting an adapter's reads passes or fails by test order.**
  `dataAdapterCache` keys an adapter by its config and only adds a new
  `sessionId` to the entry, so two tests in a file building one config share an
  instance and whatever the first left in its private caches. Call
  `clearAdapterCache()` first in a test that counts reads or asserts a cold
  cache.
- **A `waitFor` burning its full 30s, blamed on a line that never ran.** In
  `products/jbrowse-web/src/tests`, `view.tracks[0].displays[0]` is **`any`**, so a
  missing getter typechecks and jest prints the *last* error with source. Annotate
  the display with its real model type (`AlignmentGroupBy.test.tsx`).
