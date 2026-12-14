---
status: Accepted
summary: "The variant display (`LinearVariantDisplay`, ADR-255) draws a `records` band above its genotype rows, stacked by plugin-features's pipeline through `@jbrowse/plugin-features/band` and sized by `records.height`; with no rows (`recordsOnly`) the band is the whole display"
---

# ADR-254: The multi-sample variant display draws a stacking records band

## Status

Accepted (2026-10-30), Colin: the two variant displays converge into one with a
records band and a genotypes band
([ADR-255](adr-255-one-variant-display.md)). `height` became the whole track on
2026-11-17.

## Context

A one-row variant lane over the genotypes could not stack a nested SV under the
one holding it: over the 1000 Genomes RHD locus it drew one bar for a 6.23 Mbp
deletion and none for the calls inside. A real layout costs height, which comes
out of the genotype rows. The feature pipeline was already pure, so a band needs
plugin-features's build, pack, fit, paint and pick over plain data
([DISPLAY_PIPELINE.md](../reference/DISPLAY_PIPELINE.md#a-band-consumes-the-pipeline)).

## Decision

### What draws

- **Every record the filter admits**, with genotype rows or without. An SV
  paints after the small records.
- **A record is not a genotype.** It takes its SV class's color, otherwise
  `featureDefaultColor`, while no `encoding.color` is picked; a picked one
  paints records as it paints cells. The "SV type" key shows whenever such
  records draw.
- **Over rows a record has one label line**, ID and description together, ending
  with the share of shown samples carrying it. The share counts every sample
  shown as a row, no-calls included, and is counted when a label or hover first
  asks (`recordCarriers.ts`): the eager count cost about 95 ms for 5,000 records
  of 3,202 samples.
- **Labels read the records on screen. The fit reads them only with no rows**;
  over rows it measures every fetched record, so the rows hold still on a pan.
- **The worker reads what the band needs off the whole record** (the facet
  field, a non-default tooltip field), since the cell payload carries no INFO.
- A click reads the record off the adapter (`fetchAdapterRecord`).

### No rows: the band is the display (`recordsOnly`)

A VCF with no samples, or with one sample and `genotypes.show` unset. A
single-sample VCF is almost always a call set, whose one row repeats the record.
The display sizes by `heightMode` as a feature track does, letters records at
normal size, and past `records.maxFeatureScreenDensity` refuses the window with
the "Too many features" banner (`FeatureGateMixin`). A ring draws its records
alone.

### Over rows

- **`height` is the whole track.** The band and the 20 px chip strip come out of
  it and the rows take the remainder. Unset, the track is 390 px: the rows' 200,
  the chips' 20 and the band's 170.
- **An unwritten band is `min(opening stack, 170, room × 170/370)`**, settled
  once and held on the display, never written, so viewing a track edits no
  session. A window whose records collapse past the density budget settles
  nothing.
- **A written `records.height` is a stated choice**: floored at 8 px, bound so
  the rows keep 20, no share. The slot has no default, because a slot drops a
  value equal to its default from the snapshot.
- **The seam drag trades px between band and rows**, and `+N hidden` raises
  `height` by what it adds to the band (`showAllRecordRows`).
- **Past the height, rows decimate and then hide.** The ladder drops
  descriptions, thins bodies and decimates names, and never squeezes boxes: a
  record whose box ends below the band is unplaced, so nothing paints, picks or
  finds it, and the `+N hidden` chip counts it.
- **Past `records.maxFeatureScreenDensity` the records collapse into one row**,
  since the matrix under them cannot be refused.
- **Chips hide either part** (`Records ×`, `Genotypes ×`), writing the slots the
  menu writes; neither hides while the other is hidden. The records' chips head
  the band and `Genotypes ×` heads the rows, in a strip the SVG export leaves
  out. Hiding genotypes shrinks the track to the band, and the rows come back at
  the px they left.

### Shape

- `records` is a band object
  ([ADR-231](adr-231-an-alignments-band-is-one-config-object.md)): `show`,
  `height`, `compactness`, `collapsed`, `mark`, `labels`, `facet`,
  `tooltip.field`, `maxFeatureScreenDensity`.
- The band runs `featureBandViews` over a plain `FeatureBandHost`, not the
  model, whose `facet` is the sample facet.
- `@jbrowse/plugin-features/band` is its own entry, so layout and fit load with
  the lazy display model. Through the barrel they added 23 modules and 147 KB of
  source to the eager closure.

## Rejected alternatives

| Alternative | Why not |
| --- | --- |
| The band limited to SVs over rows | One table drew through two filters, and a 1-sample VCF showed no record |
| The band added to the rows' `height` | A second height to choose, and the track's total depended on the window on screen: `{ height: 400 }` drew 420 to 590 px |
| `height` as the rows, or `genotypes.height`, the band extra | The same two reasons |
| A track box whose band takes what it wants, the rows the rest | `{ height: 290 }` in a dense SV window leaves 40 samples 2.5 px each, and the seam drag and `+N hidden` squeeze the rows |
| Squeezing boxes to fit over rows | Records under 2 px read as nothing; a hidden row a chip counts is visible state |
| A dense window stacking until it hides the rest | 170 px of ticks the matrix columns already show, with SVs among the hidden |
| No cap: the band always grows to its stack | A dense SV region pushes the rows off screen, and every pan shifts the tracks below |
| A fixed default with no opening settle | Every SNV-free cohort VCF would open with 170 px of empty band |
| A cap (`records.maxHeight`) rather than a height | The band shrinks on a sparse window, and a cap the drag moves is not the height it set |
| Collapsing a minimized band to a labelled strip | Colin: hidden, not collapsed |
| Genotypes off as the sites-only look | The track kept the rows' height, so hiding shrank nothing |
| A second `minimized` state beside `show` | Two states for one choice |
| A one-sample VCF always records-only | No way to see the sample's zygosity |
| `genotypes: { show: false }` written per one-sample track | The band keeps its over-rows look, chip strip and no density gate, and every caller has to know |
| Chips after the tree and facet strip, or raised over the labels | The row labels draw over them, or they cover the first row |
| A header strip above the records | A strip's height on every track; a chip over the first row's marks is fine (Colin) |
| The records' chips in the strip when sectioned | `Records ×` beside `Genotypes ×`, which reads as one thing |
| A private four-rung ladder for the band | A second fit ladder drifts from the feature track's |
| The ladder spread into the display model's views | The model's `facet` is the sample facet |
| The pipeline exported from plugin-features's barrel | Layout and fit land in every product's eager closure |
| The pipeline extracted into a package now | The chain is pure, so a package later is an import rename |
| Records-only drawn through `RenderFeatureData` and the GPU path | Paint was 8 ms of the band's 550 ms |
| `growMaxHeight` for the band, the top-level one renamed | The top-level word is the grow ceiling on every display with `grow` |
| `records.compactness` (`records.displayMode` until 2026-12-14) defaulting to one value | A written `normal` over rows could not be told from the default |
| `records.tooltip` with its own `show` | Two toggles for one hover |
| `records.encoding.color` beside the cells' | Two channels would color one record twice |
