---
id: baselinearalignmentsdisplay
title: BaseLinearAlignmentsDisplay
description: "The slots LinearAlignmentsDisplay and LGVSyntenyDisplay share: the coverage, pileup and read connection bands, and the filter, unit, facet, sort, encoding and legend every band reads."
sidebar_label: Display -> BaseLinearAlignmentsDisplay
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `alignments` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/alignments/src/LinearAlignmentsDisplay/baseConfigSchema.ts).

The slots LinearAlignmentsDisplay and LGVSyntenyDisplay share: the coverage,
pileup and read connection bands, and the `filter`, `unit`, `facet`, `sort`,
`encoding` and `legend` every band reads. LinearAlignmentsDisplay adds the
junctions band, the `junction` filter fields and `pileup.bases`, which
apply only to reads, a synteny block having no introns, basecaller tags or
qualities, and the byte gate's `fetchSizeLimit` and `forceLoad`, a synteny
display having no gate (ADR-299).

## Overview

### BaseLinearAlignmentsDisplay - Identifier

Every BaseLinearAlignmentsDisplay has a unique `displayId`, a required top-level field that identifies it (not one of the config slots below).

## Related links

- **Extended by:** [LGVSyntenyDisplay](../lgvsyntenydisplay)
- **Extended by:** [LinearAlignmentsDisplay](../linearalignmentsdisplay)

## Config slots

