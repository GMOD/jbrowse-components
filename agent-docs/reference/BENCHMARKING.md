---
name: benchmarking
description: How do I measure performance honestly here — the bench shape and trap catalogue, the jb2bench corpus, and the tables the public optimizations page copies? Read before optimizing or quoting a speedup.
kind: operations
---

# Benchmarking, and the traps that fake it

A bad harness does not produce noise, it produces a confident wrong answer: a
clean ratio with a tidy standard deviation. Each trap below got as far as being
believed in this repo.

## The shape of a bench you can believe

- **Interleave the arms, round-robin, in one process.** Machine drift otherwise
  lands on whichever arm ran second.
- **Report the MIN across rounds.** Interference only slows things down. Absolute
  times drift between runs; the within-run ratio does not.
- **Run a control**: a third arm that is the same code as the baseline, extracted
  or declared twice. **A control far from 1.00 means the row measured nothing.**
- **Check identity before believing timing.** Compare every field both sides emit
  and fail unless the caller passes `--allow-diff`.

## The trap catalogue

### JIT and shape

- **One shared driver across arms.** A shared function calling both
  implementations goes polymorphic and every arm pays. Write one longhand driver
  per arm.
- **Arm declared in the bench vs imported from a module** compile differently
  enough to move a ratio by roughly 10%. When the candidate is imported production
  code, import the baseline and control too, as
  `packages/render-core/benches/twoLiteralBpMapper.ts` does. Arms sharing a
  library call site hide a 1.05-1.20x win as parity.
- **Looping several DATASETS through the same arm function objects.** Fixture A
  contaminates B and every later fixture; swap the order and the loser swaps.
  Pre-warming and more rounds do not fix it. **One process per fixture** does: give
  the bench an `--only=<fixture>` flag, as
  `plugins/alignments/benches/readBaseCounts.bench.ts` does.

### Measuring the wrong thing

- **Setup inside the timed region.** Hoist anything the real caller does once per
  region.
- **Too few rounds against a warming cache.** Over HTTP take six: a min over the
  unplateaued series read the inflate pool as a 0.74x slowdown, six rounds 1.46x.
- **A window LARGE enough that the arms' own garbage decides.** The control drifts
  well off 1.00 and more rounds do not help. Cut the fixture down.
- **A degenerate microbench.** Pure-allocation microbenches overstate by multiples.
  Use them to find a mechanism, never to size one.
- **A baseline silently doing less work.** The identity check exists for this.
- **A fixture that cannot produce the event under test.** The synthetic MAF in
  `mafOverlays.bench.ts` put a reference gap every 29 columns, so the overlay
  emitted zero markers while the walk was timed, and identity passed because zero
  equals zero. **Print the count of whatever the code under test emits on every
  row**, and treat zero as a broken fixture.

### Tools that cannot see what you are asking

- **A jest probe is not a timing harness for typed-array code.** Jest inflates
  typed-array element access and global-builtin calls by one to two orders of
  magnitude, non-uniformly, and changes the profile ranking. Node and Chrome agree
  within about 30%, so `esbuild --bundle` the module and run it under `node`, or
  under Chrome via the puppeteer in `packages/browser-test-utils/` (Chrome clamps
  `performance.now()` to ~0.1ms).
- **Plain `node <file>.ts` strips types and transforms nothing**, so a
  parameter property (`constructor(private readonly x: T)`), an enum or a
  namespace in ANY module a bench imports throws
  `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`, while typecheck, `build:esm` and jest
  pass the file. In a module a bench can reach, declare the field and assign it
  in the constructor body.

- **`Runtime.getHeapUsage`, what `memstress.ts` reports as its floor, does not
  count external ArrayBuffers**, where the range cache's bytes live: it
  reported 7.3 MB for a worker holding 214.7 MB. Only a heap snapshot sees that
  layer; stream it rather than `JSON.parse` it, since a 300 MB heap serializes
  past V8's maximum string length. `memstress` also runs on volvox, a few MB
  end to end, too small to show a cache.

## Measuring on a contended box

Other agents run `tsc` concurrently, so load average often sits far above core
count. That invents or erases results: a sequential before/after reported a babel
change as a 2.2x win that an interleaved A/B put at zero.

- Check `uptime` before believing anything, and again after.
- `website/scripts/ab-compare.ts` interleaves two prebuilt `build/` trees. For a
  source A/B, `git worktree add --detach <dir> <sha>` and install it to run jest
  in both trees ([WORKTREES.md](WORKTREES.md) §"A fresh worktree").

