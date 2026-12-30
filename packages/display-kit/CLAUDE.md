# @jbrowse/display-kit

Composition and fetch rules a display must not break:
`agent-docs/reference/DISPLAY_PIPELINE.md` ("What not to do").

- **Put a test needing a real linear genome view in
  `plugins/linear-genome-view/src/displayKitTests/`** — this package sits below
  that plugin.
- **A test wanting a fetch drives the installed autorun and waits for its RPC**
  (`LDDisplay/testEnv.ts`'s `awaitFetch`); a single-shot fetch entry beside it
  drifts from the installed gates. Gate behaviour is
  `installGlobalFetchAutorun.test.ts`'s.
- A super-captured view is called bare, so it reaches no siblings off `this`;
  put the overridable view in its own later `.views()` block.
- A `reload()` that neither bumps `reloadCounter` nor chains to `superReload()`
  turns the retry check off silently, and `awaitingPrerequisite` must be
  narrower than the gate it explains.
- The contract checks read everything `untracked`: they run inside the fetch
  autorun, so a tracked read is one more thing that re-fires the fetch.
- `visibleBlocks` is a fresh array every frame, so an observer reading it
  re-renders per frame. Publish the number off the host, clamped so it repeats
  (`contentRightEdgePx`).
- **A hit test's index needs an observer.** A pointer handler runs untracked, so
  MobX discards the computed and rebuilds it per mouse move. Hold it in an
  `autorunOnReadyView` named `*HitIndexes`, with real types on a structural
  `self`, and only if its inputs exclude per-frame geometry and it evaluates
  before data lands.
- `growTargetHeight` may not read `height`, which grow mode computes from it.
  Read `fitTargetHeight`.
- **A load `awaitingDependentData` names reads `dataSettled`, never
  `svgReady`**, which waits on that load: MobX answers the cycle with a throw
  from every reader of either getter, and only in the state the load is due.
- **`dataSuperseded` covers what `fetchInputs` cannot state**, and reaches
  `dataCurrent` but never the fetch gate: a fetch input written from the data it
  fetched (GWAS's `indexSnp`; gate it on the write), a dependent fetch of the
  display's own (multi-way lanes; a failed lane still clears it), and a live
  window ahead of a throttled input (`perBaseBinBp`). Compare values; restating
  the zoom tier latches true and every export waits out its backstop.
- Fetch through `fetchEachRegion`, `fetchAllRegions` or `fetchRegionsBatched`,
  which own `ctx.isStale()`. Mark a region with `ctx.commitRegion` where its
  payload is stored; loaded with nothing in it, it freezes until a reload.
- **State that outlives a data commit (a click, a pin) holds a key and
  re-resolves it**, never an index into the committed arrays: a click opens the
  drawer, which resizes the view and refetches. The key is a feature id only
  while the session lives. A saved one is what the record states
  (`SyntenyRecordKey`), since adapters build ids from row numbers and file
  offsets that move when the file is rewritten.
- Filter block lists through `onTrackAssembly` at each fetch and cover check. A
  view can show genomes the track lacks, and one alone reads the wrong file.
