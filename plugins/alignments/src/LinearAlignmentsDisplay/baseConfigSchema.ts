import {
  COVERAGE_Y_PATHS,
  coverageBandConfigSchema,
} from '@jbrowse/alignments-core/coverageBandConfigSchema'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { retiredBaseDisplaySpellings } from '@jbrowse/display-kit/configSchema'
import { fieldPredicateList } from '@jbrowse/display-kit/fieldPredicateConfigSchema'
import { heightModeConfigSchemaFields } from '@jbrowse/display-kit/heightModeConfigSchemaFields'
import { hiddenLegendConfigSchema } from '@jbrowse/display-kit/hiddenLegendConfigSchema'
import { types } from '@jbrowse/mobx-state-tree'

import { ALIGNMENTS_FILTER_DEFAULTS } from '../shared/alignmentsFilter.ts'
import { alignmentsEncodingConfigSchema } from './alignmentsEncodingConfigSchema.ts'
import { alignmentsFacetConfigSchema } from './alignmentsFacetConfigSchema.ts'
import { alignmentsSortConfigSchema } from './alignmentsSortConfigSchema.ts'
import { ALIGNMENTS_UNITS } from './constants.ts'
import { pileupConfigSchema } from './pileupConfigSchema.ts'
import { readConnectionsConfigSchema } from './readConnectionsConfigSchema.ts'
import { readTooltipConfigSchema } from './readTooltipConfigSchema.ts'
import { liftV4Filter, retiredConfigSpellings } from './retired.ts'

import type { ConfigurationSlotPath } from '@jbrowse/core/configuration'
import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config BaseLinearAlignmentsDisplay
 * The slots LinearAlignmentsDisplay and LGVSyntenyDisplay share: the coverage,
 * pileup and read connection bands, and the `filter`, `unit`, `facet`, `sort`,
 * `encoding` and `legend` every band reads. LinearAlignmentsDisplay adds the
 * junctions band, the `junction` filter fields and `pileup.bases`, which
 * apply only to reads, a synteny block having no introns, basecaller tags or
 * qualities, and the byte gate's `fetchSizeLimit` and `forceLoad`, a synteny
 * display having no gate (ADR-299).
 */