## The jb2bench_link memory corpus

The memory probes in `products/jbrowse-web/browser-tests/` (`rangecache-probe.ts`,
`rangecache-budget.ts`, `memsticky.ts`) read `test_data/jb2bench_link/mem_config.json`.
That directory is gitignored: hundreds of MB of BAM, generated rather than
downloaded. Hard-link (a symlink 404s under `serve-handler`) from a
[jb2bench](https://github.com/cmdcolin/jb2bench) data directory:

```
mkdir -p test_data/jb2bench_link && cd test_data/jb2bench_link
for f in hg19mod.fa hg19mod.fa.fai 1000x.shortread.bam 1000x.shortread.bam.bai \
         1000x.longread.bam 1000x.longread.bam.bai; do ln ../../../jb2bench/data/$f .; done
```

Then write a `mem_config.json` beside them with an `hg19mod` assembly
(`IndexedFastaAdapter` over that fa/fai, one contig, `chr22_mask`, 250001 bp)
and an `AlignmentsTrack` per BAM whose `BamAdapter` carries
`"fetchSizeLimit": 20000000`, so a 12 kb window of 1000x coverage loads. Build
`products/jbrowse-web` first; the probes serve `build/`. A cache-budget run
uses `LocalFile` with `cacheIdleTimeoutMs: 0`, so the idle sweep cannot pass for
the budget, and measures working sets with the budget off, or `totalSize`
reports what survived eviction rather than what the query needed.

## Whole-app benchmarks against released JBrowse

[jb2bench](https://github.com/cmdcolin/jb2bench), a sibling checkout, compares the
whole application against released versions of itself; its corpus cannot live in
this repo or CI. `website/scripts/import-jb2bench.ts` reads that checkout's result
JSON and writes `agent-docs/measurements/<id>.json`, and the committed record is
what CI gates. Refresh with `make interaction` in jb2bench, then
`pnpm import-jb2bench`.

`zoom-in-refetch` is the time a loading indicator was shown:

<!-- BEGIN GENERATED MEASUREMENT zoom-in-refetch -->

_Generated by `pnpm autogen` — edit the source, not this block._

| case            | current | release-4.3.0 | longest redraw frame |
| --------------- | ------: | ------------: | -------------------: |
| 20x-shortread   |     0ms |        1059ms |                 17ms |
| 200x-shortread  |     0ms |        1085ms |                 17ms |
| 1000x-shortread |     0ms |        1717ms |                 17ms |
| 20x-longread    |     0ms |        1178ms |                 17ms |
| 200x-longread   |     0ms |        2984ms |                 17ms |
| 1000x-longread  |     0ms |       15321ms |                 50ms |


<!-- END GENERATED MEASUREMENT zoom-in-refetch -->

Zoom in is the one gesture where the architecture skips work entirely, so
quoting this as the general speedup overstates it.

## The track selector's cost is per-row rendering

Mounting a track selector row costs about 1.4 ms.

<!-- BEGIN GENERATED MEASUREMENT track-selector-row-cost -->

_Generated by `pnpm autogen` — edit the source, not this block._

| n=1000 tracks               | before, round 1 | before, round 2 | after, round 1 | after, round 2 |
| --------------------------- | --------------: | --------------: | -------------: | -------------: |
| mount, min of 9             |          1656ms |          1631ms |         1460ms |         1401ms |
| toggle re-render, min of 18 |          80.6ms |          73.6ms |         63.3ms |         66.1ms |
| DOM nodes                   |          21,506 |               — |         20,505 |              — |


<!-- END GENERATED MEASUREMENT track-selector-row-cost -->

Measured null, so don't retry without new evidence:

- **Caching the unfiltered hierarchy and pruning it per keystroke**, and
  **preserving track-node identity** so memoized `TreeItem`s bail out: the
  `buildRows` walk dominates, and reconciling ~1000 elements costs about what
  re-rendering them does.
- **Resolving each track's name/description/categories once**: reading a slot off
  an un-hydrated frozen `jbrowse.tracks` entry is nearly a property access.
- **Debouncing `filterText`**. The `startTransition` that once wrapped the model
  update deferred nothing, since a MobX write re-renders urgently, and is gone.

## Interaction: count the components that re-render

Interaction is main-thread-JS bound (React re-render plus MUI/Emotion styling),
not GPU- or MobX-bound. `products/jbrowse-web/src/tests/renderCensus.ts` counts
renders without a browser.

- **Key a list by position where the gesture changes every key.**
  `website/scripts/measure-zoom-churn.ts` reproduces the table (one 5x zoom)
  against a rebuilt `products/jbrowse-web/build`. A zoom does not change a feature's id, so
  `FloatingLabelsLayer` keeps identity keys.

<!-- BEGIN GENERATED MEASUREMENT scalebar-zoom-churn -->

_Generated by `pnpm autogen` — edit the source, not this block._

| during a 5× zoom                     | identity keys | positional keys |
| ------------------------------------ | ------------: | --------------: |
| structural (mount/unmount), scalebar |           535 |         **248** |
| attribute patches, scalebar          |           323 |             499 |
| total mutations                      |         1,523 |           1,369 |


<!-- END GENERATED MEASUREMENT scalebar-zoom-churn -->

- **A computed that rebuilds an equal array re-renders every observer.** Return
  one shared frozen array, clamp inside the computed
  (`contentRightEdgePx`), and split a computed by the clock each half answers to
  (`junctionSections` and the per-frame `projectJunctionArcs`). The coarse blocks
  advance about every 500 ms of a gesture:

<!-- BEGIN GENERATED MEASUREMENT junctions-frame-split -->

_Generated by `pnpm autogen` — edit the source, not this block._

| region copies | junction entries merged | merge + project (was) | project only (is) | control | of the frame the merge was |
| ------------: | ----------------------: | --------------------: | ----------------: | ------: | -------------------------: |
|             1 |                     651 |               0.516ms |           0.271ms | 0.530ms |                    **47%** |
|             3 |                   1,953 |               0.838ms |           0.236ms | 0.861ms |                    **72%** |


<!-- END GENERATED MEASUREMENT junctions-frame-split -->

- **A per-frame map goes in a CSS variable, not a prop.** The multi-way track
  lays its stack out at a stamped zoom and draws a gesture through a per-lane
  scale and shift, re-laying out past 1.25x; its gene labels read that map
  through their lane row's CSS variables, so a zoom frame renders no label.
  Median zoom-frame main-thread script, production build: 8.5 to 2.7 ms over 15
  Arabidopsis pangene lanes, 17 to 4.1 ms over 26, 15 to 3.3 ms over nine hg38
  liftOver lanes. Pans did not move.
- **A CSS variable every label reads restyles every label.** Labels sit by
  percent in a row that sits by percent in one container whose width is the
  zoom, not in a `calc()` of `--view-scale` each. Style plus layout per zoom
  frame over 276 labels (26 pangene lanes): 3.4 to 1.3 ms and 4.6 to 1.6 ms. In
  a bare Chrome page of the same CSS, 10 to 0.6 ms at 600 labels and 35 to 2.6
  ms at 2,000; the variable on the container with a `calc()` per row only
  reached 2.1 ms at 600.
- **A fetch that asks one genome against every other joins only its region's
  rows.** A cached whole-table join per ordered column pair made the 26 grouped
  lane fetches of the pangene stack build 650 joins of 32,636 rows and hold the
  one RPC worker for 45 s after the lanes drew; `MCScanBlocksAdapter` joins the
  region's rows per fetch, with the same features. In jest, first pass 14.5 s to
  65 ms, a repeat 43 to 12 ms, a whole chromosome 1.47 to 1.42 s. In the app
  (production build) the stack loads in 3.8 s in Chrome, from 65 s, and 3.5 s in
  Firefox Nightly, from over 76 s.

## The inflate pool

`sharedBgzfWorkerPool()`. A pan rarely waits on the inflate, since pans within
600 ms coalesce: 1.00-1.10x<!--m:bgzf-pool-bam.speedup.range--> on BAM.

<!-- BEGIN GENERATED MEASUREMENT bgzf-pool-bam -->

_Generated by `pnpm autogen` — edit the source, not this block._

| track            | in process | pooled | paired speedup |
| ---------------- | ---------- | ------ | -------------- |
| 20x short read   | 597ms      | 597ms  | 1.00x          |
| 200x short read  | 558ms      | 594ms  | 1.02x          |
| 1000x short read | 714ms      | 649ms  | 1.10x          |
| 20x long read    | 598ms      | 598ms  | 1.01x          |
| 200x long read   | 580ms      | 561ms  | 1.01x          |
| 1000x long read  | 1277ms     | 1185ms | 1.09x          |


<!-- END GENERATED MEASUREMENT bgzf-pool-bam -->

<!-- BEGIN GENERATED MEASUREMENT bgzf-pool-tabix -->

_Generated by `pnpm autogen` — edit the source, not this block._

| workload      | records | unpooled | pooled | speedup | cached | scan share | inflate speedup |
| ------------- | ------- | -------- | ------ | ------- | ------ | ---------- | --------------- |
| 50kb window   | 2,732   | 498ms    | 246ms  | 2.02x   | 96ms   | 19%        | 2.68x           |
| 100kb window  | 4,878   | 887ms    | 496ms  | 1.79x   | 234ms  | 26%        | 2.49x           |
| 200kb window  | 7,627   | 1351ms   | 697ms  | 1.94x   | 360ms  | 27%        | 2.94x           |
| 400kb window  | 8,503   | 1494ms   | 776ms  | 1.93x   | 400ms  | 27%        | 2.91x           |
| 12 x 20kb pan | 7,627   | 1465ms   | 944ms  | 1.55x   | 452ms  | 31%        | 2.06x           |


<!-- END GENERATED MEASUREMENT bgzf-pool-tabix -->

- The line scan is 19-31%<!--m:bgzf-pool-tabix.scanShare.range--> of a cold
  multi-sample VCF query and the pool reaches the rest at
  2.06-2.94x<!--m:bgzf-pool-tabix.inflateSpeedup.range-->, so the scan is the
  ceiling. Measured over 213 MB of 1000 Genomes `chr1`.
- **Node cannot measure it**: without a global `Worker` the pool is `undefined`
  and every read inflates in process, as in Safari before 16.4. Volvox never
  engages it either, since no chunk reaches `POOL_MIN_DECOMPRESSED_BYTES`. To see
  it engage, count `blob:` worker targets on a bgzip-backed track.

## Multi-sample VCF

<!-- BEGIN GENERATED MEASUREMENT genotype-codes-speedup -->

_Generated by `pnpm autogen` — edit the source, not this block._

| corpus                                                          |   speedup |
| --------------------------------------------------------------- | --------: |
| 1000G phase 3 (2504 samples)                                    | **1.87x** |
| 1000G high-coverage (3202 samples, `GT:AB:AD:DP:GQ:PGT:PID:PL`) | **2.47x** |


<!-- END GENERATED MEASUREMENT genotype-codes-speedup -->

`packGenotypeKey` measured 1.02x alone, masked by the name lookup beside it, and
1.15x once that went. `feature.get('samples')` parses every FORMAT field of every
sample to reach one:

<!-- BEGIN GENERATED MEASUREMENT format-fields-vs-samples -->

_Generated by `pnpm autogen` — edit the source, not this block._

| callset                  | `samples` time | `samples` peak | `processFormatFields` time | `processFormatFields` peak |
| ------------------------ | -------------- | -------------- | -------------------------- | -------------------------- |
| 100 samples, 2k variants | 343ms          | 239 MB         | 33ms                       | 4 MB                       |
| 500 samples, 2k variants | 1686ms         | 1.17 GB        | 113ms                      | 4 MB                       |


<!-- END GENERATED MEASUREMENT format-fields-vs-samples -->

## MAF worker

- Transposing the column walk to one sequential scan per row measures
  0.92x-1.06x over blocks 120 to 32,000 columns wide. Reading the arena as
  `Uint32` measures 4.5x only by testing `folded >= 0x40`, which reclassifies `.`
  and `*`; the output-identical walk is 0.51x. A hoisted `uniformRows` scan is
  1.13-1.24x across eight shapes.
- The zero-byte test `(v - 0x01010101) & ~v & 0x80808080` lies per lane beside a
  zero lane. Use `~(((v & 0x7f7f7f7f) + 0x7f7f7f7f) | v | 0x7f7f7f7f)`.
- Columnar wire took one region's `postMessage` from 3.3 s to 0.03 ms. Byte-scan
  parsing is no win over the string `split` chain.
- A 470-row 40 kb window splits and parses in about 140 ms and recurs on every
  pan out of the buffer; the answer is the `summaryAdapter` tier. Clipping blocks
  to the visible region was declined: it pays only after the download and split,
  and makes loaded data zoom-dependent. Holding back small mismatches was too,
  since it trades fidelity for speed.
