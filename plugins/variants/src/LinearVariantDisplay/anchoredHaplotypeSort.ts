import { buildSourceSampleIndices } from '../VariantRPC/analyzeVariants.ts'
import {
  altDosageByte,
  isNoCall,
  isPhasedOrHaploid,
  maskSpanningDeletion,
  spanningDeletionAllele,
  splitPhasedAlleles,
} from '../shared/getPhasedColor.ts'

import type { SimplifiedVariantFeature } from '../VariantRPC/analyzeVariants.ts'
import type { ProcessedSource } from '../shared/types.ts'

// A row with nothing to say at a site. Sorts last, and never groups rows
// together: two rows both missing here are still refined by the next site.
const MISSING_VALUE = -1

// Read outward from `anchor`, alternating left and right, so the sites nearest
// the anchor break ties first and the ones furthest away break them last.
export function* anchorOutwardSites(
  anchor: number,
  total: number,
  maxFlank: number,
) {
  if (anchor >= 0 && anchor < total) {
    yield anchor
    for (let d = 1; d <= maxFlank; d++) {
      const left = anchor - d
      const right = anchor + d
      if (left < 0 && right >= total) {
        return
      }
      if (left >= 0) {
        yield left
      }
      if (right < total) {
        yield right
      }
    }
  }
}

/**
 * Order rows by what they carry at one site, then by how far they agree with
 * their neighbours on either side of it.
 *
 * This is the ordering a haplotype display wants and hierarchical clustering
 * cannot give it. A tree asks for one distance summarizing the whole window,
 * but a haplotype is a mosaic of segments with different histories, so past the
 * first recombination breakpoint the window-averaged distance describes no
 * position in particular. Anchoring instead makes the mosaic legible: rows
 * carrying the same allele at the anchor sit together, their shared block reads
 * as a solid rectangle, and it frays outward exactly where their shared
 * ancestry ends. The breakpoints become the visible signal rather than the
 * noise being averaged over.
 *
 * Implemented as a stable refinement rather than a comparison sort over a
 * composite key: rows start in one bucket, each site splits every bucket by the
 * value its rows carry there, and it stops as soon as no bucket holds more than
 * one row. Real panels resolve within a couple of dozen sites of the anchor, so
 * this reads far fewer sites than it is offered.
 *
 * Site values are a handful of small categories (a dosage, or an allele), so
 * each split is a counting sort rather than a comparison sort. That is what
 * keeps this cheap enough to run on a click: the refinement visits every row
 * once per site it reads, and the deep passes produce thousands of two- and
 * three-row buckets, so anything allocating per bucket or per row dominates.
 * Every buffer here is allocated once and reused across sites and buckets, and
 * `readSite` resolves a site's data once for the whole pass rather than once
 * per row.
 */
export function refineRowsBySite<T>({
  items,
  readSite,
  sites,
  maxValue,
}: {
  items: T[]
  // Bind `site`, returning a reader for one row's categorical value there, in
  // [MISSING_VALUE, maxValue]. Larger sorts first, so alt-carrying rows lead
  // and MISSING_VALUE lands last. Returning undefined means the site has
  // nothing to say about any row, and is skipped without touching one.
  readSite: (site: number) => ((itemIndex: number) => number) | undefined
  sites: Iterable<number>
  maxValue: number
}): T[] {
  const total = items.length
  const order = new Int32Array(total)
  for (let i = 0; i < total; i++) {
    order[i] = i
  }
  // Buckets are the [start, end) ranges of `order` still holding tied rows,
  // held in flat parallel arrays and double-buffered so a pass can write the
  // next generation while reading the current one.
  let starts = new Int32Array(total)
  let ends = new Int32Array(total)
  let nextStarts = new Int32Array(total)
  let nextEnds = new Int32Array(total)
  let numBuckets = 0
  if (total > 1) {
    ends[0] = total
    numBuckets = 1
  }

  // Values shift up by one so MISSING_VALUE indexes slot 0 and sorts last.
  const numSlots = maxValue + 2
  const cursors = new Int32Array(numSlots)
  const values = new Int32Array(total)
  const scratch = new Int32Array(total)

  for (const site of sites) {
    if (numBuckets === 0) {
      break
    }
    const valueAt = readSite(site)
    if (!valueAt) {
      continue
    }
    let numNext = 0
    for (let b = 0; b < numBuckets; b++) {
      const start = starts[b]!
      const end = ends[b]!
      cursors.fill(0)
      for (let i = start; i < end; i++) {
        const slot = valueAt(order[i]!) + 1
        values[i] = slot
        cursors[slot] = cursors[slot]! + 1
      }
      const size = end - start
      let offset = start
      let split = false
      for (let slot = numSlots - 1; slot >= 0; slot--) {
        const count = cursors[slot]!
        if (count !== 0) {
          if (count !== size) {
            split = true
          }
          if (count > 1) {
            nextStarts[numNext] = offset
            nextEnds[numNext] = offset + count
            numNext++
          }
          // reuse the count slot as this value's write cursor
          cursors[slot] = offset
          offset += count
        }
      }
      // Every row in the bucket carries the same value, so the scatter would
      // be an identity permutation — common once the buckets are small.
      if (split) {
        for (let i = start; i < end; i++) {
          const slot = values[i]!
          scratch[cursors[slot]!] = order[i]!
          cursors[slot] = cursors[slot]! + 1
        }
        for (let i = start; i < end; i++) {
          order[i] = scratch[i]!
        }
      }
    }
    // swap the generations rather than reallocating
    ;[starts, nextStarts] = [nextStarts, starts]
    ;[ends, nextEnds] = [nextEnds, ends]
    numBuckets = numNext
  }

  const out: T[] = new Array(total)
  for (let i = 0; i < total; i++) {
    out[i] = items[order[i]!]!
  }
  return out
}

