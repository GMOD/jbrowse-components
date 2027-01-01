---
title: Memory and retention
description:
  What a browsing session holds on to, which ceiling bounds each layer, and the
  ones nothing bounds
guide_category: Advanced topics
---

For someone whose tab or worker is running out of memory, or whose plugin adds a
cache. The byte limits below each cover one JS context, meaning one RPC worker
or the main thread. They cover what is kept, so a tab's peak is higher.

## What retains

| layer                        | holds                          | scope         | goes out of date when | bounded by                          |
| ---------------------------- | ------------------------------ | ------------- | --------------------- | ----------------------------------- |
| `RemoteFileWithRangeCache`   | compressed bytes, as fetched   | JS context    | never                 | its size and idle timeout           |
| the parser's own chunk cache | decompressed and parsed chunks | JS context    | never                 | `decompressedBytesBudget`, 1 GB     |
| the CRAM record cache        | decoded slices                 | JS context    | never                 | `decompressedBytesBudget`, the same |
| `rpcDataMap`                 | one region's packed columns    | display model | `rpcProps()` changes  | `MAX_STORED_REGIONS`, 32 regions    |
| GPU buffers                  | uploaded vertex data           | display       | its region re-uploads | per-object guards only              |

## Cache budget scope

`@gmod/bam`, `@gmod/tabix` and `@gmod/cram` each take a limit per file, and each
open track is another file. Three moderately deep alignments tracks, browsed
over eight windows with only the per-file 1 GB limits, kept climbing:

<!-- BEGIN GENERATED MEASUREMENT cache-budget-retention-climb -->

| window (of 8) | aggregate held |         RSS |
| ------------: | -------------: | ----------: |
|             0 |         303 MB |      567 MB |
|             3 |         610 MB |      994 MB |
|             7 |    **1109 MB** | **1665 MB** |

<!-- END GENERATED MEASUREMENT cache-budget-retention-climb -->

The caches also drop data left idle, but nothing is idle while someone browses.
Each JS context therefore shares **one budget** across its files, in
`packages/core/src/util/cacheBudgets.ts`. An adapter opening one of these
readers joins it by passing `decompressedBytesBudget` as `cacheBudget`
(`@gmod/bam`, `@gmod/cram`) or `chunkCacheBudget` (`@gmod/tabix`), imported from
`@jbrowse/core/util/cacheBudgets`.

### Splitting a budget by track count

Dividing the budget by the number of tracks does worse. The same three tracks,
browsed and then panned back, counting how often a chunk had to be fetched
again:

<!-- BEGIN GENERATED MEASUREMENT cache-budget-per-file-split -->

| per-file budget | aggregate held | revisit refills |
| --------------- | -------------: | --------------: |
| 128 MB          |         348 MB |         **101** |
| 256 MB          |         609 MB |              30 |
| 512 MB          |         918 MB |               8 |
| 1024 MB         |        1109 MB |               0 |

<!-- END GENERATED MEASUREMENT cache-budget-per-file-split -->

The first pass took 98, so at 128 MB each the revisit gains nothing: no share
holds one track's working set. A shared budget evicts whatever was used longest
ago in any track, so idle tracks give way to the one being panned.

## Unbounded retention

- **Reads in flight.** Eviction never touches an unsettled read.
- **A query's working set.** It holds every chunk it parsed until it returns.
- **Records that grow after weighing.** `end`, `CIGAR` and `tags` are stored on
  a record when a renderer first reads them.

Across six tracks, bounding retention moved held bytes 31% and RSS 12%. To cap
total memory, set the limit on the process.

## GPU memory guards {#gpu-memory-is-guarded-per-object-not-per-session}

JBrowse does not add up GPU memory across displays. A single allocation that is
too large, or that fails, shows a message to zoom in or reduce the track's
height. WebGPU refuses past the adapter's `maxBufferSize` and WebGL2 past a
fixed 256 MiB, so a region can be refused on WebGL2 and draw on WebGPU.

The largest allocation is usually the canvas itself. On WebGPU, a display drawn
with 4x antialiasing holds a second canvas at four samples a pixel, sized to the
track and not its data: 79.2 MiB for one track dragged very tall. Alignments
tracks draw at one sample and hold none.

How many GPU displays a page can open is a
[separate limit](/docs/developer_guides/creating_gpu_display#the-webgl2-context-ceiling).

[ADR-064](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/architecture-decision-records/adr-064-parsed-chunk-budgets-are-per-worker-not-per-file.md)
has the cache measurements, and
[ARCHITECTURAL_LIMITS.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/ARCHITECTURAL_LIMITS.md)
the GPU ones, with what would lift each limit.
