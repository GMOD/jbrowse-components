---
status: Accepted
summary: "A `MultiWaySyntenyDisplay` lane is a list of grammar layers drawn through its frame, not a host of nested tracks; stage 1 prints gene names behind `showGeneLabels`, and stage 2 moves gene glyphs onto `encodeFeatures`"
---

# ADR-180: A multi-way lane is a layer list under its frame

## Status

Accepted (2026-09-26). Every lane prints gene names, fit-or-drop.

## Context

A lane hand-packs its genes into `featureGlyphMarks` buffers in
`buildLaneCells`: rects, lines, arrows and a placement box where no gene covers
a group. It prints no names, so a reader of a 40-lane star names a gene only by
hovering it. It hosts one annotation, so a second row of data on a genome has
only the escape hatches: open that genome in its own LGV, or launch a
`LinearSyntenyView`.

The collection turned down letting a lane host tracks, because a per-lane
container of real displays is `MultiLGVSyntenyDisplay` again (~4,000 lines,
deleted in `884a126861`). That pricing is right for nested displays. It does not
apply to marks: the frame `{contig, flipped, rung, pivot}` is already an affine
map from a lane's bp to the stack's px, which is a coordinate stage in the
grammar's sense, and a layer drawn through it needs no view, layout or fetch
lifecycle of its own.

## Decision

- **A lane is a list of layers, each a source plus marks, drawn through the
  lane's frame.** The lane's genes are its first layer, their names its second;
  a later layer is any feature adapter with a `marks` spec, declared in config.
