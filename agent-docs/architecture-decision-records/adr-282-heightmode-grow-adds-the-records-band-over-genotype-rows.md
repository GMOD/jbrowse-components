---
status: Proposed
summary: "Over genotype rows, `heightMode: 'grow'` is the declarative form of `+N hidden`: the records band takes its full-label stack, the rows keep the px `height` gives them, and the track grows past `height` up to `growMaxHeight`. Amends ADR-254"
---

# ADR-282: `heightMode: 'grow'` adds the records band over genotype rows

## Status

Proposed (2026-11-21), unbuilt. Colin, on a trio figure whose labels were thinned
away: "i dont like in static figure contexts not seeing all info", and against
jb2export calling an action: "i dont really like 'non-declarative expressions'".
Would amend
[ADR-254](adr-254-the-multi-sample-variant-display-draws-a-stacking-records-band.md)
and keeps [ADR-257](adr-257-the-row-axis-owns-its-settings.md)'s split of slots.

## Context

- Over rows the records band takes its stack up to 170 px and a share of
  `height`; past that the ladder drops labels and hides records behind
  `+N hidden`. On screen `+N hidden`, hover and the seam drag get them back; none
  reaches a figure.
- The KHV trio at chr1:191,659,504-191,659,654, six records in 12 bp: at
  `height:70` one label drew, at 100 three, at 120 all six. An author finds the
  number by exporting and looking.
- Over rows `heightMode` "changes nothing" (`configSchema.ts`).

## Decision (proposed)

**`heightMode: 'grow'` over rows is `+N hidden` held as a rule.**

- The band is its full stack over the records on screen. The rows keep exactly
  the px the same `height` gives them ungrown, and the track grows by the rest,
  up to `growMaxHeight` (800, where it is Infinity over rows today).
- `height` keeps one meaning, the track ungrown, and a written `records.height`
  is ignored under grow.
- Every exit writes `'fixed'` through `setHeightMode`, baking `records.height`
  and `height` as drawn. Grow settles nothing.
- The tables host keeps its rule.
- **jb2export defaults a variant track with rows to `grow`** where it states none
  of `height`, `heightMode` or `records.height`, with `growMaxHeight: 500`
  written beside it.
- Still silent, for the separate reporting decision: the cap, pinned rows past
  the plot, density collapse, label density.

## Consequences

- Pans resize a grown track, by opt-in.
- `configSchema.ts` and ROW_HEIGHT_AND_FIT.md ("Multi-row displays get no
  `grow`") change. No menu item re-enters grow over rows.
- The band's labels export as a raster `<image>`; separate.

## Alternatives

| Alternative | Why not |
| --- | --- |
| jb2export calls `showAllRecordRows()` | Numbers found at one moment, not a rule a config states; no cap |
| `height` as the rows' plot under grow | It would flip meaning, flip again on the exit bake, and turn an unstated figure's 200 px of rows into 370 |
| `records.height: 'stack'` | One slot under two rules; growing a track is `heightMode`'s |
| `heightMode` as the one sizing slot for rows too | Grow here never sizes the rows |
| A taller `height`, or `records.height=N`, per figure | Found by exporting each site; the rows pay for the second |
| Hiding the rows | They are the reason for the display |
| Grow by default on screen | A dense SV window pushes rows off screen and pans shift tracks |
| A default `rows.step` under grow | At 2,504 samples it overruns any cap |
| jb2export's default at 800, or at the alignments card's 250 | One dense window doubles a card; 250 is under an unstated track's 390 |
| Growing to the uncollapsed stack past the density budget | It runs into the cap anyway |
