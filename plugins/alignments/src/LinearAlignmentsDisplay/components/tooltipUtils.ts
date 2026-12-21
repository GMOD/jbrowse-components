import {
  formatBandLocation,
  formatInsertionLabel,
  formatLocationRange,
  readNameAt,
} from '@jbrowse/alignments-core'
import {
  SAM_FLAG_MATE_UNMAPPED,
  SAM_FLAG_SECONDARY,
  SAM_FLAG_SUPPLEMENTARY,
} from '@jbrowse/cigar-utils'
import { adapterRefNameText, toLocale } from '@jbrowse/core/util'
import { throughHiddenLines } from '@jbrowse/sv-core'

import { isChainData } from '../../RenderAlignmentDataRPC/types.ts'
import { isArcSplitCategory } from '../../features/arcs/arcSplitCategory.ts'
import {
  ARC_SHAPE_FLAT,
  isUnplacedArcShape,
} from '../../features/arcs/shapes.ts'
import {
  SPLICE_JUNCTION_NAME,
  breakendBase,
  junctionCountLabel,
  junctionName,
  mapq0Rows,
  readGapRow,
  splitClassOf,
} from '../../features/junctions/junctionClass.ts'
import {
  junctionMotifLabel,
  strandSign,
  strandVotes,
} from '../../features/junctions/motif.ts'
import { forEachSAEntry } from '../../features/junctions/splitJunctions.ts'
import { arcSlotCategory } from '../../shaders/palettes.ts'
import { classifyInsertSize } from '../../shared/insertSizeStats.ts'
import { nextRefAt } from '../../shared/readNextRefs.ts'
import { getCigarTypeLabel } from '../../shared/types.ts'
import { MAPQ_UNAVAILABLE } from '../../shared/util.ts'
import { READ_COLOR_CATEGORY_BY_INDEX } from '../colorUtils.ts'
import { getCoverageBin, getInterbaseBin } from './positionStats.ts'

import type { PileupDataResult } from '../../RenderAlignmentDataRPC/types'
import type {
  PartnerLocus,
  RegionInfo,
  SkippedPiece,
} from '../../features/arcs/arcTypes.ts'
import type { ArcHit, TickHit } from '../../features/arcs/bandFeed.ts'
import type { MergedJunction } from '../../features/junctions/junctions.ts'
import type { ConnectorHit } from '../../features/linkedReads/connectorFeed.ts'
import type { ModificationHitResult } from '../../features/modification/hitTest.ts'
import type { CigarHitResult } from '../../shared/hitTestTypes.ts'
import type { InsertSizeBand } from '../../shared/insertSizeStats.ts'
import type { ReadColorCategory } from '../colorUtils.ts'
import type { CoverageBin, InterbaseBin } from './positionStats.ts'
import type { AdapterRefName } from '@jbrowse/core/util'

// Lines of plain text, rendered as text nodes: a read name or a tag value can
// hold `<`, `>` or `&`, and there is no markup here for them to be mistaken for.
export interface TextTooltipPayload {
  type: 'text'
  title?: string
  lines: string[]
}

export interface IndicatorTooltipPayload {
  type: 'indicator'
  bin: InterbaseBin
  refName: string
}

export interface CoverageTooltipPayload {
  type: 'coverage'
  bin: CoverageBin
  refName: string
}

export interface ModificationTooltipPayload extends ModificationHitResult {
  type: 'modification'
  refName: string
  snpBase?: string
}

export interface JunctionTooltipPayload {
  type: 'junctions'
  // 'Splice junction', or the name of the junction's kind
  name: string
  start: number
  end: number
  score: number
  countLabel: string
  depthShare?: string
  // How a split junction's count was taken where no loaded region holds a
  // foot: from the reads whose pieces reach the window, which can be short
  countNote?: string
  // the reads at MAPQ 0 at each end, and the read bases at a split's join
  evidence: { label: string; value: string }[]
  // a splice's alone, the one kind a transcript strand votes on
  strand?: string
  refName: string
  // The end's chromosome, present only when a split read joins two: the
  // location is then two positions, as an interchromosomal arc's is, and
  // `start` and `end` are the bases its breakends name (`breakendBase`).
  endRefName?: string
  // 'GT-AG (canonical)' / 'GC-AG (canonical)' / 'AT-AC (canonical)' /
  // 'non-canonical', naming the motif's strand where the reads state the other
  // (`junctionMotifLabel`); absent when neither end was ever read off the
  // reference
  motif?: string
}