`BaseLinearAlignmentsDisplay` is a shared base schema, not a type you name in a config. Set these slots on one of the configs under **Extended by** above, each of which lists them as inherited and shows the shape in an example. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-height">**height**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | Starting height in pixels for the bands together; heightMode decides what a pileup deeper than this does. Unset, the track opens at 250 with the pileup shown and at 100 with it hidden, and showing or hiding the pileup from the menu writes the height it had, so the toggle never resizes the track. In a breakpoint split view an unset height opens at what the reads on screen need, from 100 up to 250, decided once per place the view opens on, a height dragged or stated on a panel stays on that panel, and a height the session set elsewhere is ignored, as is the one the pileup toggle writes, so hiding the pileup gives the room back |
| <span id="slot-unit">**unit**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('read', 'chain') = <code>'read'</code> | The unit one row draws: a read, or a chain, which is a read, its mate and its split segments rather than a UCSC chain file's alignment (the "View as pairs/link supplementary alignments" menu row). A chain paints its reads by insertSizeAndOrientation while encoding.color names no field and pileup.bases draws no layer |
| <span id="slot-filter">**filter**</span><br>[list of FieldPredicate entries](../fieldpredicate) | The alignments drawn, a list of [](/docs/config/fieldpredicate) entries every one of which must hold. The flags, `mapq` and tags decide which reads count, so coverage, the junction arcs and the insert-size colors count only the reads they pass: `flags.UNMAP` and the other samtools flag names, `mapq` (MAPQ 255, none reported, passes a floor), and `tags.HP` and any other tag. `name` and the read categories pick which of those reads the pileup, the arcs, the consensus and an export draw, and leave coverage whole: `spliced` per alignment, and `svSignal`, `alone` and `split` over a read, its mate and its split segments together, each taking `equal: true` or `false`. The `facet` read fields `pairOrientation`, `pairing`, `svKind`, `firstOfPairStrand` (`1` or `-1`), `mateRefName`, `alignedRefNames` and `mateAssembly` pick drawn reads too, each read by the section a facet by read files it under (`svKind` by its whole chain's), with `equal` or `oneOf` of their values, or `valid: false` for the reads with none; `alignedRefNames`, the references every alignment of the read's chain is on (its split pieces, and a pair's both mates), passes when any of them does, so an entry each for `chr9` and `chr22` keeps a split read aligned to both and a pair with a mate on each; a read's strand is `flags.REVERSE`. A facet on a category gives its own coverage. `junction.reads`, `junction.canonical` (a junction other than a splice reads no motif and counts as canonical, so `equal: false` hides it), `junction.class` (`splice`, `deletion`, `duplication`, `inversion` or `translocation`) and `junction.source` (`gap` for a CIGAR `N` or a `D` of 50 bp or more inside one record, `split` for a join between a split read's segments) and `junction.splitFraction` (a split junction's reads over the deepest coverage at the bases either side of its two breakpoints; any other junction, or one with neither breakpoint fetched, carries none and passes) test the junctions band's arcs, each on its own, on LinearAlignmentsDisplay only, since LGVSyntenyDisplay has no junctions band. `connection.interchrom`, `connection.offscreen` and `breakpoint.reads` test the connections the arcs, the read cloud and the connectors draw.<br><br>A written list merges with the defaults by field: unmapped, QC-failed and duplicate reads out (`flags.UNMAP`, `flags.QCFAIL` and `flags.DUP` `equal: false`), `junction.reads` and `breakpoint.reads` at least 2, and `junction.splitFraction` at least 0.01. An entry replaces the defaults for the field it names, and an entry naming a field with no test, such as `{ field: "flags.DUP" }`, only removes them. |
| <span id="slot-facet">**facet**</span><br>[AlignmentsFacet](../alignmentsfacet) | In-track stacked grouping, one labelled section per value: a read dimension (`strand`, `firstOfPairStrand`, `pairOrientation`, `pairing`, `split`, `spliced`, `svKind`, `mapq`, `mateRefName`, `alignedRefNames` (one section per set of references, `chr22 + chr9`), `mateAssembly`), a tag (`tags.HP`), or any other field. `{ field: "tags.HP", sort: ["2", "1"] }` stacks the listed values first. `mateRefName` and `alignedRefNames` name a read's references as the assembly does, whatever the file calls them. |
| <span id="slot-sort">**sort**</span><br>[AlignmentsSort](../alignmentssort) | The pileup's row order by one `field`: a whole-window order (`position`, `length`, `spliced`, `split`, `svSignal`) or a column sort at one base (`{ field: "strand", pos, refName }`). |
| <span id="slot-encoding">**encoding**</span><br>[AlignmentsEncoding](../alignmentsencoding) | The channels the reads paint through: `encoding.color`, the read fill. |
| <span id="slot-legend">**legend**</span><br>[HiddenLegend](../hiddenlegend) | The display's key: `show`, off by default. |
| <span id="slot-coverage">**coverage**</span><br>[CoverageBand](../coverageband) | The coverage histogram band: `show`, `height` (default 45), `encoding.y`, its depth axis, and the `interbase` and `alleles` layers, each with a `show` and a `filter`; `alleles.filter` floors each allele segment's share of its position's depth, distinct from the pileup's read-count floor. The read cloud's insert-size axis is a fixed log scale no setting reaches. |
| <span id="slot-pileup">**pileup**</span><br>[Pileup](../pileup) | The stacked reads: `show`, `mark.height` (default 7), `maxLayoutHeight`, and the parts drawn on each read. |
| <span id="slot-readconnections">**readConnections**</span><br>[ReadConnections](../readconnections) | The connections between mates and split segments: `show` (default off), `mark` (`link`, the arcs, or `rule`, the read cloud), `height`, `placement`, `encoding` (`strokeWidth`) and `ordinaryPairs`; the `connection` and `breakpoint` filter fields filter the connections drawn. |
| <span id="slot-tooltip">**tooltip**</span><br>[ReadTooltip](../readtooltip) | The read hover's first line, a [](/docs/config/readtooltip) object: the `field` it reads off each read. A bare string is the field. |
| <span id="slot-heightmode">**heightMode**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('fixed', 'grow', 'fit') = <code>'fixed'</code> | Track-sizing strategy — how the track responds when there are more reads than fit (the menu sets `fit` from "Read height → Fit to track height" and `grow` from "Advanced → Track height → Grow the track"). `fixed` (the default) keeps `pileup.mark.height` and scrolls; `grow` expands the track to show every read at that height; `fit` squeezes reads so every uncollapsed section fills the display without scrolling |
| <span id="slot-growmaxheight">**growMaxHeight**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>800</code> | Ceiling in pixels for the "Grow the track" sizing mode; a pileup deeper than this grows to the ceiling and scrolls the rest. Does not apply to the fixed or fit modes, and does not limit how much is laid out (see pileup.maxLayoutHeight)<br>_advanced_ |
