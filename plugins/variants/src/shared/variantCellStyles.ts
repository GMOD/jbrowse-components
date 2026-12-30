import { buildSourceSampleIndices } from '../VariantRPC/analyzeVariants.ts'
import { alleleFolds, alleleSlot } from './alleleHues.ts'
import { BLACK_ABGR, NO_CALL_COLOR } from './constants.ts'
import { getAlleleColor } from './drawAlleleCount.ts'
import {
  altDosageByte,
  featureHasPhaseSet,
  getPhasedColor,
  isNoCall,
  isPhasedOrHaploid,
  maskSpanningDeletion,
  spanningDeletionAllele,
  splitPhasedAlleles,
} from './getPhasedColor.ts'
import { makePhaseSetReader } from './phaseSetReader.ts'
import { getCachedABGR } from './variantWebglUtils.ts'

import type { VariantRowsField } from './constants.ts'
import type { ProcessedSource } from './types.ts'
import type { Feature } from '@jbrowse/core/util'

/**
 * Everything a cell loop needs to emit one cell: the packed color plus what
 * the paint buckets and the recolor key off. `null` means the genotype paints
 * nothing here (`''` from `getPhasedColor` / `getAlleleColor`).
 */
interface VariantCellStyle {
  abgr: number
  // Whether the cell paints in the bucket under the alts: a reference cell, or
  // the spanning deletion's no-call, so the deletion that explains it shows
  beneath: boolean
  // 0-255 alt dosage; 0 for ref and no-call (see `altDosageByte`)
  altDosage: number
  // the `featureCategories` bits the cell sets: its `CELL_*` category's, and
  // for an alt past the site's most frequent its allele slot's
  painted: number
}

const CELL_REF = 0
export const CELL_ALT = 1
export const CELL_ALT_SECONDARY = 2
export const CELL_NO_CALL = 3
export const CELL_UNPHASED = 4
// an alt in its plain hue under phase-set coloring, its call naming no PS
export const CELL_ALT_NO_PHASE_SET = 5
// an alt ranked past the allele palette, sharing its last slot
export const CELL_ALT_FOLDED = 6
// `ALLELE_SLOT_BIT + slot` for the allele slots past the first
// (`alleleHues.ts`), which `CELL_ALT_SECONDARY` cells paint
export const ALLELE_SLOT_BIT = 8

// The bits a cell carrying the alt at `rank` in its site's order sets while it
// paints its allele hue.
function alleleBits(rank: number) {
  return rank === 0
    ? 1 << CELL_ALT
    : (1 << CELL_ALT_SECONDARY) |
        (1 << (ALLELE_SLOT_BIT + alleleSlot(rank))) |
        (alleleFolds(rank) ? 1 << CELL_ALT_FOLDED : 0)
}

// Classified from the ALLELE, never the color: a mode that blends its no-call
// to a hex would read as alt-carrying (see `altDosageByte`).
function styleForAllele(
  color: string,
  allele: string | undefined,
  altOrder: readonly string[],
  // under phase-set coloring, where this record states no phase set
  noPhaseSet: boolean,
): VariantCellStyle | null {
  if (!color) {
    return null
  }
  const isRef = allele === '0'
  const isAlt = allele !== undefined && allele !== '.' && !isRef
  const rank = isAlt ? altOrder.indexOf(allele) : -1
  return {
    abgr: getCachedABGR(color),
    beneath: isRef,
    // per haplotype, so a drawn marker is full strength; the rows carry the
    // zygosity
    altDosage: isAlt ? 255 : 0,
    painted: isRef
      ? 1 << CELL_REF
      : isAlt
        ? noPhaseSet && rank === 0
          ? 1 << CELL_ALT_NO_PHASE_SET
          : alleleBits(rank)
        : 1 << CELL_NO_CALL,
  }
}

/**
 * One genotype's style in allele-count (dosage) mode, the same at every site
 * numbering its spanning deletion alike, so `makeSiteStyler` memoizes it per
 * that number and genotype code for the whole fetch.
 * Classified from the genotype, as `getAlleleColor` is.
 */
function buildAlleleCountStyle(
  genotype: string,
  drawRef: boolean,
): VariantCellStyle | null {
  const color = getAlleleColor(genotype, drawRef)
  if (!color) {
    return null
  }
  const altDosage = altDosageByte(genotype)
  const isAlt = altDosage > 0
  const isRef = !isAlt && !isNoCall(genotype)
  return {
    abgr: getCachedABGR(color),
    beneath: isRef,
    altDosage,
    painted: 1 << (isRef ? CELL_REF : isAlt ? CELL_ALT : CELL_NO_CALL),
  }
}