export interface ArcTooltipPayload {
  type: 'arc'
  refName: string
  // The two endpoints in absolute genomic bp, ordered left-to-right — UNLESS
  // `endRefName` is set, where they are the bases the read holds at
  // `refName`'s end and `endRefName`'s end (`PendingArcEndpoints.p1Base`), in
  // that order and ordering them would be meaningless.
  start: number
  end: number
  // The far end's chromosome, present only when it differs from `refName`. An
  // interchromosomal arc is the one mark whose two feet are not on one number
  // line, so it is rendered as two positions rather than as a range with a
  // distance: `chr22:23,290,313-130,853,964` names one chromosome and a
  // coordinate from another, and a bp distance between chromosomes is not a
  // quantity. As a tick this fact was readable from the mark itself; as an arc
  // the color is the only channel carrying it, so the hover has to say it.
  endRefName?: string
  // Reads behind this arc. One arc is one junction since `resolveArcs`, so this
  // is the number the stroke width encodes — and the reason the hover is worth
  // having: the picture ranks junctions, and this says by how much.
  support: number
  // The color bucket's own wording, so the tooltip names what the color already
  // says. Undefined for a bucket with no single swatch.
  category: string | undefined
  // |tlen| for a read-cloud flat line, which is the quantity its Y encodes.
  // Absent for a curved arc, whose Y is derived from the endpoints and would
  // just restate the span.
  insertSize?: number
  // How far away the partner is, for a read-cloud mark whose partner is outside
  // every loaded region. Present INSTEAD of the location range, which such a
  // mark cannot answer: its two feet are collapsed onto the one end the view can
  // place, so `start` and `end` are that single coordinate and a range between
  // them is zero wide. See `ARC_SHAPE_FLAT_UNPLACED`.
  unplacedPartnerBp?: number
  // An insertion-class split arc's ends are where its two pieces overlap or
  // miss on the reference, and a "Distance" beside "Split read (insertion)"
  // reads as the insertion's size.
  omitDistance?: true
  // A path arc's pieces out of view, as loci (`skippedPartsText`).
  skippedParts?: string
}

// An interchromosomal connector tick. Its own payload rather than an
// `ArcTooltipPayload` with optional halves: a tick has ONE endpoint, no span, no
// insert size and no color bucket (every tick is ARC_COLOR_INTERCHROM), and
// what it does have — the chromosomes on the far side — no arc has.
export interface ArcLineTooltipPayload {
  type: 'arcLine'
  refName: string
  // The base the reads hold at the breakpoint (`PartnerLocus.nearBase`): one
  // where every family agrees, else one per family, named.
  locations: TickLocation[]
  // The chromosome(s) the reads through this breakpoint have their partners on,
  // sorted. Never empty. More than one is a genuinely complex rearrangement
  // rather than a formatting edge case, so the tooltip lists them all.
  partnerRefNames: string[]
  // Where the reads land, most first — the window a reader would add next.
  partnerLoci: PartnerLocus[]
  // Reads behind the tick, which is what its stroke width encodes.
  support: number
  // Whether the far end of every connection under this tick is somewhere the
  // view cannot show. True in arc mode and only there, which is a property of
  // the feed rather than a hedge: `resolveArcs` sends a connection with both
  // feet in displayed regions to the cross-region ARC, so a tick that survives
  // `lineTouchesRegion` can only have been pushed for a partner that resolved
  // to no region. Read cloud is the exception — it ticks every
  // interchromosomal connection, displayed partner or not, because the cloud's
  // Y axis is insert size and a connection between chromosomes has none.
  //
  // The hover needs it because naming the partner chromosome is not enough when
  // that chromosome is ON SCREEN with arcs into it: the reader looks across,
  // finds the partner window, and has no way to learn that these particular
  // reads land outside it.
  partnerOffView: boolean
}

export interface TickLocation {
  base: number
  family?: 'split reads' | 'pairs'
}

// "Supported by 1 read" / "Supported by 12 reads". Singular at 1 so a lone
// connection does not read as a suspiciously weak junction.
export function readCount(support: number) {
  return support === 1 ? '1 read' : `${toLocale(support)} reads`
}

export function supportLabel(support: number) {
  return `Supported by ${readCount(support)}`
}

