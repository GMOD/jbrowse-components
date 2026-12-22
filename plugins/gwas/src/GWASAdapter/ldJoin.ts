import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature } from '@jbrowse/core/util'
import type { LDRecordSource } from '@jbrowse/ld-core'

/**
 * The LD join a fetch asks for, read by each `GWASAdapter` under the track: a
 * stack of studies has one per study, each with its own `ldAdapter`.
 */
export interface LdJoin {
  /** The index SNP's 0-based start on the queried contig. */
  start: number
  /**
   * Every name the assembly has for the queried contig, since an LD file may
   * spell it otherwise than the GWAS file and a worker has no aliases.
   */
  refNames: string[]
}

/** The index SNP as one LD file names its contig. */
export interface LdIndex {
  start: number
  refName: string
}

/** Which of a contig's names a file uses, by exact case first, else the first. */
export function refNameIn(fileRefNames: string[], refNames: string[]) {
  const lower = new Set(refNames.map(n => n.toLowerCase()))
  return (
    fileRefNames.find(n => refNames.includes(n)) ??
    fileRefNames.find(n => lower.has(n.toLowerCase())) ??
    refNames[0]!
  )
}

export interface GWASFetchOptions extends BaseOptions {
  /** Null where the plot joins LD and the index SNP is not on this contig. */
  ld?: LdJoin | null
}

/**
 * How far either side of a placed index to read, PLINK's `--ld-window-kb`
 * default. The file was written at some window already, so reading wider only
 * reads empty space.
 */
export const LD_WINDOW_BP = 1_000_000

/** The notice a region holding the index SNP carries when no point joined to it. */
export const INDEX_SNP_MISSING =
  'No point has LD data to the index SNP, so every other point is grey: check that the LD file covers the index SNP and that the assembly’s aliases cover its reference names (e.g. “chr2” vs “2”)'

/** The notice where the LD file's rows around the index carry no r² at all. */
export const LD_FILE_HAS_NO_R2 =
  'The LD file has no r² column, so no point is colored by LD: write it with r², as PLINK’s --r2 does, since D′ alone colors nothing here'

/**
 * How few variants may name the index, each from its A side, for the notice
 * that the file was written for other index SNPs. An all-pairs table names a
 * SNP from that many only at the edge of its LD block, where the notice still
 * reads true.
 */
export const SPARSE_INDEX_PARTNERS = 10

/**
 * The notice where the LD file names the index only as a partner of a few
 * other variants. LocusZoom's tables and PLINK's `--ld-snp` hold r² to the
 * SNPs they were written for, and all pairs of a GWAS peak would run to
 * millions of rows, so an index off that list is the common case.
 */
export function sparseIndexNotice(listedBy: string[]) {
  const n = listedBy.length
  return `The LD file holds r² between the index SNP and only ${n} other ${n === 1 ? 'variant' : 'variants'} (${listedBy.slice(0, 3).join(', ')}${n > 3 ? ', …' : ''}), so every other point is grey: a table written per index SNP colors a region only from the SNPs it was written for, so right-click one of them to color by LD to it`
}

/** PLINK writes `.` for a variant with no id, which names nothing. */
function isNamedSnp(name: unknown): name is string {
  return typeof name === 'string' && name !== '' && name !== '.'
}

/** Partner r² by SNP id and by 0-based start on the queried contig. */
export interface LdToIndex {
  byName: Map<string, number>
  byStart: Map<number, number>
  /** What a region showing the index says of a join that colors little. */
  notice?: string
}

/**
 * Partner r² to whatever the LD file holds at the index position, and to each
 * variant there by its id: a SNP and an indel routinely share a position.
 */
export interface LdAtIndex extends LdToIndex {
  variants: Map<string, LdToIndex>
}

function emptyLd(): LdToIndex {
  return { byName: new Map(), byStart: new Map() }
}

/**
 * Where to read the `.ld` file: around the index, not the fetched region,
 * because an index over the file finds a row by its A side, so a window
 * without the index returns no row naming it. On `test_data/gwas/SLE.ld` a
 * 200 kb pan off the index took 1212 partners to 0.
 */
function ldWindow({ start, refName }: LdIndex) {
  return {
    refName,
    start: Math.max(0, start - LD_WINDOW_BP),
    end: start + 1 + LD_WINDOW_BP,
  }
}

/**
 * Every pair in the window with the index on exactly one side, keyed by the
 * other side. PLINK emits a pair once, so the index may be either side. A pair
 * with no r², from a `--r2 dprime` file without the column, joins nothing.
 */
