// the leaf module, not the `@jbrowse/core/ui` barrel the types come from: this
// file is reached from the display's state model, which a plugin evaluates at
// install time, and a value import of the barrel would put ~80 Material
// components on every host's first paint (see EAGER_BUNDLE.md)
import {
  CONNECTION_LABELS,
  PAIR_DIRECTION_LABELS,
} from '@jbrowse/alignments-core'
import { legendSwatches } from '@jbrowse/core/ui/legendSpec'
import {
  methylated5hmC,
  methylated5mC,
  unmethylated5mC,
} from '@jbrowse/core/ui/palette'
import { OTHER_VALUES_LABEL } from '@jbrowse/core/util/categoricalField'
import { groupKeyComparator } from '@jbrowse/core/util/groupKeys'
import { isMethylationFillType } from '@jbrowse/modifications-utils'
import { THROUGH_HIDDEN_LABEL } from '@jbrowse/sv-core'

import {
  bakedValueOrder,
  undeclaredValueColor,
} from '../LinearAlignmentsDisplay/colorTagUtils.ts'
import {
  categorySwatchColor,
  rgb255,
} from '../LinearAlignmentsDisplay/colorUtils.ts'
import {
  ARC_SPLIT_LABELS,
  ARC_SPLIT_MERGED_LABELS,
  ARC_SPLIT_RELATIONS,
  ARC_SPLIT_SWATCH,
  isArcSplitCategory,
} from '../features/arcs/arcSplitCategory.ts'
import { junctionArcColor } from '../features/junctions/computeOverlay.ts'
import {
  GAP_AND_SPLIT_DELETION_NAME,
  GAP_DELETION_NAME,
  JUNCTION_KINDS,
  SPLIT_JUNCTION_CLASSES,
  SPLIT_JUNCTION_NAMES,
  junctionColorClass,
  splitClassOf,
} from '../features/junctions/junctionClass.ts'
import { arcCategoryColor } from '../shaders/palettes.ts'
import {
  OVERLAP_ALPHA,
  OVERLAP_MATES,
  OVERLAP_SEGMENTS,
} from '../shaders/slang/overlap.consts.generated.ts'
import { isBakedField, levelKeysOf } from './alignmentsColor.ts'
import { colorFieldKindOf, paintsModifications } from './colorFieldDefs.ts'
import {
  FACET_LABELS,
  FIRST_OF_PAIR_STRAND_LABELS,
  fieldTag,
} from './facetLabels.ts'
import { isReadDimension } from './groupFeatures.ts'
import { getModificationName, modificationData } from './modificationData.ts'
import { BASE_QUALITY_RAMP_MAX, qualityRampScale } from './qualityRamps.ts'
import {
  admitsCode,
  getCigarTypeLabel,
  paintsUnmodifiedState,
  usesMethylationLegend,
} from './types.ts'

import type { BakedColorScale } from '../LinearAlignmentsDisplay/bakedColorScale.ts'
import type { RefNamePosition } from '../LinearAlignmentsDisplay/colorTagUtils.ts'
import type {
  ReadColorCategory,
  SwatchCategory,
} from '../LinearAlignmentsDisplay/colorUtils.ts'
import type { ReadConnectionsMode } from '../LinearAlignmentsDisplay/constants.ts'
import type { JunctionKind } from '../features/junctions/junctionClass.ts'
import type { ColorPalette, PaletteColorKey } from '../shaders/colors.ts'
import type { ArcCategory } from '../shaders/palettes.ts'
import type { DeclaredReadLabels } from './alignmentsColor.ts'
import type { BaseLayer, ModificationLayer } from './types.ts'
import type { LegendItem, LegendSwatch } from '@jbrowse/core/ui'
import type {
  CategoricalScale,
  ColorScale,
  RampScale,
} from '@jbrowse/core/ui/colorScale'
import type { AlignmentFill } from '@jbrowse/core/ui/palette'

export type { LegendItem } from '@jbrowse/core/ui'

// One row per meaning, and a row's label is its meaning. An arc row joins the
// read row carrying its label — "Long insert" is one bucket in both
// vocabularies — and brings its swatch along where the arcs paint that
// bucket in another color, so the box still names every color drawn. A
// same-colored arc row naming something else keeps a row of its own: the
// palette paints `colorPairLR` for three buckets (`normalInsert`,
// `noTagValue`, `mapqUnavailable`), so folding by color keyed
// normal arcs as "No HP value" or "MAPQ unavailable (255)".
//
// TWO lists, not one concatenation: only the arcs are ever folded, since two
// READ rows sharing a palette entry are two buckets the renderer paints for two
// reasons.
function oneRowPerMeaning(
  reads: LegendItem[],
  arcs: LegendItem[],
): LegendItem[] {
  // Copied, because `legendSwatches` hands back the item's OWN array for a row
  // that already carries one — and the merge below pushes onto this.
  const rows: { item: LegendItem; swatches: LegendSwatch[] }[] = reads.map(
    item => ({ item, swatches: [...legendSwatches(item)] }),
  )
  const byLabel = new Map<string, number>()
  rows.forEach(({ item }, i) => {
    if (!byLabel.has(item.label)) {
      byLabel.set(item.label, i)
    }
  })
  for (const item of arcs) {
    const at = byLabel.get(item.label)
    if (at === undefined) {
      byLabel.set(item.label, rows.length)
      rows.push({ item, swatches: [...legendSwatches(item)] })
    } else if (item.color !== undefined) {
      const row = rows[at]!
      if (!row.swatches.some(s => s.color === item.color)) {
        row.swatches.push({ color: item.color })
      }
    }
  }
  return rows.map(({ item, swatches }) =>
    swatches.length > 1 ? { ...item, swatches } : item,
  )
}

export const READS_RAMP_ID = 'reads-ramp'

// "Per-read arc colors" -> "Read and per-read arc colors", keeping whatever
// noun the overlay chose for itself.
function mergedTitle(arcTitle: string, readTitle = 'Read') {
  return readTitle === ''
    ? ''
    : `${readTitle} and ${arcTitle.charAt(0).toLowerCase()}${arcTitle.slice(1)}`
}

// Identity of a legend row for the de-dup below: color and label, joined by a
// character neither can contain.
//
// WRITTEN AS AN ESCAPE, and it has to be. A raw NUL in the source makes the
// whole file "binary" to grep AND to git, neither of which then does its job on
// it. grep prints `binary file matches` and no match text, so core's exports
// generator -- which greps the repo for core import specifiers -- saw none of
// THIS file's imports, dropped `./ui/legendSpec` (imported here and nowhere else
// by that path), and every generator after it in `pnpm autogen` died resolving
// it. git, for its part, cannot three-way merge a binary file, so any rebase
// touching this one conflicts whole-file with nothing to resolve.
// (Nor may this comment SPELL a core specifier -- that same grep would read the
// prose as an import and warn about a module that does not exist.)
const KEY_SEP = '\u0000'

