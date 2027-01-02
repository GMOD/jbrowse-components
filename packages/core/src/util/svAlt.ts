import { parseBreakend } from '@gmod/vcf'
import {
  isTranslocationAllele,
  spanningInfoEnd,
  translocationMatePos,
} from '@jbrowse/add-track-core'

import type { JunctionEnd, JunctionRecord } from './junctionTypes.ts'
import type { Feature } from './simpleFeature.ts'
import type { Breakend } from '@gmod/vcf'

export const SV_SYMBOLIC_ALLELES = [
  '<TRA',
  '<CTX',
  '<BND',
  '<DEL',
  '<INV',
  '<INS',
  '<DUP',
  '<CNV',
]

/**
 * #api
 * The mate locString ("chr2:100") of a parsed breakend, or undefined when it
 * names no navigable position. Two ALT forms reach here without one: a single
 * breakend (`.A` / `G.`) has no mate at all, and the symbolic-mate forms
 * (`G<DEL>`, `<DEL>G`) get a placeholder `<DEL>:1` from parseBreakend, which
 * puts a symbolic allele id where a contig name belongs. Callers that navigate
 * or split-view a mate must drop both rather than treat `<DEL>` as a refName.
 */
export function getBreakendMateLocString(breakend?: Breakend) {
  const matePosition = breakend?.MatePosition
  return matePosition === undefined || matePosition.startsWith('<')
    ? undefined
    : matePosition
}

// 1000 Genomes' `<CN0>` and `<CN2>` and up read as the `<DEL>` and `<DUP>`
// svClassOfToken classes them as; `<CN1>` changes nothing, so it joins nothing
function spelledAsSv(alt: string) {
  const svClass = /^<CN\d+>$/.test(alt) ? svClassOfToken(alt.slice(1, -1)) : ''
  return svClass === 'DEL' || svClass === 'DUP' ? `<${svClass}>` : alt
}

// VCF 4.5 computes END rather than storing it: a DEL, DUP, INV or CNV allele
// ends |SVLEN| bases past POS. Every VCF version asks for one SVLEN per ALT; a
// file giving several ALTs one value is read as giving it to each.
function spannedEnd(
  feature: Feature,
  alt: string,
  svlen: unknown,
  alleleIndex: number,
) {
  if (!/^<(DEL|DUP|INV|CNV)[:>]/.test(alt) || !Array.isArray(svlen)) {
    return undefined
  }
  const len = Math.abs(
    Number(svlen.length === 1 ? svlen[0] : svlen[alleleIndex]),
  )
  return len > 0 ? feature.get('start') + 1 + len : undefined
}

/**
 * #api
 * Parse raw (non-assembly-resolved) mate coordinates from a VCF SV feature+alt.
 * Returns undefined when no mate coordinate info is found. `alleleIndex` is
 * `allele`'s place in `ALT`, which a record repeating one symbolic allele with
 * several lengths needs; it defaults to the first place it appears.
 */
