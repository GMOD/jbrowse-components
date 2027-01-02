import { SV_TYPE_FIELD } from '@jbrowse/core/util/categoricalField'

import {
  alleleBucketCounts,
  calculateAlleleCounts,
  countGenotypeAlleles,
  newAlleleBuckets,
} from '../shared/alleleCounts.ts'
import { buildSampleIndex, internGenotype } from '../shared/genotypeCodec.ts'
import { featureHasPhaseSet } from '../shared/getPhasedColor.ts'
import {
  genotypeCodesOf,
  hasProcessGenotypes,
} from '../shared/hasProcessGenotypes.ts'
import {
  compileSiteFilter,
  filterVariant,
  isSiteField,
  summarizeAlleleCounts,
} from '../shared/minorAlleleFrequencyUtils.ts'
import { featureHasConsequence } from '../shared/variantConsequence.ts'

import type {
  AlleleSummary,
  FilteredVariant,
} from '../shared/minorAlleleFrequencyUtils.ts'
import type SerializableFilterChain from '@jbrowse/core/pluggableElementTypes/renderers/util/serializableFilterChain'
import type { Feature, ProgressReporter } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

export interface SimplifiedVariantFeature {
  id: string
  data: {
    start: unknown
    end: unknown
    refName: unknown
    name: unknown
  }
}

// Distinct genotypes one site memoizes; past this the scan pays the dict Map,
// so the number sizes the fast path and does not bound correctness.
const SITE_GENOTYPE_MEMO_SIZE = 32

// The whole genotype as one int, or 0 when it doesn't fit. No ASCII character
// is 0, so a shorter genotype's zero padding cannot look like a longer one, and
// 0 means "didn't pack". Exported for the test that pins that distinct
// genotypes never collide and everything past four characters declines.
export function packGenotypeKey(str: string, start: number, end: number) {
  const len = end - start
  if (len === 0 || len > 4) {
    return 0
  }
  // `seen` collects the raw code units to reject a non-ASCII character rather
  // than truncate it: a unit above 0xFF would spill out of its byte onto the
  // key of a different genotype, a silently wrong cell.
  const c0 = str.charCodeAt(start)
  let key = c0
  let seen = c0
  if (len > 1) {
    const c = str.charCodeAt(start + 1)
    key |= c << 8
    seen |= c
  }
  if (len > 2) {
    const c = str.charCodeAt(start + 2)
    key |= c << 16
    seen |= c
  }
  if (len > 3) {
    const c = str.charCodeAt(start + 3)
    key |= c << 24
    seen |= c
  }
  return (seen & 0xff80) === 0 ? key : 0
}

// A called genotype's ploidy outranks any no-call's, so a haploid sample's
// `./.` gives it no second row, as one int: the memo hit compares once
function ploidyRank(ploidy: number, called: boolean) {
  return called ? ploidy * 256 : ploidy
}

function isCalledRank(rank: number) {
  return rank >= 256
}

function ploidyOfRank(rank: number) {
  return isCalledRank(rank) ? rank >> 8 : rank
}

// What a genotype says of the sample carrying it. Scanned once per distinct
// genotype of a site, not per sample.
function readGenotype(str: string, start: number, end: number) {
  let ploidy = 1
  let called = false
  let unphased = false
  for (let i = start; i < end; i++) {
    const c = str.charCodeAt(i)
    if (c === 124 /* | */) {
      ploidy++
    } else if (c === 47 /* / */) {
      ploidy++
      unphased = true
    } else if (c !== 46 /* . */) {
      called = true
    }
  }
  return {
    rank: ploidyRank(ploidy, called),
    phasedOrHaploid: called && !unphased,
  }
}

function accumulatePloidy(
  ploidyRanks: Record<string, number>,
  key: string,
  rank: number,
) {
  const existing = ploidyRanks[key]
  if (existing === undefined || rank > existing) {
    ploidyRanks[key] = rank
  }
}

// The most codes one shared buffer holds, 64 MB of them.
const CODE_SLAB_LENGTH = 1 << 24

/**
 * Hands out each site's code row as a view into a buffer many sites share, so
 * a payload transfers a few buffers where a buffer per site made its transfer
 * list one entry per record.
 */