export type TooltipPayload =
  | TextTooltipPayload
  | IndicatorTooltipPayload
  | CoverageTooltipPayload
  | ModificationTooltipPayload
  | JunctionTooltipPayload
  | ArcTooltipPayload
  | ArcLineTooltipPayload

const PAIR_ORIENTATION_NAMES = ['', 'LR', 'RL', 'RR', 'LL'] as const

// Only the abnormal orientations get a line of their own — LR (1) is the normal
// pair and 0 is "unknown", neither of which is worth reporting. Indexed by the
// same pairOrientationToNum encoding as PAIR_ORIENTATION_NAMES, so a lookup miss
// IS the "nothing to say" answer and no separate `> 1` guard is needed.
const ABNORMAL_ORIENTATION_DESCRIPTIONS: Record<number, string> = {
  2: 'Outward facing pair',
  3: 'Both mates reverse strand',
  4: 'Both mates forward strand',
}

// Human-readable pair anomalies for the tooltip. An unmapped mate or an
// inter-chromosomal mate makes insert size / orientation meaningless (matching
// the dedicated color buckets), so those pre-empt everything. Otherwise a
// same-chromosome pair can be BOTH abnormally oriented AND have an anomalous
// insert size, so both lines are reported — unlike the single fill color, which
// must pick one. Insert size flows through the shared classifyInsertSize (its
// unset-TLEN guard included) so it can't drift from the coloring thresholds.
//
// `interchrom` is the worker's per-read flag (buildReadInterchrom), NOT a
// refName comparison done here. RNEXT carries the BAM header's own naming
// (`chr1`) while a main-thread refName is assembly-canonical (`1`), so comparing
// them here reported every paired read on an aliased BAM as inter-chromosomal —
// and, being pre-emptive, swallowed its real orientation/insert-size lines. The
// worker does the same comparison with both names in file space, which is where
// the read fill gets it right, so reuse that verdict rather than re-deriving it.
function getPairTypeDescriptions({
  flags,
  pairOrientation,
  insertSize,
  interchrom,
  insertSizeStats,
  nextRef,
}: {
  flags: number
  pairOrientation: number
  insertSize: number
  interchrom: number
  insertSizeStats?: InsertSizeBand
  nextRef: AdapterRefName | undefined
}): string[] {
  if (flags & SAM_FLAG_MATE_UNMAPPED) {
    return ['Unmapped mate']
  }
  const mateRef = nextRef ? adapterRefNameText(nextRef) : ''
  if (interchrom === 1) {
    return [
      mateRef
        ? `Inter-chromosomal (mate on ${mateRef})`
        : 'Inter-chromosomal mate',
    ]
  }
  const out: string[] = []
  const orient = ABNORMAL_ORIENTATION_DESCRIPTIONS[pairOrientation]
  if (orient) {
    out.push(orient)
  }
  const insertClass = classifyInsertSize(insertSize, insertSizeStats)
  if (insertClass === 'long' && insertSizeStats) {
    out.push(
      `Long insert size (> ${toLocale(Math.round(insertSizeStats.upper))} bp)`,
    )
  } else if (insertClass === 'short' && insertSizeStats) {
    out.push(
      `Short insert size (< ${toLocale(Math.round(insertSizeStats.lower))} bp)`,
    )
  }
  return out
}

// The span the chain covers in THIS region, from the chain arrays rather than
// from the read at `idx`. `hitTestChain` answers a hover with the chain's FIRST
// read, so a cursor on the connecting line between two mates was told mate 1's
// coordinates under a heading naming the whole template — and the connecting
// line is a thing users hover on purpose now that chain mode draws one across
// displayed regions too. Falls back to the read's own span for a hover that
// resolved no chain (an ordinary read, or data with no chain metadata).
function chainSpan(rpcData: PileupDataResult, idx: number) {
  const chainIdx = rpcData.readChainIndices?.[idx]
  const start =
    chainIdx === undefined ? undefined : rpcData.chainAbsMinStarts?.[chainIdx]
  const end =
    chainIdx === undefined ? undefined : rpcData.chainAbsMaxEnds?.[chainIdx]
  return start !== undefined && end !== undefined
    ? { start, end }
    : {
        start: rpcData.readPositions[idx * 2] ?? 0,
        end: rpcData.readPositions[idx * 2 + 1] ?? 0,
      }
}

