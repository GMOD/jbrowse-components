---
id: multiwaysyntenydisplay
title: MultiWaySyntenyDisplay
description: "Draws a multi-genome SyntenyTrack in a linear genome view as one lane per assembly, with ribbons joining each gene's placements in adjacent lanes."
sidebar_label: Display -> MultiWaySyntenyDisplay
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/configSchema.ts).

Draws a multi-genome `SyntenyTrack` in a linear genome view as one lane per
assembly, with ribbons joining each gene's placements in adjacent lanes.

## Example usage

A multi-genome `SyntenyTrack` listing this display first opens as lanes in
a linear genome view, each lane in its own genome's coordinates, with
ribbons connecting each gene's placements between adjacent lanes. The track
below reads an ortholog table;
[three or more genomes](/docs/config_guides/synteny_track#three-or-more-genomes)
configures alignment files too:

```js
{
  type: 'SyntenyTrack',
  trackId: 'grape_peach_cacao',
  name: 'grape/peach/cacao orthologs',
  assemblyNames: ['grape', 'peach', 'cacao'],
  adapter: {
    type: 'MCScanBlocksAdapter',
    uri: 'grape.blocks',
    genomeColumns: [
      { assemblyName: 'grape', bedLocation: 'grape.bed' },
      { assemblyName: 'peach', bedLocation: 'peach.bed' },
      { assemblyName: 'cacao', bedLocation: 'cacao.bed' },
    ],
  },
  displays: [
    {
      type: 'MultiWaySyntenyDisplay',
      displayId: 'grape_peach_cacao-MultiWaySyntenyDisplay',
    },
  ],
}
```

The same display with a curated lane order, genes colored by ortholog
cluster, and ribbons colored by percent identity:

```js
{
  type: 'SyntenyTrack',
  trackId: 'primate_synteny',
  name: 'Primate synteny',
  assemblyNames: ['hg38', 'panTro6', 'gorGor6', 'ponAbe3'],
  adapter: {
    type: 'MCScanBlocksAdapter',
    uri: 'hg38.blocks',
    genomeColumns: [
      { assemblyName: 'hg38', bedLocation: 'hg38.bed' },
      { assemblyName: 'panTro6', bedLocation: 'panTro6.bed' },
      { assemblyName: 'gorGor6', bedLocation: 'gorGor6.bed' },
      { assemblyName: 'ponAbe3', bedLocation: 'ponAbe3.bed' },
    ],
  },
  displays: [
    {
      type: 'MultiWaySyntenyDisplay',
      displayId: 'primate_synteny-MultiWaySyntenyDisplay',
      rows: { sort: ['panTro6', 'gorGor6', 'ponAbe3'] },
      encoding: { color: 'cluster' },
      ribbons: { encoding: { color: 'identity' } },
    },
  ],
}
```

## Overview

### MultiWaySyntenyDisplay - Identifier

Every MultiWaySyntenyDisplay has a unique `displayId`, a required top-level field that identifies it (not one of the config slots below).

## Related links

- **Adapter:** [BlastTabularAdapter](../blasttabularadapter)
- **Adapter:** [ChainAdapter](../chainadapter)
- **Adapter:** [DeltaAdapter](../deltaadapter)
- **Adapter:** [MashMapAdapter](../mashmapadapter)
- **Adapter:** [MCScanAnchorsAdapter](../mcscananchorsadapter)
- **Adapter:** [MCScanBlocksAdapter](../mcscanblocksadapter)
- **Adapter:** [MCScanSimpleAnchorsAdapter](../mcscansimpleanchorsadapter)
- **Adapter:** [MultiPairwiseSyntenyAdapter](../multipairwisesyntenyadapter)
- **Adapter:** [PAFAdapter](../pafadapter)
- **Adapter:** [PIFAdapter](../pifadapter)
- **State model:** [runtime API](../../models/multiwaysyntenydisplay)

## Color channels

<!-- prettier-ignore -->
| Setting | Page | `scale.type` | Preset fields |
| --- | --- | --- | --- |
| `encoding.color` | [](/docs/config/multiwaygenecolor#preset-fields) | ordinal, threshold, linear, log, symlog | `strand`, `svType`, `impact`, `gieStain`, `score` |
| `ribbons.encoding.color` | [](/docs/config/ribboncolor#preset-fields) | linear, threshold, ordinal | `mapq`, `identity`, `dnds`, `syntenicDepth`, `strand` |
| `laneTracks.marks.encoding.color` | [](/docs/config/markcolor#preset-fields) | ordinal, linear, log, symlog, threshold, identity | `strand`, `svType`, `impact`, `gieStain`, `score` |

## Config slots

Display slots go on a display entry: `"displays": [{ "type": "MultiWaySyntenyDisplay", ... }]`, or in the track's [`displayDefaults`](/docs/config_guides/tracks#configuring-displays), which routes each setting to every display of the track whose slot takes it. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-encoding">**encoding**</span><br>[MultiWayGeneEncoding](../multiwaygeneencoding) | The channels the gene glyphs paint through: `encoding.color`, their fill. |
| <span id="slot-utrs">**utrs**</span><br>[FeatureUtrs](../featureutrs) | The gene glyphs' UTR boxes, a [](/docs/config/featureutrs) object, as on the canvas gene track. Unset, a UTR takes its gene's fill, and the contrasting UTR blue where nothing sets one. |
| <span id="slot-data">**data**</span><br>[SyntenyData](../syntenydata) | What the fetch reads, a [](/docs/config/syntenydata) object: `resolution` picks a tiered file's stored tier. |
| <span id="slot-rows">**rows**</span><br>[LaneRows](../lanerows) | The lane order and the lanes drawn, which the Lanes menu, a header drag and the lane picker write. |
| <span id="slot-ribbons">**ribbons**</span><br>[MultiWayRibbons](../multiwayribbons) | The bands joining each gene's placements in adjacent lanes: `ribbons.encoding.color` paints them and `ribbons.mark.interpolate` curves their sides. |
| <span id="slot-lanegenetracks">**laneGeneTracks**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | the trackId of the gene track each lane draws, one per genome, or an entry spelling `{assembly}`, such as `{assembly}-ncbiRefSeq`, naming in each lane the track whose id has that lane's genome, or any of its aliases, written there. Plain ids outrank `{assembly}` entries, and an earlier entry outranks a later one. A lane whose genome no entry names draws the session's best-ranked annotation track for it, which on a config holding several gene sets per genome is whichever is declared first, a track added to the session only where the config has none, and never a BED track whose `geneHeuristic.enabled` is off. A named track may hold several genomes' genes, every one its `assemblyNames` lists, where no two share a contig name; where an empty `rows.kept` leaves lanes out, only the anchor lane takes that fallback, and lanes besides the anchor draw no gene names. A row whose type is no gene's, transcript's or CDS's, such as an enhancer's or a repeat's, draws nothing |
| <span id="slot-legend">**legend**</span><br>[Legend](../legend) | The color key: every lane's drawn gene colors, or the anchor lane's alone where every lane's are too many to list, and what `ribbons.encoding.color` paints — the strand colors, the identity ramp, or a column's labels — with each indel color `ribbons.indels` paints. Derived from what is on screen, so an `encoding.color` resolving to one color and a ribbon scale painting nothing key nothing. |
| <span id="slot-axis">**axis**</span><br>[MultiWayLaneAxis sub-schema](#slot-axisshow) | Each lane's coordinate ticks, at one interval shared by every lane: equal spacing between two lanes means equal bp-per-pixel, and a lane whose ticks crowd together is zoomed out. |
| <span id="slot-axisshow">**axis.show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | draw each lane's coordinate ticks, and the anchor's on its line beside each lane read against it; with this off, a hover on a lane's name is what gives the scale it is drawn at |
| <span id="slot-offscreen">**offscreen**</span><br>[SyntenyOffscreen](../syntenyoffscreen) | The marks on a lane's edge for what it matches out of view, a [](/docs/config/syntenyoffscreen) object: a gene's other match, and an alignment's other end where the ribbons are colored by category. |
| <span id="slot-labels">**labels**</span><br>[MultiWayLabels sub-schema](#slot-labelsname) | The names the display prints: each gene's, in a row under the genes, and each lane's genome. |
| <span id="slot-labelsname">**labels.name**</span><br>[FeatureNameLabel](../featurenamelabel) | Each gene's name, a [](/docs/config/featurenamelabel) object, dropped where its neighbours leave it no room. |
| <span id="slot-labelslanes">**labels.lanes**</span><br>[MultiWayLaneLabels sub-schema](#slot-labelslanesplacement) | Each lane's genome name. |
| <span id="slot-labelslanesplacement">**labels.lanes.placement**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('above', 'overlay') = <code>'above'</code> | `above` prints each genome's header on a line over its genes: its name, loci and badges, and the window's span on the anchor's; `overlay` prints it over the gene row instead and leaves out the loci, keeping a lane's strand chip, shortened to `reversed` or `flipped`, which fits 12 px more per lane |
| <span id="slot-lanetracks">**laneTracks**</span><br>[list of MultiWayLaneTrack entries](../multiwaylanetrack) | Strips of data every lane draws above its genes, top to bottom, each from that genome's own track or computed from its sequence: GC content as bars, repeats as a band of intervals, methylation as a line. Their marks are `LinearMarkDisplay`'s, drawn on one scale shared by every lane; experimental in v5 and may change. |
| <span id="slot-height">**height**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>240</code> | default height for the track |
