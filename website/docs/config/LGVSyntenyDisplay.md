---
id: lgvsyntenydisplay
title: LGVSyntenyDisplay
description: "Draws a SyntenyTrack's alignments in a linear genome view, stacked and colored the way an alignments display draws reads."
sidebar_label: Display -> LGVSyntenyDisplay
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/LGVSyntenyDisplay/configSchemaF.ts).

Draws a `SyntenyTrack`'s alignments in a linear genome view, stacked and
colored the way an alignments display draws reads. It has the alignments
display's bands and settings but the junctions band, the `junction` filter
fields, `pileup.bases` and `modifications`: a synteny block has no introns,
basecaller tags or qualities.

## Example usage

Shows a `SyntenyTrack`'s alignments in a plain linear view (rather than the
two-row synteny view). Same track config as a synteny track — just pick this
display type:

```js
{
  type: 'SyntenyTrack',
  trackId: 'hg38_vs_mm10',
  name: 'hg38 vs mm10',
  assemblyNames: ['hg38', 'mm10'],
  adapter: {
    type: 'PAFAdapter',
    uri: 'https://example.com/hg38_vs_mm10.paf',
    queryAssembly: 'hg38',
    targetAssembly: 'mm10',
  },
  displays: [
    {
      type: 'LGVSyntenyDisplay',
      displayId: 'hg38_vs_mm10-LGVSyntenyDisplay',
    },
  ],
}
```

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
- **State model:** [runtime API](../../models/lgvsyntenydisplay)
- **Base config:** [BaseLinearAlignmentsDisplay](../baselinearalignmentsdisplay)

## Color channels