export function parseSvAlt(
  feature: Feature,
  allele?: string,
  alleleIndex = Math.max(
    0,
    (feature.get('ALT') as string[] | undefined)?.indexOf(allele ?? '') ?? 0,
  ),
):
  | {
      mateRefName: string
      matePos: number // VCF 1-based coordinate
      // Which way the sequence each end KEEPS runs from its breakpoint, as a
      // tick direction (1 = right, -1 = left) — the same convention
      // StarFusionAdapter's `tickDirection` states, since the paired-arc
      // display draws both through one `mateDirection` field.
      mateDirection?: number
      joinDirection?: number
    }
  | undefined {
  const alt = allele === undefined ? undefined : spelledAsSv(allele)
  const bnd = alt !== undefined ? parseBreakend(alt) : undefined
  const mateLocString = getBreakendMateLocString(bnd)
  const refName = feature.get('refName')

  if (alt !== undefined && SV_SYMBOLIC_ALLELES.some(a => alt.startsWith(a))) {
    // An insertion has one end: its END, where a caller writes one, is POS.
    if (alt.startsWith('<INS')) {
      return undefined
    }
    const info = feature.get('INFO') as
      | Record<string, (string | number)[]>
      | undefined
    // any allele but a translocation's ends its span at END
    const matePos =
      (isTranslocationAllele(alt)
        ? translocationMatePos(info)
        : spanningInfoEnd(info, feature.get('start'))) ??
      spannedEnd(feature, alt, info?.SVLEN, alleleIndex)
    const mateRefName = info?.CHR2?.[0] as string | undefined
    // a breakpoint at its own position, with no CHR2, names no other end
    const namesItself =
      isTranslocationAllele(alt) &&
      mateRefName === undefined &&
      matePos === feature.get('start') + 1
    return matePos === undefined || namesItself
      ? undefined
      : { mateRefName: mateRefName ?? refName, matePos }
  } else if (bnd !== undefined && mateLocString !== undefined) {
    // Split at the LAST colon, the same rule `parseLocString` applies and for
    // the same reason: a refName may contain one. GRCh38's full analysis set
    // names its HLA contigs `HLA-A*01:01:01:01`, so a mate on one arrives here
    // as `HLA-A*01:01:01:01:1000` and splitting at the first colon read the
    // chromosome as `HLA-A*01` and the position as 1.
    const colon = mateLocString.lastIndexOf(':')
    const mateRefName = mateLocString.slice(0, colon)
    const matePosStr = mateLocString.slice(colon + 1)
    const matePos = Number(matePosStr)
    // A position that is not a 1-based coordinate is not a location. Returning
    // one anyway put it through `svMateLocus` into a fetch region and a panel's
    // `centerAt`, neither of which reports anything. `Number` alone is too
    // generous to screen on: it reads `''` as 0 and `'0x10'` as 16.
    if (colon <= 0 || !/^\d+$/.test(matePosStr) || matePos < 1) {
      return undefined
    }
    return { mateRefName, matePos, ...breakendKeepsDirections(bnd) }
  }
  return undefined
}

/**
 * #api
 * Which way the sequence each end of a breakend KEEPS runs from its breakpoint,
 * as `+1 = right` / `-1 = left` — the convention `StarFusionAdapter`'s
 * `tickDirection` states and the one every producer in the tree emits.
 *
 * The two halves read their strings with opposite polarity, so one function
 * states both. `Join: 'right'` means the mate piece is joined to the right of
 * the ref base, so this end keeps the sequence to its left: negated.
 * `MateDirection: 'right'` means the mate's piece extends to the right of the
 * mate position, which is already the direction it keeps: taken as is. So
 * `N[chr2:2000[` is `{ joinDirection: -1, mateDirection: 1 }`, the same pair
 * `StarFusionAdapter` emits for the fusion it describes: the donor keeps the
 * sequence below its breakpoint (-1) and the acceptor the sequence above its
 * breakpoint (+1).
 *
 * A consumer holding an already-parsed `Breakend` can call this instead of
 * repeating two adjacent ternaries of opposite polarity.
 */
export function breakendKeepsDirections(bnd: Breakend) {
  return {
    mateDirection: bnd.MateDirection === 'left' ? -1 : 1,
    joinDirection: bnd.Join === 'left' ? 1 : -1,
  }
}

/**
 * #api
 * Breakend notation, without parsing it: bracket forms (`G[chr2:100[`), single
 * breakends (`.A` / `G.`), and the symbolic-mate form (`G<DEL>`, an angle
 * bracket past position 0; a leading `<` is a plain symbolic allele).
 */
export function isBreakend(alt: string) {
  return (
    alt.includes('[') ||
    alt.includes(']') ||
    alt.startsWith('.') ||
    alt.endsWith('.') ||
    alt.lastIndexOf('<') > 0
  )
}

/**
 * #api
 * The conventional size floor for calling a sequence indel structural.
 */
export const SV_MIN_LENGTH = 50

const CLASS_OF_TOKEN: Readonly<Record<string, string>> = {
  DEL: 'DEL',
  DUP: 'DUP',
  INS: 'INS',
  INV: 'INV',
  H2HINV: 'INV',
  T2TINV: 'INV',
  CNV: 'CNV',
  TR: 'TR',
  VNTR: 'TR',
  BND: 'BND',
  TRA: 'BND',
  CTX: 'BND',
  CPX: 'CPX',
  INVDUP: 'CPX',
  CHROMOTHRIPSIS: 'CPX',
  CHROMOPLEXY: 'CPX',
  BFB: 'CPX',
  DOUBLEMINUTE: 'CPX',
}

