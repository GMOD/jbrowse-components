---
title: Optimizations
description:
  Where a track's time goes, the measured optimizations that moved it, what each
  one replaced, and what is still slow
guide_category: Advanced topics
---

For a plugin author with a slow track, and for anyone asking why JBrowse draws
the way it does. A track's time goes to a cold fetch in a worker, a frame on the
main thread, and the code a page loads before either. Speeding up one rarely
helps the other two, so find out first which you are waiting on.

## Three clocks

| clock        | what runs                                                               | what dominates it      | how you know you are on it                                      |
| ------------ | ----------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------- |
| a cold fetch | index read, range requests, decompression, record building, summarizing | decompression          | the RPC workers are busy and the wait tracks the region's bytes |
| a frame      | React re-render, one shader parameter write, one draw call per pass     | main-thread JavaScript | the time scales with CPU throttle and the RPC workers are idle  |
| first paint  | the modules every host evaluates before a plugin can register           | plugin registration    | it is over before any track has been asked for                  |

[](/docs/developer_guides/dataflow) maps the path these run along. What a
session keeps in memory is a separate question, in
[](/docs/developer_guides/memory).

## What a plugin can do

- **In an adapter**, pass `bgzfWorkerPool: sharedBgzfWorkerPool()` (from
  `@jbrowse/core/util/bgzfWorkerPool`) to the `@gmod` reader, so blocks
  [decompress in parallel](#decompression-is-where-a-cold-querys-time-goes).
  Pass on the `signal`, so a pan
  [cancels the read](#cancelling-in-flight-reads).
- **In a worker method**, return typed arrays through `rpcResult`, not objects.
  [The worker boundary](#the-worker-boundary) says why.
- **In a display**, read scroll and zoom in `renderState` only, and never return
  a fresh array from a computed that runs
  [every frame](#a-computed-that-rebuilds-an-array-invalidates-everything-downstream).
- **In your plugin class**, name no React component that is not behind `lazy()`.
  [The load clock](#the-load-clock) has the rule.
- **In your files**, see
  [what the data provider controls](#what-the-data-provider-controls).

## The fetch clock

### Decompression is where a cold query's time goes

BAM, CRAM and every tabix-indexed format are long runs of independently
compressed blocks (BGZF). Decompressing the blocks a query needs is 70-90% of
its time. Building records from them takes a few milliseconds at most. JBrowse
therefore decompresses in WebAssembly, on a pool of four workers:

- [`@gmod/bgzf-filehandle`](https://github.com/GMOD/bgzf-filehandle/blob/main/docs/optimizations.md#the-codec)
  runs libdeflate as wasm, at the speed of native `zlib` and 2.6-3.5x a
  JavaScript inflate.
- `sharedBgzfWorkerPool()` runs blocks in parallel, one pool per RPC worker.

On BAM, a pan through jbrowse-web gains
1.00-1.10x<!--m:bgzf-pool-bam.speedup.range--> from the pool. Most of each row
under 1000x is the 600 ms wait between fetches during a continuous pan, which
decompressing faster does not shorten:

<!-- BEGIN GENERATED MEASUREMENT bgzf-pool-bam -->

| track            | in process | pooled | paired speedup |
| ---------------- | ---------- | ------ | -------------- |
| 20x short read   | 597ms      | 597ms  | 1.00x          |
| 200x short read  | 558ms      | 594ms  | 1.02x          |
| 1000x short read | 714ms      | 649ms  | 1.10x          |
| 20x long read    | 598ms      | 598ms  | 1.01x          |
| 200x long read   | 580ms      | 561ms  | 1.01x          |
| 1000x long read  | 1277ms     | 1185ms | 1.09x          |

<!-- END GENERATED MEASUREMENT bgzf-pool-bam -->

On a multi-sample VCF it gains about 2x (a 213 MB slice of 1000 Genomes `chr1`,
read over HTTP in Chrome):

<!-- BEGIN GENERATED MEASUREMENT bgzf-pool-tabix -->

| workload      | records | unpooled | pooled | speedup | cached | scan share | inflate speedup |
| ------------- | ------- | -------- | ------ | ------- | ------ | ---------- | --------------- |
| 50kb window   | 2,732   | 498ms    | 246ms  | 2.02x   | 96ms   | 19%        | 2.68x           |
| 100kb window  | 4,878   | 887ms    | 496ms  | 1.79x   | 234ms  | 26%        | 2.49x           |
| 200kb window  | 7,627   | 1351ms   | 697ms  | 1.94x   | 360ms  | 27%        | 2.94x           |
| 400kb window  | 8,503   | 1494ms   | 776ms  | 1.93x   | 400ms  | 27%        | 2.91x           |
| 12 x 20kb pan | 7,627   | 1465ms   | 944ms  | 1.55x   | 452ms  | 31%        | 2.06x           |

<!-- END GENERATED MEASUREMENT bgzf-pool-tabix -->

The `cached` column repeats the views with everything already decompressed, so
it shows the other half of the work: scanning each line, which holds a genotype
per sample. That scan is 19-31%<!--m:bgzf-pool-tabix.scanShare.range--> of a
cold query and the pool does not touch it. The pool speeds up the rest by
2.06-2.94x<!--m:bgzf-pool-tabix.inflateSpeedup.range-->.

**The pool can be off with no error.** It needs a worker that can start workers,
which Safari before 16.4 lacks, and otherwise reads inflate in place. To check,
count worker targets with puppeteer while a large bgzipped track loads: four
`blob:` workers means it is on. A BigWig track starts none.

### Byte forecasts and multi-region reads

An index gives the size of a region's data before anything downloads, in tenths
of a millisecond. A display uses that to
[refuse a region that is too large](/docs/developer_guides/data_fetching#byte-estimation-and-regiontoolarge).
An adapter returns it from `getRegionByteSize`, as the BAM adapter does with
[its library's estimate](https://github.com/GMOD/bam-js/blob/main/docs/optimizations.md#forecasting-a-query-costs-no-io).
[`@gmod/bbi`](https://github.com/GMOD/bbi-js/blob/main/docs/optimizations.md#forecasting-a-query-costs-no-data-blocks)
has one for BigWig and BigBed.

A whole-genome overview asks one file for many regions. `BigWigAdapter` hands
the whole set to its library in one call, which merges blocks that sit next to
each other in the file into
[a single read](https://github.com/GMOD/bbi-js/blob/main/docs/optimizations.md#many-regions-in-one-pass).
The regions then all appear at once instead of one by one
([ADR-022](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/architecture-decision-records/adr-022-no-batched-wiggle-rpc.md)
weighs the two).

### Level of detail is a precomputed tier, chosen on the main thread

At whole-genome zoom the per-base detail of an alignment is invisible, but its
CIGAR is most of the bytes. `jbrowse make-pif` therefore writes each alignment
twice in one indexed file, once in full and once with
[a coarse CIGAR](/docs/developer_guides/pif_format#coarse-tier) that keeps the
large indels, and the display asks for the one its zoom needs.

One whole-genome pass over a hosted human/mouse alignment, by the bytes the
server sent:

<!-- BEGIN GENERATED MEASUREMENT pif-tier-wire-bytes -->

| one whole-genome pass, hs1 vs mm39    | bytes over the wire | rows returned | range requests | bytes/row |
| ------------------------------------- | ------------------: | ------------: | -------------: | --------: |
| coarse (CIGAR folded to large indels) |         **3.16 MB** |        75,076 |             24 |        42 |
| fine (per-row CIGAR)                  |            64.33 MB |        75,076 |             25 |       857 |

<!-- END GENERATED MEASUREMENT pif-tier-wire-bytes -->

**The coarse copy makes each alignment smaller. It does not make them fewer.**
It helps most with a few huge alignments, and little with a dense all-vs-all
file of short ones. By alignment length, `coarse/fine bytes` is how much less a
coarse read costs, and the last column is what keeping both copies adds to the
file:

<!-- BEGIN GENERATED MEASUREMENT pif-coarse-tier-bytes -->

| block len | CIGAR bytes/row | coarse/fine bytes | file vs `--no-coarse` |
| --------- | --------------- | ----------------- | --------------------- |
| 1.5 kb    | 12              | **0.89**          | 1.89x                 |
| 10 kb     | 72              | 0.66              | 1.66x                 |
| 50 kb     | 360             | 0.30              | 1.30x                 |
| 200 kb    | 1.4 K           | 0.10              | 1.10x                 |
| 5 Mb      | 36 K            | **0.005**         | 1.00x                 |

<!-- END GENERATED MEASUREMENT pif-coarse-tier-bytes -->

The coarse CIGAR itself costs some bytes over plain boxes, on the same
human/mouse file:

<!-- BEGIN GENERATED MEASUREMENT pif-coarse-fold-bytes -->

| coarse tier of hs1 vs mm39, one perspective |   rows | uncompressed |        gzip | rows with cr | fold share of bytes |
| ------------------------------------------- | -----: | -----------: | ----------: | -----------: | ------------------: |
| split pieces, no CIGAR (before 2026-09-02)  | 75,738 |      7.24 MB |     2.01 MB |            0 |                  0% |
| coarse CIGAR (cr:Z:)                        | 75,076 |      9.79 MB | **3.41 MB** |        5,047 |                 26% |

<!-- END GENERATED MEASUREMENT pif-coarse-fold-bytes -->

For a dense all-vs-all comparison, only a file with alignments already binned
together would help much. Reading and parsing lines is 66% of that fetch, so
binning them as they are read can gain at most 1.5x.
[SYNTENY_LOD.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/SYNTENY_LOD.md)
has the measurements.

### Cancelling in-flight reads

Panning faster than data arrives leaves reads running for regions already off
screen. They are large, because
[`RemoteFileWithRangeCache`](https://github.com/GMOD/range-cache-filehandle)
merges nearby reads into few requests: one small window of a 2000x BAM is a
single request of several MiB. JBrowse aborts them. On a link throttled to 50
KiB/s, a burst of four pans avoided downloading 19.5 MiB. A faster link saves
less.

[PROGRESS_REPORTING.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/PROGRESS_REPORTING.md)
lists which adapters pass the signal on, and what happens when
[two callers share the read](https://github.com/GMOD/range-cache-filehandle/blob/main/docs/sharing.md#giving-up).

### Genotype codes in a multi-sample VCF

Drawing a row of a multi-sample VCF from strings cuts one out of the line per
sample. Instead, `analyzeVariants` takes
[each genotype as a pair of offsets](https://github.com/GMOD/vcf-js/blob/main/docs/optimizations.md#one-pass-per-sample-however-many-keys-you-ask-for)
into the line, gives each distinct one a small integer code, and draws from the
codes:

<!-- BEGIN GENERATED MEASUREMENT genotype-codes-speedup -->

| corpus                                                          |   speedup |
| --------------------------------------------------------------- | --------: |
| 1000G phase 3 (2504 samples)                                    | **1.87x** |
| 1000G high-coverage (3202 samples, `GT:AB:AD:DP:GQ:PGT:PID:PL`) | **2.47x** |

<!-- END GENERATED MEASUREMENT genotype-codes-speedup -->

If your plugin reads one FORMAT field, use
[`processFormatFields`](https://github.com/GMOD/vcf-js/blob/main/docs/optimizations.md#samples-is-the-fallback-and-it-costs-like-one).
`feature.get('samples')` builds an object for every field of every sample:

<!-- BEGIN GENERATED MEASUREMENT format-fields-vs-samples -->

| callset                  | `samples` time | `samples` peak | `processFormatFields` time | `processFormatFields` peak |
| ------------------------ | -------------- | -------------- | -------------------------- | -------------------------- |
| 100 samples, 2k variants | 343ms          | 239 MB         | 33ms                       | 4 MB                       |
| 500 samples, 2k variants | 1686ms         | 1.17 GB        | 113ms                      | 4 MB                       |

<!-- END GENERATED MEASUREMENT format-fields-vs-samples -->

### The MAF column-counting kernel {#two-kernels-that-look-like-wins-and-are-not}

A multiple-alignment display counts, per screen column, how many species have a
base and how many match the reference. Two rewrites that look faster are not:

- **Reading one species' row end to end** measures 0.92x-1.06x. The data already
  fits in cache, so the order does not matter.
- **Reading four columns at a time** measures 4.5x only while it counts `.` and
  `*` as bases. Classifying them correctly takes it to 0.51x.

What did help was moving a bounds test out of the inner loop, for 1.13-1.24x.
[BENCHMARKING.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/BENCHMARKING.md)
has all three.

## The worker boundary

Everything a worker returns crosses in one `postMessage`. JBrowse sends
[one typed array per attribute](https://github.com/GMOD/cram-js/blob/main/docs/optimizations.md#columns-not-objects),
such as every start position in one array, and a record is an index into all of
them.

- They cross as
  [transferables](/docs/developer_guides/rpc_workers#returning-arraybuffers-zero-copy),
  in the same time for ten records or a million.
- The main thread interleaves them into an
  [instance buffer](/docs/developer_guides/creating_gpu_display) and uploads it,
  with no object per feature.

This is the largest single win on the page. For one region, the MAF worker's
`postMessage` fell from 3.3 s to 0.03 ms
([BENCHMARKING.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/BENCHMARKING.md)).

Inside the worker, not every format goes straight from the file to typed arrays.
BigWig and MAF do. The alignments worker first builds an object per read,
mismatch and gap, then packs those into arrays.

## The frame clock

### A pan or a zoom is a redraw

The buffers on the graphics card hold genomic coordinates, so a pan, a zoom or a
resize changes one shader parameter over data already there.
[](/docs/developer_guides/creating_gpu_display) shows how.

Zooming in gains the most, since the new view is part of what the card already
holds.

Over a 1000x long-read pileup, JBrowse 4.3.0 refetched and showed a loading
indicator for 15321ms<!--m:zoom-in-refetch.1000x-longread.baselineMs-->, where
the redraw takes 50ms<!--m:zoom-in-refetch.1000x-longread.redrawMs-->. That is
not a general speedup, because no other gesture skips the fetch entirely.
[BENCHMARKING.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/BENCHMARKING.md)
has the other coverages. The two per-base color modes do refetch on a zoom in,
at most once each time the zoom doubles.

### Coordinates are absolute uint32, split in the shader

Every position a worker returns is an absolute genomic `uint32`. It is exact to
4.29 Gbp in four bytes, and it stays right when a zoom out moves a region's
start.

A shader computes in float32, which cannot represent every base past about 16
Mbp, so it works on halves that are small enough to be exact:

1. Split each position into a high part (bits 12 to 31) and a low part (bits 0
   to 11).
2. Split the start of the view the same way.
3. Subtract high from high and low from low.

[GenomeSpy](https://genomespy.app/) uses the same representation. Sending the
two halves from the worker would double the memory for positions, so the shader
does the split.
[GPU.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/GPU.md)
has the rules a shader follows.

### Interaction cost is React re-render

During a zoom the workers are idle, and the time goes to React re-rendering and
CSS-in-JS. To make a frame faster, re-render fewer components.

Key a list by position when the gesture changes every key. The coordinate
ruler's labels were keyed by base position, so every zoom destroyed and created
all of them. Keyed by their place in the list, more of them are kept and only
their attributes change:

<!-- BEGIN GENERATED MEASUREMENT scalebar-zoom-churn -->

| during a 5× zoom                     | identity keys | positional keys |
| ------------------------------------ | ------------: | --------------: |
| structural (mount/unmount), scalebar |           535 |         **248** |
| attribute patches, scalebar          |           323 |             499 |
| total mutations                      |         1,523 |           1,369 |

<!-- END GENERATED MEASUREMENT scalebar-zoom-churn -->

More attribute changes for fewer new nodes is a good trade, since a new node
needs styling, layout and paint.
[BENCHMARKING.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/BENCHMARKING.md)
has the script that counts them.

### A computed that rebuilds an array invalidates everything downstream

The view rebuilds `visibleBlocks` on every pan and zoom frame, so a MobX
computed reading it runs every frame. If it returns a new array each time, every
component reading that re-renders, even when the content is the same. Two fixes:

- **Return the same empty array.** Alignments tracks with no splice junction
  built a new list of empty sections every frame, and the junction overlay
  re-rendered on all 20 frames of a zoom to draw nothing. One shared empty array
  takes that to zero.
- **Split the computed.** Merging junctions depends on the data, and only
  placing them on screen depends on the pan. With the merge in a computed of its
  own, a frame does only the second part:

<!-- BEGIN GENERATED MEASUREMENT junctions-frame-split -->

| region copies | junction entries merged | merge + project (was) | project only (is) | control | of the frame the merge was |
| ------------: | ----------------------: | --------------------: | ----------------: | ------: | -------------------------: |
|             1 |                     651 |               0.516ms |           0.271ms | 0.530ms |                    **47%** |
|             3 |                   1,953 |               0.838ms |           0.236ms | 0.861ms |                    **72%** |

<!-- END GENERATED MEASUREMENT junctions-frame-split -->

### The track selector's per-row cost

Filtering 2000 tracks takes well under a millisecond of model work. Drawing the
rows takes about 1.4 ms each, so removing one wrapper element per row is what
helped:

<!-- BEGIN GENERATED MEASUREMENT track-selector-row-cost -->

| n=1000 tracks               | before, round 1 | before, round 2 | after, round 1 | after, round 2 |
| --------------------------- | --------------: | --------------: | -------------: | -------------: |
| mount, min of 9             |          1656ms |          1631ms |         1460ms |         1401ms |
| toggle re-render, min of 18 |          80.6ms |          73.6ms |         63.3ms |         66.1ms |
| DOM nodes                   |          21,506 |               — |         20,505 |              — |

<!-- END GENERATED MEASUREMENT track-selector-row-cost -->

[BENCHMARKING.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/BENCHMARKING.md)
lists the caching that was tried and changed nothing.

### A multi-way zoom draws a stamped layout

The multi-way synteny track lays out its lanes, genes and ribbons at one zoom,
then scales that drawing for each frame of a gesture. It lays out again past
1.25x of that zoom, or when the view stops. Labels follow through CSS variables,
so a frame restyles one element per lane and re-renders no label.

The median zoom frame's script time in a production build:

- 15 lanes of Arabidopsis genes: 8.5 to 2.7 ms
- 26 lanes: 17 to 4.1 ms
- nine lanes of hg38 liftOver: 15 to 3.3 ms

Mid-gesture, arrowheads and label spacing stretch by up to 1.25x. Pans were
unchanged.
([BENCHMARKING.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/BENCHMARKING.md))

### Hover picking in a synteny view

A hover asks a one-dimensional index which ribbons cover the pointer's x, then
tests those exactly. How well that works depends on how wide each ribbon is from
end to end. Both tables have 300k ribbons; `kept` counts those wide enough to
pick, and `candidates` those the index returns for one hover.

Between two related genomes a ribbon joins nearby positions, and the index
returns a handful:

<!-- BEGIN GENERATED MEASUREMENT synteny-pick-collinear -->

| zoom         | kept (of 300k) | candidates @0 skew | warm pick | rebuild |
| ------------ | -------------: | -----------------: | --------: | ------: |
| whole-genome |          **0** |        — (no tree) |         — |     1ms |
| 1/100        |           143k |                 16 |    <0.1ms |    33ms |
| 1/10k        |           299k |                 19 |    <0.1ms |    58ms |

<!-- END GENERATED MEASUREMENT synteny-pick-collinear -->

In an all-vs-all comparison a ribbon can join anything to anything, so half of
them span the view and the index returns them all:

<!-- BEGIN GENERATED MEASUREMENT synteny-pick-random -->

| zoom         | kept (of 300k) | candidates @0 skew |  warm pick | rebuild |
| ------------ | -------------: | -----------------: | ---------: | ------: |
| whole-genome |          **0** |        — (no tree) |          — |   1.2ms |
| 1/100        |           143k |         **71,342** |  **5.8ms** |    42ms |
| 1/10k        |           299k |        **149,307** | **12.5ms** |    77ms |

<!-- END GENERATED MEASUREMENT synteny-pick-random -->

12.5ms<!--m:synteny-pick-random.1-10k.warmPickMs--> is most of a 16 ms frame, so
the hover feels sluggish
([SYNTENY_LOD.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/SYNTENY_LOD.md#synteny-picking-measured)).

## The load clock

A page downloads and evaluates a set of modules before any plugin can register.
Almost everything unneeded in that set got there the same way: **a module that
loads at startup names a React component**, which brings in the component and
all it imports.

- Wrap each component in `lazy()` where you register it.
- Name it nowhere else at startup. A plugin's `exports` object is the easy place
  to do that by accident.
- Pass `stateModel` as a function that imports the model.

Undoing five cases of this on the build-your-own examples site, on a page with
one wiggle track:

<!-- BEGIN GENERATED MEASUREMENT eager-bundle-chunks -->

|                | eager chunks | gzipped |
| -------------- | -----------: | ------: |
| before         |          347 |  667 KB |
| after pins 1-3 |          219 |  523 KB |
| after pin 4    |          218 |  514 KB |
| after pin 5    |          181 |  464 KB |

<!-- END GENERATED MEASUREMENT eager-bundle-chunks -->

[EAGER_BUNDLE.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/EAGER_BUNDLE.md)
has how to find them. A third-party plugin adds its whole bundle to this clock;
[](/docs/developer_guides/plugin_load_cost) is about that.

Round trips cost a cold load more than bytes do, so jbrowse-web requests the
config, and the plugins the config names, while its own code is still loading.
It then downloads only the shared modules those plugins use: the volvox demo
went from 1087 KB to 753 KB gzipped
([ADR-274](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/architecture-decision-records/adr-274-a-plugin-page-publishes-only-the-keys-its-bundles-read.md)).

## What the data provider controls

Some of the largest wins are decisions about the files.

- **Bgzip and index.** A plain `.vcf` or `.gff` is read whole.
- **Serve range requests, and expose the headers to CORS.** A host that answers
  `200` to a `Range` request turns every query into a whole-file download.
- **Keep the coarse copy of a synteny file.** `jbrowse make-pif` writes it by
  default.
- **Precompute a summary.** A BigWig has zoom levels. A BAM does not, so
  coverage over deep alignments is slow at every zoom.
- **One chunked array beats one file per sample.** With a BigWig per sample,
  each file needs several requests in a row before its data arrives.
  [](/docs/tutorials/population_cnv) packs the same values into one chunked
  array instead.

## What is still slow

- **Zooming and panning are bound by React re-render**, in the components that
  read `bpPerPx` or `offsetPx` each frame.
- **Every ~500 ms of a gesture, all open canvases repaint on one frame**,
  because the window the statistics cover has moved.
- **One track's parse uses one core**, since a track's queries all go to one
  worker.
- **Hovering an all-vs-all synteny view** is slow, as above.
- **A dense whole-genome synteny view is bound by the number of alignments.**
- **Small mismatches in a MAF** are all sent to the display. Dropping them would
  be faster and lose detail, so JBrowse keeps them.

[ARCHITECTURAL_LIMITS.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/ARCHITECTURAL_LIMITS.md)
lists the limits that come from the design, and what would lift each one.
[](/docs/developer_guides/why_not_x) covers deck.gl, Pixi and Rust.

## Reproducing a measurement

[BENCHMARKING.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/BENCHMARKING.md)
has the methods, and the mistakes that have given wrong numbers here. The ones
that recur:

- **Interleave the versions you compare.** A change in the machine's load
  otherwise falls on whichever ran second.
- **Let the caches warm.** The inflate pool measured 0.74x at three rounds and
  1.46x at six.
- **Measure workers in a browser.** Node has no global `Worker`, so the inflate
  pool is always off there.
- **On a loaded machine, compare ratios**, not times.

[`measure_signal_latency.ts`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/measure_signal_latency.ts)
counts the requests, bytes and time to fill one window from every sample's
BigWig, and from one Zarr store of the same samples.

Each parser library has a page like this one for its part of the fetch, ending
in what the program calling it has to do:
[`@gmod/bam`](https://github.com/GMOD/bam-js/blob/main/docs/optimizations.md),
[`@gmod/tabix`](https://github.com/GMOD/tabix-js/blob/main/docs/optimizations.md),
[`@gmod/cram`](https://github.com/GMOD/cram-js/blob/main/docs/optimizations.md),
[`@gmod/bbi`](https://github.com/GMOD/bbi-js/blob/main/docs/optimizations.md),
[`@gmod/vcf`](https://github.com/GMOD/vcf-js/blob/main/docs/optimizations.md)
and
[`@gmod/bgzf-filehandle`](https://github.com/GMOD/bgzf-filehandle/blob/main/docs/optimizations.md).
