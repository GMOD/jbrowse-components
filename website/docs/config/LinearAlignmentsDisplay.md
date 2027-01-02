---
id: linearalignmentsdisplay
title: LinearAlignmentsDisplay
description: "Draws the reads of an AlignmentsTrack as a stack of bands: the coverage histogram with the junction arcs over it, the read connections, and the pileup."
sidebar_label: Display -> LinearAlignmentsDisplay
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `alignments` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/alignments/src/LinearAlignmentsDisplay/configSchema.ts).

Draws the reads of an `AlignmentsTrack` as a stack of bands: the coverage
histogram with the junction arcs over it, the read connections, and the
pileup. Each band is one object, `coverage`, `junctions`, `readConnections`
and `pileup`, holding whether it draws and its height; the settings every
band shares sit beside them: `filter`, one list of the read, junction and
connection tests, `unit`, `facet`, `sort`, `encoding` and `legend`.

## Example usage

Minimal BAM track — no display override needed for defaults. See the
[alignments track guide](/docs/config_guides/alignments_track) for all
adapter and display options:

```js
{
  type: 'AlignmentsTrack',
  trackId: 'ngs_reads',
  name: 'NGS reads',
  assemblyNames: ['hg38'],
  adapter: { type: 'BamAdapter', uri: 'https://example.com/sample.bam' },
}
```