<!-- prettier-ignore -->
| Setting | Page | `scale.type` | Preset fields |
| --- | --- | --- | --- |
| `encoding.color` | [](/docs/config/lgvsyntenycolor#preset-fields) | ordinal, linear, threshold | `strand`, `mapq`, `firstOfPairStrand`, `insertSizeAndOrientation`, `mateRefName` |

## Config slots

Display slots go on a display entry: `"displays": [{ "type": "LGVSyntenyDisplay", ... }]`, or in the track's [`displayDefaults`](/docs/config_guides/tracks#configuring-displays), which routes each setting to every display of the track whose slot takes it. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-data">**data**</span><br>[SyntenyData](../syntenydata) | What the fetch reads, a [](/docs/config/syntenydata) object: `resolution` picks a tiered file's stored tier. |
| <span id="slot-encoding">**encoding**</span><br>[LGVSyntenyEncoding](../lgvsyntenyencoding) | The alignments displays' `encoding` with `color` painting `strand` while it names neither a field nor a constant, where the base display paints the plain fill. |
| <span id="slot-coverage">**coverage**</span><br>[LGVSyntenyCoverage](../lgvsyntenycoverage) | The alignments displays' `coverage` band with `show` defaulting to off: a synteny track hides the coverage histogram unless asked. |
| <span id="slot-pileup">**pileup**</span><br>[LGVSyntenyPileup](../lgvsyntenypileup) | The alignments displays' `pileup` band with `collapsed` defaulting to on: one row per facet section. |
| <span id="slot-sort">**sort**</span><br>[LGVSyntenySort](../lgvsyntenysort) | The row order, with `length` the default so big syntenic blocks cluster at the top; a string is the `field`. |
| <span class="slot-group">Inherited from [BaseLinearAlignmentsDisplay](../baselinearalignmentsdisplay)</span> | <span class="slot-group-count">9 slots</span> |
| <span id="slot-height">**height**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | Starting height in pixels for the bands together; heightMode decides what a pileup deeper than this does. Unset, the track opens at 250 with the pileup shown and at 100 with it hidden, and showing or hiding the pileup from the menu writes the height it had, so the toggle never resizes the track. In a breakpoint split view an unset height opens at what the reads on screen need, from 100 up to 250, decided once per place the view opens on, a height dragged or stated on a panel stays on that panel, and a height the session set elsewhere is ignored, as is the one the pileup toggle writes, so hiding the pileup gives the room back |
| <span id="slot-unit">**unit**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('read', 'chain') = <code>'read'</code> | The unit one row draws: a read, or a chain, which is a read, its mate and its split segments rather than a UCSC chain file's alignment (the "View as pairs/link supplementary alignments" menu row). A chain paints its reads by insertSizeAndOrientation while encoding.color names no field and pileup.bases draws no layer |
| <span id="slot-filter">**filter**</span><br>[list of FieldPredicate entries](../fieldpredicate) | The alignments drawn, a list of [](/docs/config/fieldpredicate) entries every one of which must hold. The flags, `mapq` and tags decide which reads count, so coverage, the junction arcs and the insert-size colors count only the reads they pass: `flags.UNMAP` and the other samtools flag names, `mapq` (MAPQ 255, none reported, passes a floor), and `tags.HP` and any other tag. `name` and the read categories pick which of those reads the pileup, the arcs, the consensus and an export draw, and leave coverage whole: `spliced` per alignment, and `svSignal`, `alone` and `split` over a read, its mate and its split segments together, each taking `equal: true` or `false`. The `facet` read fields `pairOrientation`, `pairing`, `svKind`, `firstOfPairStrand` (`1` or `-1`), `mateRefName`, `alignedRefNames` and `mateAssembly` pick drawn reads too, each read by the section a facet by read files it under (`svKind` by its whole chain's), with `equal` or `oneOf` of their values, or `valid: false` for the reads with none; `alignedRefNames`, the references every alignment of the read's chain is on (its split pieces, and a pair's both mates), passes when any of them does, so an entry each for `chr9` and `chr22` keeps a split read aligned to both and a pair with a mate on each; a read's strand is `flags.REVERSE`. A facet on a category gives its own coverage. `junction.reads`, `junction.canonical` (a junction other than a splice reads no motif and counts as canonical, so `equal: false` hides it), `junction.class` (`splice`, `deletion`, `duplication`, `inversion` or `translocation`) and `junction.source` (`gap` for a CIGAR `N` or a `D` of 50 bp or more inside one record, `split` for a join between a split read's segments) and `junction.splitFraction` (a split junction's reads over the deepest coverage at the bases either side of its two breakpoints; any other junction, or one with neither breakpoint fetched, carries none and passes) test the junctions band's arcs, each on its own, on LinearAlignmentsDisplay only, since LGVSyntenyDisplay has no junctions band. `connection.interchrom`, `connection.offscreen` and `breakpoint.reads` test the connections the arcs, the read cloud and the connectors draw.<br><br>A written list merges with the defaults by field: unmapped, QC-failed and duplicate reads out (`flags.UNMAP`, `flags.QCFAIL` and `flags.DUP` `equal: false`), `junction.reads` and `breakpoint.reads` at least 2, and `junction.splitFraction` at least 0.01. An entry replaces the defaults for the field it names, and an entry naming a field with no test, such as `{ field: "flags.DUP" }`, only removes them. |
| <span id="slot-facet">**facet**</span><br>[AlignmentsFacet](../alignmentsfacet) | In-track stacked grouping, one labelled section per value: a read dimension (`strand`, `firstOfPairStrand`, `pairOrientation`, `pairing`, `split`, `spliced`, `svKind`, `mapq`, `mateRefName`, `alignedRefNames` (one section per set of references, `chr22 + chr9`), `mateAssembly`), a tag (`tags.HP`), or any other field. `{ field: "tags.HP", sort: ["2", "1"] }` stacks the listed values first. `mateRefName` and `alignedRefNames` name a read's references as the assembly does, whatever the file calls them. |
| <span id="slot-legend">**legend**</span><br>[HiddenLegend](../hiddenlegend) | The display's key: `show`, off by default. |
| <span id="slot-readconnections">**readConnections**</span><br>[ReadConnections](../readconnections) | The connections between mates and split segments: `show` (default off), `mark` (`link`, the arcs, or `rule`, the read cloud), `height`, `placement`, `encoding` (`strokeWidth`) and `ordinaryPairs`; the `connection` and `breakpoint` filter fields filter the connections drawn. |
| <span id="slot-tooltip">**tooltip**</span><br>[ReadTooltip](../readtooltip) | The read hover's first line, a [](/docs/config/readtooltip) object: the `field` it reads off each read. A bare string is the field. |
| <span id="slot-heightmode">**heightMode**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('fixed', 'grow', 'fit') = <code>'fixed'</code> | Track-sizing strategy — how the track responds when there are more reads than fit (the menu sets `fit` from "Read height → Fit to track height" and `grow` from "Advanced → Track height → Grow the track"). `fixed` (the default) keeps `pileup.mark.height` and scrolls; `grow` expands the track to show every read at that height; `fit` squeezes reads so every uncollapsed section fills the display without scrolling |
| <span id="slot-growmaxheight">**growMaxHeight**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>800</code> | Ceiling in pixels for the "Grow the track" sizing mode; a pileup deeper than this grows to the ceiling and scrolls the rest. Does not apply to the fixed or fit modes, and does not limit how much is laid out (see pileup.maxLayoutHeight)<br>_advanced_ |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `maxFeatureScreenDensity` | ignored |
| `maxDisplayedBpPerPx` | ignored |
| `fetchSizeLimit` | ignored |
| `mouseover` | moved to `tooltip.field` |
| `jexlFilters` | ignored |
| `colorBy` | moved to `encoding.color.field` |
| `pileupDisplay` | moved to `pileup.mark.height`, `pileup.maxLayoutHeight` |
| `snpCoverageDisplay` | moved to `coverage.encoding.y.scale.domainMin`, `coverage.height` |
| `defaultRendering` | ignored |
| `colorScheme` | ignored |
| `scaleType` | moved to `coverage.encoding.y.scale.type` |
| `autoscale` | moved to `coverage.encoding.y.scale.fenceQuantile` |
| `minScore` | moved to `coverage.encoding.y.scale.domainMin` |
| `maxScore` | moved to `coverage.encoding.y.scale.domainMax` |
| `numStdDev` | ignored |
| `inverted` | ignored |
| `multiTicks` | ignored |
| `jitter` | ignored |
| `lineWidth` | moved to `readConnections.encoding.strokeWidth.value` |
| `featureHeight` | moved to `pileup.mark.height` |
| `maxHeight` | moved to `pileup.maxLayoutHeight` |
| `hideSmallIndels` | ignored |
| `hideMismatches` | moved to a current slot |
| `mismatchAlpha` | moved to `pileup.mismatches.encoding.opacity.field`, `pileup.mismatches.encoding.opacity.value` |
| `hideLargeIndels` | ignored |
| `minSubfeatureWidth` | ignored |
| `renderers` | moved to `pileup.mark.height`, `pileup.maxLayoutHeight`, `pileup.mismatches.encoding.opacity.field`, `pileup.mismatches.encoding.opacity.value`, `pileup.mismatches.show` |
| `showLegend` | moved to `legend.show` |
| `colorBySetting` | moved to `encoding.color.field` |
| `filterBy` | moved to `filter` |
| `filterBySetting` | moved to `filter` |
| `sortedBy` | moved to `sort.field`, `sort.pos`, `sort.refName` |
| `trackMaxHeight` | moved to `pileup.maxLayoutHeight` |
| `snpCovHeight` | moved to `coverage.height` |
| `hideMismatchesSetting` | moved to `pileup.mismatches.show` |
| `showSoftClipping` | moved to `pileup.softclips.show` |
| `drawInter` | moved to `filter` |
| `drawLongRange` | moved to `filter` |
| `drawCloud` | moved to `pileup.show`, `readConnections.mark`, `readConnections.show`, `unit` |
| `drawSingletons` | moved to `filter` |
| `drawProperPairs` | moved to `readConnections.ordinaryPairs.show` |
| `scale` | moved to `coverage.encoding.y.scale.type` |
| `constraints` | moved to `coverage.encoding.y.scale.domainMax`, `coverage.encoding.y.scale.domainMin` |
| `displayCrossHatches` | moved to `coverage.encoding.y.axis.grid` |
| `minArcScore` | moved to `filter` |
| `showInterbaseCounts` | moved to `coverage.interbase.show` |
| `showInterbaseIndicators` | moved to `coverage.interbase.show` |
| `PileupDisplay` | moved to `coverage.show`, `encoding.color.field`, `pileup.maxLayoutHeight`, `pileup.show`, `readConnections.show`, `unit` |
| `SNPCoverageDisplay` | moved to `coverage.encoding.y.axis.grid`, `coverage.encoding.y.scale.type`, `coverage.show`, `pileup.show`, `readConnections.show`, `unit` |
| `lowerPanelType` | moved to `pileup.show`, `readConnections.show`, `unit` |