// A read's own lines: where it sits, its MAPQ and its pair. A synteny block
// shows its description instead (`readBlockLines`).
function readLines(rpcData: PileupDataResult, idx: number, refName: string) {
  const { start, end } = chainSpan(rpcData, idx)
  const flags = rpcData.readFlags[idx] ?? 0
  const insertSize = rpcData.readInsertSizes[idx] ?? 0
  const pairOrientation = rpcData.readPairOrientations[idx] ?? 0
  const mapq = rpcData.readMapqs[idx]
  const orientName = PAIR_ORIENTATION_NAMES[pairOrientation]
  return [
    `${formatLocationRange(refName, start, end)} (${rpcData.readStrands[idx] === -1 ? '-' : '+'})`,
    // 255 is the SAM spec's "not available", which the color field, the
    // legend and the group-by dimension all name rather than plot — so the row
    // says it too instead of reporting the sentinel as a very good alignment.
    ...(mapq === undefined
      ? []
      : [mapq === MAPQ_UNAVAILABLE ? 'MAPQ unavailable' : `MAPQ: ${mapq}`]),
    // readInsertSizes is |TLEN| already (buildBaseFeatureData abs's it).
    ...(insertSize === 0 ? [] : [`Template length: ${toLocale(insertSize)}`]),
    ...(orientName ? [`Pair orientation: ${orientName}`] : []),
    ...getPairTypeDescriptions({
      flags,
      pairOrientation,
      insertSize,
      interchrom: rpcData.readInterchrom[idx] ?? 0,
      insertSizeStats: rpcData.insertSizeStats,
      nextRef: nextRefAt(rpcData, idx),
    }),
    ...(flags & SAM_FLAG_SUPPLEMENTARY ? ['Supplementary alignment'] : []),
    ...(flags & SAM_FLAG_SECONDARY ? ['Secondary alignment'] : []),
    ...otherAlignmentLines(rpcData.readSuppAlignments?.[idx]),
  ]
}

const SHOWN_OTHER_ALIGNMENTS = 2

/** The read's other pieces off its SA tag, in read order. */
export function otherAlignmentLines(sa: string | undefined) {
  const pieces: {
    line: string
    clip: number
  }[] = []
  if (sa) {
    forEachSAEntry(sa, (nameStart, nameEnd, start, end, strand, clip, mapq) => {
      const location = formatLocationRange(
        sa.slice(nameStart, nameEnd),
        start,
        end,
      )
      const mapqText = Number.isNaN(mapq) ? '' : ` MAPQ ${mapq}`
      pieces.push({
        line: `Also aligned: ${location} (${strand === -1 ? '-' : '+'})${mapqText}`,
        clip,
      })
    })
  }
  pieces.sort((a, b) => a.clip - b.clip)
  const more = pieces.length - SHOWN_OTHER_ALIGNMENTS
  return [
    ...pieces.slice(0, SHOWN_OTHER_ALIGNMENTS).map(p => p.line),
    ...(more > 0 ? [`and ${more} more`] : []),
  ]
}

/**
 * The pileup hover, in every mode, and the one place that names a read's COLOR.
 *
 * One formatter for both modes: `chainSpan` is the chain's extent where there is
 * a chain and the read's own where there isn't, every other row reads a field
 * the worker fills either way, and a row with nothing to say appends nothing.
 *
 * A synteny block shows its description (`readBlockLines`: each side's
 * assembly, name and span, whether it is inverted, its identity and the like)
 * in place of the read's lines, and names its color only in chain mode: the
 * description already states the strand and the other side's contig that the
 * other color fields paint.
 *
 * In chain mode a split mate's color comes from its own primary's strand, which
 * the hovered record does not carry, so naming the bucket connects the color to
 * the legend row that explains it.
 *
 * `categoryLabel` arrives already carrying the field's rewording (the model's
 * `readCategoryLabel`), so this line and the swatch cannot disagree. Undefined
 * for the buckets with no single name — the mapq/tag/modification ramps, and an
 * ordinary unbucketed read — which append nothing rather than a blank row.
 */