// Per-genotype-code lookup tables, built once per sort from the interned
// genotype dictionary (a handful of distinct strings, so the parsing here is
// not a hot path). Code 0 means the sample had no genotype at all.
//
// `phased` keeps allele identity rather than the alt indicator the clustering
// matrix uses: sorting compares alleles for equality, so it can tell allele 1
// from allele 2 at a multiallelic site where a Euclidean distance cannot.
// Values run alts (by ascending VCF allele number) then reference then missing,
// so a descending sort puts the alt-carrying rows on top with allele 1 above
// allele 2 — an order fixed by the data rather than by the order the genotype
// strings happened to be interned in.
function buildValueTable({
  genotypeDict,
  phased,
  ploidy,
}: {
  genotypeDict: string[]
  phased: boolean
  ploidy: number
}) {
  const numCodes = genotypeDict.length + 1
  const stride = phased ? ploidy : 1
  const table = new Int32Array(numCodes * stride).fill(MISSING_VALUE)
  if (!phased) {
    // the dosage the cells paint, ranked densely, so `0/0/1` and `0/1/1` part
    // as their two shades do
    const dosages = genotypeDict.map(genotype =>
      isNoCall(genotype) ? MISSING_VALUE : altDosageByte(genotype),
    )
    const ranked = [...new Set(dosages.filter(d => d > 0))].sort(
      (a, b) => a - b,
    )
    for (let d = 0; d < dosages.length; d++) {
      const dosage = dosages[d]!
      table[d + 1] = dosage > 0 ? ranked.indexOf(dosage) + 1 : dosage
    }
    return { table, stride, maxValue: ranked.length }
  }
  // An unphased call assigns no allele to either haplotype row, so it keeps the
  // MISSING fill rather than claiming one.
  const split = genotypeDict.map(genotype =>
    isPhasedOrHaploid(genotype) ? splitPhasedAlleles(genotype) : undefined,
  )
  // Rank the alt alleles the window actually uses, densely: the refinement
  // counting-sorts over this range, so it tracks the alts present rather than
  // the highest allele number, which a multiallelic panel can push far up.
  const alts = new Set<number>()
  for (const alleles of split) {
    if (alleles) {
      for (const allele of alleles) {
        const num = +allele
        if (Number.isInteger(num) && num > 0) {
          alts.add(num)
        }
      }
    }
  }
  const altValue = new Map<number, number>()
  const sortedAlts = [...alts].sort((a, b) => a - b)
  for (let i = 0; i < sortedAlts.length; i++) {
    altValue.set(sortedAlts[i]!, sortedAlts.length - i)
  }
  for (let d = 0; d < split.length; d++) {
    const alleles = split[d]
    if (alleles) {
      const base = (d + 1) * stride
      for (let hp = 0; hp < ploidy && hp < alleles.length; hp++) {
        const num = +alleles[hp]!
        if (num === 0) {
          table[base + hp] = 0
        } else {
          const value = altValue.get(num)
          if (value !== undefined) {
            table[base + hp] = value
          }
        }
      }
    }
  }
  return { table, stride, maxValue: sortedAlts.length }
}

/**
 * Group features into sites, in genomic order: records spanning the same
 * reference interval are alleles of one site, which is how `bcftools norm -m-`
 * or vcfwave writes a multiallelic site, one record per ALT.
 */