function legendKey(i: Pick<LegendItem, 'color' | 'label'>) {
  return `${i.color}${KEY_SEP}${i.label}`
}

// A split-read arc row joins its pair twin's row where both are keyed in one
// color, under a label naming both. Matched on the default labels, so a pair
// row the user renamed or recolored keeps the split row beside it.
export function oneRowPerSplitTwin(items: LegendItem[]) {
  let rows = items
  for (const split of Object.keys(
    ARC_SPLIT_MERGED_LABELS,
  ) as (keyof typeof ARC_SPLIT_MERGED_LABELS)[]) {
    const splitRow = rows.find(r => r.label === ARC_SPLIT_LABELS[split])
    const pairRow = rows.find(
      r => r.label === CATEGORY_LEGEND[ARC_SPLIT_SWATCH[split]],
    )
    if (
      splitRow?.color !== undefined &&
      pairRow &&
      legendSwatches(pairRow).some(s => s.color === splitRow.color)
    ) {
      rows = rows
        .filter(r => r !== splitRow)
        .map(r =>
          r === pairRow ? { ...r, label: ARC_SPLIT_MERGED_LABELS[split] } : r,
        )
    }
  }
  return rows
}

export type CigarMarkKind =
  | 'insertion'
  | 'deletion'
  | 'mismatch'
  | 'softclip'
  | 'hardclip'

export const CIGAR_MARKS_TITLE = 'Alignment marks'

const CIGAR_MARK_COLORS: [CigarMarkKind, PaletteColorKey][] = [
  ['insertion', 'colorInsertion'],
  ['deletion', 'colorDeletion'],
  ['mismatch', 'colorMutedSnpBase'],
  ['softclip', 'colorSoftclip'],
  ['hardclip', 'colorHardclip'],
]

/**
 * The found marks the key names: a deletion only while the pileup draws it
 * (gated with the mismatches), a mismatch only while a modification layer
 * also mutes it to one grey, since its base colors are otherwise unkeyed. The
 * interbase kinds draw in the coverage band too, so they always stay.
 */
export function keyedCigarMarks(
  found: ReadonlySet<CigarMarkKind>,
  {
    showMismatches,
    drawsReadRows,
    baseLayer,
  }: {
    showMismatches: boolean
    drawsReadRows: boolean
    baseLayer: BaseLayer | undefined
  },
) {
  const pileupMarks = showMismatches && drawsReadRows
  const mutedMismatches = pileupMarks && paintsModifications(baseLayer)
  return new Set(
    [...found].filter(kind =>
      kind === 'deletion'
        ? pileupMarks
        : kind === 'mismatch'
          ? mutedMismatches
          : true,
    ),
  )
}

/**
 * The fixed-color pileup marks drawn in view, in one order whatever was found
 * first. Their hues are constants, not a field's, so they head a section of
 * their own rather than joining the read colors they can collide with (a soft
 * clip's blue beside "Unmethylated"). A mismatch is keyed only in its muted
 * grey, beside the deletion's near twin, so a grey tick names both readings.
 */
export function cigarMarkLegendItems(
  present: ReadonlySet<CigarMarkKind>,
  palette: ColorPalette,
): LegendItem[] {
  return CIGAR_MARK_COLORS.filter(([kind]) => present.has(kind)).map(
    ([kind, key]) => ({
      color: rgb255(palette[key]),
      label: getCigarTypeLabel(kind),
    }),
  )
}

// A section's rows as a categorical scale's entries. `value` is what the
// row classifies; a note row has none and takes its label.
function scaleOf(
  id: string,
  title: string,
  items: LegendItem[],
): CategoricalScale {
  return {
    kind: 'categorical',
    id,
    title,
    entries: items.map(item => ({ ...item, value: item.value ?? item.label })),
  }
}

/**
 * The display's color vocabularies as its color scales: the color bars, the
 * read fills, the connection colors and the junction arcs.
 * `LegendMixin`'s `colorScales` lists them, so the on-screen key and the SVG
 * export derive from this one list and a heading can't appear in one and not
 * the other. Empty scales drop out of the key, and a lone survivor's title
 * heads the box.
 *
 * Reads and arcs are **one** section whenever they share a color, which is the
 * usual case: both classify pairs, and a shared bucket is the same swatch on
 * both sides. Splitting them there is a false choice between two bad lists — key
 * both fully and the same four swatches appear under two headings, or subtract
 * the shared ones and "Per-read arc colors" lists three colors for arcs that
 * are drawn in seven. Merged, every bucket appears exactly once, which is also
 * the most compact form; a color two buckets share appears once per bucket
 * (`oneRowPerMeaning`).
 *
 * They stay separate only when the two genuinely disagree (reads by
 * modification, arcs by insert size): no color is then shared, so neither
 * failure is available and the headings say something real.
 *
 * The connection colors are one list for the band and the pileup connectors,
 * which paint one field through one palette and one label table.
 *
 * `colorTitle` is the color's heading, `encoding.color.legend.title` or its field preset's
 * (`colorKeyTitle`), unset keeping the display's own and `''` drawing none. It heads the read fill's color bar when the
 * fill is a ramp, since the read rows beside a bar are the buckets every
 * field paints, and otherwise the read rows, standing in for "Read" when
 * they merge with the arcs.
 *
 * `plainFill` says every read is drawn in one color, whose lone row says
 * something only when no other section keys anything. Its converse: while
 * every connection drawn is in that same color (mates joined by a normal
 * insert, under a plain fill), the connection rows say nothing the read row
 * does not, so they go, and with them the merged heading and the insert-size
 * range, which the hover still gives.
 */
export function getAlignmentsColorScales(model: {
  ramps?: readonly RampScale[]
  colorTitle?: string
  plainFill?: boolean
  legendItems: () => LegendItem[]
  arcLegendTitle: string
  arcLegendItems: () => LegendItem[]
  junctionLegend: JunctionLegend
  cigarMarks?: LegendItem[]
}): ColorScale[] {
  const listedReads = model.legendItems()
  const plainColor = model.plainFill ? listedReads[0]?.color : undefined
  const connections = model.arcLegendItems()
  const drawnArcs =
    plainColor !== undefined && connections.every(a => a.color === plainColor)
      ? []
      : connections
  const { arcs, junctions } = keyJunctionSplitsWithArcs(
    drawnArcs,
    model.junctionLegend,
  )
  const reads =
    model.plainFill &&
    listedReads.length === 1 &&
    (arcs.length > 0 || junctions.length > 0)
      ? []
      : listedReads
  // Color-less rows (headings, notes) never count as a shared color — a `reads`
  // and an `arcs` entry that both omit `color` would otherwise both land on
  // `undefined` and read as a match, merging two sections that share no swatch.
  const readColors = new Set(
    reads.map(i => i.color).filter(c => c !== undefined),
  )
  const merge = drawnArcs.some(
    a => a.color !== undefined && readColors.has(a.color),
  )
  const { ramps, readTitle } = titledReadColorKey(
    model.ramps ?? [],
    model.colorTitle,
  )
  const readSection = merge
    ? {
        title: mergedTitle(model.arcLegendTitle, readTitle),
        items: oneRowPerMeaning(reads, arcs),
      }
    : { title: readTitle ?? 'Read colors', items: reads }
  return [
    ...ramps,
    scaleOf('reads', readSection.title, oneRowPerSplitTwin(readSection.items)),
    scaleOf(
      'arcs',
      model.arcLegendTitle,
      merge ? [] : oneRowPerSplitTwin(arcs),
    ),
    scaleOf('junctions', JUNCTION_LEGEND_TITLE, junctions),
    scaleOf('cigarMarks', CIGAR_MARKS_TITLE, model.cigarMarks ?? []),
  ]
}