// gVCF's `<NON_REF>` and bcftools mpileup's `<*>` stand for whatever allele
// the caller did not name, and `*` for a copy an overlapping record deleted:
// none is a structure of this record.
const NOT_STRUCTURAL = new Set(['<NON_REF>', '<*>', '*'])

/**
 * #api
 * The class a symbolic allele id, `SVTYPE` or `EVENTTYPE` names. A subtype folds
 * into its first level (`DEL:ME:ALU` is DEL, `DUP:TANDEM` DUP), except the
 * tandem repeats VCF 4.4 spells `CNV:TR` and ExpansionHunter `STRn`, and the
 * inverted duplication `INV:DUP`. PCAWG's `h2hINV` and `t2tINV` are
 * inversions. 1000 Genomes' `CNn` counts one haplotype's
 * copies, so none is a deletion and two or more a duplication. `''` for an
 * empty or missing token.
 */
export function svClassOfToken(raw: string) {
  const token = raw.trim().toUpperCase()
  if (token === '' || token === '.') {
    return ''
  }
  if (token === 'CNV:TR') {
    return 'TR'
  }
  if (token === 'INV:DUP') {
    return 'CPX'
  }
  const first = token.split(':')[0]!
  const copies = /^CN(\d+)$/.exec(first)
  if (copies) {
    const n = Number(copies[1])
    return n === 0 ? 'DEL' : n === 1 ? 'CNV' : 'DUP'
  }
  return /^STR\d*$/.test(first) ? 'TR' : (CLASS_OF_TOKEN[first] ?? 'OTHER')
}

// an INFO token one allele states: its own entry of a Number=A field, or the
// one entry a record-wide field has
function alleleToken(
  info: Record<string, unknown> | undefined,
  key: string,
  alleleIndex: number,
) {
  const value = info?.[key]
  const list = Array.isArray(value) ? value : [value]
  const token = list.length === 1 ? list[0] : list[alleleIndex]
  return typeof token === 'string' ? token : ''
}

/**
 * #api
 * The structural-variant class one ALT allele states, `''` for one that is not
 * structural. The id of a symbolic allele decides first. Otherwise VCF 4.4's
 * `EVENTTYPE` decides; then a breakend takes the class its `SVTYPE` declares
 * where that says more than BND, and a sequence allele is an insertion or
 * deletion by its length against REF, else takes its `SVTYPE`'s class.
 */
export function svClassOfAlt(
  alt: string,
  {
    ref,
    info,
    alleleIndex = 0,
  }: {
    ref?: string
    info?: Record<string, unknown>
    alleleIndex?: number
  } = {},
) {
  if (NOT_STRUCTURAL.has(alt)) {
    return ''
  }
  if (alt.startsWith('<') && alt.endsWith('>')) {
    return svClassOfToken(alt.slice(1, -1))
  }
  const event = svClassOfToken(alleleToken(info, 'EVENTTYPE', alleleIndex))
  if (event) {
    return event
  }
  const declared = svClassOfToken(alleleToken(info, 'SVTYPE', alleleIndex))
  if (isBreakend(alt)) {
    return declared && declared !== 'BND' && declared !== 'OTHER'
      ? declared
      : 'BND'
  }
  const diff = alt.length - (ref?.length ?? alt.length)
  return diff >= SV_MIN_LENGTH
    ? 'INS'
    : diff <= -SV_MIN_LENGTH
      ? 'DEL'
      : declared
}

/**
 * #api
 * The structural-variant class of a VCF record as a whole: the one class its
 * alleles state, CNV where they are losses and gains of one segment, OTHER
 * where they otherwise disagree, and `''` for a record with no structural
 * allele.
 */