/**
 * One genotype's style at one site for every haplotype row, in phased mode,
 * indexed by `HP` so the per-cell loop is two array reads. An unphased-but-called
 * or no-call genotype paints the same cell on every row, so those fill the
 * whole array.
 *
 * A sample with fewer alleles than `numHaplotypes` (max HP + 1) keeps `null` at
 * the haplotypes it lacks, since drawing there would claim a haplotype it does
 * not carry (see `getPhasedColor`). Phase-set coloring skips this table.
 */
function buildPhasedStyles(
  genotype: string,
  altOrder: readonly string[],
  numHaplotypes: number,
  drawRef: boolean,
  noPhaseSet: boolean,
): (VariantCellStyle | null)[] {
  const out: (VariantCellStyle | null)[] = new Array(numHaplotypes)
  if (isPhasedOrHaploid(genotype)) {
    const alleles = splitPhasedAlleles(genotype)
    for (let hp = 0; hp < numHaplotypes; hp++) {
      const allele = alleles[hp]
      out[hp] = styleForAllele(
        getPhasedColor(alleles, hp, altOrder, undefined, drawRef),
        allele,
        altOrder,
        noPhaseSet,
      )
    }
    return out
  }
  out.fill(uncalledStyle(genotype))
  return out
}

// The two fills of a genotype that isn't phased-or-haploid, shared and
// immutable. A missing unphased call (`./.`, `.`) is a no-call, not the black
// "Unphased" fill.
const NO_CALL_STYLE: VariantCellStyle = {
  abgr: getCachedABGR(NO_CALL_COLOR),
  beneath: false,
  altDosage: 0,
  painted: 1 << CELL_NO_CALL,
}
const SPANNED_STYLE: VariantCellStyle = { ...NO_CALL_STYLE, beneath: true }
const UNPHASED_STYLE: VariantCellStyle = {
  abgr: BLACK_ABGR,
  beneath: false,
  altDosage: 0,
  painted: 1 << CELL_UNPHASED,
}

function uncalledStyle(genotype: string) {
  return isNoCall(genotype) ? NO_CALL_STYLE : UNPHASED_STYLE
}

/**
 * The phased cell style when coloring by phase set. PS is a per-(feature,
 * sample) FORMAT field, so `buildPhasedStyles`' per-genotype table cannot answer
 * and the color resolves per cell. The style comes from the ALLELE, never
 * the color (see `altDosageByte`).
 *
 * A factory owning one scratch style, as `makePhaseSetReader` does: this runs on
 * the worker's hottest loop, where a fresh object per cell allocates. The
 * result is valid only until the next call.
 */
function makePhaseSetStyler() {
  const scratch: VariantCellStyle = {
    abgr: 0,
    beneath: false,
    altDosage: 0,
    painted: 1 << CELL_REF,
  }
  return function phaseSetStyle(
    genotype: string,
    HP: number,
    altOrder: readonly string[],
    phaseSet: string | number | undefined,
    drawRef: boolean,
  ): VariantCellStyle | null {
    if (!isPhasedOrHaploid(genotype)) {
      return uncalledStyle(genotype)
    }
    const alleles = splitPhasedAlleles(genotype)
    const allele = alleles[HP]
    const color = getPhasedColor(alleles, HP, altOrder, phaseSet, drawRef)
    if (!color) {
      return null
    }
    const isRef = allele === '0'
    const isAlt = allele !== undefined && allele !== '.' && !isRef
    scratch.abgr = getCachedABGR(color)
    scratch.beneath = isRef
    scratch.altDosage = isAlt ? 255 : 0
    const rank = isAlt && phaseSet === undefined ? altOrder.indexOf(allele) : 0
    scratch.painted = isRef
      ? 1 << CELL_REF
      : !isAlt
        ? 1 << CELL_NO_CALL
        : phaseSet !== undefined
          ? 1 << CELL_ALT
          : rank === 0
            ? 1 << CELL_ALT_NO_PHASE_SET
            : alleleBits(rank)
    return scratch
  }
}

/**
 * One past the highest `HP` any source asks for. A source with no `HP` reads
 * back `undefined` from the table and paints nothing.
 */
function countHaplotypes(sources: { HP?: number }[]) {
  let maxHp = -1
  for (let i = 0; i < sources.length; i++) {
    const hp = sources[i]!.HP
    if (hp !== undefined && hp > maxHp) {
      maxHp = hp
    }
  }
  return maxHp + 1
}

/**
 * Each row's cell style at one site, for both cell loops: bind a site with
 * `site`, then read row `j` with `styleAt(j)`, where `null` paints nothing.
 *
 * The per-genotype memos are indexed by genotype code. The phased one clears
 * per site, for the codes the site used, since its entries bake in that site's
 * alt order.
 *
 * `styleAt` may return `makePhaseSetStyler`'s scratch, so a caller reads the
 * style into its cell arrays before the next call.
 */
