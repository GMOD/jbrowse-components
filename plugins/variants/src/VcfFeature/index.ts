import { vcfRecordSpan } from '@jbrowse/add-track-core'
import { svClassOf } from '@jbrowse/core/util/svAlt'

import { calculateAlleleCountsFast } from '../shared/alleleCounts.ts'
import { summarizeAlleleCounts } from '../shared/minorAlleleFrequencyUtils.ts'
import { getVariantImpact } from '../shared/variantConsequence.ts'
import {
  firstAlleleAt,
  getSOTermAndDescription,
  marksFirstPhase,
} from './util.ts'

import type { AlleleSummary } from '../shared/minorAlleleFrequencyUtils.ts'
import type { BcfRecord } from '@gmod/bcf'
import type VCFParser from '@gmod/vcf'
import type { FormatFieldsCallback, GenotypeCallback, Variant } from '@gmod/vcf'
import type { Feature } from '@jbrowse/core/util'

type FeatureData = ReturnType<typeof dataFromVariant>

// a BcfRecord answers what a Variant does
type VcfRecord = Variant | BcfRecord

function dataFromVariant(variant: VcfRecord, parser: VCFParser) {
  const { REF = '', ALT, CHROM, ID, INFO } = variant
  const { start, end } = vcfRecordSpan(variant)
  const [type, description] = getSOTermAndDescription(REF, ALT, parser, INFO)

  if (CHROM === undefined) {
    throw new Error('VCF record has no CHROM')
  }

  return {
    refName: CHROM,
    start,
    end,
    description,
    type,
    name: ID?.join(','),
  }
}

export default class VCFFeature implements Feature {
  private variant: VcfRecord

  private parser: VCFParser

  private data: FeatureData

  private _id: string

  private _svType?: string

  private _impact?: string

  private _alleleSummary?: AlleleSummary

  constructor(args: { variant: VcfRecord; parser: VCFParser; id: string }) {
    this.variant = args.variant
    this.parser = args.parser
    this.data = dataFromVariant(this.variant, this.parser)
    this._id = args.id
  }

  get(name: 'refName'): string
  get(
    name: 'name' | 'type' | 'id' | 'source' | 'REF' | 'svType' | 'impact',
  ): string | undefined
  get(name: 'start' | 'end'): number
  get(name: 'phase'): 0 | 1 | 2 | undefined
  get(name: 'strand'): -1 | 0 | 1 | undefined
  get(
    name: 'score' | 'QUAL' | 'minorAlleleFrequency' | 'missingness',
  ): number | undefined
  get(name: 'subfeatures'): Feature[] | undefined
  get(field: 'ALT'): string[] | undefined
  get(field: 'FILTER'): string | string[] | undefined
  get(field: 'INFO'): Record<string, unknown>
  get(field: 'genotypes'): Record<string, string>
  get(field: 'samples'): ReturnType<Variant['SAMPLES']>
  get(field: string): unknown
  get(field: string): unknown {
    return field === 'samples'
      ? this.samples()
      : field === 'genotypes'
        ? this.genotypes()
        : field === 'svType'
          ? this.svType()
          : field === 'impact'
            ? this.impact()
            : field === 'minorAlleleFrequency' || field === 'missingness'
              ? this.siteField(field)
              : (this.data[field as keyof typeof this.data] ??
                this.variant[field as keyof typeof this.variant])
  }

  /**
   * The site's allele summary over every sample, counted once on first read:
   * what the variant display's filter and colors read, and what
   * `minorAlleleFrequency` and `missingness` answer on any display.
   */
  alleleSummary() {
    this._alleleSummary ??= summarizeAlleleCounts(
      calculateAlleleCountsFast(this),
      this.variant.ALT,
    )
    return this._alleleSummary
  }

  // missing where the site has no genotype to count: every sample a no-call
  // leaves missingness 1 and the frequency missing, a sites-only VCF both
  private siteField(field: 'minorAlleleFrequency' | 'missingness') {
    const summary = this.alleleSummary()
    return field === 'minorAlleleFrequency'
      ? summary.calledAlleleCount > 0
        ? summary.minorAlleleFrequency
        : undefined
      : summary.calledAlleleCount > 0 || summary.missingness > 0
        ? summary.missingness
        : undefined
  }

  // SAMPLES and GENOTYPES build their objects per call, so these edit in place
  private samples() {
    const samples = this.variant.SAMPLES()
    if (marksFirstPhase(this.parser)) {
      for (const { GT } of Object.values(samples)) {
        if (GT && typeof GT[0] === 'string') {
          GT[0] = GT[0].slice(firstAlleleAt(GT[0], 0))
        }
      }
    }
    return samples
  }

  private genotypes() {
    const genotypes = this.variant.GENOTYPES()
    if (marksFirstPhase(this.parser)) {
      for (const [sample, gt] of Object.entries(genotypes)) {
        genotypes[sample] = gt.slice(firstAlleleAt(gt, 0))
      }
    }
    return genotypes
  }

  private svType() {
    this._svType ??= svClassOf(this)
    return this._svType || undefined
  }

  private impact() {
    this._impact ??= getVariantImpact(this)
    return this._impact || undefined
  }
  parent() {
    return undefined
  }

  children() {
    return undefined
  }

  id() {
    return this._id
  }

  /** How many samples `get('samples')` lists, without decoding them. */
  sampleCount() {
    return this.variant.FORMAT ? this.variant.sampleNames.length : 0
  }

  /**
   * Roughly the heap a host holds for the record and the table rows it makes:
   * its line, and what each record and each INFO field parses to.
   */
  heapBytes() {
    const { variant } = this
    const bytes = 'line' in variant ? variant.line.length : variant.byteLength
    return 800 + 100 * Object.keys(variant.INFO).length + bytes
  }

  /** See `genotypeCodesOf`, which is how to ask a feature for these. */
  genotypeCodes() {
    const { variant } = this
    const coded =
      'genotypeCodes' in variant ? variant.genotypeCodes() : undefined
    return (
      coded && {
        codes: coded.codes,
        genotypes: coded.genotypes.map(gt => gt.slice(firstAlleleAt(gt, 0))),
      }
    )
  }

  processGenotypes(callback: GenotypeCallback) {
    // a second callback per sample costs a quarter of the allele count, so only
    // a file that may hold a marker pays it
    this.variant.processGenotypes(
      marksFirstPhase(this.parser)
        ? (str, start, end, sampleIdx) => {
            callback(str, firstAlleleAt(str, start), end, sampleIdx)
          }
        : callback,
    )
  }

  processFormatFields(keys: string[], callback: FormatFieldsCallback) {
    this.variant.processFormatFields(keys, callback)
  }

  // `impact` stays out: it scans the record's annotations, a cost every
  // serialized feature would pay for a field only a color reads.
  toJSON() {
    return { ...this.siteJSON(), samples: this.samples() }
  }

  /** `toJSON` without `samples`, whose parse grows with every sample */
  siteJSON() {
    const svType = this.svType()
    return {
      uniqueId: this._id,
      ...this.variant.toJSON(),
      ...this.data,
      ...(svType ? { svType } : {}),
    }
  }
}