export function formatReadTooltip(
  rpcData: PileupDataResult,
  idx: number,
  refName: string,
  categoryLabel?: (c: ReadColorCategory) => string | undefined,
): TextTooltipPayload {
  const name = readNameAt(rpcData, idx)
  const title = rpcData.readTooltipValues?.[idx] || name
  const block = rpcData.readBlockLines?.[idx]

  // `readColorCategories` is EMPTY until the main thread bakes it — the worker
  // ships it that way — so this is a real absence on a hover that beats the
  // bake, not a defensive `?.`. Both halves resolve to "say nothing" rather than
  // to a `Color: undefined` row.
  const bucket =
    READ_COLOR_CATEGORY_BY_INDEX[rpcData.readColorCategories[idx] ?? -1]
  const category = bucket && categoryLabel?.(bucket)
  const namesColor =
    category && bucket !== 'secondary' && (!block || isChainData(rpcData))

  return {
    type: 'text',
    title,
    lines: [
      ...(title === name || name === '' ? [] : [`Name: ${name}`]),
      ...(block ? block.split('\n') : readLines(rpcData, idx, refName)),
      ...(namesColor ? [`Color: ${category}`] : []),
    ],
  }
}

export function formatCigarTooltip(
  cigarHit: CigarHitResult,
): TextTooltipPayload {
  return { type: 'text', lines: [cigarLabel(cigarHit)] }
}

function cigarLabel(cigarHit: CigarHitResult) {
  const pos = toLocale(cigarHit.position + 1)
  switch (cigarHit.type) {
    case 'mismatch': {
      // Absent = the read reported no base quality; omit the parenthetical
      // rather than invent one. Q0 is a score and prints, which is the point of
      // resolving the sentinel in `hitTestMismatch` rather than here: the worst
      // possible call is worth showing, and truthiness could not tell the two
      // apart.
      const qual = cigarHit.qual === undefined ? '' : ` (Q${cigarHit.qual})`
      return `SNP: ${cigarHit.base} at ${pos}${qual}`
    }
    case 'insertion':
      return `${formatInsertionLabel(cigarHit.length, cigarHit.sequence)} at ${pos}`
    // deletion / skip / softclip / hardclip all read "<label> (Nbp) at pos", and
    // the label comes from the shared vocabulary so the hover, the widget title,
    // and the context menu can't spell the same op three ways.
    default:
      return `${getCigarTypeLabel(cigarHit.type)} (${cigarHit.length}bp) at ${pos}`
  }
}

export function formatIndicatorTooltip(
  position: number,
  blockRpcData: PileupDataResult,
  refName: string,
): IndicatorTooltipPayload | undefined {
  const bin = getInterbaseBin(position, blockRpcData)
  return bin ? { type: 'indicator', bin, refName } : undefined
}

export function formatCoverageTooltip(
  position: number,
  blockRpcData: PileupDataResult,
  refName: string,
): CoverageTooltipPayload | undefined {
  const bin = getCoverageBin(position, blockRpcData)
  return bin ? { type: 'coverage', bin, refName } : undefined
}

export function formatModificationTooltip(
  hit: ModificationHitResult,
  refName: string,
  snpBase?: string,
): ModificationTooltipPayload {
  return { type: 'modification', ...hit, refName, snpBase }
}

const COUNTED_WITHOUT_BREAKPOINT =
  'Counted without either breakpoint loaded; zoom out to a breakpoint for every read'

function withVotes(strand: string, votes: string | undefined) {
  return votes === undefined ? strand : `${strand} (${votes})`
}

// Whether a loaded region holds the base a breakend's arm keeps.
function holdsBreakend(
  loaded: readonly RegionInfo[],
  refName: string,
  bp: number,
  foot: number,
) {
  const base = breakendBase(bp, foot)
  return loaded.some(
    r => r.refName === refName && r.start <= base && base < r.end,
  )
}

// The hover of a junction the junctions marks' hit test found
// (`resolveJunctionHover`). `loaded` is the fetch, named as the junctions are
// (`canonicalLoadedRegionInfos`).
export function formatJunctionTooltip(
  junction: Omit<MergedJunction, 'key'>,
  loaded: readonly RegionInfo[],
): JunctionTooltipPayload {
  const {
    start,
    end,
    count,
    strand,
    refName,
    endRefName,
    motif,
    kind,
    splitFraction,
    feet,
  } = junction
  const joinsReferences = endRefName !== refName
  const countedWithoutBreakpoint =
    splitClassOf(kind) !== undefined &&
    !holdsBreakend(loaded, refName, start, feet[0]) &&
    !holdsBreakend(loaded, endRefName, end, feet[1])
  return {
    type: 'junctions',
    name: kind === 'splice' ? SPLICE_JUNCTION_NAME : junctionName(kind),
    start: joinsReferences ? breakendBase(start, feet[0]) : start,
    end: joinsReferences ? breakendBase(end, feet[1]) : end,
    score: count,
    countLabel: junctionCountLabel(kind),
    // A share of the depth at feet no loaded region holds is not one.
    ...(countedWithoutBreakpoint
      ? { countNote: COUNTED_WITHOUT_BREAKPOINT }
      : splitFraction === undefined
        ? {}
        : { depthShare: `${Number((splitFraction * 100).toPrecision(2))}%` }),
    evidence: [...mapq0Rows(junction), readGapRow(junction)].filter(
      row => row !== undefined,
    ),
    refName,
    ...(joinsReferences ? { endRefName } : {}),
    ...(kind === 'splice'
      ? {
          strand: withVotes(
            strand === 0 ? 'unknown' : strandSign(strand),
            strandVotes(junction.fwd, junction.rev, count, strand),
          ),
          motif: junctionMotifLabel(motif, strand),
        }
      : {}),
  }
}

