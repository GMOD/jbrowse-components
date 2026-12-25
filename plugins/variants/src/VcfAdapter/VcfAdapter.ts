import { bcfToVcf, isBcf } from '@gmod/bcf'
import VcfParser from '@gmod/vcf'
import { vcfRecordSpan } from '@jbrowse/add-track-core'
import {
  BaseFeatureDataAdapter,
  cachedSetup,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import { IntervalTree, fetchAndMaybeUnzip } from '@jbrowse/core/util'
import { openLocation } from '@jbrowse/core/util/io'
import { groupLinesByRef } from '@jbrowse/core/util/parseLineByLine'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import VcfFeature from '../VcfFeature/index.ts'
import {
  overlapsRegion,
  vcfContigs,
  vcfSourcesAndWarnings,
} from '../shared/vcfAdapterUtils.ts'

import type { VcfAdapterConfig } from './configSchema.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, Region } from '@jbrowse/core/util'
import type { StatusCallback } from '@jbrowse/core/util/parseLineByLine'

export default class VcfAdapter extends BaseFeatureDataAdapter<VcfAdapterConfig> {
  // No `label`: `fetchAndMaybeUnzip` narrates the download from the inside,
  // and `groupLinesByRef` reports its own parse phase.
  setup = cachedSetup({ setup: opts => this.setupPre(opts) })

  public static capabilities = ['getFeatures', 'getRefNames', 'exportData']

  public async getHeader() {
    const { header } = await this.setup()
    return header
  }

  async getMetadata() {
    const { parser } = await this.setup()
    return parser.getMetadata()
  }

  async getContigs(opts: BaseOptions = {}) {
    return vcfContigs(await this.getRefNames(opts), await this.getMetadata())
  }

  private async setupPre(opts?: BaseOptions) {
    const data = await fetchAndMaybeUnzip(
      openLocation(this.getConf('vcfLocation'), this.pluginManager),
      opts,
    )
    // BcfAdapter reads a BCF by its index; one with none is read whole here
    const buffer = isBcf(data) ? new TextEncoder().encode(bcfToVcf(data)) : data

    const { headerLines, linesByRef: featureMap } = groupLinesByRef(
      buffer,
      opts?.statusCallback,
    )
    const header = headerLines.join('\n')
    const parser = new VcfParser({ header })
    const calculatedIntervalTreeMap: Record<string, IntervalTree<Feature>> = {}

    const intervalTreeMap = Object.fromEntries(
      Object.entries(featureMap).map(([refName, lines]) => [
        refName,
        (sc?: StatusCallback) => {
          if (!calculatedIntervalTreeMap[refName]) {
            sc?.('Parsing VCF data')
            let idx = 0
            const intervalTree = new IntervalTree<Feature>()
            for (const line of lines) {
              const f = new VcfFeature({
                variant: parser.parseLine(line),
                parser,
                id: `${refName}-${idx++}`,
              })
              intervalTree.insert([f.get('start'), f.get('end')], f)
            }
            calculatedIntervalTreeMap[refName] = intervalTree
          }
          return calculatedIntervalTreeMap[refName]
        },
      ]),
    )

    return { header, parser, intervalTreeMap, featureMap }
  }

  public async getRefNames(opts: BaseOptions = {}) {
    const { intervalTreeMap } = await this.setup(opts)
    return Object.keys(intervalTreeMap)
  }

  public getFeatures(region: Region, opts: BaseOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      const { start, end, refName } = region
      const { intervalTreeMap } = await this.setup(opts)
      const tree = intervalTreeMap[refName]
      if (tree) {
        // the tree's search is closed at both ends; a record ending exactly at
        // `start` touches the region without overlapping it
        for (const f of tree(opts.statusCallback).search([start, end])) {
          if (
            overlapsRegion({ start: f.get('start'), end: f.get('end') }, region)
          ) {
            observer.next(f)
          }
        }
      }
      observer.complete()
    }, opts.signal)
  }

  public async getExportData(
    regions: Region[],
    formatType: string,
    opts?: BaseOptions,
  ): Promise<string | undefined> {
    if (formatType !== 'vcf') {
      return undefined
    }

    const { header, featureMap, parser } = await this.setup(opts)
    const exportLines: string[] = [header]

    for (const [refName, refRegions] of Map.groupBy(regions, r => r.refName)) {
      for (const line of featureMap[refName] ?? []) {
        // match getFeatures: a variant belongs to a region its full span
        // overlaps, so a deletion that starts before one is still exported
        const span = vcfRecordSpan(parser.parseLine(line))
        if (refRegions.some(r => overlapsRegion(span, r))) {
          exportLines.push(line)
        }
      }
    }

    return exportLines.join('\n')
  }

  // See VcfTabixAdapter: `getSources` is the base-class contract, this is the
  // one that keeps the samples-metadata warnings.
  async getSourcesAndWarnings(opts?: BaseOptions) {
    const { parser } = await this.setup(opts)
    return vcfSourcesAndWarnings({
      parsers: [parser],
      samplesTsvLocation: this.getConf('samplesTsvLocation'),
      pedigreeLocation: this.getConf('pedigreeLocation'),
      pluginManager: this.pluginManager,
      opts,
    })
  }

  async getSources(_regions: Region[], opts?: BaseOptions) {
    return (await this.getSourcesAndWarnings(opts)).sources
  }
}
