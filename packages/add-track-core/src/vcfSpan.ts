export interface VcfSpanRecord {
  POS: number
  REF?: string
  ALT?: string[]
  INFO: Record<string, unknown>
}

// Coerce a VCF INFO value (which may be a string like '5', a number, '.', or
// undefined) to a finite number, or undefined when it isn't numeric. VCF uses
// '.' for missing values, which would otherwise coerce to NaN and leak into
// feature coordinates / descriptions. null and '' are excluded before the
// coercion because Number() calls both 0 rather than NaN, and a missing entry is
// absent, not zero: @gmod/vcf parses '.' to undefined, which a snapshot
// round-trip (the feature widget's frozen prop, session storage) hands back as
// null, and that read as an SVLEN of 0bp / a mate at position 0.
export function parseFiniteNumber(value: unknown) {
  const n =
    value === null || value === undefined || value === ''
      ? Number.NaN
      : Number(value)
  return Number.isFinite(n) ? n : undefined
}

/** The first entry of an INFO field as a number, when it holds one. */
export function firstNumericInfo(
  info: Record<string, unknown> | undefined,
  key: string,
) {
  const value = info?.[key]
  return Array.isArray(value) ? parseFiniteNumber(value[0]) : undefined
}

/**
 * INFO.END where it ends a span on the record's own contig, `start` being the
 * 0-based POS. An END before POS describes no span; real SV callsets do
 * emit them, and trusting one inserts an inverted interval into the adapter's
 * IntervalTree or puts a mate before its record.
 */
export function spanningInfoEnd(
  info: Record<string, unknown> | undefined,
  start: number,
) {
  const end = firstNumericInfo(info, 'END')
  return end !== undefined && end > start ? end : undefined
}

/**
 * A symbolic allele naming one breakpoint of a translocation, whose mate CHR2
 * and {@link translocationMatePos} state.
 */
export function isTranslocationAllele(alt: string) {
  return /^<(TRA|CTX|BND)[:>]/.test(alt)
}

/**
 * The position on CHR2. GATK-SV, and gnomAD from it, writes it as END2 and
 * leaves END on the record's own contig.
 */
export function translocationMatePos(
  info: Record<string, unknown> | undefined,
) {
  return firstNumericInfo(info, 'END2') ?? firstNumericInfo(info, 'END')
}

// The symbolic alleles the VCF spec gives an SVLEN, and 1000 Genomes' `<CN2>`
const HAS_SVLEN = /^<(?:INS|DEL|DUP|INV|CNV|CN\d+)[:>]/

/**
 * ALT `i`'s own SVLEN. Every VCF version asks for one per ALT; a file giving
 * several ALTs one value is read as giving it to each that has a length.
 */
export function alleleSvlen(
  svlen: readonly unknown[] | undefined,
  alts: readonly string[],
  i: number,
) {
  return svlen?.length === 1 && alts.length > 1
    ? HAS_SVLEN.test(alts[i]!)
      ? svlen[0]
      : undefined
    : svlen?.[i]
}

// INFO.END states the span of a record with no ALT (a gVCF reference block) and
// of one with a symbolic ALT. A translocation (<TRA>, <CTX> or <BND>) is
// single-breakpoint, and a breakend or a sequence allele takes its length from
// REF: callers put a mate's position, possibly on another contig, in END. No
// record draws shorter than its REF. The SVLEN fallback is for symbolic
// (angle-bracket) ALTs.
function vcfRecordEnd(record: VcfSpanRecord, start: number) {
  const { REF = '', ALT = [], INFO } = record
  const hasSymbolic = ALT.some(a => a.startsWith('<'))
  const statesSpan = ALT.length === 0 || hasSymbolic
  if (!ALT.some(isTranslocationAllele)) {
    const end = spanningInfoEnd(INFO, start)
    if (statesSpan && end !== undefined) {
      return Math.max(end, start + REF.length)
    }
    if (hasSymbolic && Array.isArray(INFO.SVLEN)) {
      // the END the spec computes, |SVLEN| bases past POS, as core's
      // spannedEnd places the mate; an insertion consumes no reference, so its
      // END is POS. Missing ('.') and zero lengths drop out.
      const svlen: unknown[] = INFO.SVLEN
      const ends = ALT.map((alt, i) => {
        if (alt.startsWith('<INS')) {
          return start + 1
        }
        const n = alt.startsWith('<')
          ? parseFiniteNumber(alleleSvlen(svlen, ALT, i))
          : undefined
        return n ? start + 1 + Math.abs(n) : undefined
      }).filter(v => v !== undefined)
      if (ends.length > 0) {
        return Math.max(...ends, start + REF.length)
      }
    }
  }
  return start + REF.length
}

/** A VCF record's 0-based, half-open span on its own contig. */
export function vcfRecordSpan(record: VcfSpanRecord) {
  const start = record.POS - 1
  return { start, end: vcfRecordEnd(record, start) }
}