function makeCodeRows(numSamples: number, sites: number) {
  const rowsPerSlab = Math.max(1, Math.floor(CODE_SLAB_LENGTH / numSamples))
  let slab = new Uint32Array(0)
  let used = 0
  let unallocated = sites
  return () => {
    if (used === slab.length) {
      slab = new Uint32Array(
        Math.min(rowsPerSlab, Math.max(1, unallocated)) * numSamples,
      )
      used = 0
    }
    unallocated--
    used += numSamples
    return slab.subarray(used - numSamples, used)
  }
}

interface AnalyzedVariants {
  filteredVariants: FilteredVariant[]
  samplePloidy: Record<string, number>
  // `samplePloidy` of the samples with a called genotype; a no-call's ploidy is
  // only how the file spells it
  calledPloidy: Record<string, number>
  // Whether any called genotype is phased or haploid data per
  // `isPhasedOrHaploid` in shared/getPhasedColor.ts, i.e. carries no `/`. Not
  // "any `|`": pangenome callsets are haploid per assembly path and write bare
  // `0`/`1`, so the gate has to match the painter. An uncalled genotype (`.`,
  // `.|.`) counts toward neither this nor the legend's "Unphased" entry, since
  // a bare `.` is how many files spell a missing diploid call.
  hasPhasedOrHaploid: boolean
  hasConsequence: boolean
  hasPhaseSet: boolean
  hasSvType: boolean
  // per feature, codes aligned to `sampleNames` (0 = no genotype) against
  // `genotypeDict`; see shared/genotypeCodec.ts
  featureGenotypeCodes: Map<string, Uint32Array>
  genotypeDict: string[]
  sampleNames: string[]
}

// Canonical sample order for the code arrays: the union of every header sample
// list in the fetch, in first-seen order, because SplitVcfTabixAdapter has a
// different header per refName. A set of header identities, not just the
// previous one, because `getFeaturesInMultipleRegions` interleaves the features
// of a view spanning two contigs. Empty when no feature carries a header list;
// that path takes its order from the genotype records after the pass.
// Exported for the clustering matrix builders.
export function collectSampleNames(features: Feature[]) {
  const sampleNames: string[] = []
  const seen = new Set<string>()
  const seenHeaders = new Set<string[]>()
  for (let i = 0; i < features.length; i++) {
    const names = features[i]!.get('sampleNames') as string[] | undefined
    if (names !== undefined && !seenHeaders.has(names)) {
      seenHeaders.add(names)
      for (const name of names) {
        if (!seen.has(name)) {
          seen.add(name)
          sampleNames.push(name)
        }
      }
    }
  }
  return sampleNames
}

/**
 * Where each slot of one feature's own header lands in the canonical order, or
 * `undefined` when the two already agree position for position.
 *
 * `processGenotypes` reports `sampleIdx` against the header of the file that
 * feature came from, while the canonical order is the union across the fetch.
 * They differ only for split files whose headers disagree (a different sample
 * order, or a sample one file omits); indexing the union by `sampleIdx` there
 * files each genotype and ploidy against a neighbouring sample. `undefined`
 * keeps the hot callback's read count unchanged in the agreeing case.
 */
export function buildHeaderRemap(
  names: string[] | undefined,
  columnByName: Map<string, number>,
) {
  if (names === undefined) {
    return undefined
  }
  const out = new Int32Array(names.length)
  let identity = true
  for (let i = 0; i < names.length; i++) {
    const column = columnByName.get(names[i]!) ?? -1
    out[i] = column
    if (column !== i) {
      identity = false
    }
  }
  return identity ? undefined : out
}

/**
 * `buildHeaderRemap` for each feature of a fetch, rebuilt only when the header
 * array changes, which is once per file.
 */
export function makeHeaderRemapper(columnByName: Map<string, number>) {
  let lastNames: string[] | undefined
  let lastRemap: Int32Array | undefined
  return (feature: Feature) => {
    const names = feature.get('sampleNames') as string[] | undefined
    if (names !== lastNames) {
      lastNames = names
      lastRemap = buildHeaderRemap(names, columnByName)
    }
    return lastRemap
  }
}

