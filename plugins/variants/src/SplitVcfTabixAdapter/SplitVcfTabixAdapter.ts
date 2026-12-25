import { TabixIndexedFile } from '@gmod/tabix'
import VcfParser from '@gmod/vcf'
import {
  fileNameOf,
  indexTypeNamedBy,
  withSuffix,
} from '@jbrowse/add-track-core'
import { indexSuffix } from '@jbrowse/core/configuration'
import {
  BaseFeatureDataAdapter,
  cachedSetup,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import { sharedBgzfWorkerPool } from '@jbrowse/core/util/bgzfWorkerPool'
import { decompressedBytesBudget } from '@jbrowse/core/util/cacheBudgets'
import { openLocation, openTabixIndexFilehandle } from '@jbrowse/core/util/io'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'
import { isAuthNeededException } from '@jbrowse/core/util/types'

import {
  appendVcfLines,
  streamVcfFeatures,
  vcfSourcesAndWarnings,
} from '../shared/vcfAdapterUtils.ts'

import type { SplitVcfTabixAdapterConfig } from './configSchema.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, Region } from '@jbrowse/core/util'
import type { FileLocation, NoAssemblyRegion } from '@jbrowse/core/util/types'

interface ContigFile {
  vcf: TabixIndexedFile
  parser: VcfParser
  header: string
}

function namedIndexType(location: FileLocation, fallback: 'TBI' | 'CSI') {
  const name =
    'uri' in location
      ? location.uri
      : 'localPath' in location
        ? location.localPath
        : ''
  const named = indexTypeNamedBy(fileNameOf(name))
  return named === 'TBI' || named === 'CSI' ? named : fallback
}

export default class SplitVcfTabixAdapter extends BaseFeatureDataAdapter<SplitVcfTabixAdapterConfig> {
  public static capabilities = ['getFeatures', 'getRefNames', 'exportData']

  private setups = new Map<
    string,
    (opts?: BaseOptions) => Promise<ContigFile>
  >()

  // every contig's file opened so far, for dataAdapterCache's eviction to clear
  private files: TabixIndexedFile[] = []

  freeResources() {
    for (const file of this.files) {
      file.clearChunkCache()
    }
  }

  // `vcfGzLocationMap` is a frozen slot, so nothing validates its keys at load
  private locationMap(
    slot: 'vcfGzLocationMap' | 'indexLocationMap' = 'vcfGzLocationMap',
  ): Record<string, FileLocation | undefined> {
    return this.getConf(slot)
  }

  private openContig(refName: string, vcfGzLocation: FileLocation) {
    const indexType = this.getConf('indexType')
    const named = this.locationMap('indexLocationMap')[refName]
    const derived =
      'uri' in vcfGzLocation
        ? {
            ...vcfGzLocation,
            uri: withSuffix(vcfGzLocation.uri, indexSuffix(indexType)),
          }
        : undefined
    const indexLocation = named ?? derived
    if (!indexLocation) {
      throw new Error(
        `SplitVcfTabixAdapter needs an indexLocationMap entry for "${refName}": its vcfGzLocationMap entry is not a uri, so the index location cannot be derived from it`,
      )
    }
    const file = new TabixIndexedFile({
      filehandle: openLocation(vcfGzLocation, this.pluginManager),
      ...openTabixIndexFilehandle(
        indexLocation,
        named ? namedIndexType(named, indexType) : indexType,
        this.pluginManager,
      ),
      chunkCacheBudget: decompressedBytesBudget,
      bgzfWorkerPool: sharedBgzfWorkerPool(),
    })
    this.files.push(file)
    return file
  }

  /** The contig's file, or undefined for a contig the map has no file for. */
  async configure(refName: string, opts?: BaseOptions) {
    const vcfGzLocation = this.locationMap()[refName]
    if (!vcfGzLocation) {
      return undefined
    }
    let setup = this.setups.get(refName)
    if (!setup) {
      setup = cachedSetup({
        label: 'Downloading index',
        setup: async ({ signal }) => {
          const vcf = this.openContig(refName, vcfGzLocation)
          const header = await vcf.getHeader({ signal })
          return { vcf, parser: new VcfParser({ header }), header }
        },
      })
      this.setups.set(refName, setup)
    }
    return setup(opts)
  }

  private emptyMapError() {
    return new Error('SplitVcfTabixAdapter has an empty vcfGzLocationMap')
  }

  // the files share their metadata lines, so the first that opens answers for
  // the header's text, an already-opened one tried first; their sample columns
  // can differ, which is what allContigs is for
  private async anyContig(opts?: BaseOptions) {
    const refNames = new Set([
      ...this.setups.keys(),
      ...Object.keys(this.locationMap()),
    ])
    const failures: unknown[] = []
    for (const refName of refNames) {
      try {
        const contig = await this.configure(refName, opts)
        if (contig) {
          return contig
        }
      } catch (error) {
        opts?.signal?.throwIfAborted()
        failures.push(error)
      }
    }
    throw failures.length > 0 ? failures[0] : this.emptyMapError()
  }

  // every file in the map, in map order, which opens each one's header. A file
  // that will not open is reported rather than failing the rest; it fails the
  // call only when none opens, or when it needs a login, which the caller gets
  // before running the RPC again
  private async allContigs(opts?: BaseOptions) {
    const refNames = Object.keys(this.locationMap())
    const settled = await Promise.allSettled(
      refNames.map(refName => this.configure(refName, opts)),
    )
    opts?.signal?.throwIfAborted()
    const opened = settled.flatMap(result =>
      result.status === 'fulfilled' && result.value ? [result.value] : [],
    )
    const failures = settled.flatMap<{ refName: string; reason: unknown }>(
      (result, i) =>
        result.status === 'rejected'
          ? [{ refName: refNames[i]!, reason: result.reason }]
          : [],
    )
    const firstFailure =
      failures.find(f => isAuthNeededException(f.reason)) ?? failures[0]
    if (opened.length === 0 || isAuthNeededException(firstFailure?.reason)) {
      throw firstFailure ? firstFailure.reason : this.emptyMapError()
    }
    return { opened, failures }
  }

  public async getRefNames() {
    return Object.keys(this.locationMap())
  }

  async getHeader(opts?: BaseOptions) {
    return (await this.anyContig(opts)).header
  }

  async getMetadata(opts?: BaseOptions) {
    return (await this.anyContig(opts)).parser.getMetadata()
  }

  async getRegionByteSize(regions: Region[], opts?: BaseOptions) {
    let total = 0
    for (const [refName, refRegions] of Map.groupBy(regions, r => r.refName)) {
      const contig = await this.configure(refName, opts)
      if (contig) {
        total += await contig.vcf.bytesForRegions(refRegions, opts)
      }
    }
    return total
  }

  public getFeatures(query: NoAssemblyRegion, opts: BaseOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      const contig = await this.configure(query.refName, opts)
      if (contig) {
        await streamVcfFeatures(
          { ...contig, idPrefix: `${query.refName}-vcf` },
          query,
          opts,
          observer,
        )
      } else {
        observer.complete()
      }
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
    const contigs = []
    for (const [refName, refRegions] of Map.groupBy(regions, r => r.refName)) {
      const contig = await this.configure(refName, opts)
      if (contig) {
        contigs.push({ refName, refRegions, ...contig })
      }
    }
    const [first] = contigs
    const sampleColumns = (parser: VcfParser) => parser.samples.join('\t')
    const differing = first
      ? contigs.find(
          c => sampleColumns(c.parser) !== sampleColumns(first.parser),
        )
      : undefined
    if (first && differing) {
      throw new Error(
        `The VCFs for ${first.refName} and ${differing.refName} list different samples, so one export cannot hold both: export each separately`,
      )
    }
    const { header } = first ?? (await this.anyContig(opts))
    const exportLines = header.split('\n').filter(Boolean)
    for (const { vcf, parser, refRegions } of contigs) {
      await appendVcfLines(exportLines, vcf, parser, refRegions, opts)
    }
    return exportLines.join('\n')
  }

  // See VcfTabixAdapter: `getSources` is the base-class contract, this is the
  // one that keeps the samples-metadata warnings.
  async getSourcesAndWarnings(opts?: BaseOptions) {
    const { opened, failures } = await this.allContigs(opts)
    const result = await vcfSourcesAndWarnings({
      parsers: opened.map(contig => contig.parser),
      samplesTsvLocation: this.getConf('samplesTsvLocation'),
      pedigreeLocation: this.getConf('pedigreeLocation'),
      pluginManager: this.pluginManager,
      opts,
    })
    return {
      sources: result.sources,
      warnings: [
        ...failures.map(
          ({ refName, reason }) =>
            `Could not open the VCF for ${refName}, so its samples are left out: ${reason instanceof Error ? reason.message : String(reason)}`,
        ),
        ...result.warnings,
      ],
    }
  }

  async getSources(_regions: Region[], opts?: BaseOptions) {
    return (await this.getSourcesAndWarnings(opts)).sources
  }
}
