---
title: Data fetching pipeline
description:
  How MultiRegionDisplayMixin fetches data, the autorun chain, and rpcProps
guide_category: Core concepts
---

For anyone writing a display, or finding out why one refetches. Most linear
displays compose `MultiRegionDisplayMixin`, which decides when to fetch, cancel
and reuse data. You supply `fetchNeeded`, which makes the call, and `rpcProps`,
the settings that make held data out of date.

A display whose data is not split by region composes `GlobalFetchMixin` instead;
see
[display foundations](/docs/developer_guides/creating_display#display-foundations).

## The whole fetch chain

<Figure caption="A blocked display re-measures at each settled viewport and fetches once the window is small enough." src="/img/fetch_chain.png" />

A visible block needs no fetch when both of these hold:

- **The loaded span covers it** (`isBlockCovered`). A fetch loads past the
  viewport, so a small pan is already covered.
- **The loaded data is still valid** (`isCacheValid`), meaning the settings and
  arguments it was fetched with are the ones a fetch now would use.

When zoom makes data out of date, say so through one of two hooks:

- `zoomFetchArgs`: arguments for the worker that depend on zoom, such as a bin
  size. The old data stays on screen, without a scrim, until the new data lands.
- `regionHasData`: false when what is held does not serve the current zoom.

## The fetch autoruns

<!-- BEGIN GENERATED FETCH_AUTORUNS -->

`installPerRegionFetchAutoruns` installs four autoruns:

<!-- prettier-ignore -->
| Autorun | Fires on | Action |
| --- | --- | --- |
| `DisplayedRegionsChange` | `view.displayedRegions` changes | `clearAllRpcData()` |
| `SettingsInvalidate` | `settingsFetchInputs`, the `rpcProps()` return and the adapter config compared structurally | `invalidateSettings()`: supersede the in-flight fetch, clear a blocking error or cancel, drop settings-baked data. `loadedRegions` stays, so the held data draws under the `staleSettingsDrawn` scrim until the refetch lands |
| `ClearBlockingStateOnViewportChange` | `view.visibleBlocks` | `lapseHeldFetch()` when `error` or `fetchCanceled` is set: clear both and bump `fetchGeneration`, keeping `loadedRegions` and the drawn canvas, so the fetch autorun asks for only the regions that never landed. Not `regionTooLarge`, which is derived and re-measured by the fetch autorun itself |
| `FetchVisibleRegions` | the viewport, `fetchGeneration` after a fetch ends, or `reloadCounter` on a user retry (immediate, or debounced 600 ms within 600 ms of the last run) | `fetchNeeded(needed)` for the visible blocks loaded data doesn't cover, at once for a pan past data that landed. While `regionTooLarge` holds it runs that same fetch once per settled viewport — the fetch stops at whichever gate rejected it, and there is no measurement-only path. Skipped while `error` / `fetchCanceled` is set, while a fetch for somewhere on screen is in flight, and while the track is minimized |

<!-- END GENERATED FETCH_AUTORUNS -->

`clearAllRpcData()`:

- cancels the in-flight fetch, which starts a new one
- clears `error` and `loadedRegions`, which holds each region's payload
- resets the canvas-drawn flag
- calls `clearDisplaySpecificData()`, the hook a display overrides only where it
  holds something beside the store

<Figure caption="Three of the four autoruns end in the same cancel. clearAllRpcData() discards the loaded data; invalidateSettings() keeps it under the scrim." src="/img/display_autoruns.png" />

## Implementing fetchNeeded

Use `fetchEachRegion`, which runs one RPC per region in parallel and skips
storing a result once the user has moved on:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/model.ts#fetchNeeded -->

```ts
// called by the fetch autorun for the regions that need loading;
// fetchEachRegion handles cancellation and staleness
fetchNeeded(needed: { region: Region; displayedRegionIndex: number }[]) {
  // no `if (!adapterConfig)` guard: the `adapter` slot is a union of the
  // registered adapter schemas, all of which are creatable from an empty
  // snapshot, so MST always materializes an object there and the guard
  // could never fire
  const { adapterConfig } = self
  return fetchEachRegion(self, needed, {
    // `ctx.callRpc`, never `rpcManager.call`: the context injects this
    // fetch's signal and its status callback, and forgetting either
    // is silent — no cancellation for this display, or no progress. The
    // callback here is this region's own slot in the fan-out, so the N
    // parallel calls aggregate into one bar instead of overwriting each
    // other
    call: (region, ctx) =>
      ctx.callRpc('GetScoreData', {
        adapterConfig,
        region,
        ...self.rpcProps(),
      }),
    // what a region stores; the foundation commits it with the region's
    // span and fetch inputs as one record
    onResult: (_idx, result) => result,
  })
},
```

- **Call the worker through `ctx.callRpc`**, not `rpcManager.call`. The context
  adds this fetch's abort signal and progress callback. Without them the display
  cannot be cancelled and shows no progress, and no error says so.
- **Put a step for after every region has loaded in `onComplete`.** It runs
  once, and only if the user has not moved on.

### The two batched counterparts

Use one of these when the worker does not return one payload per region:

- **`fetchAllRegions`** hands all regions of one genome to a single call that
  returns one result per region, `results[i]` for `needed[i]`. BigWig uses it,
  because one read can serve blocks that sit next to each other in the file.
- **`fetchRegionsBatched`** is for one result covering every region that cannot
  be split, such as the genotype matrix of a multi-sample VCF. It takes the
  region list as an argument, so a display can refetch the whole visible set
  when only part of it is missing.

MAF uses the second, running two RPCs at once under one signal:

<!-- include: plugins/maf/src/LinearMafDisplay/fetchMafData.ts#rawFetchRegions -->

```ts
// The CDS frames (when configured) fetch in the same
// signal-guarded pass as the main data so the two share staleness
// book-keeping; the two RPCs run concurrently.
//
// Concurrently, and each is itself a per-region fan-out, so they get a
// slot apiece rather than the shared callback: two fan-outs writing one
// status field directly is last-writer-wins between them, and the
// frames branch's rows are a small fraction of the alignment's.
const slot = createStatusFanOut(ctx.statusCallback)
const scope = refusalScope(ctx)
const [results, frames] = await Promise.all([
  callEachRegion(
    regions,
    { ...scope.ctx, statusCallback: slot() },
    (region, regionCtx, displayedRegionIndex) =>
      scope.guard(() => call(region, regionCtx, displayedRegionIndex)),
  ).then(landed),
  withFrames
    ? fetchFramesData(self, regions, {
        ...scope.ctx,
        statusCallback: slot(),
      })
    : NO_FRAMES,
])
// The batch's byte number whichever way it goes: the largest region is what
// was judged and what the banner quotes. `partial` travels with it.
const perRegionBytes = results.map(r => measuredBytes(r.result))
const bytes = largestRegionBytes(perRegionBytes)
const partial = results.length < regions.length
const kept: MafBatch<R>['results'] = []
let refused = false
for (const { displayedRegionIndex, result } of results) {
  if (isRegionRefused(result)) {
    refused = true
  } else {
    kept.push({
      displayedRegionIndex,
      result,
      frames: frames.byIndex.get(displayedRegionIndex),
      framesProblem: frames.problem,
    })
  }
}
return refused
  ? { regionTooLarge: true as const, bytes, partial }
  : { results: kept, bytes, partial }
```

All three check `ctx.isStale()` for you, per region or once around the batch. It
is true when the viewport or a setting changed while the fetch ran.

## rpcProps: the cache key

`rpcProps()` returns the settings the worker reads. When its **return value** or
the adapter config changes, `SettingsInvalidate` cancels the fetch, clears a
blocking error and refetches the regions on screen.

The held data stays on screen under the loading scrim, except what
`clearSettingsBakedData` drops as undrawable under the new setting. Regions off
screen are dropped when the first refetched one lands.

Put it in a `.views()` block:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/model.ts#rpcProps -->

```ts
// fetch inputs watched by SettingsInvalidate; any change refetches. Put
// settings that change what the worker computes here; never scroll/zoom
// (those change every frame) or the fetch results themselves.
rpcProps() {
  return { scoreColumn: getConf(self, ['encoding', 'y', 'field']) }
},
```

- **Only what is returned counts.** A value read while building the return, but
  not in it, invalidates nothing.
- **The comparison is structural.** An `undefined` field and a missing one are
  different.
- **Leave out scroll and zoom.** They change every frame, so each pixel of
  scroll would refetch. Read them in `renderState`, or use `zoomFetchArgs`.
- **Leave out fetch results.** Storing one would change the key and refetch
  forever.
- **To extend a parent's `rpcProps`, capture the parent's version first**, with
  the
  [super-capture pattern](/docs/developer_guides/mst_patterns#self-over-this-in-views).
  Otherwise the override drops the parent's settings, with no error.

A setting the main thread applies needs no refetch;
[uploads and settings](/docs/developer_guides/creating_gpu_display#uploads-and-settings)
says where it goes.

## Byte estimation and regionTooLarge

A display over large files can have the worker check the download size first,
and show a banner with a **Force load** button when it is over budget. Opt in
with one getter:

<!-- include: plugins/alignments/src/LinearAlignmentsDisplay/model.ts#byteGate -->

```ts
/**
 * #getter
 * Opt into RegionTooLargeMixin's byte gate: `fetchNeeded` passes
 * `resolvedByteLimit()` to `RenderAlignmentData`, whose first await is
 * the index estimate, so an over-budget region is refused before a read
 * downloads.
 */
get gateEnabled() {
  return true
},
```

...and pass `byteLimit: self.resolvedByteLimit()` in your RPC's args at the
call, never from `rpcProps()`, where a changed limit would refetch everything.
The worker reads the adapter's index estimate first. Over the limit, it
downloads nothing and returns a `RegionTooLargeResult` in place of a payload.

- **The limit** is the `fetchSizeLimit` written on the display, else the
  adapter's, else the display's default.
- **The banner clears itself.** A blocked display re-measures once per settled
  viewport, so zooming in usually clears it.
- **Force load approves the whole track**, at every locus, until it is closed.
  The `forceLoad` config slot does the same from a config.
- **An adapter with no index estimate is not gated by bytes.** BigWig, Hi-C and
  sequence adapters summarize to the screen's resolution, so they need nothing.
- **Below 20 kb** (`AUTO_FORCE_LOAD_BP`) the byte limit doubles, so a gene-scale
  view of deep data loads.

A display can also gate on feature density, measured from a sample of the
region; that gate is off below 20 kb.
[REGION_TOO_LARGE.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/REGION_TOO_LARGE.md)
is the full account.

## Cancellation and staleness

[`FetchMixin`](/docs/models/fetchmixin), which both foundations compose, gives
each fetch an `AbortController` and aborts the one before it. Its members tell a
display what is happening:

- `isLoading` is true while a fetch is in flight.
- `fetchGeneration` increases when a fetch ends or is reset. The fetch autorun
  reads it to look again for missing regions.
- `cancelFetchByUser` is the Cancel button. It does not start another fetch, so
  the track stays stopped until the user moves or retries.
- `reload()` is the Retry button. It increases `reloadCounter`, which every
  fetch autorun reads, since nothing else changed after an error. A display
  overriding `reload()` has to call the original.

## Prerequisite fetches

Some displays read one thing per file before the viewport fetch can ask for
anything, such as a `.hic` file's bin sizes or a VCF's sample list. The autoruns
above would repeat that read on every pan. Use `installFetch` from
`@jbrowse/core/util/installFetch`:

- `prepare` builds the call. What it reads, such as the adapter config, is
  tracked, so a change reads again.
- `run` makes the RPC through `ctx.callRpc`. Nothing it reads is tracked.
- `commit` stores the result, and runs only while this fetch is the current one.
- `setError` publishes a failure, and is called with nothing when a run starts.

It also takes a `name`, a debounce `delay` and `report: self`, where progress
goes. Retry re-runs it, and the first run does not wait for the debounce. Leave
`contract` out, because the display's foundation already installed that check.

Until the prerequisite loads, have `fetchNeeded` return without fetching and
`awaitingPrerequisite` return true.

## Composing the mixin

`LinearScoreDisplay` in
[](/docs/developer_guides/plotting_features#step-3-the-config-schema-and-the-mst-model)
is a whole model that does this.

## See also

- [Architecture spec: data fetching pipeline](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/DISPLAY_PIPELINE.md#data-fetching-pipeline)
- [FETCH_KEYS.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/FETCH_KEYS.md)
  — what invalidates a fetch, an upload and a frame, what stales a region under
  zoom, and the fetch skeleton
- [](/docs/developer_guides/dataflow)
- [](/docs/developer_guides/optimizations)
- [](/docs/developer_guides/creating_gpu_display)
- [](/docs/developer_guides/rpc_workers)
- [](/docs/developer_guides/mst_patterns)
- [](/docs/developer_guides/creating_display)