export function svClassOf(feature: Feature) {
  const alts = feature.get('ALT') as string[] | undefined
  const ref = feature.get('REF') as string | undefined
  const info = feature.get('INFO') as Record<string, unknown> | undefined
  if (!alts?.length) {
    return svClassOfToken(alleleToken(info, 'SVTYPE', 0))
  }
  const classes = new Set<string>()
  for (const [alleleIndex, alt] of alts.entries()) {
    const found = svClassOfAlt(alt, { ref, info, alleleIndex })
    if (found) {
      classes.add(found)
    }
  }
  const [only, ...rest] = classes
  return rest.length === 0
    ? (only ?? '')
    : [...classes].every(c => c === 'DEL' || c === 'DUP' || c === 'CNV')
      ? 'CNV'
      : 'OTHER'
}

// Read the mate destination from a VCF translocation INFO record. CHR2/END
// give the mate ref+position; STRANDS[0] is a two-char code (e.g. "+-") where
// the first char is this side's strand and the second is the mate's. Returns
// undefined when CHR2/END aren't both present.
export function readTranslocationMate(info: {
  CHR2?: string[]
  END?: number[]
  END2?: number[]
  STRANDS?: string[]
}) {
  const chr = info.CHR2?.[0]
  const pos = translocationMatePos(info)
  if (chr === undefined || pos === undefined) {
    return undefined
  }
  const [myDir, mateDir] = info.STRANDS?.[0]?.split('') ?? ['.', '.']
  // A STRANDS char names the strand the record is ON, and an end on `+` keeps
  // the sequence to its LEFT — so the keeps-direction (`breakendKeepsDirections`,
  // +1 = right) is its negation. Resolved here so the one consumer that draws
  // these as ticks does not have to know that, which is how the two conventions
  // came to sit a negation apart in the first place.
  const sign = (s: string) => (s === '+' ? -1 : s === '-' ? 1 : 0)
  return {
    chr,
    pos,
    myDir: myDir ?? '.',
    mateDir: mateDir ?? '.',
    myKeepsDir: sign(myDir ?? '.'),
    mateKeepsDir: sign(mateDir ?? '.'),
  }
}

// A BEDPE strand names the side of the block the junction is on: `+` its end,
// so the block keeps the sequence to its left.
function keepsOf(mateDirection: unknown, strand: unknown) {
  if (typeof mateDirection === 'number') {
    return mateDirection
  }
  return strand === 1 ? -1 : strand === -1 ? 1 : 0
}

function joinBase(
  self: { start: number; end: number; keeps: number },
  other: { start: number; end: number },
  sameContig: boolean,
) {
  const keeps =
    self.keeps ||
    (sameContig && self.start + self.end <= other.start + other.end ? -1 : 1)
  return keeps === -1 ? Math.max(self.start, self.end - 1) : self.start
}

function symbolicKeeps(feature: Feature, allele: string) {
  const alt = spelledAsSv(allele)
  if (alt.startsWith('<DEL')) {
    return [-1, 1] as const
  }
  if (alt.startsWith('<DUP')) {
    return [1, -1] as const
  }
  const tra = readTranslocationMate(
    (feature.get('INFO') as
      | Parameters<typeof readTranslocationMate>[0]
      | undefined) ?? {},
  )
  return [tra?.myKeepsDir ?? 0, tra?.mateKeepsDir ?? 0] as const
}

// The allele a record is read by: its first, past a `*`, which names a copy
// another record deleted
function firstOwnAlt(alts: unknown): unknown {
  return Array.isArray(alts) ? alts.find(alt => alt !== '*') : undefined
}

/**
 * #api
 * Where a paired record's junction is at each of its two ends, and which side
 * of it each end keeps — the junction and kept side that every launcher, the
 * row menu and the chain walk use, whether the record is a VCF breakend, a symbolic SV or a
 * paired adapter's row (BEDPE, STAR-Fusion). Refnames are as the record spells
 * them. `undefined` for a record naming no other end. A VCF record is read
 * through `alt`, its first ALT other than `*` unless the caller names another.
 *
 * A breakend's or `<TRA>`'s junction is its position. A spanning symbolic
 * allele's POS is the padding base and its END the last base it spans, so an
 * end of one that keeps the sequence to its right sits one base past either,
 * as the breakend spelling of the same junction puts it; an end whose side is
 * unknown stays on them. A paired adapter's end is a block, and the
 * junction is the block's edge on the side the end keeps: stated by
 * `mateDirection` where the adapter knows it, read off the strands where the
 * record states one for each end as BEDPE does, and with neither two blocks
 * on one contig face each other, while a block on another contig than its
 * mate's joins at its start. A PAF row's strand is the query's orientation and
 * states none for the target, so it names no side.
 */