/**
 * The one pass over a fetch's genotypes: the feature filters, per-sample
 * ploidy, the legend flags and each kept feature's interned genotype codes.
 *
 * `processGenotypes` reports each genotype as a range into the line, and a
 * site carries few distinct genotypes across thousands of samples, so a
 * per-site memo of ranges already seen answers most samples without
 * materializing a substring. The memo also counts samples per entry, so the
 * MAF and missingness filters weigh each distinct genotype once.
 *
 * With a site field in the filter, `filterVariant`'s cheaper count drops
 * rejected sites before the analysis walks the rest. The site fields are
 * genotype statistics, so they test only genotypes that are read: a sites-only
 * VCF, or `genotypes.show` off, keeps every site the other filters admit.
 */
export function analyzeVariants({
  features,
  siteFilter,
  filterChain,
  keepUncalledSites = false,
  readGenotypes = true,
  report,
}: {
  features: Feature[]
  siteFilter?: readonly FieldPredicate[]
  filterChain?: SerializableFilterChain
  // Keep a site no sample calls, which fails every site test, so at genomic
  // positions the records band draws it: a VCF with no samples keeps every
  // such site, a sampled one (no GT in FORMAT, or every GT `./.`) only while
  // no site field is tested.
  keepUncalledSites?: boolean
  // False reads every site as a VCF with no samples reads it: no genotype is
  // parsed and, with `keepUncalledSites`, every site the filters admit
  // stays. Off when no sample is asked for, so `genotypes.show` off draws
  // what a sites-only VCF draws.
  readGenotypes?: boolean
  report?: ProgressReporter
}): AnalyzedVariants {
  const ploidyRanks: Record<string, number> = {}
  let hasPhasedOrHaploid = false
  let hasConsequence = false
  let hasPhaseSet = false
  let hasSvType = false

  const testedSiteFilter = readGenotypes ? siteFilter : undefined
  const passesSite = compileSiteFilter(testedSiteFilter)
  const testsSiteField =
    testedSiteFilter !== undefined &&
    testedSiteFilter.some(p => isSiteField(p.field))
  // a site no sample calls goes on to the walk, which tells a sites-only VCF's
  // record from a sampled one's no-call
  const passesFirstCount = (summary: AlleleSummary) =>
    passesSite(summary) ||
    (keepUncalledSites && summary.calledAlleleCount === 0)
  const passing =
    testedSiteFilter && testedSiteFilter.length > 0
      ? features.filter(
          f => filterVariant(f, passesFirstCount, filterChain) !== undefined,
        )
      : filterChain
        ? features.filter(f => filterChain.passes(f))
        : features
  const filteredVariants: FilteredVariant[] = []
  const genotypeDict: string[] = []
  const genotypeDictIndex = new Map<string, number>()
  const featureGenotypeCodes = new Map<string, Uint32Array>()
  const sampleNames = readGenotypes ? collectSampleNames(passing) : []
  const numSamples = sampleNames.length
  const sampleIndexByName = buildSampleIndex(sampleNames)
  const headerRemapOf = makeHeaderRemapper(sampleIndexByName)

  // Per-site memo of genotype ranges already seen, as parallel arrays so the
  // scan allocates nothing. `memoKey` is the packed genotype
  // (`packGenotypeKey`); a longer genotype keys 0 and compares by range.
  const memoKey = new Int32Array(SITE_GENOTYPE_MEMO_SIZE)
  const memoStart = new Int32Array(SITE_GENOTYPE_MEMO_SIZE)
  const memoLen = new Int32Array(SITE_GENOTYPE_MEMO_SIZE)
  const memoCode = new Int32Array(SITE_GENOTYPE_MEMO_SIZE)
  const memoPloidyRank = new Int32Array(SITE_GENOTYPE_MEMO_SIZE)
  const memoCount = new Int32Array(SITE_GENOTYPE_MEMO_SIZE)

  // `ploidyRank`s; 0 means the column was never reported, which keeps a sample
  // with no genotype out of `samplePloidy`.
  const ploidyRankByColumn = new Int32Array(numSamples)

  // only populated on the no-header-sample-list path
  const pendingRecords: [string, Record<string, string>][] = []

  const newCodeRow = makeCodeRows(numSamples, passing.length)
  // a dropped site's codes, zeroed for the next site to fill
  let spareCodes: Uint32Array | undefined

  for (let featureIdx = 0; featureIdx < passing.length; featureIdx++) {
    report?.(featureIdx)
    const feature = passing[featureIdx]!
    let codes: Uint32Array | undefined
    let record: Record<string, string> | undefined
    let alleleCounts: Record<string, number>

    if (hasProcessGenotypes(feature) && numSamples > 0) {
      const siteCodes = spareCodes ?? newCodeRow()
      spareCodes = undefined
      codes = siteCodes
      // `sampleIdx` counts against the feature's own header, `codes` against
      // the canonical union (see `buildHeaderRemap`)
      const remap = headerRemapOf(feature)
      const buckets = newAlleleBuckets()
      const coded = genotypeCodesOf(feature)
      if (coded) {
        // the file has the site's distinct genotypes already apart, so each is
        // read once and a sample costs two lookups
        const { codes: genotypeOf, genotypes } = coded
        const samplesWith = new Uint32Array(genotypes.length)
        const read = genotypes.map(g => readGenotype(g, 0, g.length))
        const rankOf = Int32Array.from(read, r => r.rank)
        const codeOf = Uint32Array.from(genotypes, g =>
          internGenotype(g, genotypeDict, genotypeDictIndex),
        )
        hasPhasedOrHaploid ||= read.some(r => r.phasedOrHaploid)
        for (let i = 0; i < genotypeOf.length; i++) {
          const column = remap === undefined ? i : remap[i]!
          const g = genotypeOf[i]!
          siteCodes[column] = codeOf[g]!
          samplesWith[g]!++
          if (rankOf[g]! > ploidyRankByColumn[column]!) {
            ploidyRankByColumn[column] = rankOf[g]!
          }
        }
        for (const [g, genotype] of genotypes.entries()) {
          countGenotypeAlleles(
            genotype,
            0,
            genotype.length,
            samplesWith[g]!,
            buckets,
          )
        }
      } else {
        let memoN = 0
        let memoStr = ''
        feature.processGenotypes((str, start, end, sampleIdx) => {
          const column = remap === undefined ? sampleIdx : remap[sampleIdx]!
          if (column < 0 || column >= numSamples) {
            return
          }
          const len = end - start
          // memo offsets index one string; a new one flushes what they counted
          if (str !== memoStr) {
            for (let m = 0; m < memoN; m++) {
              countGenotypeAlleles(
                memoStr,
                memoStart[m]!,
                memoStart[m]! + memoLen[m]!,
                memoCount[m]!,
                buckets,
              )
            }
            memoStr = str
            memoN = 0
          }
          const key = packGenotypeKey(str, start, end)
          for (let m = 0; m < memoN; m++) {
            let eq: boolean
            if (key !== 0) {
              eq = memoKey[m] === key
            } else if (memoKey[m] === 0 && memoLen[m] === len) {
              const ms = memoStart[m]!
              eq = true
              for (let k = 0; k < len; k++) {
                if (str.charCodeAt(ms + k) !== str.charCodeAt(start + k)) {
                  eq = false
                  break
                }
              }
            } else {
              eq = false
            }
            if (eq) {
              siteCodes[column] = memoCode[m]!
              memoCount[m]!++
              if (memoPloidyRank[m]! > ploidyRankByColumn[column]!) {
                ploidyRankByColumn[column] = memoPloidyRank[m]!
              }
              return
            }
          }

          const { rank, phasedOrHaploid } = readGenotype(str, start, end)
          hasPhasedOrHaploid ||= phasedOrHaploid
          if (rank > ploidyRankByColumn[column]!) {
            ploidyRankByColumn[column] = rank
          }

          // an empty range is a sample whose FORMAT fields stop before GT: code
          // 0, counted as one no-call allele
          const code =
            len === 0
              ? 0
              : internGenotype(
                  str.slice(start, end),
                  genotypeDict,
                  genotypeDictIndex,
                )
          if (memoN < SITE_GENOTYPE_MEMO_SIZE) {
            memoKey[memoN] = key
            memoStart[memoN] = start
            memoLen[memoN] = len
            memoCode[memoN] = code
            memoPloidyRank[memoN] = rank
            memoCount[memoN] = 1
            memoN++
          } else {
            // past a full memo, counted as they come
            countGenotypeAlleles(str, start, end, 1, buckets)
          }
          siteCodes[column] = code
        })
        for (let m = 0; m < memoN; m++) {
          countGenotypeAlleles(
            memoStr,
            memoStart[m]!,
            memoStart[m]! + memoLen[m]!,
            memoCount[m]!,
            buckets,
          )
        }
      }
      alleleCounts = alleleBucketCounts(buckets)
    } else {
      // A sites-only VCF has no genotypes field at all
      record = readGenotypes
        ? ((feature.get('genotypes') as Record<string, string> | undefined) ??
          {})
        : {}
      for (const key in record) {
        const val = record[key]!
        const { rank, phasedOrHaploid } = readGenotype(val, 0, val.length)
        hasPhasedOrHaploid ||= phasedOrHaploid
        accumulatePloidy(ploidyRanks, key, rank)
      }
      alleleCounts = calculateAlleleCounts(record)
    }

    const alt = feature.get('ALT')
    const summary = summarizeAlleleCounts(
      alleleCounts,
      Array.isArray(alt) ? alt : undefined,
    )
    const keptUncalled =
      keepUncalledSites &&
      summary.calledAlleleCount === 0 &&
      (!testsSiteField ||
        (numSamples === 0 &&
          record !== undefined &&
          Object.keys(record).length === 0))
    if (keptUncalled || passesSite(summary)) {
      const featureId = feature.id()
      filteredVariants.push({ feature, altOrder: summary.altOrder })
      if (codes) {
        featureGenotypeCodes.set(featureId, codes)
      } else if (record) {
        pendingRecords.push([featureId, record])
      }
      if (!hasConsequence && featureHasConsequence(feature)) {
        hasConsequence = true
      }
      if (
        !hasPhaseSet &&
        featureHasPhaseSet(feature.get('FORMAT') as string | undefined)
      ) {
        hasPhaseSet = true
      }
      hasSvType ||= !!feature.get(SV_TYPE_FIELD)
    } else if (codes) {
      codes.fill(0)
      spareCodes = codes
    }
  }

  // Runs before the record block below, which reads `ploidyRanks`' keys to
  // extend the canonical order.
  for (let column = 0; column < numSamples; column++) {
    const rank = ploidyRankByColumn[column]!
    if (rank > 0) {
      accumulatePloidy(ploidyRanks, sampleNames[column]!, rank)
    }
  }
  const samplePloidy: Record<string, number> = {}
  const calledPloidy: Record<string, number> = {}
  for (const key in ploidyRanks) {
    const rank = ploidyRanks[key]!
    samplePloidy[key] = ploidyOfRank(rank)
    if (isCalledRank(rank)) {
      calledPloidy[key] = ploidyOfRank(rank)
    }
  }

  if (pendingRecords.length > 0) {
    // record-backed adapters: the samples are whatever the records mention
    for (const key in ploidyRanks) {
      if (!sampleIndexByName.has(key)) {
        sampleIndexByName.set(key, sampleNames.length)
        sampleNames.push(key)
      }
    }
    const total = sampleNames.length
    for (const [featureId, samp] of pendingRecords) {
      const recordCodes = new Uint32Array(total)
      for (const key in samp) {
        const val = samp[key]!
        const idx = sampleIndexByName.get(key)
        if (idx !== undefined && val !== '') {
          recordCodes[idx] = internGenotype(
            val,
            genotypeDict,
            genotypeDictIndex,
          )
        }
      }
      featureGenotypeCodes.set(featureId, recordCodes)
    }
  }

  return {
    filteredVariants,
    samplePloidy,
    calledPloidy,
    hasPhasedOrHaploid,
    hasConsequence,
    hasPhaseSet,
    hasSvType,
    featureGenotypeCodes,
    genotypeDict,
    sampleNames,
  }
}

export function simplifyFeatures(
  filteredVariants: FilteredVariant[],
): SimplifiedVariantFeature[] {
  return filteredVariants.map(({ feature }) => ({
    id: feature.id(),
    data: {
      start: feature.get('start'),
      end: feature.get('end'),
      refName: feature.get('refName'),
      name: feature.get('name'),
    },
  }))
}

// -1 for a source the payload carries no genotypes for; the cell loops index
// this typed array rather than hashing a sample name per cell
export function buildSourceSampleIndices(
  sources: { sampleName: string }[],
  sampleNames: string[],
) {
  const byName = new Map<string, number>()
  for (let i = 0; i < sampleNames.length; i++) {
    byName.set(sampleNames[i]!, i)
  }
  const out = new Int32Array(sources.length)
  for (let i = 0; i < sources.length; i++) {
    out[i] = byName.get(sources[i]!.sampleName) ?? -1
  }
  return out
}