- **Names are on by default on every lane** (`showGeneLabels`, "Show gene
  labels" under Show). They sit in a row under the glyphs, which adds
  `geneLabelRowPx` to each lane's band and to the pitch floor.
- **They decimate as the feature track does, then slide.** A name stays only
  where its neighbours' edges leave room for it (`keepFeatureLabel`, factor 1).
  It starts at the left edge of its gene's widest drawn piece, since the glyph
  cuts a gene at each hole. Where another name holds that slot, it slides right
  along its own gene to the first free one and drops only when none is left
  (`slideToFreeSlots`). A hovered or clicked name places first, then the one
  with the least room to slide. The label is the `text` slot, a field or jexl
  expression spelt as the mark display's `encoding.text`, and unset it is
  `getFeatureName`, the feature track's own name-else-ID. A placement box
  prints the name its table gives the gene.
- **Screen and export share one placement**, `laneGeneLabels`: DOM text through
  `FloatingText` on screen, `SvgHaloText` in the figure.

The placement moves a blocked name right along its own gene, and drops it only
where no free slot is left. It places the tightest fit first, so a gene inside
another (GSTT2 inside GSTT3P) keeps its name beside the outer one's. It orders
names by their room in px, which a pan changes only at the screen edges, so
names hold still under pan as
[collapsed-mode-labels](../ideas/waiting-on-a-call/collapsed-mode-labels.md)
requires.

### Lane tracks draw the mark grammar

A lane track draws through the mark display's own mark list, not a bar-only
path.

- **One drawing path.** `buildLensedMarkList` reads a host's payload and
  render state through two lenses; the mark display passes its own as they
  are. The lane
  list is derived from config, the stack's marks then one mark per lane track
  mark indexed flat across the entries, so pass ids never collide. Bar, line,
  point, rule and rect draw; a rect with no `y` fills the strip, or its row,
  the row count the most any lane packs. `text` (a DOM label layer) and `link`
  (it spans the view; a strip has no second frame) are not drawn and are said
  in the notices; both are additive.
- **Cells are one per (lane, entry, piece)**, a mark outside its zoom range at
  the lane's own zoom left out at cell build, since each lane has its own
  bpPerPx and render-core's `enabled` sees one frame.
- **Each strip is clipped by the backend** (`blockBand`: a scissor on the GPU,
  a clip on Canvas2D and in the export).
- **The y scale is the entry's** `encoding.y.scale` and `origin`, spelled as
  the mark display's, resolved the way it resolves its own over the visible
  values unioned across lanes. It starts at a 0.99 fence, the wiggle display's,
  so one spike in 40 lanes does not flatten the rest, and at `zero`, since a
  strip draws no axis to show a cut-off bar, so a GC band's bars start at 0.
  No per-lane y: it defeats comparison, and Vega-Lite's `resolve` can add it.
  The entry declares the scale's members a strip honors and no more: no
  `share` (the scale is the entry's own lanes'), and no axis, grid or rules, so
  no default such as `axis.show` is frozen before a strip draws one.
- **`adapter` is `fromSequence`** (no lift, beta-only), taking adapters that
  declare `COMPUTES_FROM_REFERENCE`: GC content and the three reference scans.
  `READS_REFERENCE` also admits BAM, CRAM and `MultiWiggleAdapter`, which read
  one file at every lane's coordinates. Another type is said in the notices and
  by `jbrowse validate`, not refused by the schema, since a schema throw fails
  the whole config load. Hub star lanes arrive with no session track, so a
  source computed from the lane's own sequence is the one they can draw.
- **Hover and legend are the mark display's**: `findMarkHit` over the strip,
  its `MarkTooltip`, `selectEncodedFeature` with the request each held lane
  track keeps, a Flatbush built on the first hover that reaches a layer, and
  `buildMarkLegend` keys.
- **One fetch rule** (2027-01-01). A strip reads two and a half to four screens
  of its lane under the byte gate a gated display uses, `fetchSizeLimit` and
  `forceLoad` being the entry's. It replaced a 5 Mb cap on `fromSequence`
  alone, which stopped the anchor at 1.1 Mb and mates at 2, and left a BAM
  ungated. The region holds as many grid cells at every pan: one that grew and
  shrank across a grid line had the gate refuse and draw a strip along one pan.
- **Nothing stands over the data** (2027-01-01). The key row names the strips
  and their ranges. A blank strip prints why in its own band, where titles on
  the anchor lane hid a GC peak and its first motif sites.
- **What a strip cannot draw has one source**, `laneTrackRules.ts` beside the
  mark display's rule list: notices, `plotProblems`, the session summary and
  `jbrowse validate` read it.
- **Cut**: a one-track PanSN source, until a fixture proves refName prefixes
  rename.

Over 40 lanes by 3 entries (`benches/multiwayLaneTrackFrame.bench.ts`), the
mark list keeps 120 draw calls and the GPU main-thread frame moved from 0.78 to
0.93 ms, so three marks of different kinds cost what three bars do.

## Consequences

- **The gene row stays its own slot** (2027-01-01). Stage 2 was to fold
  `laneGeneTracks` into `laneTracks` as its first entry. The row has an
  annotation fallback, a transcript rule, cluster colors and the ribbons' feet,
  none of which an entry has, and it takes its track's `filter`. A second gene
  set is a strip, drawn as boxes until someone needs a gene mark.
- Stage 2 moves the gene glyphs and the placement boxes onto `encodeFeatures`,
  gated on measuring the encoder at 40 lanes, since ADR-114 measured the
  encoder at 3.11x<!--m:canvas-packer-vs-encoder.encode.vsPack--> canvas's
  packer. The measurement below finds the encoder's
  floor at a third of this display's packer. Only a named record draws a box
  already:
  an alignment record no gene covers names no gene to stand in for.
- Extra layers cost one fetch per lane each; the synced per-lane LGV (route 4)
  stays the drill-down for anything a mark list cannot say.
- The name row makes every lane taller by 12 px with names on, so a stack that
  was just above the pitch floor now scrolls.

## Measured

The lane cells' hand packer, `buildLaneCells`, against the same rects, intron
lines and arrows through `flatten` and `encodeFeatures`
(`plugins/linear-comparative-view/benches/multiwayLaneEncode.bench.ts`, 40
lanes):

<!-- BEGIN GENERATED MEASUREMENT multiway-lane-encode -->

_Generated by `pnpm autogen` — edit the source, not this block._

| genes per lane | arm          | primitives |    wall | per primitive (ns) | vs pack |
| -------------: | ------------ | ---------: | ------: | -----------------: | ------: |
|             60 | geometry     |     40,800 |   7.2ms |                176 |   0.67x |
|             60 | pack         |     40,800 |  10.7ms |                262 |   1.00x |
|             60 | pack-control |     40,800 | 10.74ms |                263 |   1.00x |
|             60 | encode       |     40,800 |  3.54ms |                 87 |   0.33x |
|            400 | geometry     |    272,000 |  50.5ms |                186 |   0.66x |
|            400 | pack         |    272,000 |  76.5ms |                281 |   1.00x |
|            400 | pack-control |    272,000 |  76.4ms |                281 |   1.00x |
|            400 | encode       |    272,000 |  20.3ms |                 75 |   0.27x |


<!-- END GENERATED MEASUREMENT multiway-lane-encode -->

- **The encoder's floor costs a third of the hand packer**, the opposite of
  canvas's 3.11x<!--m:canvas-packer-vs-encoder.encode.vsPack-->. The packers
  differ: `buildLaneCells` projects every gene through its lane's frame in
  JavaScript (`geometry`, two thirds of its time), which the frame as a
  coordinate stage would take to the GPU.
- **The row is a floor.** It leaves the strand row, the UTR height, the arrow
  width, the hit list and the cluster claims unwritten, so the port costs more
  than the row says, and the claims and hits stay main-thread work either way.

## Rejected alternatives

A layer names one track per genome by listing its id per lane, or by an
`{assembly}` entry each lane fills with its own names (`laneTrackIds`). Declined
for that per-lane lookup:

- **A `jexl:` callback over `assembly`.** It makes the whole slot one expression,
  so a plain id no longer outranks the pattern, and Edit plot shows an
  expression where it showed ids.
- **A structured object, `{ field: 'assembly', … }`.** `field` reads a value off a
  datum in the encoding vocabulary, and building an id from one still needs a
  template inside the object.
- **Selecting tracks by `category` or `name`.** Only a trackId is unique, so a
  genome with two GC tracks would leave the lane to guess.
- **A templated `adapter.uri`.** `fromSequence` (`adapter` in the betas) is a
  template that reads the lane's sequence, and a file path spells the host's
  name for a genome, not the lane's.

Declined for strips (2027-01-01), after three reviews of what a row can hold:

- **Collapsing a strip in the lanes with nothing for it.** Every lane has one
  pitch, which the lane capacity is worked out from, and no figure asked. The
  band says why it is empty.
- **The lane's name as a field marks filter on.** It was meant to split a cohort
  VCF over haplotype lanes, whose records are in the anchor's bases and need
  lifting first. A mark can already filter on `refName`.
- **A y scale per lane, two files in one strip, strips under the genes.** The
  first defeats the comparison, `MultiWiggleAdapter` covers the second for
  numbers, and nothing needed the third.

Declined for the slot's name (2026-11-17), which became `laneTracks` at
v5.0.0's freeze (2026-12-14) after being `laneLayers` in the betas. An entry is
one track drawn in every lane, named per genome by trackId, so `laneTracks` says
what the user writes, and sits beside `laneGeneTracks`. Beta-only, so no lift; jb2hubs' hosted
star tracks write the slot and respell on their side.

- **`layers`.** An entry stacks in its own `height` px of each lane, and its
  `marks` are what superimpose, which is Vega-Lite's `layer`, so the bare word
  names the level below.
- **`bands`.** It describes the layout, not what the user writes, and the
  config already spends the word: an alignments band is a config object with
  its own `show`, `height` and `placement` (ADR-231), and a facet bands the
  rows (ADR-247).