/**
 * Where `colorTitle` heads the read colors: over the read fill's color bar
 * while the fill is a ramp, so `ramps` carries it there, else over the read
 * rows, as `readTitle`.
 */
export function titledReadColorKey(
  ramps: readonly RampScale[],
  colorTitle: string | undefined,
) {
  const readRamp = ramps.some(r => r.id === READS_RAMP_ID)
  return {
    ramps: ramps.map(r =>
      r.id === READS_RAMP_ID && colorTitle !== undefined
        ? { ...r, title: colorTitle }
        : r,
    ),
    readTitle: readRamp ? undefined : colorTitle,
  }
}

function splitClassAmong(kinds: readonly JunctionKind[]) {
  return kinds.map(splitClassOf).find(c => c !== undefined)
}

// The split reads of a junctions row whose color the read arcs key already
// move into the arcs' rows under their wording, where `oneRowPerSplitTwin`
// folds them with their pair twin: one color, one row. Gap deletions, and the
// rows the arcs do not color, stay in the junctions section.
function keyJunctionSplitsWithArcs(
  drawnArcs: LegendItem[],
  { strands, rows }: JunctionLegend,
) {
  const arcColors = new Set(
    drawnArcs.flatMap(i => legendSwatches(i).map(s => s.color)),
  )
  const keyed = new Set(drawnArcs.map(legendKey))
  const arcs = [...drawnArcs]
  const own: JunctionLegend['rows'] = []
  for (const row of rows) {
    const split = splitClassAmong(row.kinds)
    if (split && arcColors.has(row.color)) {
      const arcRow = { color: row.color, label: ARC_SPLIT_LABELS[split] }
      if (!keyed.has(legendKey(arcRow))) {
        arcs.push(arcRow)
      }
      const gapped = row.kinds.filter(k => !splitClassOf(k))
      if (gapped.length > 0) {
        own.push({ ...row, kinds: gapped })
      }
    } else {
      own.push(row)
    }
  }
  return { arcs, junctions: junctionLegendItems({ strands, rows: own }) }
}

// Transcript strand, from the XS/TS tag or the splice motif — not the read's
// alignment strand, which a read-color row may key in the same hue.
const JUNCTION_STRAND_LABELS = [
  [1, 'Forward transcript strand'],
  [-1, 'Reverse transcript strand'],
  [0, 'Transcript strand unknown'],
] as const

/** The junctions band's key heading, as its menu names it. */
export const JUNCTION_LEGEND_TITLE = 'Aggregate arcs'

/**
 * The junction strands and the other junction kinds the junctions band draws,
 * one row per read-arc color with the kinds painted in it.
 */
export interface JunctionLegend {
  strands: LegendItem[]
  rows: { kinds: JunctionKind[]; color: string }[]
}

export function junctionLegend(
  strands: ReadonlySet<number>,
  fill: Pick<AlignmentFill, 'read'>,
  other?: {
    kinds: ReadonlySet<JunctionKind>
    palette: Pick<ColorPalette, 'readCategoryColors'>
  },
): JunctionLegend {
  return {
    strands: JUNCTION_STRAND_LABELS.filter(([strand]) =>
      strands.has(strand),
    ).map(([strand, label]) => ({
      color: junctionArcColor(strand, fill),
      label,
    })),
    rows: other
      ? SPLIT_JUNCTION_CLASSES.map(c => ({
          kinds: JUNCTION_KINDS.filter(
            k => other.kinds.has(k) && junctionColorClass(k) === c,
          ),
          color: rgb255(arcCategoryColor(other.palette, c)),
        })).filter(row => row.kinds.length > 0)
      : [],
  }
}

function junctionRowLabel(kinds: readonly JunctionKind[]) {
  const split = splitClassAmong(kinds)
  return split === undefined
    ? GAP_DELETION_NAME
    : kinds.includes('gapDeletion')
      ? GAP_AND_SPLIT_DELETION_NAME
      : SPLIT_JUNCTION_NAMES[split]
}

/** The junctions key's rows on their own: the strands, then the other kinds. */
export function junctionLegendItems({
  strands,
  rows,
}: JunctionLegend): LegendItem[] {
  return [
    ...strands,
    ...rows.map(({ kinds, color }) => ({
      color,
      label: junctionRowLabel(kinds),
    })),
  ]
}

// The label for each fixed-swatch category, in display order — object key order
// is the order, the same way `FACET_DIMENSIONS`' is its menu order. The
// swatch color is resolved from the live palette (categorySwatchColor), so
// wording is the only thing the legend hard-codes. Categories absent from
// `SwatchCategory` are keyed by `readFillLegend` ('plain', 'tag', 'mapq')
// instead.
//
// A `Record<SwatchCategory, …>` and not an array. `colorUtils` calls this pair
// correct BY CONSTRUCTION — "the legend can never list a color the renderer
// didn't paint (or omit one it did)" — and as an array only the first half of
// that held: `swatchPaletteKeys` is exhaustive over the categories, but leaving
// one out HERE compiled.
const CATEGORY_LEGEND: Record<SwatchCategory, string> = {
  fwdStrand: 'Forward strand',
  revStrand: 'Reverse strand',
  // the modification field's read body, under the marks it paints on top
  modFwd: 'Read, forward strand',
  modRev: 'Read, reverse strand',
  // From the shared table, because the group-by section chips name the same four
  // buckets (`pairOrientationKey`) and a swatch row and the section it labels
  // reading differently is the drift PAIR_DIRECTION_LABELS exists to stop.
  pairRL: PAIR_DIRECTION_LABELS.RL,
  pairLL: PAIR_DIRECTION_LABELS.LL,
  pairRR: PAIR_DIRECTION_LABELS.RR,
  normalInsert: 'Normal',
  longInsert: 'Long insert',
  shortInsert: 'Short insert',
  // What was measured, not what it means. `splitJunctionKind` decides these from
  // the two segments' strands ALONE — never their order, their distance, or even
  // their refName — so a same-strand junction is equally a deletion, a tandem
  // duplication, a templated insertion or a same-strand translocation, and
  // "Split read (deletion)" named one of the four. Same-strand/inverted is the
  // whole of what the classifier knows; the interpretation belongs to the reader
  // (and to the docs), not to a swatch.
  //
  // "Paired-end" is what separates these from the identically-measured
  // `SPLIT_STRAND_LABELS` below, and it is the honest separator because it names
  // the CAUSE of there being two color pairs at all: the two branches are gated
  // on `isPaired`, so a legend showing all four is showing a mixed BAM. Two rows
  // saying "(same strand)" in different colors is then not a collision but the
  // fact — one finding, two kinds of evidence.
  //
  // A connection never paints these two: it knows more than strand and names
  // its junction class from `ARC_SPLIT_LABELS`.
  splitInverted: 'Split paired-end read (inverted)',
  splitSameStrand: 'Split paired-end read (same strand)',
  interchrom: CONNECTION_LABELS.interchrom,
  unmappedMate: 'Unmapped mate',
  // the two leftover buckets, last: a read whose field resolved no value for
  // it. `noTagValue` is named per field below (no HP value / no mate).
  mapqUnavailable: 'MAPQ unavailable (255)',
  noTagValue: 'No value',
}