// The hover of a connection the band's hit test found (`resolveArcBandHover`).
//
// The endpoints are ordered here rather than at the hit test, which reports them
// as the worker resolved them (mate 1, mate 2). A location range reads
// backwards otherwise, and the arc itself is symmetric — `arcKey` already
// treats the pair as ordered, so nothing downstream distinguishes them.
//
// UNLESS the two ends are on different chromosomes, where ordering them is
// meaningless and `min`/`max` over the two bp is a locstring naming one
// chromosome and a coordinate from another. `endRefName` is what separates the
// two cases: absent or equal, this is a range; different, it is two positions,
// and the partner chromosome is exactly what a tick's hover was worth more than
// an arc's before the arc could be drawn at all.
export function formatArcTooltip(
  hit: Pick<
    ArcHit,
    | 'x1'
    | 'x2'
    | 'support'
    | 'shapeType'
    | 'spanBp'
    | 'colorType'
    | 'bases'
    | 'endRefName'
    | 'skippedPieces'
  >,
  refName: string,
  category: string | undefined,
): ArcTooltipPayload {
  const { endRefName, bases } = hit
  if (endRefName !== undefined && endRefName !== refName) {
    return {
      type: 'arc',
      refName,
      // NOT ordered: the first base belongs to `refName` and the second to
      // `endRefName`, and swapping them would put each coordinate under the
      // other's chromosome.
      start: bases[0],
      end: bases[1],
      endRefName,
      support: hit.support,
      category,
    }
  }
  // The partner is off screen, so there is no range and no distance to print
  // between two coordinates — only where this end is and how far away the other
  // one was reported to be.
  if (isUnplacedArcShape(hit.shapeType)) {
    return {
      type: 'arc',
      refName,
      start: bases[0],
      end: bases[0],
      support: hit.support,
      category,
      unplacedPartnerBp: hit.spanBp,
    }
  }
  // A split arc spans its interval, as the aggregate arc does; a pair spans the
  // bases its two reads hold, which for an unfetched mate is PNEXT.
  const slot = arcSlotCategory(hit.colorType)
  const split = isArcSplitCategory(slot)
  return {
    type: 'arc',
    refName,
    start: split ? Math.min(hit.x1, hit.x2) : Math.min(...bases),
    end: split ? Math.max(hit.x1, hit.x2) : Math.max(...bases) + 1,
    support: hit.support,
    category,
    // ARC_SHAPE_FLAT alone — the read cloud's placed MATE LINK, the one shape
    // whose `spanBp` is a template length. Deliberately not `isFlatArcShape`,
    // which is the right predicate for "does this draw as a bar" and the wrong
    // one for "does this have an insert size": it also admits
    // ARC_SHAPE_FLAT_SPLIT, and a split junction has no TLEN at all.
    // `computeArcShape` gives that arm `spanBp = |p2Bp - p1Bp|`, which is
    // exactly `end - start` above, so the row was the Distance line over again
    // under a name the read cannot support. The unplaced shape is handled
    // above, where the same number is the distance to a partner rather than a
    // template length a molecule had.
    //
    // A curve is excluded for the milder reason: its Y is the genomic radius,
    // half the span already shown.
    //
    // `spanBp`, NOT the `yBp` it draws at: the read cloud scales a line's Y by
    // a ±8% jitter so coincident pairs don't stack, and reading the drawn
    // position back reported that jittered number as the template length. The
    // hit no longer carries the drawn position at all.
    ...(hit.shapeType === ARC_SHAPE_FLAT ? { insertSize: hit.spanBp } : {}),
    ...(slot === 'splitInsertion' ? { omitDistance: true } : {}),
    ...(hit.skippedPieces?.length
      ? { skippedParts: skippedPartsText(hit.skippedPieces) }
      : {}),
  }
}