CRAM colored by CpG methylation (modBAM MM/ML tags). The `displayDefaults`
object shorthand applies settings without spelling out the display `type` or
`displayId` — equivalent to `displays: [{ type: 'LinearAlignmentsDisplay',
displayId: '...', pileup: ... }]`. See
[configuring displays](/docs/config_guides/tracks#configuring-displays):

```js
{
  type: 'AlignmentsTrack',
  trackId: 'methylation',
  name: 'Methylation',
  assemblyNames: ['hg38'],
  adapter: { type: 'CramAdapter', uri: 'https://example.com/sample.cram' },
  displayDefaults: {
    pileup: {
      bases: {
        show: true,
        encoding: { color: 'modifications' },
        unmodified: { show: true },
      },
    },
  },
}
```

Long reads — taller track, split/chimeric reads connected by arcs, each
segment colored by its own mapping strand:

```js
{
  type: 'AlignmentsTrack',
  trackId: 'long_reads',
  name: 'Long reads',
  assemblyNames: ['hg38'],
  adapter: { type: 'BamAdapter', uri: 'https://example.com/longreads.bam' },
  displayDefaults: {
    height: 400,
    unit: 'chain',
    readConnections: { show: true },
  },
}
```

RNA-seq — junction arcs placed to avoid crossings, labelled with their read
counts, keeping only splices of five reads or more with a canonical motif:

```js
{
  type: 'AlignmentsTrack',
  trackId: 'rnaseq',
  name: 'RNA-seq',
  assemblyNames: ['hg38'],
  adapter: { type: 'BamAdapter', uri: 'https://example.com/rnaseq.bam' },
  displayDefaults: {
    coverage: { height: 80 },
    junctions: { placement: 'auto', labels: { show: true } },
    filter: [
      { field: 'junction.reads', gte: 5 },
      { field: 'junction.canonical', equal: true },
      { field: 'junction.class', equal: 'splice' },
    ],
  },
}
```

## Related links

- **Adapter:** [BamAdapter](../bamadapter)
- **Adapter:** [CramAdapter](../cramadapter)
- **Adapter:** [HtsgetBamAdapter](../htsgetbamadapter)
- **Adapter:** [SamAdapter](../samadapter)
- **State model:** [runtime API](../../models/linearalignmentsdisplay)
- **Base config:** [BaseLinearAlignmentsDisplay](../baselinearalignmentsdisplay)

## Color channels

<!-- prettier-ignore -->
| Setting | Page | `scale.type` | Preset fields |
| --- | --- | --- | --- |
| `encoding.color` | [](/docs/config/alignmentscolor#preset-fields) | ordinal, linear, threshold | `strand`, `mapq`, `firstOfPairStrand`, `insertSizeAndOrientation`, `mateRefName` |

## Config slots

Display slots go on a display entry: `"displays": [{ "type": "LinearAlignmentsDisplay", ... }]`, or in the track's [`displayDefaults`](/docs/config_guides/tracks#configuring-displays), which routes each setting to every display of the track whose slot takes it. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-pileup">**pileup**</span><br>[ReadsPileup](../readspileup) | The stacked reads, with the per-base layer drawn over them, whatever fills them: `bases: { show: true, encoding: { color: "modifications" } }`, `"bisulfite"`, `"baseQuality"` or `"base"`. |
| <span id="slot-junctions">**junctions**</span><br>[Junctions](../junctions) | The splice-junction arcs, drawn in the coverage band: `show`, `height`, `placement` and `labels`; the `junction` filter fields filter the junctions drawn. |
| <span id="slot-normalinsertsize">**normalInsertSize**</span><br>[NormalInsertSize](../normalinsertsize) | The insert sizes a proper pair counts as `normal`, from `min` to `max` bp: shorter is `short`, longer `long`, under `insertSizeAndOrientation`, on the reads, the connections and the hover alike. Unset, each region's band is sampled from its pairs. |
| <span id="slot-fetchsizelimit">**fetchSizeLimit**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>1000000</code> | bytes a region may fetch before the display asks first. A limit written here wins over the adapter's own `fetchSizeLimit`; at this default, the adapter's applies where it has one<br>_advanced_ |
| <span id="slot-forceload">**forceLoad**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | Declarative equivalent of the "Force load" button on the "too much data" banner: when true the display always renders, however large the region or dense the features. Off by default (the gate guards against huge downloads). Set it on a view with no user interaction, such as an embedded or notebook view or a screenshot, where the region is known and should draw without a click.<br>_advanced_ |
| <span class="slot-group">Inherited from [BaseLinearAlignmentsDisplay](../baselinearalignmentsdisplay)</span> | <span class="slot-group-count">12 slots</span> |
| <span id="slot-height">**height**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | Starting height in pixels for the bands together; heightMode decides what a pileup deeper than this does. Unset, the track opens at 250 with the pileup shown and at 100 with it hidden, and showing or hiding the pileup from the menu writes the height it had, so the toggle never resizes the track. In a breakpoint split view an unset height opens at what the reads on screen need, from 100 up to 250, decided once per place the view opens on, a height dragged or stated on a panel stays on that panel, and a height the session set elsewhere is ignored, as is the one the pileup toggle writes, so hiding the pileup gives the room back |
| <span id="slot-unit">**unit**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('read', 'chain') = <code>'read'</code> | The unit one row draws: a read, or a chain, which is a read, its mate and its split segments rather than a UCSC chain file's alignment (the "View as pairs/link supplementary alignments" menu row). A chain paints its reads by insertSizeAndOrientation while encoding.color names no field and pileup.bases draws no layer |
| <span id="slot-filter">**filter**</span><br>[list of FieldPredicate entries](../fieldpredicate) | The alignments drawn, a list of [](/docs/config/fieldpredicate) entries every one of which must hold. The flags, `mapq` and tags decide which reads count, so coverage, the junction arcs and the insert-size colors count only the reads they pass: `flags.UNMAP` and the other samtools flag names, `mapq` (MAPQ 255, none reported, passes a floor), and `tags.HP` and any other tag. `name` and the read categories pick which of those reads the pileup, the arcs, the consensus and an export draw, and leave coverage whole: `spliced` per alignment, and `svSignal`, `alone` and `split` over a read, its mate and its split segments together, each taking `equal: true` or `false`. The `facet` read fields `pairOrientation`, `pairing`, `svKind`, `firstOfPairStrand` (`1` or `-1`), `mateRefName`, `alignedRefNames` and `mateAssembly` pick drawn reads too, each read by the section a facet by read files it under (`svKind` by its whole chain's), with `equal` or `oneOf` of their values, or `valid: false` for the reads with none; `alignedRefNames`, the references every alignment of the read's chain is on (its split pieces, and a pair's both mates), passes when any of them does, so an entry each for `chr9` and `chr22` keeps a split read aligned to both and a pair with a mate on each; a read's strand is `flags.REVERSE`. A facet on a category gives its own coverage. `junction.reads`, `junction.canonical` (a junction other than a splice reads no motif and counts as canonical, so `equal: false` hides it), `junction.class` (`splice`, `deletion`, `duplication`, `inversion` or `translocation`) and `junction.source` (`gap` for a CIGAR `N` or a `D` of 50 bp or more inside one record, `split` for a join between a split read's segments) and `junction.splitFraction` (a split junction's reads over the deepest coverage at the bases either side of its two breakpoints; any other junction, or one with neither breakpoint fetched, carries none and passes) test the junctions band's arcs, each on its own, on LinearAlignmentsDisplay only, since LGVSyntenyDisplay has no junctions band. `connection.interchrom`, `connection.offscreen` and `breakpoint.reads` test the connections the arcs, the read cloud and the connectors draw.<br><br>A written list merges with the defaults by field: unmapped, QC-failed and duplicate reads out (`flags.UNMAP`, `flags.QCFAIL` and `flags.DUP` `equal: false`), `junction.reads` and `breakpoint.reads` at least 2, and `junction.splitFraction` at least 0.01. An entry replaces the defaults for the field it names, and an entry naming a field with no test, such as `{ field: "flags.DUP" }`, only removes them. |
| <span id="slot-facet">**facet**</span><br>[AlignmentsFacet](../alignmentsfacet) | In-track stacked grouping, one labelled section per value: a read dimension (`strand`, `firstOfPairStrand`, `pairOrientation`, `pairing`, `split`, `spliced`, `svKind`, `mapq`, `mateRefName`, `alignedRefNames` (one section per set of references, `chr22 + chr9`), `mateAssembly`), a tag (`tags.HP`), or any other field. `{ field: "tags.HP", sort: ["2", "1"] }` stacks the listed values first. `mateRefName` and `alignedRefNames` name a read's references as the assembly does, whatever the file calls them. |
| <span id="slot-sort">**sort**</span><br>[AlignmentsSort](../alignmentssort) | The pileup's row order by one `field`: a whole-window order (`position`, `length`, `spliced`, `split`, `svSignal`) or a column sort at one base (`{ field: "strand", pos, refName }`). |
| <span id="slot-encoding">**encoding**</span><br>[AlignmentsEncoding](../alignmentsencoding) | The channels the reads paint through: `encoding.color`, the read fill. |
| <span id="slot-legend">**legend**</span><br>[HiddenLegend](../hiddenlegend) | The display's key: `show`, off by default. |
| <span id="slot-coverage">**coverage**</span><br>[CoverageBand](../coverageband) | The coverage histogram band: `show`, `height` (default 45), `encoding.y`, its depth axis, and the `interbase` and `alleles` layers, each with a `show` and a `filter`; `alleles.filter` floors each allele segment's share of its position's depth, distinct from the pileup's read-count floor. The read cloud's insert-size axis is a fixed log scale no setting reaches. |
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
| `mouseover` | moved to `tooltip.field` |
| `jexlFilters` | ignored |
| `colorBy` | moved to `encoding.color.field`, `pileup.bases.encoding.color.field`, `pileup.bases.show` |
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
| `drawCloud` | moved to `pileup.show`, `readConnections.mark`, `readConnections.show`, `unit` |
| `showLegend` | moved to `legend.show` |
| `colorBySetting` | moved to `encoding.color.field`, `pileup.bases.encoding.color.field`, `pileup.bases.show` |
| `filterBy` | moved to `filter` |
| `filterBySetting` | moved to `filter` |
| `sortedBy` | moved to `sort.field`, `sort.pos`, `sort.refName` |
| `trackMaxHeight` | moved to `pileup.maxLayoutHeight` |
| `snpCovHeight` | moved to `coverage.height` |
| `hideMismatchesSetting` | moved to `pileup.mismatches.show` |
| `showSoftClipping` | moved to `pileup.softclips.show` |
| `drawInter` | moved to `filter` |
| `drawLongRange` | moved to `filter` |
| `drawSingletons` | moved to `filter` |
| `drawProperPairs` | moved to `readConnections.ordinaryPairs.show` |
| `scale` | moved to `coverage.encoding.y.scale.type` |
| `constraints` | moved to `coverage.encoding.y.scale.domainMax`, `coverage.encoding.y.scale.domainMin` |
| `displayCrossHatches` | moved to `coverage.encoding.y.axis.grid` |
| `showArcs` | moved to `junctions.show` |
| `minArcScore` | moved to `filter` |
| `showInterbaseCounts` | moved to `coverage.interbase.show` |
| `showInterbaseIndicators` | moved to `coverage.interbase.show` |
| `PileupDisplay` | moved to `coverage.show`, `encoding.color.field`, `junctions.show`, `pileup.maxLayoutHeight`, `pileup.show`, `readConnections.show`, `unit` |
| `SNPCoverageDisplay` | moved to `coverage.encoding.y.axis.grid`, `coverage.encoding.y.scale.type`, `coverage.show`, `junctions.show`, `pileup.show`, `readConnections.show`, `unit` |
| `lowerPanelType` | moved to `pileup.show`, `readConnections.show`, `unit` |