/**
 * How wide this display lets its floating key grow, against the 200 default.
 *
 * Sized to the longest label the tables here can produce — "Split paired-end
 * read (same strand)" at ~173px in the 10px app font — plus the box's own
 * chrome: 2 border, 3 left padding, 20 for the dismiss "×" gutter, and 32 for a
 * two-mark swatch column, which is 230. `legendWidth.test.ts` measures every
 * label against it, so a new one that would silently ellipsize fails there
 * instead of on someone's screen.
 *
 * The alternative was raising the default for every display in the repo, which
 * spends occlusion over everyone's data to fit one plugin's vocabulary.
 *
 * This is a CEILING, not a width: the box shrink-wraps its content, and the real
 * pileup legend measures 204px in Chrome — Roboto runs a little narrower than
 * the Helvetica table the test estimates from, so the slack is real and in the
 * safe direction. Nothing is occluded that the labels don't need.
 */
export const LEGEND_MAX_WIDTH = 230

// Display order, taken off the exhaustive table above so the two can't be
// separately incomplete.
const CATEGORY_ORDER = Object.keys(CATEGORY_LEGEND) as SwatchCategory[]

// The same table, widened so a consumer holding a bare `ReadColorCategory` reads
// the `string | undefined` the type states rather than one a cast hides.
const CATEGORY_LABELS: Partial<Record<ReadColorCategory, string>> =
  CATEGORY_LEGEND

// The wording for one category, for consumers outside the legend box that still
// have to name a color bucket — the arc hover tooltip is the first, so the
// tooltip and the swatch beside it cannot say different things about the same
// color. `undefined` for the categories the table deliberately omits (the
// dynamic ramps and palettes: mapq, tag, modifications), which have no single
// swatch and therefore no single name.
//
// `overrides` is `readCategoryLabelOverrides` — the SAME per-field rewording
// the legend box applies. Passing it is what keeps this honest under the chain
// framing: the raw table says "Forward strand", and a framed swatch is not about
// the read's own strand, so a consumer that skips the overrides tells the user
// the one thing the legend was just fixed for saying. The read hover is the
// caller that made this matter; the arc hover goes through
// `arcColorCategoryLabel`, the arc key's wording.
export function readColorCategoryLabel(
  category: ReadColorCategory,
  overrides: Partial<Record<ReadColorCategory, string>> = {},
) {
  return overrides[category] ?? CATEGORY_LABELS[category]
}

// Under any field that colors ordinary reads by something OTHER than their own
// strand (normal, insertSizeAndOrientation, mapq, modifications, tag …), a
// fwd/rev-strand bucket can only have been produced by the split-read
// (chained-supplementary) branch of readColorCategory — the field's own
// classifier yields a different category (plain/mapq/insert/pair/…) for a
// non-split read. Naming these as split reads is what distinguishes the colored
// split segments from the field's grey/base-colored non-split reads in
// linked-reads (chain) mode, where only the splits pick up a color.
//
// "Forward"/"reverse" was the wrong axis to name: the branch frames each segment
// against its chain's FRAME (`strand * chainFrame`), so red means agrees with
// the frame and blue means flipped at the junction — the read's own mapping
// strand is not what the color says. A reverse-mapped long read whose segments
// all agree is entirely red.
//
// The frame is the orientation the chains on screen agree on
// (`consensusChainStrandFrames`), not each chain's own primary, which is why the
// labels say neither. On a foldback the primary is arbitrary — the same molecule
// gets either color depending on which arm the aligner flagged — so a label
// naming it would have been wrong on exactly the data this branch exists for.
//
// That makes this the same measurement as `splitInverted`/`splitSameStrand`
// above, run on disjoint data (that branch is unpaired-only, those are
// paired-only) and painted in a different pair of colors — so both wordings land
// in one list on a mixed BAM. They share the parenthetical on purpose, because
// the finding really is the same one; what separates them is the noun, and each
// noun is chosen from what the color is actually painted ONTO.
//
// "Segment", not "read", and the difference is visible in the pileup: here only
// the flipped segment turns blue, while the segments agreeing with the frame
// stay red — every segment takes this branch (`readChainHasSupp` is a
// chain-level value), so one long read shows both colors at once and neither row
// can honestly be about the read. The paired markers
// opposite paint every segment of the split mate one color, so there the row IS
// about the read.
const SPLIT_STRAND_LABELS: Partial<Record<SwatchCategory, string>> = {
  fwdStrand: 'Split segment (same strand)',
  revStrand: 'Split segment (inverted)',
}

const FIRST_OF_PAIR_LABELS: Partial<Record<SwatchCategory, string>> = {
  fwdStrand: FIRST_OF_PAIR_STRAND_LABELS.forward,
  revStrand: FIRST_OF_PAIR_STRAND_LABELS.reverse,
}

// Per-field relabeling of the shared fwd/rev-strand swatches: the fragment
// strand under `firstOfPairStrand`, a split segment against its molecule under
// every other field, and the read's own strand under `strand`.
function strandLabelOverrides(colorField: string | undefined) {
  return colorField === 'firstOfPairStrand'
    ? FIRST_OF_PAIR_LABELS
    : colorField === 'strand'
      ? undefined
      : SPLIT_STRAND_LABELS
}

/**
 * The insert-size rows of a key named with the band they part at, in bp.
 */
export function insertSizeBandLabels(
  band: { lower: number; upper: number } | undefined,
): Partial<Record<ReadColorCategory, string>> {
  return band
    ? {
        shortInsert: `Short insert (< ${bpLabel(band.lower)} bp)`,
        normalInsert: `Normal (${bpLabel(band.lower)}–${bpLabel(band.upper)} bp)`,
        longInsert: `Long insert (> ${bpLabel(band.upper)} bp)`,
      }
    : {}
}