export async function ldToIndex(
  source: Pick<LDRecordSource, 'getLDRecords'>,
  index: LdIndex,
  opts?: BaseOptions,
): Promise<LdAtIndex> {
  const { start, refName } = index
  const isIndex = (chr: string, bp: number) =>
    chr === refName && bp - 1 === start
  const query = ldWindow(index)
  const records = await source.getLDRecords(query, opts)
  const { byName, byStart } = emptyLd()
  const variants = new Map<string, LdToIndex>()
  const listedBy: string[] = []
  let indexOnASide = false
  for (const { r2, snpA, chrA, bpA, snpB, chrB, bpB } of records) {
    if (r2 === undefined) {
      continue
    }
    const aIsIndex = isIndex(chrA, bpA)
    if (aIsIndex !== isIndex(chrB, bpB)) {
      const indexSnp = aIsIndex ? snpA : snpB
      if (aIsIndex) {
        indexOnASide = true
      } else {
        listedBy.push(`${snpA} at ${chrA}:${bpA.toLocaleString('en-US')}`)
      }
      const variant = variants.get(indexSnp) ?? emptyLd()
      variants.set(indexSnp, variant)
      const snp = aIsIndex ? snpB : snpA
      if (isNamedSnp(snp)) {
        byName.set(snp, r2)
        variant.byName.set(snp, r2)
      }
      if ((aIsIndex ? chrB : chrA) === refName) {
        const partnerStart = (aIsIndex ? bpB : bpA) - 1
        byStart.set(partnerStart, r2)
        variant.byStart.set(partnerStart, r2)
      }
    }
  }
  const noR2 = records.length > 0 && records.every(r => r.r2 === undefined)
  const notice = noR2
    ? LD_FILE_HAS_NO_R2
    : !indexOnASide &&
        listedBy.length > 0 &&
        listedBy.length <= SPARSE_INDEX_PARTNERS
      ? sparseIndexNotice(listedBy)
      : undefined
  return { byName, byStart, variants, notice }
}

/**
 * The partners of the index's own variant, where the LD file names one at its
 * position by the id the GWAS file gives its row there, or of every variant at
 * the position where the two files share no id.
 */
export function ldOfIndex(
  at: LdAtIndex,
  rowsAtIndex: Feature[],
  indexStart: number,
): LdToIndex {
  const name: unknown =
    rowsAtIndex[indexRowOf(rowsAtIndex, indexStart)]?.get('name')
  const own = typeof name === 'string' ? at.variants.get(name) : undefined
  return own ? { ...own, notice: at.notice } : at
}

/** A feature's r² to the index and its part in the join. */
export interface JoinedLd {
  r2: number
  role: 'index' | 'partner'
}

const INDEX: JoinedLd = { r2: 1, role: 'index' }

/**
 * The index SNP's row: the highest-scoring row at its position, the first
 * among equals, or -1 where the region holds none. A multi-allelic site lists
 * a row per allele, and only one of them is the index.
 */
function indexRowOf(features: Feature[], indexStart: number) {
  let row = -1
  let best = -Infinity
  for (const [i, f] of features.entries()) {
    const score: unknown = f.get('score')
    const value =
      typeof score === 'number' && !Number.isNaN(score) ? score : -Infinity
    if (f.get('start') === indexStart && (row === -1 || value > best)) {
      row = i
      best = value
    }
  }
  return row
}

/**
 * A partner's r² to the index, or undefined for none. Another allele at the
 * index's position joins nothing, since `ldToIndex` keys no pair at it.
 */
function partnerOf(
  feature: Feature,
  ld: LdToIndex,
  indexStart: number,
): JoinedLd | undefined {
  const name: unknown = feature.get('name')
  const start = feature.get('start')
  const r2 =
    start === indexStart
      ? undefined
      : ((isNamedSnp(name) ? ld.byName.get(name) : undefined) ??
        ld.byStart.get(start))
  return r2 === undefined ? undefined : { r2, role: 'partner' }
}

/**
 * Each feature's part in the join, and the notice of a region covering the
 * index's position while the LD file names no partner of it, or too few to
 * color by, whether or not this study has a row there: an index picked on
 * another track may be a SNP it never tested. The index joins whether or not
 * the LD file names it. A partner the GWAS file lacks, or one outside a narrow
 * region, is ordinary and goes unremarked.
 */
export function joinLd(
  features: Feature[],
  ld: LdToIndex,
  indexStart: number,
  region: { start: number; end: number },
) {
  const index = indexRowOf(features, indexStart)
  return {
    joined: features.map((f, i) =>
      i === index ? INDEX : partnerOf(f, ld, indexStart),
    ),
    notice:
      indexStart < region.start || indexStart >= region.end
        ? undefined
        : (ld.notice ??
          (ld.byName.size === 0 && ld.byStart.size === 0
            ? INDEX_SNP_MISSING
            : undefined)),
  }
}