const SKIPPED_PART_ROWS = 3

/**
 * A path arc's skipped pieces as the loci the pileup connector's hover names,
 * the first few and a count of the rest: reads in repeats can reach many.
 */
export function skippedPartsText(pieces: readonly SkippedPiece[]) {
  const loci = pieces.map(p => formatLocationRange(p.refName, p.start, p.end))
  const shown = loci.slice(0, SKIPPED_PART_ROWS).join(', ')
  const rest = loci.length - SKIPPED_PART_ROWS
  return rest > 0 ? `${shown} and ${rest} more` : shown
}

function familyOf(split: boolean) {
  return split ? 'split reads' : 'pairs'
}

function tickLocations(loci: PartnerLocus[]) {
  const nearBases = new Set(loci.map(l => l.nearBase))
  const families = new Map<string, TickLocation>()
  for (const { nearBase, split } of loci) {
    families.set(`${split}\0${nearBase}`, {
      base: nearBase,
      family: familyOf(split),
    })
  }
  return nearBases.size > 1
    ? [...families.values()].sort(
        (a, b) =>
          Number(a.family === 'pairs') - Number(b.family === 'pairs') ||
          a.base - b.base,
      )
    : [...nearBases].map(base => ({ base }))
}

const LANDING_ROWS = 3

// A tick's "Reads land at" rows, capped, every split-read site first and never
// cut, each naming its family where split reads and pairs share the tick.
export function landingRows(loci: PartnerLocus[]) {
  const split = loci.filter(l => l.split)
  const pairs = loci.filter(l => !l.split)
  const mixed = split.length > 0 && pairs.length > 0
  const shown = [...split, ...pairs].slice(
    0,
    Math.max(LANDING_ROWS, split.length),
  )
  return {
    rows: shown.map(({ refName, base, support, split }) =>
      mixed
        ? `${formatBandLocation(refName, base)} (${familyOf(split)}, ${toLocale(support)})`
        : `${formatBandLocation(refName, base)} (${readCount(support)})`,
    ),
    more: loci.length - shown.length,
  }
}

// A connector tick's hover. `refName` is the region the tick is drawn in —
// which the hit result cannot carry, since the feed is bucketed by refName and
// each region's array holds only its own.
export function formatArcLineTooltip(
  hit: TickHit,
  refName: string,
  partnerOffView: boolean,
): ArcLineTooltipPayload {
  return {
    type: 'arcLine',
    refName,
    locations: tickLocations(hit.partnerLoci),
    partnerRefNames: hit.partnerRefNames,
    partnerLoci: hit.partnerLoci,
    support: hit.support,
    partnerOffView,
  }
}

/**
 * A connector's hover: what kind of connection it is and the two reads it
 * joins, and for a junction across unfetched segments the loci it stepped
 * through, the one place those are named.
 */
export function formatConnectorTooltip(
  hit: Pick<
    ConnectorHit,
    'label' | 'id1' | 'id2' | 'hiddenSegmentsBetween' | 'relation'
  >,
  infoOf: (id: string) => TooltipFeatureInfo | undefined,
): TextTooltipPayload {
  const parts: string[] = []
  for (const id of [hit.id1, hit.id2]) {
    const info = infoOf(id)
    if (info) {
      parts.push(formatFeatureLabel(info))
    }
  }
  const connection =
    parts.length > 0 ? `${hit.label}: ${parts.join(' → ')}` : hit.label
  return {
    type: 'text',
    lines: hit.hiddenSegmentsBetween?.length
      ? [
          connection,
          ...throughHiddenLines(hit.hiddenSegmentsBetween, hit.relation),
        ]
      : [connection],
  }
}

export interface TooltipFeatureInfo {
  id: string
  name: string
  start: number
  end: number
  strand: number
  refName: string
}

// "name chr1:1,001-1,100" for one read, for the connector mark's two-endpoint
// tooltip. No strand: the curve's own color already encodes orientation.
export function formatFeatureLabel(info: TooltipFeatureInfo) {
  return `${info.name || info.id} ${formatLocationRange(info.refName, info.start, info.end)}`
}