function bpLabel(bp: number) {
  return Math.round(bp).toLocaleString('en-US')
}

// Per-field relabeling of the whole shared swatch table. On top of the strand
// rewording, the CPU-baked fields name what the leftover neutral bucket means
// in their own terms — a read the tag is absent from, or a block with no mate —
// rather than the bare "No value" the table can't specialize.
// `declared` is `encoding.color.scale.names` by bucket (`declaredReadLabels`), which names a
// bucket over every wording here.
export function readCategoryLabelOverrides(
  colorField: string | undefined,
  declared: Partial<Record<ReadColorCategory, string>> = {},
): Partial<Record<ReadColorCategory, string>> {
  const tag = fieldTag(colorField)
  return {
    ...strandLabelOverrides(colorField),
    ...(colorField === 'mateRefName' ? { noTagValue: 'No mate' } : {}),
    ...(tag === undefined ? {} : { noTagValue: `No ${tag} value` }),
    ...declared,
  }
}

// Per-base nucleotide swatches, colored from the live palette base colors.
const BASE_LEGEND: { key: PaletteColorKey; label: string }[] = [
  { key: 'colorBaseA', label: 'A' },
  { key: 'colorBaseC', label: 'C' },
  { key: 'colorBaseG', label: 'G' },
  { key: 'colorBaseT', label: 'T' },
  { key: 'colorBaseN', label: 'N' },
]

// Tags that encode strand rather than a categorical value; buildReadFillColors
// paints these from the fixed strand colors rather than from the value, so their
// legend is the strand key, not a per-value list.
const STRAND_TAGS = new Set(['XS', 'TS', 'ts'])

// The methylation views key exactly what extractMethylation/extractBisulfite
// paint (the blue unmodified swatch is appended by the shared path below).
// Listed in this order rather than in the keyed map's, which is why the map is
// only asked which types survived.
const METHYLATION_STATES = [
  { type: 'm', color: methylated5mC, label: '5mC' },
  { type: 'h', color: methylated5hmC, label: '5hmC' },
]

// `detectedModifications` is populated only from parsed MM/ML tags, so it is
// ALWAYS empty for bisulfite, which is reference-based (read C->T vs. the
// reference) and reads no tags at all. Gating bisulfite on it therefore dropped
// the red 5mC swatch on every bisulfite track. Bisulfite paints exactly one
// modified state, so key it unconditionally instead — before `keyed`, which for
// the same reason has nothing to say about it.
function methylationLegend(
  layer: ModificationLayer,
  keyed: ReadonlyMap<string, string>,
): LegendItem[] {
  if (layer.field === 'bisulfite') {
    return [{ color: methylated5mC, label: '5mC' }]
  }
  return [
    ...METHYLATION_STATES.filter(({ type }) => keyed.has(type)).map(
      ({ color, label }) => ({ color, label }),
    ),
    // The fill view is not cytosine-only, and this used to assume it was. The
    // cytosine walk claims 5mC/5hmC; every OTHER type the read declares is
    // drawn here too, by the MM/ML paint in its by-type palette color (a
    // Fiber-seq read's 6mA — see extractModifications). Keying only the two
    // states above left those marks unexplained, which is the same defect this
    // family already fixed once for two-color's blue.
    //
    // The color comes from `keyed`, which resolves it through
    // `getColorForModification` — the function the extractor packs the mark
    // with — so the swatch is the drawn color by construction rather than by a
    // second table.
    ...[...keyed]
      .filter(([type]) => !METHYLATION_STATES.some(s => s.type === type))
      .map(([type, color]) => ({ color, label: getModificationName(type) })),
  ]
}

// Rank of one modification code in `modificationData`. Numeric-looking ChEBI
// codes hoist to the front of an object's key order, so they are ranked after
// the single-letter codes explicitly — otherwise a track carrying pseU and 5mC
// would lead with the rare one.
const MODIFICATION_RANK = new Map(
  Object.keys(modificationData)
    .sort((a, b) => Number(/^\d+$/.test(a)) - Number(/^\d+$/.test(b)))
    .map((type, i) => [type, i]),
)

function modificationRank(type: string) {
  return MODIFICATION_RANK.get(type) ?? MODIFICATION_RANK.size
}

// The modification types this box may key: detected by the MM/ML parse, not
// hidden by the modifications menu, and actually drawn in the reads on screen.
//
// `present` is the same narrowing `bakedValueLegend` applies to tag values, for
// the same reason. The display's `detectedModifications` only ever GROWS — it
// takes each region's types as that region's fetch lands and is never cleared —
// so keying it whole named every type the track had ever seen: pan off the one
// locus carrying 6mA calls and the box still listed 6mA, over reads drawing
// none. Undefined means the caller can't tell (tests, and any consumer without
// a laid-out map), which leaves the detected list alone.
//
// Ordered, so the list is a property of the vocabulary rather than of which
// region's RPC resolved first — the same instability `bakedValueLegend` sorts
// against, and it swapped two rows between renders of one view.
//
// The order is `modificationData`'s own, which is where the name and the color
// beside it already come from, so a 5mC/5hmC track keeps the reading order it
// has today rather than gaining an alphabetical one. A code absent from that
// table sorts last, by code, since there is nothing else to rank it by.
function keyedModifications(
  layer: ModificationLayer,
  detectedModifications: ReadonlyMap<string, string>,
  present: ReadonlySet<string> | undefined,
) {
  return new Map(
    [...detectedModifications]
      .filter(
        ([type]) =>
          admitsCode(layer.filter, type) &&
          (present === undefined || present.has(type)),
      )
      .sort(
        ([a], [b]) =>
          modificationRank(a) - modificationRank(b) || a.localeCompare(b),
      ),
  )
}

// The fixed-swatch buckets actually present in the reads, in CATEGORY_LEGEND
// order. These are cross-cutting: under most fields they mark exceptions
// layered over the field's primary coloring — unmapped mate, inter-chromosomal,
// and (in chain mode) the split-read strand framing — so every
// field appends them after its own key rather than any one branch owning them.
// fwd/rev are reworded per field (split read vs. fragment strand) — see
// strandLabelOverrides.
// The present buckets in the table's order, those naming a section re-sorted
// among the slots they hold by the order the sections stack in.
function orderedBuckets(
  presentCategories: ReadonlySet<ReadColorCategory>,
  sectionKeys: Partial<Record<SwatchCategory, string>> | undefined,
  sectionOrder: ((a: string, b: string) => number) | undefined,
) {
  const present = CATEGORY_ORDER.filter(category =>
    presentCategories.has(category),
  )
  if (!sectionKeys || !sectionOrder) {
    return present
  }
  const keyed = present
    .filter(category => sectionKeys[category] !== undefined)
    .sort((a, b) => sectionOrder(sectionKeys[a]!, sectionKeys[b]!))
  let next = 0
  return present.map(category =>
    sectionKeys[category] === undefined ? category : keyed[next++]!,
  )
}

