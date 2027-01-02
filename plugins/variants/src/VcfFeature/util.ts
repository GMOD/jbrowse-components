import {
  isTranslocationAllele,
  parseFiniteNumber,
  translocationMatePos,
} from '@jbrowse/add-track-core'
import { getBpDisplayStr, toLocale } from '@jbrowse/core/util'
import { isBreakend, svClassOfAlt } from '@jbrowse/core/util/svAlt'

import { GENOTYPE_SPLITTER as genotypeDelimRegex } from '../shared/constants.ts'
import {
  TANDEM_REPEAT,
  runsBp,
  tandemAlleles,
} from '../shared/tandemRepeatRuns.ts'

import type VCF from '@gmod/vcf'

export function isSymbolic(alt: string) {
  return alt.startsWith('<') || isBreakend(alt)
}

// Render an allele sequence verbatim when short enough to read, otherwise a
// compact base-pair count. Single source of the abbreviation threshold so ref
// and alt never disagree within one rendered string.
export const ABBREVIATE_ALLELE_THRESHOLD = 10
export function abbreviateAllele(seq: string) {
  return seq.length >= ABBREVIATE_ALLELE_THRESHOLD
    ? getBpDisplayStr(seq.length)
    : seq
}

const altTypeToSO: Record<string, string> = {
  '<DEL>': 'deletion',
  '<INS>': 'insertion',
  '<DUP>': 'duplication',
  '<INV>': 'inversion',
  '<INVDUP>': 'inverted_duplication',
  '<CNV>': 'copy_number_variation',
  '<TRA>': 'translocation',
  '<CTX>': 'translocation',
  '<BND>': 'translocation',
  '<DUP:TANDEM>': 'tandem_duplication',
  '<NON_REF>': 'sequence_variant',
  '<*>': 'sequence_variant',
}

export function getSOTermAndDescription(
  ref: string,
  alt: string[] | undefined,
  parser: VCF,
  info?: Record<string, unknown>,
): [string, string] {
  if (!alt || alt.length === 0) {
    return ['remark', 'no alternative alleles']
  }

  const soTerms = alt.map(a => getSOTerm(a, ref, parser))
  const uniqueSoTerms = [...new Set(soTerms)]
  const description = formatGroupDescription(ref, alt, info)

  return [uniqueSoTerms.join(','), description]
}

function getSOTerm(alt: string, ref: string, parser: VCF): string {
  if (alt.startsWith('<')) {
    return findSOTerm(alt, parser) ?? 'variant'
  }
  // `*` marks an allele missing because an overlapping deletion consumed it. It
  // is one character like a SNV alt, so the length comparison below would call
  // it an SNV; same term as the `<*>` spelling in altTypeToSO.
  if (alt === '*') {
    return 'sequence_variant'
  }
  if (isBreakend(alt)) {
    return 'breakend'
  }
  const lenRef = ref.length
  const lenAlt = alt.length
  if (lenRef === 1 && lenAlt === 1) {
    return 'SNV'
  }
  if (lenRef === lenAlt) {
    return 'substitution'
  }
  return lenRef < lenAlt ? 'insertion' : 'deletion'
}

// translocations are single-breakpoint, so SVLEN is not a span on this contig
// (same carve-out as vcfRecordEnd): name the mate breakpoint instead. Commas are
// cosmetic — parseLocString strips them, so this stays navigable.
export function getTraMate(info?: Record<string, unknown>): string | undefined {
  const end = translocationMatePos(info)
  return Array.isArray(info?.CHR2) && end !== undefined
    ? `${info.CHR2[0]}:${toLocale(end)}`
    : undefined
}

// Whether a record's one SVLEN can be this ALT's: not a gVCF's "any other
// allele", nor a breakend
function statesSize(alt: string) {
  return alt.startsWith('<') && alt !== '<*>' && alt !== '<NON_REF>'
}

// The bases each symbolic ALT states for itself, or undefined: one SVLEN per
// ALT or, in files older than VCF 4.4, one for all. A tandem
// repeat's are its runs summed: VCF 4.5 makes its SVLEN the reference allele's
// length, the same for every ALT.
export function symbolicAlleleBp(
  alts: string[],
  info?: Record<string, unknown>,
) {
  const runs = alts.includes(TANDEM_REPEAT)
    ? tandemAlleles(alts, info)
    : undefined
  const svlen = Array.isArray(info?.SVLEN) ? info.SVLEN : undefined
  return alts.map((alt, i) => {
    if (alt === TANDEM_REPEAT) {
      const own = runs?.[i]
      return own ? runsBp(own) : undefined
    }
    const shared = svlen?.length === 1 && statesSize(alt)
    const len = parseFiniteNumber(svlen?.[shared ? 0 : i])
    return len === undefined ? undefined : Math.abs(len)
  })
}

