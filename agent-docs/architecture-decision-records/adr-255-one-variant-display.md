---
status: Accepted
summary: "The multi-sample display, records band included, is registered as `LinearVariantDisplay`; the feature-based one is retired and v4 configs re-root under `records`. Amends ADR-168, ADR-232 and ADR-254"
---

# ADR-255: One variant display

## Status

Accepted (2026-10-30). Amends ADR-168 and ADR-232. The records band is
[ADR-254](adr-254-the-multi-sample-variant-display-draws-a-stacking-records-band.md)'s.

## Context

With the records band, the multi-sample display drew everything the
feature-based one drew. Two displays on one track type left a VCF with two ways
to show its sites, every writer choosing between them, and the feature-based one
existed only where plugin-features was installed.

## Decision

- **The multi-sample model is `LinearVariantDisplay`.** What it replaced is
  declared on it (`retired.ts`): `LinearMultiSampleVariantDisplay` (an alias
  while jb2hubs and the demo configs write it), `MultiLinearVariantDisplay`, and
  `LinearVariantMatrixDisplay` with `variantLayout: 'columns'`.
- **A v4 feature-display config re-roots under `records`** through
  LinearBasicDisplay's own lift. v4's `maxHeight` drops: it was a second grow
  ceiling, dead at its default, not a band cap.
- **No plugin gate.** The model loads lazily, so the circular embed's eager
  bundle gains the retired-spelling table alone.
- **The band answers what other views ask a feature track**: search highlights,
  the Highlight row, and the breakpoint split view's `searchFeatureByID`. A
  record the band does not draw is neither boxed nor found.
- **An opening height is a volatile, not a write** (`openingHeight`,
  `openingRecordsHeight`), and `height` has no default. Writing it made an
  untouched VCF show as overridden, put a height nobody set in its share link,
  undid Reset 600 ms later and sized the track for every other view. A written
  slot wins over the volatile, which is never cleared. The cost is that a track
  nobody resized sizes itself again on each opening.
- **A track opens at the default rows height until its samples are listed**,
  so a cohort never moves the tracks below it. In the breakpoint split view it
  opens at the least height instead (`opensCompact`, 2026-12-27): its callsets
  are mostly one sample, and the taller guess moved the lower panel 340 px. A
  cohort there grows once.
- **An alignments track does the same in the breakpoint split view**
  (`openingHeight`, 2026-12-28), from its bands and the reads on screen, 100 to
  250 px, once per set of displayed regions. `grow` capped at 250 was declined:
  it moves the panels on every pan. One step sizing every row together was
  declined until slow remote files show a need for it.
- **A height set on a split view panel stays on that panel** (`panelHeight` on
  `TrackHeightMixin`, a saved display property, 2026-12-28), whether a drag, a
  launch or `applyDisplaySettings` set it. The panels opened at different
  heights over one `height` slot, so a drag on one jumped the other. A track
  copied out leaves its panel's behind (`stripTrackIds`).
- **A panel reads the `height` slot as the track was configured**
  (`statedHeight`), without the session's edits: a track dragged to 400 px in a
  linear view opened both panels at 400, mostly blank. A height typed in the
  settings editor is ignored there too, being saved the same way.
- **Every other setting stays shared**, so two drags still reach both panels:
  one that ends `grow`, through `heightMode`, and one on a cohort with its
  genotype rows hidden, through `records.height`. Copies of those per panel were
  declined.

`variantLayout: genomic | columns` stays a house word in v5; if
`ideas/waiting-on-a-call/a-site-index-x-axis-for-per-site-tracks.md` lands,
columns are an ordinal x scale and lift it.

## Rejected alternatives

| Alternative | Why not |
| --- | --- |
| The multi-sample name, with `LinearVariantDisplay` aliased to it | A reader and every v4 config write `LinearVariantDisplay` |
| Lifting the betas' top-level `displayMode`, `mark`, `labels` | Beta-only state earns no migration, and `facet` and `tooltip` are the display's own names. Reversed for `displayMode` on 2026-12-14: launch links and ggjbrowse write it, so it lifts into `records.compactness` or `records.collapsed` |
| Copying LinearBasicDisplay's menu rows onto the band | Two copies drift; the rows take a narrower host |
| Lifting v4's `maxHeight` into `records.maxHeight` | It was no band cap |
| The lane kept, turned on by default, or kept for SNPs alone | One bar where records nest is misleading on every SV view, and a mode right for one record density is two features behind one toggle |
| A default records-only height of 100 | Still fixed: a sparse window wastes it and a dense one squeezes |
| `grow` by default with no rows | Moves the track box on every pan into a denser window |
| Clearing the opening volatile on every height act | Six call sites, and Reset would re-settle at whatever window is on screen |
| Persisting the opening height without it counting as an edit | No mechanism: every config write is a delta |
| A `links` band drawing SVs as arcs (declined 2026-11-18, from captures of K562 and 1000 Genomes RHD) | Both ends of a fusion in view is the one case it wins, and the breakpoint split view row reaches that join in one click; at RHD the arcs repeated the bars and drew nothing for `<INS>`; "on when the file has breakends" would come and go on pan; a `LinearMarkDisplay` with `link` + `mate` draws the arcs. Reopens on a breakend-only callset (GRIDSS, SvABA) with genotype rows worth keeping, whose arcs carry spans the band's points cannot, or on a request for arcs beside genotype rows. Its smallest shape is `links: { show, height }`, one arc per mated breakend pair with both feet in view |

## Consequences

- Show/hide rows (pin, show only, hide) are not on the band: hiding a record
  would take it out of the cells, a worker-side filter
  (`ideas/ready/give-the-multi-sample-variant-display-a-hide-this-feature-item.md`).
- A v4 `color1` lands as `encoding.color.value`, which paints the alt genotype
  cells of a sampled VCF too.
- A cohort VCF opened with no display chosen fetches genotypes;
  `genotypes: { show: false }` reads none.
- A plugin extending `LinearMultiSampleVariantDisplay` by name extends nothing
  (PLUGIN_ABI_STABILITY.md).