function bucketItems(
  presentCategories: ReadonlySet<ReadColorCategory>,
  palette: ColorPalette,
  overrides: Partial<Record<ReadColorCategory, string>>,
  sectionKeys?: Partial<Record<SwatchCategory, string>>,
  sectionOrder?: (a: string, b: string) => number,
): LegendItem[] {
  return orderedBuckets(presentCategories, sectionKeys, sectionOrder).map(
    category => ({
      color: categorySwatchColor(category, palette),
      label: overrides[category] ?? CATEGORY_LEGEND[category],
    }),
  )
}

/**
 * A row of the overlap mark's key. Chain layout keys each kind it drew:
 * `segments` where a split or supplementary segment overlaps (`colorOverlap`),
 * `mates` where only the two reads of a pair do (`colorMateOverlap`).
 * Collapsed group rows key their stacking tint once.
 */
export type OverlapLegendRow = 'segments' | 'mates' | 'collapsed'

/** The rows for the overlap kinds drawn in the key's windows. */
export function overlapLegendRows(chain: boolean, kinds: ReadonlySet<number>) {
  const rows: OverlapLegendRow[] = []
  if (chain) {
    if (kinds.has(OVERLAP_SEGMENTS)) {
      rows.push('segments')
    }
    if (kinds.has(OVERLAP_MATES)) {
      rows.push('mates')
    }
  } else if (kinds.size > 0) {
    rows.push('collapsed')
  }
  return rows
}

/**
 * The overlap mark's rows. Two layouts draw this mark and they mean different
 * things by it, so the row differs in the one way a legend row can: chain mode
 * is a COLOR and collapsed rows are a MODIFIER.
 *
 * **Chain (view-as-pairs / linked supplementary): one swatch per kind, the
 * color itself.** Two segments of one molecule cover that span, so no read
 * color is the honest answer there and `overlap.slang` fills it with a color
 * that is no category: pale yellow where a split segment is involved, a faint
 * grey where only two mates are. Each swatch is read from
 * the same palette entry the pass paints from, never derived from the ink.
 *
 * **Collapsed group rows: two swatches, "this but tinted".** There the mark IS
 * a modifier — unrelated reads deliberately share a row, spans are not merged
 * (`collapsedLayout`, and the `mergeSpans` note in
 * reference/LINEAR_ALIGNMENTS_DISPLAY.md), so the tint stacks and the strength
 * is the depth. The neutral read color and that same color tinted is the only
 * honest form, and `LegendItem.swatches` exists for exactly this.
 *
 * **Composited to an opaque color, not shipped as an alpha fill.**
 * `LegendSwatchGlyph` emits one `fill` for both the on-screen box and the SVG
 * export, and an alpha fill is not honored by every consumer an exported figure
 * reaches. Both halves of the composite are the pass's own — `OVERLAP_ALPHA`
 * the shader constant (adr-051), `colorOverlapTint` the palette entry
 * `overlap.slang` reads — so it cannot drift from the ink it describes.
 */
function tintedPlainRead(palette: ColorPalette) {
  const [r, g, b] = palette.readCategoryColors.plain
  const [tintR, tintG, tintB] = palette.colorOverlapTint
  return rgb255([
    r + (tintR - r) * OVERLAP_ALPHA,
    g + (tintG - g) * OVERLAP_ALPHA,
    b + (tintB - b) * OVERLAP_ALPHA,
  ])
}

function getOverlapLegendItem(
  palette: ColorPalette,
  row: OverlapLegendRow,
): LegendItem {
  return row === 'segments'
    ? {
        color: rgb255(palette.colorOverlap),
        label: 'Split segments overlap here',
      }
    : row === 'mates'
      ? {
          color: rgb255(palette.colorMateOverlap),
          label: 'Mates overlap here',
        }
      : {
          swatches: [
            { color: rgb255(palette.readCategoryColors.plain) },
            { color: tintedPlainRead(palette) },
          ],
          label: 'Overlapping reads (tint = depth)',
        }
}

/**
 * The name one connection color goes by, so a hover and the key row it sends
 * the reader to say the same thing. The inter-chromosomal color is one name
 * for a split read and a mate pair alike, since the color says only that the
 * connection crosses chromosomes.
 */
export function arcColorCategoryLabel(
  category: ArcCategory,
  declared: Partial<Record<ReadColorCategory, string>> = {},
) {
  return isArcSplitCategory(category)
    ? ARC_SPLIT_LABELS[category]
    : (declared[category] ?? CATEGORY_LEGEND[category])
}

/**
 * The connections' key heading, named after what is drawn: the band's arcs,
 * the read cloud's flat lines, or with the band off the pileup connectors.
 */
export function arcLegendTitle(readConnections: ReadConnectionsMode) {
  return readConnections === 'rule'
    ? 'Read cloud colors'
    : readConnections === 'link'
      ? 'Per-read arc colors'
      : 'Connector colors'
}

/**
 * The complete key for the connection colors, the band's and the pileup
 * connectors' together. `getAlignmentsColorScales` merges it with the read key
 * where they share a color, rather than subtracting here: a section listing
 * three of the seven colors its heading names is worse than the repetition it
 * avoids.
 */
export function getArcLegendItems(
  presentCategories: ReadonlySet<ArcCategory>,
  palette: ColorPalette,
  declared: Partial<Record<ReadColorCategory, string>> = {},
): LegendItem[] {
  const present = [...presentCategories]
  return [
    ...bucketItems(
      new Set(present.filter(c => !isArcSplitCategory(c))),
      palette,
      declared,
    ),
    // Its own row beside the pair twin it shares a swatch with: the pair row's
    // words describe mates, which a split read has none of.
    ...present.filter(isArcSplitCategory).map(category => ({
      color: rgb255(arcCategoryColor(palette, category)),
      label: ARC_SPLIT_LABELS[category],
    })),
  ]
}

/**
 * How the two ends of a connection relate, as a noun phrase, where its color
 * category is a split class; undefined for any other, which says nothing of
 * the read's own ends.
 */
export function arcSplitRelation(category: ArcCategory) {
  return isArcSplitCategory(category)
    ? ARC_SPLIT_RELATIONS[category]
    : undefined
}

/**
 * The key row for the split-read connectors drawn through a segment the view
 * never fetched, which paint `colorThroughHidden` and key no class row; none
 * where `drawn` is false.
 */
export function throughHiddenLegendItems(
  drawn: boolean,
  palette: Pick<ColorPalette, 'colorThroughHidden'>,
): LegendItem[] {
  return drawn
    ? [
        {
          color: rgb255(palette.colorThroughHidden),
          label: THROUGH_HIDDEN_LABEL,
        },
      ]
    : []
}