// A symbolic allele, or a sequence-resolved one `svClassOfAlt` calls
// structural, in the symbolic style: "<DEL> 1.93Kbp", sized by the bases it
// adds or removes, or by REF where it changes none (an inversion). Undefined
// for a small variant.
function svAlleleDescription(
  alt: string,
  alleleIndex: number,
  ref: string,
  symbolicBp: (number | undefined)[],
  info?: Record<string, unknown>,
) {
  if (isTranslocationAllele(alt)) {
    const mate = getTraMate(info)
    return mate === undefined ? alt : `${alt} ${mate}`
  }
  if (isSymbolic(alt)) {
    const bp = symbolicBp[alleleIndex]
    // the parser gives [undefined] for `CPX_TYPE=.` and true for a bare key
    const kind = alt === '<CPX>' ? [info?.CPX_TYPE].flat() : []
    return [alt, ...kind, bp === undefined ? undefined : getBpDisplayStr(bp)]
      .filter(text => typeof text === 'string')
      .join(' ')
  }
  const svClass = svClassOfAlt(alt, { ref, info, alleleIndex })
  const changed = Math.abs(alt.length - ref.length)
  return svClass
    ? `<${svClass}> ${getBpDisplayStr(changed || ref.length)}`
    : undefined
}

// The small alleles share one "REF ->", the SV alleles beside them read as
// symbolic ones: "G -> A,T,<DEL> 1.93Kbp".
function formatGroupDescription(
  ref: string,
  alts: string[],
  info?: Record<string, unknown>,
): string {
  const symbolicBp = symbolicAlleleBp(alts, info)
  const svs = alts.map((alt, i) =>
    svAlleleDescription(alt, i, ref, symbolicBp, info),
  )
  const firstSmall = svs.indexOf(undefined)
  return alts
    .map(
      (alt, i) =>
        svs[i] ??
        (i === firstSmall
          ? `${abbreviateAllele(ref)} -> ${abbreviateAllele(alt)}`
          : abbreviateAllele(alt)),
    )
    .join(',')
}

// Walk the term and its parents, most specific first, e.g. '<INS:ME:ALU>' ->
// '<INS:ME>' -> '<INS>'. Only if no level names a known class do we fall back
// to the header: `##ALT=<ID=...>` is keyed by the bare id, WITHOUT the angle
// brackets, so this lookup must strip them. It sits last because the reserved
// AltTypes table @gmod/vcf preloads includes entries like DEL:ME, and matching
// those would answer the vague 'sequence_variant' where the parent walk has a
// real term ('deletion').
function findSOTerm(alt: string, parser: VCF): string | undefined {
  const id = alt.slice(1, -1)
  const parts = id.split(':')
  for (let i = parts.length; i > 0; i--) {
    const term = `<${parts.slice(0, i).join(':')}>`
    if (term in altTypeToSO) {
      return altTypeToSO[term]
    }
    // integer copy-number alleles <CN0>, <CN1>, ... emitted by 1000 Genomes,
    // gnomAD-SV, and dbVar for multiallelic CNVs
    if (/^<CN\d+>$/.test(term)) {
      return 'copy_number_variation'
    }
  }
  return parser.getMetadata('ALT', id) ? 'sequence_variant' : undefined
}

/** Whether the file's GTs may open with a phase marker, as from VCF 4.4 on. */
export function marksFirstPhase(parser: VCF) {
  const version = /^VCFv(\d+)\.(\d+)/.exec(
    String(parser.getMetadata('fileformat')),
  )
  return version !== null && +version[1]! * 1000 + +version[2]! >= 4004
}

/**
 * Where a genotype's first allele is, past the phase VCF 4.4 lets a GT write
 * ahead of it (`/1`, `|0/1`). Every reader takes a separator to stand between
 * two alleles, so `VcfFeature` leaves the marker out of all it answers, and
 * `/0|1`, whose first allele has only the other haplotype to be on, reads as
 * `0|1`.
 */
export function firstAlleleAt(str: string, start: number) {
  const c = str.charCodeAt(start)
  return c === 47 /* / */ || c === 124 /* | */ ? start + 1 : start
}

export function getMinimalDesc(ref: string, alt: string) {
  if (alt === '*') {
    return 'spanning deletion'
  }
  if (isSymbolic(alt) || (ref.length === 1 && alt.length === 1)) {
    return alt
  }
  return `${abbreviateAllele(ref)} -> ${abbreviateAllele(alt)}`
}

function resolveAllele(allele: string, ref: string, alt: string[]) {
  return allele === '.'
    ? '.'
    : +allele === 0
      ? ref
        ? `ref(${abbreviateAllele(ref)})`
        : 'ref'
      : getMinimalDesc(ref, alt[+allele - 1] ?? '')
}

/**
 * Labels an allele by its GT index, adding the index where another ALT of the
 * site has the same label, as two long ones of one length do.
 */
export function makeAlleleLabeler(ref: string, alt: string[]) {
  const altLabels = alt.map((_, i) => resolveAllele(`${i + 1}`, ref, alt))
  return (allele: string) => {
    const label = resolveAllele(allele, ref, alt)
    return altLabels.filter(l => l === label).length > 1
      ? `${label} (ALT ${allele})`
      : label
  }
}

/** A genotype with each allele as `label` (`makeAlleleLabeler`) spells it. */
export function makeSimpleAltString(
  genotype: string,
  label: (allele: string) => string,
) {
  return genotype
    .split(genotypeDelimRegex)
    .map(label)
    .join(genotype.includes('|') ? '|' : '/')
}
