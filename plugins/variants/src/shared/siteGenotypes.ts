import { parseChrBp } from '@jbrowse/ld-core'

import { abbreviateAllele, isSymbolic } from '../VcfFeature/util.ts'
import { INTERNAL_SOURCE_KEYS } from './constants.ts'
import {
  altDosageByte,
  isNoCall,
  isPhasedOrHaploid,
  maskSpanningDeletion,
  spanningDeletionAllele,
  splitPhasedAlleles,
} from './getPhasedColor.ts'

import type { ProcessedSource, Source } from './types.ts'
import type { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, Region, StatusCallback } from '@jbrowse/core/util'

/** One `rows.sites` entry: the record whose genotypes `field` holds. */
export interface RowSite {
  field: string
  locus: string
  ref: string
  alt: string
}

function alleleLabel(allele: string) {
  return isSymbolic(allele) ? allele : abbreviateAllele(allele)
}

/** The `field` of a record with no ID: its locus and alleles, a long one by its length. */
export function unnamedSiteField(
  locus: string,
  ref: string,
  alt: readonly string[],
) {
  return `${locus} ${alleleLabel(ref)}>${alt.map(alleleLabel).join(',')}`
}

/** One record's genotypes. */
export interface SiteCalls {
  /** by sample, as the file writes them */
  genotypes: Readonly<Record<string, string>>
  /** the number they give `*` (`spanningDeletionAllele`) */
  spanning: number
}

/** Each site's genotypes, by `RowSite.field`. */
export type SiteGenotypes = Readonly<Record<string, SiteCalls>>

export interface SiteGenotypesRead {
  genotypes: SiteGenotypes
  warnings: string[]
}

const NO_CALL = 'no call'
const UNPHASED = 'unphased'

/**
 * A genotype as the group of samples sharing it: its alleles in order and
 * unphased, so `0|1` and `1|0` are one group.
 */
export function genotypeClass(genotype: string) {
  return isNoCall(genotype)
    ? NO_CALL
    : genotype
        .split(/[/|]/)
        .sort((a, b) => (a === '.' ? -1 : b === '.' ? 1 : +a - +b))
        .join('/')
}

function haplotypeClass(genotype: string, HP: number) {
  if (isNoCall(genotype)) {
    return NO_CALL
  }
  if (!isPhasedOrHaploid(genotype)) {
    return UNPHASED
  }
  const allele = splitPhasedAlleles(genotype)[HP]
  return allele === '.' ? NO_CALL : allele
}

/**
 * The group a row's genotype falls in, `*` read as missing as the cell paints
 * it: its sample's, or on a row drawn per haplotype that haplotype's own
 * allele.
 */
export function rowGenotypeClass(
  genotype: string,
  HP: number | undefined,
  spanning: number,
) {
  const called = maskSpanningDeletion(genotype, spanning)
  return HP === undefined ? genotypeClass(called) : haplotypeClass(called, HP)
}

/** `classes`, each once, the most alt alleles first and the uncalled last. */
export function sortGenotypeClasses(classes: Iterable<string>) {
  const rank = (c: string) =>
    c === NO_CALL ? -2 : c === UNPHASED ? -1 : altDosageByte(c)
  return [...new Set(classes)].sort(
    (a, b) => rank(b) - rank(a) || a.localeCompare(b, 'en', { numeric: true }),
  )
}

function tagRows<T extends Source>(
  rows: T[],
  sites: SiteGenotypes,
  haplotypeOf: (row: T) => number | undefined,
): T[] {
  // a field naming a row's own plumbing would overwrite the row's identity
  const fields = Object.keys(sites).filter(f => !INTERNAL_SOURCE_KEYS.has(f))
  return fields.length === 0
    ? rows
    : rows.map(row => {
        const sample = row.sampleName ?? row.name
        const tags: Record<string, string | undefined> = {}
        for (const field of fields) {
          const { genotypes, spanning } = sites[field]!
          if (Object.hasOwn(genotypes, sample)) {
            tags[field] = rowGenotypeClass(
              genotypes[sample]!,
              haplotypeOf(row),
              spanning,
            )
          }
        }
        return { ...row, ...tags }
      })
}

/** The samples, each with its genotype at every site as a row attribute. */
export function withSiteGenotypes(sources: Source[], sites: SiteGenotypes) {
  return tagRows(sources, sites, () => undefined)
}

/**
 * Rows drawn per haplotype, each site attribute the row's own allele where
 * its sample's genotype says which haplotype carries which. A haplotype the
 * sample lacks there has none, not the sample's.
 */
export function withSiteAlleles(rows: ProcessedSource[], sites: SiteGenotypes) {
  return tagRows(rows, sites, row => row.HP)
}

/**
 * The sites whose `locus` parses with the base each starts at, and a warning
 * for each other one.
 */
export function placeSites(
  rowSites: readonly RowSite[],
  assemblyName: string,
  refNameOf: (refName: string) => string = refName => refName,
) {
  const sites: RowSite[] = []
  const regions: Region[] = []
  const warnings: string[] = []
  for (const site of rowSites) {
    const at = parseChrBp(site.locus)
    if (at) {
      sites.push(site)
      regions.push({
        assemblyName,
        refName: refNameOf(at.refName),
        start: at.bp - 1,
        end: at.bp,
      })
    } else {
      warnings.push(
        `rows.sites: "${site.locus}" is no locus such as chr1:25265081, so no row has "${site.field}"`,
      )
    }
  }
  return { sites, regions, warnings }
}

function altText(feature: Feature) {
  return ((feature.get('ALT') as string[] | undefined) ?? []).join(',')
}

function pickRecord(records: Feature[], { field, ref, alt }: RowSite) {
  const candidates = records.filter(
    f =>
      (ref === '' || f.get('REF') === ref) &&
      (alt === '' || altText(f) === alt),
  )
  return candidates.find(f => f.get('name') === field) ?? candidates[0]
}

/**
 * Each site's genotypes, off the record that starts at `regions[i]`. A site
 * with no such record has no genotypes and a warning.
 */
export async function readSiteGenotypes(
  adapter: BaseFeatureDataAdapter,
  sites: readonly RowSite[],
  regions: readonly Region[],
  opts: { signal?: AbortSignal; statusCallback?: StatusCallback },
): Promise<SiteGenotypesRead> {
  const genotypes: Record<string, SiteCalls> = {}
  const warnings: string[] = []
  await Promise.all(
    sites.map(async (site, i) => {
      const region = regions[i]!
      const features = await adapter.getFeaturesInMultipleRegionsArray(
        [region],
        opts,
      )
      const record = pickRecord(
        features.filter(f => f.get('start') === region.start),
        site,
      )
      if (record) {
        genotypes[site.field] = {
          genotypes: {
            ...(record.get('genotypes') as Record<string, string> | undefined),
          },
          spanning: spanningDeletionAllele(record.get('ALT')),
        }
      } else {
        const { ref, alt } = site
        const alleles = [
          ...(ref ? [`REF ${alleleLabel(ref)}`] : []),
          ...(alt ? [`ALT ${alt.split(',').map(alleleLabel).join(',')}`] : []),
        ].join(' and ')
        warnings.push(
          `rows.sites: no record ${alleles ? `with ${alleles} ` : ''}starts at ${site.locus}, so no row has "${site.field}"`,
        )
      }
    }),
  )
  return { genotypes, warnings: warnings.sort() }
}