// The modification family's own key: the methylation views (fill-unmarked and
// bisulfite) key the 5mC/5hmC states, not the per-type MM palette; every other
// modification view keys each detected type in the color the reads use. Blue
// is only ever an unmethylated cytosine, so its swatch follows the cytosines
// drawn: a 6mA-only read in the fill view draws none.
function modificationLegend(
  layer: ModificationLayer,
  detectedModifications: ReadonlyMap<string, string>,
  presentModifications: ReadonlySet<string> | undefined,
): LegendItem[] {
  const keyed = keyedModifications(
    layer,
    detectedModifications,
    presentModifications,
  )
  const isMethylation = usesMethylationLegend(layer)
  const items = isMethylation
    ? methylationLegend(layer, keyed)
    : [...keyed].map(([type, color]) => ({
        color,
        label: getModificationName(type),
      }))
  // Bisulfite keys nothing here and is cytosine by construction.
  const drawsCytosines =
    layer.field === 'bisulfite' || [...keyed.keys()].some(isMethylationFillType)
  return [
    ...items,
    ...(paintsUnmodifiedState(layer) && drawsCytosines
      ? [{ color: unmethylated5mC, label: 'Unmethylated' }]
      : []),
  ]
}

// One swatch per value of a CPU-baked field (tag values, or mate refNames
// under chromosome painting) that the rendered reads actually carry, colored
// through the same scale the paint path resolves each read with, so a swatch is
// the color drawn by construction. Sorted by value, so the order is a property
// of the vocabulary rather than of which region streamed in first, and a value
// met here first is dealt in the order the bake deals.
//
// The values are `presentTagValues` and nothing else: what is ON SCREEN is the
// whole answer, so panning away from chr7 under chromosome painting drops it.
//
// The empty string is what the worker reports for a read the field resolved no
// value for (no mate, or the tag absent). Dropped, because it paints the
// neutral fallback rather than a value's color, and `noTagValue` is what keys
// that neutral — under a name.
function bakedValueLegend(
  field: string,
  present: ReadonlySet<string> | undefined,
  refNamePosition: RefNamePosition | undefined,
  scale: BakedColorScale | undefined,
  sectionOrder: ((a: string, b: string) => number) | undefined,
  names: ReadonlyMap<string, string> = new Map(),
  descending = false,
): LegendItem[] {
  if (scale?.kind === 'linear') {
    return []
  }
  if (scale?.kind === 'threshold') {
    const items = scale.bins.map(({ color, label }) => ({
      color,
      label: names.get(label) ?? `${field} ${label}`,
    }))
    return descending ? items.toReversed() : items
  }
  const unknown = scale?.unknown
  const listed = new Set(scale?.domain)
  const colorOf = scale?.color ?? undeclaredValueColor(field, refNamePosition)
  const values = [...(present ?? [])].filter(
    value => value !== '' && (unknown === undefined || listed.has(value)),
  )
  const sorted = sectionOrder
    ? [...values].sort(sectionOrder)
    : scale?.declared
      ? [...values].sort(groupKeyComparator(scale.domain))
      : sortedBakedValues(values, field, refNamePosition)
  const others =
    unknown &&
    [...(present ?? [])].some(value => value !== '' && !listed.has(value))
  return [
    ...sorted.map(value => ({
      color: colorOf(value),
      label: names.get(value) ?? value,
    })),
    ...(others ? [{ color: unknown, label: OTHER_VALUES_LABEL }] : []),
  ]
}

/**
 * The key of a tag, attribute or MAPQ painted through a linear ramp, its ends
 * called by `names` where the config names them.
 */
export function bakedRampScale(
  field: string | undefined,
  scale: BakedColorScale | undefined,
  extent?: readonly [number, number],
  names?: readonly string[],
): RampScale | undefined {
  return scale?.kind === 'linear' && field !== undefined
    ? {
        kind: 'ramp',
        id: READS_RAMP_ID,
        title: isReadDimension(field) ? FACET_LABELS[field] : field,
        domain: [...scale.domain],
        stops: scale.stops,
        extent,
        names,
      }
    : undefined
}

type Extent = readonly [number, number] | undefined

/**
 * The color bars: the per-base layer's first, as its rows are, then the read
 * fill's. Each extent is the loaded values' span, which marks an end they run
 * past.
 */
export function colorRampScales({
  colorField,
  baseLayer,
  bakedScale,
  linearFieldExtent,
  baseQualityExtent,
  names,
}: {
  colorField: string | undefined
  baseLayer: BaseLayer | undefined
  bakedScale: BakedColorScale | undefined
  linearFieldExtent: Extent
  baseQualityExtent: Extent
  names?: readonly string[]
}): RampScale[] {
  const readRamp = bakedRampScale(
    colorField,
    bakedScale,
    linearFieldExtent,
    names,
  )
  // No extent is no scored base in view, which the ramp would key for nothing.
  return [
    ...(baseLayer?.field === 'baseQuality' && baseQualityExtent
      ? [
          qualityRampScale(
            'base-quality-ramp',
            'Base quality',
            BASE_QUALITY_RAMP_MAX,
            baseQualityExtent,
          ),
        ]
      : []),
    ...(readRamp ? [readRamp] : []),
  ]
}

// Chromosome painting lists in the assembly's own chromosome order — the order
// the reads are colored in (`refNameColor` hands the palette out by position),
// so the swatch column reads down the karyotype. A name the assembly cannot
// place, and every name while it is still loading, falls back to the rule above
// and sorts after the placed ones.
function sortedBakedValues(
  values: string[],
  field: string,
  refNamePosition: RefNamePosition | undefined,
) {
  const compare = bakedValueOrder(values)
  const position = field === 'mateRefName' ? refNamePosition : undefined
  return position === undefined
    ? [...values].sort(compare)
    : [...values].sort((a, b) => {
        const posA = position(a)
        const posB = position(b)
        return posA === undefined
          ? posB === undefined
            ? compare(a, b)
            : 1
          : posB === undefined
            ? -1
            : posA - posB
      })
}

// XS/TS/ts encode strand rather than a categorical value, so they are keyed by
// the strand pair rather than by discovered values.
function isStrandTag(colorField: string | undefined) {
  const tag = fieldTag(colorField)
  return tag !== undefined && STRAND_TAGS.has(tag)
}

// The field's own key, before the cross-cutting buckets are appended. Every
// branch returns just its own swatches; nothing here reads presentCategories.
//
// Takes the caller's own bag, minus the fields only the cross-cutting tail
// reads. Six positional arguments of which four are optional maps and sets was
// the alternative, and three of them are the same shape.
type FillLegendArgs = Pick<
  ReadDisplayLegendArgs,
  | 'colorField'
  | 'baseLayer'
  | 'detectedModifications'
  | 'presentModifications'
  | 'presentTagValues'
  | 'refNamePosition'
  | 'bakedScale'
  | 'sectionOrder'
  | 'baseQualityUnavailable'
  | 'labels'
  | 'descending'
> & { palette: ColorPalette }