export function sitesBySpan(features: SimplifiedVariantFeature[]) {
  const byKey = new Map<string, string[]>()
  for (const { id, data } of features) {
    const key = `${data.refName}:${data.start}:${data.end}`
    const site = byKey.get(key)
    if (site) {
      site.push(id)
    } else {
      byKey.set(key, [id])
    }
  }
  return [...byKey.values()]
}

// Records to read, as indices into `sites.flat()`: the clicked one, then the
// rest of its site, then the sites outward. Read record by record, a split
// site's alleles stay apart, and each sibling lifts its own carriers before a
// flank record can split the rows; walked by record instead, a flank to one
// side came before the far siblings and scattered one inversion's carriers.
// That lift needs the split to call a sibling's carrier reference at the
// clicked record, as `bcftools norm -m-` does by default; split with
// `--multi-overlaps .`, it is missing there and sorts below every reference row.
export function* anchorFirstRecords(
  sites: string[][],
  anchorFeatureId: string,
  maxFlank: number,
) {
  const offsets: number[] = []
  let offset = 0
  for (const ids of sites) {
    offsets.push(offset)
    offset += ids.length
  }
  const anchorSite = sites.findIndex(ids => ids.includes(anchorFeatureId))
  for (const site of anchorOutwardSites(anchorSite, sites.length, maxFlank)) {
    const ids = sites[site]!
    const first = offsets[site]!
    const lead = site === anchorSite ? ids.indexOf(anchorFeatureId) : -1
    if (lead !== -1) {
      yield first + lead
    }
    for (let i = 0; i < ids.length; i++) {
      if (i !== lead) {
        yield first + i
      }
    }
  }
}

/**
 * Sort sample/haplotype rows around one clicked variant. Returns undefined when
 * the anchor isn't among the loaded features, so the caller can leave the
 * existing order alone.
 */
export function sortSourcesAroundVariant({
  sources,
  sampleNames,
  genotypeDict,
  sites,
  genotypeCodesOf,
  altOf,
  anchorFeatureId,
  phased,
  maxFlank = 1000,
}: {
  sources: ProcessedSource[]
  sampleNames: string[]
  genotypeDict: string[]
  // Loaded features grouped by `sitesBySpan`
  sites: string[][]
  genotypeCodesOf: (featureId: string) => Uint32Array | undefined
  altOf: (featureId: string) => readonly string[] | undefined
  anchorFeatureId: string
  phased: boolean
  // How far out ties may be broken, in sites each side. This is a locality
  // bound, not a budget: the point of anchoring is to show the haplotype block
  // around one position, and a variant a thousand sites away is in a different
  // block with a different history, so letting it order rows here imports noise
  // from an unrelated locus. Rows still tied that far out keep their input
  // order.
  maxFlank?: number
}) {
  const featureIds = sites.flat()
  if (!featureIds.includes(anchorFeatureId)) {
    return undefined
  }
  const sourceSampleIdx = buildSourceSampleIndices(sources, sampleNames)
  // a sample row reads the dosage column, its haplotype 0
  const sourceHp = new Int32Array(sources.length)
  let ploidy = 1
  if (phased) {
    for (let i = 0; i < sources.length; i++) {
      const hp = sources[i]!.HP ?? 0
      sourceHp[i] = hp
      if (hp + 1 > ploidy) {
        ploidy = hp + 1
      }
    }
  }
  // a sample row reads `*` as missing, as its cell paints, so a site's values
  // follow the number it gives that allele
  const spanningOf = (featureId: string) =>
    phased ? 0 : spanningDeletionAllele(altOf(featureId))
  const tables = new Map(
    [...new Set(featureIds.map(spanningOf))].map(spanning => [
      spanning,
      buildValueTable({
        genotypeDict: genotypeDict.map(genotype =>
          maskSpanningDeletion(genotype, spanning),
        ),
        phased,
        ploidy,
      }),
    ]),
  )

  return refineRowsBySite<ProcessedSource>({
    items: sources,
    maxValue: Math.max(...[...tables.values()].map(t => t.maxValue)),
    sites: anchorFirstRecords(sites, anchorFeatureId, maxFlank),
    // one `genotypeCodesOf` lookup per site rather than per row
    readSite: site => {
      const featureId = featureIds[site]!
      const codes = genotypeCodesOf(featureId)
      const { table, stride } = tables.get(spanningOf(featureId))!
      return codes
        ? sourceIdx => {
            const sampleIdx = sourceSampleIdx[sourceIdx]!
            const code = sampleIdx === -1 ? 0 : codes[sampleIdx]!
            return code === 0
              ? MISSING_VALUE
              : table[code * stride + sourceHp[sourceIdx]!]!
          }
        : undefined
    },
  })
}