export function makeSiteStyler({
  sources,
  sampleNames,
  genotypeDict,
  rowsField,
  drawRef,
  colorByPhaseSet,
}: {
  sources: ProcessedSource[]
  sampleNames: string[]
  // `genotypeDict[code - 1]` is a code's genotype; code 0 is "no genotype"
  genotypeDict: readonly string[]
  rowsField: VariantRowsField
  drawRef: boolean
  colorByPhaseSet?: boolean
}) {
  const sampleIndices = buildSourceSampleIndices(sources, sampleNames)
  const hps = Int32Array.from(sources, source => source.HP ?? -1)
  const phased = rowsField === 'haplotype'
  const numHaplotypes = countHaplotypes(sources)
  const phaseSets = makePhaseSetReader(sampleNames)
  const phaseSetStyle = makePhaseSetStyler()
  const numCodes = genotypeDict.length + 1
  const alleleCountStyles = new Map<
    number,
    (VariantCellStyle | null | undefined)[]
  >()
  const phasedStyles = new Array<(VariantCellStyle | null)[] | undefined>(
    numCodes,
  )
  const touchedCodes: number[] = []
  let codes: Uint32Array = new Uint32Array(0)
  let altOrder: readonly string[] = []
  let byPhaseSet = false
  // `genotypeDict` with the site's `*` read as missing, by the number it gives it
  const maskedDicts = new Map<number, readonly string[]>([[0, genotypeDict]])
  let siteDict = genotypeDict
  let hasSpanning = false
  // Whether masking `*` is what left the row with no call: haplotype `HP`'s
  // allele, or the whole genotype where it is undefined or unphased
  function isSpanned(code: number, HP?: number) {
    const masked = siteDict[code - 1]!
    const written = genotypeDict[code - 1]!
    return (
      masked !== written &&
      (HP === undefined || !isPhasedOrHaploid(written)
        ? isNoCall(masked)
        : splitPhasedAlleles(masked)[HP] === '.' &&
          splitPhasedAlleles(written)[HP] !== '.')
    )
  }
  let siteStyles: (VariantCellStyle | null | undefined)[] = []

  return {
    site(
      feature: Feature,
      siteCodes: Uint32Array,
      siteAltOrder: readonly string[],
    ) {
      codes = siteCodes
      altOrder = siteAltOrder
      for (let t = 0; t < touchedCodes.length; t++) {
        phasedStyles[touchedCodes[t]!] = undefined
      }
      touchedCodes.length = 0
      const spanning = spanningDeletionAllele(feature.get('ALT'))
      siteDict =
        maskedDicts.get(spanning) ??
        genotypeDict.map(genotype => maskSpanningDeletion(genotype, spanning))
      maskedDicts.set(spanning, siteDict)
      hasSpanning = spanning !== 0
      if (!phased) {
        siteStyles =
          alleleCountStyles.get(spanning) ??
          new Array<VariantCellStyle | null | undefined>(numCodes)
        alleleCountStyles.set(spanning, siteStyles)
      }
      // `read` is false for a feature that cannot report FORMAT ranges, which
      // paints by allele
      byPhaseSet =
        phased &&
        colorByPhaseSet === true &&
        featureHasPhaseSet(feature.get('FORMAT') as string | undefined) &&
        phaseSets.read(feature)
    },
    styleAt(row: number): VariantCellStyle | null {
      const si = sampleIndices[row]!
      const code = si === -1 ? 0 : codes[si]!
      if (code === 0) {
        return null
      }
      if (!phased) {
        let style = siteStyles[code]
        if (style === undefined) {
          style = isSpanned(code)
            ? SPANNED_STYLE
            : buildAlleleCountStyle(siteDict[code - 1]!, drawRef)
          siteStyles[code] = style
        }
        return style
      }
      const HP = hps[row]!
      if (byPhaseSet) {
        if (hasSpanning && isSpanned(code, HP)) {
          return SPANNED_STYLE
        }
        return phaseSetStyle(
          siteDict[code - 1]!,
          HP,
          altOrder,
          phaseSets.present[si] ? phaseSets.value[si] : undefined,
          drawRef,
        )
      }
      let byHp = phasedStyles[code]
      if (byHp === undefined) {
        const styles = buildPhasedStyles(
          siteDict[code - 1]!,
          altOrder,
          numHaplotypes,
          drawRef,
          colorByPhaseSet === true,
        )
        byHp = hasSpanning
          ? styles.map((style, hp) =>
              isSpanned(code, hp) ? SPANNED_STYLE : style,
            )
          : styles
        phasedStyles[code] = byHp
        touchedCodes.push(code)
      }
      return byHp[HP] ?? null
    },
  }
}