// The per-base layer's own rows: the base vocabulary, the modification types
// drawn, or the one flat bucket beside the quality ramp's color bar.
function baseLayerLegend({
  baseLayer,
  palette,
  detectedModifications,
  presentModifications,
  baseQualityUnavailable,
}: FillLegendArgs): LegendItem[] {
  if (baseLayer?.field === 'baseQuality') {
    return baseQualityUnavailable
      ? [
          {
            color: rgb255(palette.readCategoryColors.plain),
            label: 'Base quality unavailable',
          },
        ]
      : []
  }
  if (baseLayer?.field === 'base') {
    return BASE_LEGEND.map(({ key, label }) => ({
      color: rgb255(palette[key]),
      label,
    }))
  }
  return baseLayer
    ? modificationLegend(
        baseLayer,
        detectedModifications ?? new Map(),
        presentModifications,
      )
    : []
}

// The strand rows the reads' XS/TS/ts values paint. XS and TS name the
// strand; ts is relative to the read's own, so either value can paint both.
function strandTagLegend(
  tag: string | undefined,
  present: ReadonlySet<string> | undefined,
  palette: ColorPalette,
): LegendItem[] {
  const plus = present?.has('+') === true
  const minus = present?.has('-') === true
  const relative = tag === 'ts'
  return [
    ...(plus || (relative && minus)
      ? [{ color: rgb255(palette.colorFwdStrand), label: 'Forward strand' }]
      : []),
    ...(minus || (relative && plus)
      ? [{ color: rgb255(palette.colorRevStrand), label: 'Reverse strand' }]
      : []),
  ]
}

function readFillLegend({
  colorField,
  palette,
  presentTagValues,
  refNamePosition,
  bakedScale,
  baseLayer,
  sectionOrder,
  labels,
  descending,
}: FillLegendArgs): LegendItem[] {
  // The plain fill paints every read one flat color ('plain'),
  // which isn't a CATEGORY_LEGEND bucket, so without an explicit entry its
  // legend would be empty and "Show legend" would render nothing.
  if (colorField === undefined) {
    // Under a modification layer the plain fill is that layer's strand tint,
    // which the buckets key.
    return paintsModifications(baseLayer)
      ? []
      : [
          {
            color: rgb255(palette.readCategoryColors.plain),
            label: baseLayer ? 'Read' : 'Reads',
          },
        ]
  }
  if (isStrandTag(colorField) && !bakedScale?.declared) {
    return strandTagLegend(fieldTag(colorField), presentTagValues, palette)
  }
  // The baked fields key only the values that occurred; the other fields'
  // buckets are `bucketItems`'.
  return isBakedField(colorField)
    ? bakedValueLegend(
        colorField,
        presentTagValues,
        refNamePosition,
        bakedScale,
        sectionOrder,
        labels?.values,
        descending,
      )
    : []
}

// The display-supplied half of the legend's inputs — everything but the live
// palette and the bucket scan, which the two consumers below split differently.
interface ReadDisplayLegendArgs {
  // `encoding.color.field`, undefined for the plain fill
  colorField: string | undefined
  // `encoding.color.scale.names` against what it names (`declaredReadLabels`)
  labels?: DeclaredReadLabels
  // A threshold key lists its highest interval first (`colorKeyDescending`).
  descending?: boolean
  // The per-base layer, keyed ahead of the read fill it paints over.
  baseLayer?: BaseLayer
  detectedModifications?: ReadonlyMap<string, string>
  // Which overlap kinds are on screen, none when empty — the display's
  // `overlapLegendRows`, which is the draw gate and a real overlap interval of
  // each kind, not just the layout. Last in the list because it modifies the
  // colors above it rather than adding one.
  overlaps?: readonly OverlapLegendRow[]
  // Values the rendered reads carry, for the CPU-baked fields — the display's
  // `presentTagValues`, and the whole swatch list for those fields. Undefined
  // means "not known here" and keys none; the empty set means the field has
  // values and none are on screen, which lists none either.
  presentTagValues?: ReadonlySet<string>
  // The same, for the modification types drawn on screen — the display's
  // `presentModifications`, off the marks rather than off the MM/ML parse.
  presentModifications?: ReadonlySet<string>
  // The display's `paintedRefNamePosition`, so a chromosome-painting swatch is
  // drawn by the same rule the reads are — hand the palette out by assembly
  // position, hash only where the order is unknown. Omitting it here is how the
  // box would key a color no read paints.
  refNamePosition?: RefNamePosition
  // The display's `bakedColorScale`: the scale the bake paints a tag, attribute
  // or mate reference through, so a swatch is the painted color.
  bakedScale?: BakedColorScale
  // Where the facet reads the color's field, the key lists in its order.
  sectionOrder?: (a: string, b: string) => number
  // Some drawn base carries no quality score.
  baseQualityUnavailable?: boolean
}

/**
 * Legend items for the alignments display: the active field's own key followed
 * by the cross-cutting buckets (unmapped mate, inter-chromosomal, supplementary,
 * split reads in chain mode) that actually occurred. `presentCategories` is the
 * set of read buckets seen in the rendered reads (from readColorCategory), so
 * only relevant swatches are listed, and `palette` is the live render palette so
 * swatch colors match the painted reads exactly. Modification swatches come from
 * `detectedModifications` (type code -> painted color), narrowed by
 * `presentModifications` because that map only ever grows. Tag /
 * chromosome-painting swatches are `presentTagValues` itself, colored through
 * the same pure function the reads are painted with, and mapping quality's
 * are its bins. A ramp over a field, and per-base quality's, is a color bar
 * (`colorRampScales`), keying only its unavailable bucket here.
 */
export function getReadDisplayLegendItems({
  colorField,
  baseLayer,
  presentCategories,
  palette,
  detectedModifications,
  presentTagValues,
  presentModifications,
  refNamePosition,
  bakedScale,
  sectionOrder,
  baseQualityUnavailable,
  overlaps = [],
  labels,
  descending,
}: ReadDisplayLegendArgs & {
  palette: ColorPalette
  presentCategories: ReadonlySet<ReadColorCategory>
}): LegendItem[] {
  // A strand tag keys fwd/rev itself, in those exact colors, so drop them from
  // the cross-cutting tail rather than listing the same two swatches again
  // under split-read wording.
  const categories = isStrandTag(colorField)
    ? new Set(
        [...presentCategories].filter(
          c => c !== 'fwdStrand' && c !== 'revStrand',
        ),
      )
    : presentCategories
  const args = {
    colorField,
    baseLayer,
    palette,
    detectedModifications,
    presentTagValues,
    presentModifications,
    refNamePosition,
    bakedScale,
    sectionOrder,
    baseQualityUnavailable,
    labels,
    descending,
  }
  return [
    ...baseLayerLegend(args),
    ...readFillLegend(args),
    ...bucketItems(
      categories,
      palette,
      readCategoryLabelOverrides(colorField, labels?.categories),
      levelKeysOf(colorFieldKindOf(colorField)),
      sectionOrder,
    ),
    ...overlaps.map(row => getOverlapLegendItem(palette, row)),
  ]
}