export const baseLinearAlignmentsDisplayConfigSchema = ConfigurationSchema(
  'BaseLinearAlignmentsDisplay',
  {
    /**
     * #slot
     */
    height: {
      type: 'maybeNumber',
      defaultValue: undefined,
      description:
        'Starting height in pixels for the bands together; heightMode decides what a pileup deeper than this does. Unset, the track opens at 250 with the pileup shown and at 100 with it hidden, and showing or hiding the pileup from the menu writes the height it had, so the toggle never resizes the track. In a breakpoint split view an unset height opens at what the reads on screen need, from 100 up to 250, decided once per place the view opens on, a height dragged or stated on a panel stays on that panel, and a height the session set elsewhere is ignored, as is the one the pileup toggle writes, so hiding the pileup gives the room back',
    },
    // `growMaxHeight` rides along, so both of `HeightModeMixin`'s slots are
    // declared here at once.
    ...heightModeConfigSchemaFields({
      heightMode:
        'Track-sizing strategy — how the track responds when there are more reads than fit (the menu sets `fit` from "Read height → Fit to track height" and `grow` from "Advanced → Track height → Grow the track"). `fixed` (the default) keeps `pileup.mark.height` and scrolls; `grow` expands the track to show every read at that height; `fit` squeezes reads so every uncollapsed section fills the display without scrolling',
      growMaxHeight:
        'Ceiling in pixels for the "Grow the track" sizing mode; a pileup deeper than this grows to the ceiling and scrolls the rest. Does not apply to the fixed or fit modes, and does not limit how much is laid out (see pileup.maxLayoutHeight)',
    }),
    /**
     * #slot
     */
    unit: {
      type: 'stringEnum',
      model: types.enumeration('AlignmentsUnit', [...ALIGNMENTS_UNITS]),
      defaultValue: 'read',
      // A chain joins by QNAME, never by a BX/MI linked-read barcode.
      description:
        'The unit one row draws: a read, or a chain, which is a read, its mate and its split segments rather than a UCSC chain file\'s alignment (the "View as pairs/link supplementary alignments" menu row). A chain paints its reads by insertSizeAndOrientation while encoding.color names no field and pileup.bases draws no layer',
      plot: true,
    },
    /**
     * #slot
     * The alignments drawn, a list of [](/docs/config/fieldpredicate) entries
     * every one of which must hold. The flags, `mapq` and tags decide which
     * reads count, so coverage, the junction arcs and the insert-size
     * colors count only the reads they pass: `flags.UNMAP` and the other
     * samtools flag names, `mapq` (MAPQ 255, none reported, passes a floor),
     * and `tags.HP` and any other tag. `name` and the read categories pick
     * which of those reads the pileup, the arcs, the consensus and an export
     * draw, and leave coverage whole: `spliced` per alignment, and
     * `svSignal`, `alone` and `split` over a read, its mate and its split
     * segments together, each taking `equal: true` or `false`. The `facet`
     * read fields `pairOrientation`, `pairing`, `svKind`,
     * `firstOfPairStrand` (`1` or `-1`), `mateRefName`, `alignedRefNames`
     * and `mateAssembly` pick drawn reads too, each read by the section a
     * facet by read files it under (`svKind` by its whole chain's), with
     * `equal` or `oneOf` of their values, or `valid: false` for the reads with
     * none; `alignedRefNames`, the references every alignment of the read's
     * chain is on (its split pieces, and a pair's both mates), passes when any
     * of them does, so an entry each for `chr9` and `chr22` keeps a split read
     * aligned to both and a pair with a mate on each; a read's strand is
     * `flags.REVERSE`. A facet on a category gives its own coverage.
     * `junction.reads`,
     * `junction.canonical` (a junction other than a splice reads no motif
     * and counts as canonical, so `equal: false` hides it), `junction.class`
     * (`splice`, `deletion`, `duplication`, `inversion` or
     * `translocation`) and
     * `junction.source` (`gap` for a CIGAR `N` or a `D` of 50 bp or more
     * inside one record, `split` for a join between a split read's segments)
     * and `junction.splitFraction` (a split junction's reads over the deepest
     * coverage at the bases either side of its two breakpoints; any other
     * junction, or one with neither breakpoint fetched, carries none and
     * passes) test the junctions band's arcs, each on its own, on
     * LinearAlignmentsDisplay only, since LGVSyntenyDisplay has no junctions
     * band. `connection.interchrom`, `connection.offscreen` and
     * `breakpoint.reads` test the connections the arcs, the read cloud and
     * the connectors draw.
     *
     * A written list merges with the defaults by field: unmapped, QC-failed
     * and duplicate reads out (`flags.UNMAP`, `flags.QCFAIL` and `flags.DUP`
     * `equal: false`), `junction.reads` and `breakpoint.reads` at least 2,
     * and `junction.splitFraction` at least 0.01. An entry replaces the
     * defaults for the field it names, and an entry naming a field with no
     * test, such as `{ field: "flags.DUP" }`, only removes them.
     */
    filter: fieldPredicateList({ defaults: ALIGNMENTS_FILTER_DEFAULTS }),
    /**
     * #slot facet
     * In-track stacked grouping, one labelled section per value: a read
     * dimension (`strand`, `firstOfPairStrand`, `pairOrientation`, `pairing`,
     * `split`, `spliced`, `svKind`, `mapq`, `mateRefName`, `alignedRefNames`
     * (one section per set of references, `chr22 + chr9`), `mateAssembly`), a
     * tag (`tags.HP`), or any other field. `{ field: "tags.HP", sort: ["2",
     * "1"] }` stacks the listed values first. `mateRefName` and
     * `alignedRefNames` name a read's references as the assembly does, whatever
     * the file calls them.
     */
    facet: alignmentsFacetConfigSchema,
    /**
     * #slot sort
     * The pileup's row order by one `field`: a whole-window order
     * (`position`, `length`, `spliced`, `split`, `svSignal`) or a column sort
     * at one base (`{ field: "strand", pos, refName }`).
     */
    sort: alignmentsSortConfigSchema,
    /**
     * #slot encoding
     * The channels the reads paint through: `encoding.color`, the read fill.
     */
    encoding: alignmentsEncodingConfigSchema,
    /**
     * #slot legend
     * The display's key: `show`, off by default.
     */
    legend: hiddenLegendConfigSchema,
    /**
     * #slot coverage
     * The coverage histogram band: `show`, `height` (default 45),
     * `encoding.y`, its depth axis, and the `interbase` and `alleles` layers,
     * each with a `show` and a `filter`; `alleles.filter` floors each allele
     * segment's share of its position's depth, distinct from the pileup's
     * read-count floor. The read cloud's insert-size axis is a fixed
     * log scale no setting reaches.
     */
    coverage: coverageBandConfigSchema,
    /**
     * #slot pileup
     * The stacked reads: `show`, `mark.height` (default 7), `maxLayoutHeight`, and
     * the parts drawn on each read.
     */
    pileup: pileupConfigSchema,
    /**
     * #slot readConnections
     * The connections between mates and split segments: `show` (default
     * off), `mark` (`link`, the arcs, or `rule`, the read cloud), `height`, `placement`, `encoding`
     * (`strokeWidth`) and `ordinaryPairs`; the `connection` and
     * `breakpoint` filter fields filter the connections drawn.
     */
    readConnections: readConnectionsConfigSchema,
    /**
     * #slot tooltip
     * The read hover's first line, a [](/docs/config/readtooltip) object:
     * the `field` it reads off each read. A bare string is the field.
     */
    tooltip: readTooltipConfigSchema,
  },
  {
    /**
     * #identifier
     */
    explicitIdentifier: 'displayId',
    retired: { ...retiredBaseDisplaySpellings, ...retiredConfigSpellings },
    preProcessSnapshot: liftV4Filter,
  },
)

Object.values(
  COVERAGE_Y_PATHS.members,
) satisfies readonly ConfigurationSlotPath<
  typeof baseLinearAlignmentsDisplayConfigSchema
>[]

export type BaseLinearAlignmentsDisplayConfigSchema =
  typeof baseLinearAlignmentsDisplayConfigSchema

export type BaseLinearAlignmentsDisplayConfigModel =
  Instance<BaseLinearAlignmentsDisplayConfigSchema>
