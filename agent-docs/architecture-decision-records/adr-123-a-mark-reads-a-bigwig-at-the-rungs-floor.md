---
status: Accepted
summary: "The mark display's fetch sends the view's `bpPerPx`, so a BigWig under a `marks` entry reads the summary tier wiggle would; a tier's `score` is its mean, `minScore` and `maxScore` its extremes, and `QuantitativeTrack` joins the display's track types"
---

# ADR-123: A mark reads a BigWig at the zoom the view has

## Status

Accepted (2026-09-16). When a zoom step refetches is
[ADR-125](adr-125-the-adapter-declares-the-zoom-range-its-answer-serves.md)'s.

## Context

`CoreGetEncodedLayers` fetched with `{ statusCallback, signal }` and nothing
else. `bpPerPx` is a field of `BaseOptions`, and `BigWigAdapter` folds it with
`resolution` into the `basesPerSpan` that picks a zoom level; `@gmod/bbi` takes
the finest summary tier whose `reductionLevel` fits twice into a pixel and the
raw section when none does. With the field unset `basesPerSpan` is 0, bbi's
scale falls to 1, and the only tier that can win is one reduced to 2 bp. A
`marks` entry over a BigWig read the raw section at every zoom.

[ADR-117](adr-117-the-density-tier-is-a-mark-layer.md)'s `bin: { step: 'auto' }`
made that visible: the display resolved a width on the 1/2/5 ladder and then
binned full-resolution rows in the worker over a file that held the coarse
answer already. Correct, and paid for twice. The wiggle display has never had
the problem: it sends the view's `bpPerPx` and refetched on every zoom step
until [ADR-125](adr-125-the-adapter-declares-the-zoom-range-its-answer-serves.md).

Two things stood between the mark display and the same call.

**Which adapters see the term.** Only `BigWigAdapter` and `MultiWiggleAdapter`
read `bpPerPx`; every other feature adapter ignores it. A term in the fetch
inputs that moves with the zoom refetches every region it is stamped on, so
sending it blind would make a mark over a BAM refetch on every zoom step for
an answer that could not change.

**What a tier means.** A summary tier is a mean: bbi writes
`scores[i] = sumData / validCnt`, and fills `minScores`/`maxScores` only when
the view is a summary. `encodeFeatures` reads a channel as `feature.get(ref)`,
so `y: 'score'` off a tier plots an average of values the config never named,
and `y: 'maxScore'` is already a valid declaration that answers nothing at the
raw section. Wiggle resolves this with a Summary score mode submenu behind
`getEffectiveScores`.

## Decision

**The fetch sends the view's `bpPerPx` to every adapter.**
`LinearMarkDisplay.fetchArgs()` adds it beside `rpcProps`, the RPC hands it to
`getFeaturesArray`, and an adapter without zoom levels ignores it. Whether a
zoom step refetches is the adapter's answer, not the display's: a payload
carries the zoom range it serves
([ADR-125](adr-125-the-adapter-declares-the-zoom-range-its-answer-serves.md)),
and a payload with no range, such as a BAM's, answers at every zoom.

**The value is the view's `bpPerPx`, as wiggle sends it**, not the auto-bin
rung's floor (the file name keeps the first title). bbi then picks the finest
tier whose reduction level fits twice into a pixel, so the mark display and
the wiggle display read the same tier at the same zoom, and tier rows are at
most two pixels wide.

**A tier's fields are the adapter's, and a config names what it reads.** No
summary mode. `score` off a tier is the mean, the reading every wiggle track
gives in its default mode; `minScore` and `maxScore` are the tier's extremes
and a mark that wants them declares them. A raw record answers its score as
`minScore` and `maxScore`, so `y: 'maxScore'` draws at the raw section:
@gmod/bbi's `ArrayFeatureView` holds `scores` there, and the BigWig and
MultiWiggle tables declare both fields on every row. An aggregate over a tier
aggregates tier
rows: `mean` is a mean of means, `min` and `max` of `score` are extremes of
means and a config wanting true extremes aggregates `minScore` or `maxScore`,
and `sum` and `count` count rows. A mark that must see every raw row declares
nothing zoom-shaped and sits on a track whose adapter has no zoom levels.

**QuantitativeTrack is the display's fourth track type.** The adapters behind
it answer `getFeaturesArray`, and with the zoom passed they answer it at the
size the wiggle display already fetches.

## Consequences

- A `marks` entry over a BigWig at chromosome scale reads a summary tier, not
  the raw section: the fetch is the wiggle display's size, and an `auto` bin
  aggregates a handful of rows per bar instead of thousands.
- A zoom step refetches a BigWig only when it leaves the tier's range, as
  under the wiggle display, and never refetches a BAM for the zoom alone.
- The mark display over a BigWig is still ungated: `BigWigAdapter` implements
  no `getRegionByteSize`. With the zoom passed the fetch is bounded by the
  tier and the gate has nothing to do, which is the premise the
  `BaseFeatureDataAdapter.getRegionByteSize` docstring states and this ADR
  makes true on the mark path too. An estimate was written, measured against
  the tier, and reverted: `check-gated-adapter-budgets` requires a budget
  decision for every estimating adapter, and a gate on a self-summarizing
  adapter is a budget row nobody wants to own.
- `model.test.ts` pins the view's zoom in what a fetch sends, and
  `CoreGetEncodedLayers.test.ts` pins the term reaching the adapter.

## Rejected alternatives

- **The floor of the auto-bin rung.** The first value this ADR shipped: the
  rung ADR-117 resolves at this zoom, one rung down, over the four-pixel
  target, so a zoom inside a rung refetches nothing. It is wrong because a
  BigWig's tiers sit 4x apart and the ladder's rungs do not, so a value under
  the view's `bpPerPx` picks a finer tier wherever twice the value drops
  below a reduction level, and below the first tier it picks the raw section.
  `volvox_microarray.bw` has tiers at 3,478, 13,912 and 55,648 bp; from 1,739
  to 2,500 bp/px the floor is 1,250, twice that is under 3,478, and the mark
  display read the raw section where wiggle read the 3,478 tier. Over a
  140-step sweep the floor lands on a finer tier than the raw value on 27
  steps, 1.44x the instances overall and 348x on the worst step. A snap-down
  to doublings has the same hole on 13 of 140. Only a rule that knows the
  tiers can bound refetches without over-reading, and that rule is the
  adapter's to declare.
- **A resolution derived from the declared bin steps alone.** The obvious
  reading of "pass the resolved rung": the smallest `bin` step across the
  layers over four pixels, raw where any layer declares no bin. It ties the
  fetch to the transform, so a plain `y: 'score'` bar over a BigWig reads the
  raw section at every zoom, which is the case this ADR exists to fix. The
  rung's floor serves every layer at pixel resolution whether or not it bins.
- **A summary score mode submenu on the mark display.** Wiggle's answer, a
  runtime switch over three arrays. The grammar's answer is a field name in
  the declaration, and `minScore`/`maxScore` already are one.
- **Keying the refetch on the term in the fetch inputs.** A term that moves
  with the zoom refetches every region it is stamped on, so a BAM would
  refetch on every step for an answer that could not change; the payload's
  zoom range decides instead.
