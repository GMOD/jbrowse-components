import { BcfFile } from '@gmod/bcf'
import { vcfRecordSpan } from '@jbrowse/add-track-core'
import {
  BaseFeatureDataAdapter,
  cachedSetup,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import { downloadStatus, updateStatus } from '@jbrowse/core/util'
import { sharedBgzfWorkerPool } from '@jbrowse/core/util/bgzfWorkerPool'
import { decompressedBytesBudget } from '@jbrowse/core/util/cacheBudgets'
import { openLocation } from '@jbrowse/core/util/io'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import VcfFeature from '../VcfFeature/index.ts'
import {
  overlapsRegion,
  vcfContigs,
  vcfSourcesAndWarnings,
} from '../shared/vcfAdapterUtils.ts'

import type { BcfAdapterConfig } from './configSchema.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, Region } from '@jbrowse/core/util'
import type { NoAssemblyRegion } from '@jbrowse/core/util/types'

export default class BcfAdapter extends BaseFeatureDataAdapter<BcfAdapterConfig> {
  public static capabilities = ['getFeatures', 'getRefNames', 'exportData']

  // set once the file is open, for dataAdapterCache's eviction to clear
  private file?: BcfFile

  freeResources() {
    this.file?.clearChunkCache()
  }

  // a record names its contig by a number only the header explains, so no
  // region can be read until the header is in, unlike a tabix VCF's
  configure = cachedSetup({
    label: 'Downloading index',
    setup: async (opts: BaseOptions) => {
      const bcf = new BcfFile({
        filehandle: openLocation(
          this.getConf('bcfLocation'),
          this.pluginManager,
        ),
        csiFilehandle: openLocation(
          this.getConf('csiLocation'),
          this.pluginManager,
        ),
        chunkCacheBudget: decompressedBytesBudget,
        bgzfWorkerPool: sharedBgzfWorkerPool(),
      })
      this.file = bcf
      const header = await bcf.getHeader({ signal: opts.signal })
      return { bcf, header }
    },
  })

  // Index-only compressed-byte estimate, as VcfTabixAdapter gives
  async getRegionByteSize(regions: Region[], opts?: BaseOptions) {
    const { bcf } = await this.configure(opts)
    return bcf.bytesForRegions(regions, opts)
  }

  public async getRefNames(opts: BaseOptions = {}) {
    const { bcf } = await this.configure(opts)
    return bcf.getReferenceSequenceNames({ signal: opts.signal })
  }

  async getContigs(opts: BaseOptions = {}) {
    const [refNames, metadata] = await Promise.all([
      this.getRefNames(opts),
      this.getMetadata(opts),
    ])
    return vcfContigs(refNames, metadata)
  }

  async getHeader(opts?: BaseOptions) {
    return (await this.configure(opts)).header.text
  }

  async getMetadata(opts?: BaseOptions) {
    return (await this.configure(opts)).header.parser.getMetadata()
  }

  public getFeatures(query: NoAssemblyRegion, opts: BaseOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      const { bcf, header } = await this.configure(opts)
      const { refName, start, end } = query
      const records = await downloadStatus(
        'Downloading variants',
        opts.statusCallback,
        onProgress =>
          bcf.getRecords(refName, start, end, {
            onProgress,
            signal: opts.signal,
          }),
        opts.signal,
      )
      for (const record of records) {
        const feature = new VcfFeature({
          variant: record,
          parser: header.parser,
          id: `bcf-${record.fileOffset}`,
        })
        // the span a record stores is not always the one its feature draws
        if (
          overlapsRegion(
            { start: feature.get('start'), end: feature.get('end') },
            query,
          )
        ) {
          observer.next(feature)
        }
      }
      observer.complete()
    }, opts.signal)
  }

  public async getExportData(
    regions: NoAssemblyRegion[],
    formatType: string,
    opts?: BaseOptions,
  ): Promise<string | undefined> {
    if (formatType !== 'vcf') {
      return undefined
    }
    const { bcf, header } = await this.configure(opts)
    const lines = header.text.split('\n').filter(Boolean)
    // a record spanning two regions is exported once
    const seen = new Set<number>()
    for (const { refName, start, end } of regions) {
      const records = await updateStatus(
        'Exporting variants',
        opts?.statusCallback,
        () => bcf.getRecords(refName, start, end, { signal: opts?.signal }),
        opts?.signal,
      )
      for (const record of records) {
        if (
          !seen.has(record.fileOffset) &&
          overlapsRegion(vcfRecordSpan(record), { start, end })
        ) {
          seen.add(record.fileOffset)
          lines.push(record.toString())
        }
      }
    }
    return lines.join('\n')
  }

  // See VcfTabixAdapter: `getSources` is the base-class contract, this is the
  // one that keeps the samples-metadata warnings.
  async getSourcesAndWarnings(opts?: BaseOptions) {
    const { header } = await this.configure(opts)
    return vcfSourcesAndWarnings({
      parsers: [header.parser],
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