export function junctionEnds(
  feature: Feature,
  alt = firstOwnAlt(feature.get('ALT')) as string | undefined,
  alleleIndex?: number,
): { own: JunctionEnd; mate: JunctionEnd } | undefined {
  const refName = feature.get('refName')
  const mate = feature.get('mate') as
    | {
        refName?: string
        start?: number
        end?: number
        mateDirection?: number
        strand?: number
      }
    | undefined
  if (mate?.refName !== undefined && mate.start !== undefined) {
    const sided = mate.strand !== undefined
    const self = {
      start: feature.get('start'),
      end: feature.get('end'),
      keeps: keepsOf(
        feature.get('mateDirection'),
        sided ? feature.get('strand') : undefined,
      ),
    }
    const far = {
      start: mate.start,
      end: mate.end ?? mate.start + 1,
      keeps: keepsOf(mate.mateDirection, mate.strand),
    }
    const sameContig = refName.toLowerCase() === mate.refName.toLowerCase()
    return {
      own: { refName, pos: joinBase(self, far, sameContig), keeps: self.keeps },
      mate: {
        refName: mate.refName,
        pos: joinBase(far, self, sameContig),
        keeps: far.keeps,
      },
    }
  }
  const parsed = parseSvAlt(feature, alt, alleleIndex)
  if (!parsed || alt === undefined) {
    return undefined
  }
  const [ownKeeps, mateKeeps] =
    parsed.joinDirection === undefined
      ? symbolicKeeps(feature, alt)
      : [parsed.joinDirection, parsed.mateDirection ?? 0]
  const pastSpannedBase = (keeps: number) =>
    parsed.joinDirection === undefined &&
    !isTranslocationAllele(alt) &&
    keeps === 1
      ? 1
      : 0
  return {
    own: {
      refName,
      pos: feature.get('start') + pastSpannedBase(ownKeeps),
      keeps: ownKeeps,
    },
    mate: {
      refName: parsed.mateRefName,
      pos: parsed.matePos - 1 + pastSpannedBase(mateKeeps),
      keeps: mateKeeps,
    },
  }
}

/**
 * #api
 * Whether a record with this `mate` and `ALT` can name another end, read
 * without parsing either: a paired adapter's `mate`, or a symbolic or
 * breakend first ALT other than `*`. False means `junctionEnds` answers undefined.
 */
export function mayNameOtherEnd(mate: unknown, alts: unknown) {
  const alt = firstOwnAlt(alts)
  return mate !== undefined || (typeof alt === 'string' && /[<[\]]/.test(alt))
}

/**
 * #api
 * The VCF ID of the record at a breakend's other end, its `MATEID`.
 */
export function mateIdOf(feature: Feature) {
  const info = feature.get('INFO') as { MATEID?: unknown[] } | undefined
  const mateId = info?.MATEID?.[0]
  return typeof mateId === 'string' ? mateId : undefined
}

/**
 * #api
 * The record's `JunctionRecord`, or undefined where it names no other end.
 * Tests the fields `junctionEnds` reads a junction from before parsing any:
 * a paired adapter's `mate`, or a symbolic or breakend first ALT other than
 * `*`, so a worker can ask it of every record.
 */
export function junctionRecordOf(feature: Feature): JunctionRecord | undefined {
  const ends = mayNameOtherEnd(feature.get('mate'), feature.get('ALT'))
    ? junctionEnds(feature)
    : undefined
  if (!ends) {
    return undefined
  }
  const name = feature.get('name')
  const mateId = mateIdOf(feature)
  return {
    id: feature.id(),
    refName: feature.get('refName'),
    start: feature.get('start'),
    end: feature.get('end'),
    ...(name === undefined ? {} : { name }),
    ...(mateId === undefined ? {} : { mateId }),
    ...ends,
  }
}

export type {
  JunctionEnd,
  JunctionRecord,
  JunctionSource,
} from './junctionTypes.ts'
