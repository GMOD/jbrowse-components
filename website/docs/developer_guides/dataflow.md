---
title: Data flow, end to end
description:
  The whole path from a viewport change to pixels in one figure, and where the
  worker, the wasm, the caches and the GPU sit on it
guide_category: Core concepts
---

For anyone about to write or debug a display, the map of what runs where. Each
step links the page that covers it. The data crosses from the worker once, as
typed arrays in absolute genomic coordinates, so a pan or a zoom over loaded
data only redraws.

<Figure caption="A pan or zoom takes the dashed edge, re-entering at buffers the GPU already holds." src="/img/dataflow.png" />

1. The display checks whether the region is already loaded. If it is, nothing
   below that runs. [Data fetching](/docs/developer_guides/data_fetching) covers
   the check, the debounce and the size limit.
2. If not, it calls an adapter in an RPC worker. The adapter reads the file's
   index, requests the chunks the index names, inflates them and builds records.
   [](/docs/developer_guides/creating_adapter) covers writing one.
3. The worker reduces the records to what the screen needs, such as a layout or
   a coverage summary, and sends back typed arrays.
   [](/docs/developer_guides/rpc_workers) covers the crossing.
4. The main thread packs the arrays into instance buffers, uploads them once and
   draws them every frame.
   [](/docs/developer_guides/creating_gpu_display#architecture-overview) covers
   the two autoruns that do it.

The figure leaves out:

- the assembly and refName aliases, which load before any track does
- the text-search index, which serves the location box
- the synteny and dotplot views, which own their fetch and share one canvas
  between displays
  ([DISPLAY_PIPELINE.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/DISPLAY_PIPELINE.md)
  describes their layout)

## Where the worker sits

Everything inside the box runs off the UI thread. All of a track's queries go to
one worker, which keeps its caches warm but means a second query waits for the
first, and one track's parse uses one core.

jbrowse-web and desktop always start a
[pool of workers](/docs/developer_guides/rpc_workers#worker-count-and-configuration).
An embedded component starts one only when the page gives it a
[`makeWorkerInstance` factory](/docs/embedded_components#the-rpc-worker).
Without it, every step in the box runs on the UI thread, and a deep BAM freezes
the page while it loads. A worker that fails to start does the same, with a
console warning.

## Where wasm sits

The orange step is BGZF decompression, in
[`@gmod/bgzf-filehandle`](https://github.com/GMOD/bgzf-filehandle), because
[most of a cold query is spent inflating](/docs/developer_guides/optimizations#decompression-is-where-a-cold-querys-time-goes).
Reading the index and decoding records stay in JavaScript.

The dashed branch is a further pool of four inflate workers per RPC worker, so
five RPC workers can have twenty. Where a worker cannot start another, the same
code inflates in place with no error.

## Where the caches sit

- **`rpcDataMap`**, the one on the figure, holds each region's finished arrays
  in the display. Panning back over a region it still holds does no work. It
  goes out of date when a setting the worker reads changes, which
  [`rpcProps()`](/docs/developer_guides/data_fetching#rpcprops-the-cache-key)
  declares.
- **Two caches in the worker** hold the fetched bytes and the chunks parsed from
  them. A file does not change during a session, so they are only ever evicted.

[](/docs/developer_guides/memory#what-retains) lists each one's limit.

## Where the GPU sits

<Figure caption="Where a change enters the chain: rpcProps() refetches, gpuProps() re-uploads, and everything else only redraws." src="/img/render_rates.png" />

A display declares which settings refetch and which re-upload, and
[uploads and settings](/docs/developer_guides/creating_gpu_display#uploads-and-settings)
says how.

A display with no working GPU takes the dashed branch and draws the same data
with a Canvas2D function. [](/docs/developer_guides/svg_export) runs that
function too, so the exported and on-screen drawings match.

## Where the parsers sit

`read the index`, `read the chunks it named`, `inflate` and `build records` are
one library per format, in separate repositories. Three draw this segment with
the same legend:

- [`@gmod/bam`](https://github.com/GMOD/bam-js/blob/main/docs/dataflow.md) — BAM
- [`@gmod/tabix`](https://github.com/GMOD/tabix-js/blob/main/docs/dataflow.md) —
  VCF, GFF, BED and everything else bgzipped and tabix-indexed
- [`@gmod/cram`](https://github.com/GMOD/cram-js/blob/main/docs/dataflow.md) —
  CRAM, whose unit is a slice

## See also

- [](/docs/developer_guides/optimizations)
- [](/docs/developer_guides/memory)
