---
name: cold-load-profile
description: "What does jbrowse-web's cold load to a BAM or CRAM track's first paint wait on, how is it measured again, and which fixes were measured and declined? Read before trying to speed up a cold or repeat load."
kind: measurement
---

# Cold load to first alignments paint

A small load waits on serialized round trips and diffuse CPU, a repeat visit on
CPU and GPU, and a deep window on one RPC worker. Figures were taken in October
and November 2026 on ada (production build, headless Chrome, usually pinned to 4
cores, medians of interleaved runs).

**Take any number again** with
[`probe-coldload-phases.ts`](../../products/jbrowse-web/browser-tests/probe-coldload-phases.ts)
(trace, milestones, source-mapped CPU; `--set=heavy` reads
`build/bench/config.json` and the jb2bench corpus) and
[`measure-load-latency.ts`](../../products/jbrowse-web/browser-tests/measure-load-latency.ts)
`"--only=one BAM" --latency=80 --waterfall` (`--warm` for a repeat visit,
`--page=<name>` to A/B an HTML-only change).
[`probe-coldload-film.ts`](../../products/jbrowse-web/browser-tests/probe-coldload-film.ts)
films what the load shows. **A/B two builds by alternating whole invocations**
and swap the order once: on a loaded laptop a 100 ms difference flipped sign
with the order.

## What the load already does

- `BootChunksPlugin` names the Loader group and the worker's chunks in the HTML,
  so they download beside `main.js`, and marks the boot chunks
  `//# allFunctionsCalledOnLoad` so V8 compiles them while they download.
- `index.html`'s `early-config` script requests the config as the page parses,
  and preloads the re-export loader map and the named bundles once the config
  names a plugin ([ADR-274](../architecture-decision-records/adr-274-a-plugin-page-publishes-only-the-keys-its-bundles-read.md)).
  `earlyStart.ts` makes a share link's request as that config arrives.
- A launching track loads its display's render-RPC code beside its adapter's,
  and the BAM, CRAM and tabix adapters read header and region together.
- `index.html` paints the app's first frame (`#boot-shell`) before any script.

Boot CPU is diffuse: no app function is above about 20 ms, so the main-thread
boot has no hot spot to optimize, and a network wait that ends early mostly lets
the next block of CPU start.

## Measured and declined

Cold loads at 80 ms RTT unless stated.

- **Preloading the view and workspace chunks of a BAM load**: no faster at any
  RTT, since the view's UI is not on the path to the first data request. View
  and display chunks with the registry were no faster either; an experiment
  preloading every chunk a load uses gained about 140 ms.
- **Starting the assembly's `.2bit` read when the config arrives.** It moved the
  read from about 570 to 280 ms and ready not at all; importing `openLocation`
  from `main.js` grew it from 129 to 189 KB gzipped and lost about 80 ms. With
  the adapter chunks preloaded too it was worth 27 ms, too little for a second
  boot path.
- **Launching the tracks before navigating, or setting the view's width in a
  layout effect**: 9 ms and 6 ms. The first also breaks `sort:` modifiers, which
  pivot on the center line.
- **Starting the registry, store manifest and bundle preloads from
  `earlyStart.ts`**: 1228 ms against 1193 ms on the hg38 hub.
- **Preloading the plugin bundle, or the worker's own registry chunks, from the
  HTML**: level. A cross-origin bundle would also load before the trust prompt.
- **Fetching `main.js` ahead of the boot preloads, or `fetchpriority`**: no gain
  on an uncapped, 10 Mbps or 4 Mbps link, where bytes set the time.
- **Making the share request from the inline script**: 10-30 ms, for a copy of
  the share id's derivation in the HTML.
- **Mounting an on-screen view before the IntersectionObserver reports**: 737 ms
  against 598 ms.
- **Preloading Roboto for the boot shell**: first paint about 80 ms later.
- **`allFunctionsCalledOnLoad` on every chunk**: 600 ms against 746 ms cold on 4
  cores, but 52 to 111 ms slower on the second visit.
- **Compiling every WebGL2 pass when the HAL is created**: a loss, recorded in
  `webgl2Hal.ts`.
- **Removing the pileup's Suspense boundary or the inflate and slice pools'
  small-file workers**: neither holds the paint.
- **Splitting one region's parse across the RPC pool** for a deep window: the
  window is far over the byte gate, a session is pinned to one worker
  (`WebWorkerRpcDriver.getWorker`), and `WorkerPileupData` has no merge.

## What is left

On a hub the cost is round trips, not bytes: the config, the store manifest,
each plugin's entry and chunks, then the assembly files and the track's index.
A runtime plugin its session never uses still costs first paint
([EAGER_BUNDLE.md](EAGER_BUNDLE.md) §"What a runtime plugin costs at boot"). On
a repeat visit what grows with track count is one WebGL2 context and one set of
programs per display
([cut-webgl2-contexts-per-display](../ideas/waiting-on-a-number/cut-webgl2-contexts-per-display.md)).
The worker's UI code is
[ADR-043](../architecture-decision-records/adr-043-rpc-workers-carry-ui-code.md).
