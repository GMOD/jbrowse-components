import { TabixIndexedFile } from '@gmod/tabix'
import {
  BaseFeatureDataAdapter,
  cachedSetup,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import { downloadStatus } from '@jbrowse/core/util'
import { sharedBgzfWorkerPool } from '@jbrowse/core/util/bgzfWorkerPool'
import { decompressedBytesBudget } from '@jbrowse/core/util/cacheBudgets'
import { openLocation, openTabixIndexFilehandle } from '@jbrowse/core/util/io'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import {
  bedGraphRowFeatures,
  bedGraphSamplesTsvSources,
} from '../bedGraphUtil.ts'
import { resolveColumnNames } from '../util.ts'

import type { BedGraphTabixAdapterConfig } from './configSchema.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, Region } from '@jbrowse/core/util'

// 1-based, so also the 0-based index of the first value column: right after
// the end, or after the start for a file indexed with no end column (`-e0`)
function firstValueColumn({ start, end }: { start: number; end: number }) {
  return end || start
}

export default class BedGraphTabixAdapter extends BaseFeatureDataAdapter<BedGraphTabixAdapterConfig> {
  // set once the file is open, for dataAdapterCache's eviction to clear
  private file?: TabixIndexedFile

  freeResources() {
    this.file?.clearChunkCache()
  }

  // `label` because the index setup narrates nothing itself; the helper shows
  // it only while the first attempt is in flight, so pan/zoom re-entry (every
  // getFeatures/byte-estimate awaits it) doesn't re-flash "Downloading index"
  protected configure = cachedSetup({
    label: 'Downloading index',
    setup: opts => this.configurePre(opts),
  })

  private async configurePre(opts: BaseOptions) {
    const pm = this.pluginManager
    const bedGraphGzLocation = this.getConf('bedGraphGzLocation')
    const location = this.getConf(['index', 'location'])
    const indexType = this.getConf(['index', 'indexType'])

    const bedGraph = new TabixIndexedFile({
      filehandle: openLocation(bedGraphGzLocation, pm),
      ...openTabixIndexFilehandle(location, indexType, pm),
      chunkCacheBudget: decompressedBytesBudget,
      bgzfWorkerPool: sharedBgzfWorkerPool(),
    })
    this.file = bedGraph
    const columnNames = this.getConf('columnNames')

    // Not bedGraph.getHeader(): that returns only a `#`-commented header, so a
    // file whose header is a plain row skipped via `tabix -S 1` reported none
    // and quietly lost the names of its value columns.
    const header = (
      await bedGraph.getHeaderLines({ signal: opts.signal })
    ).join('\n')
    return {
      columnNames,
      bedGraph,
      header,
    }
  }

  async getNames() {
    const { header, columnNames } = await this.configure()
    return resolveColumnNames(columnNames, async () => header)
  }

  private async valueColumnNames() {
    const { bedGraph } = await this.configure()
    const { columnNumbers } = await bedGraph.getMetadata()
    return (await this.getNames())?.slice(firstValueColumn(columnNumbers)) ?? []
  }

  async getSourcesAndWarnings(opts?: BaseOptions) {
    return bedGraphSamplesTsvSources({
      location: this.getConf('samplesTsvLocation'),
      names: await this.valueColumnNames(),
      pluginManager: this.pluginManager,
      opts,
    })
  }

  public async getRefNames(opts: BaseOptions = {}) {
    const { bedGraph } = await this.configure(opts)
    return downloadStatus(
      'Downloading index',
      opts.statusCallback,
      onProgress => bedGraph.getReferenceSequenceNames({ ...opts, onProgress }),
      opts.signal,
    )
  }

  async getRegionByteSize(regions: Region[], opts: BaseOptions = {}) {
    const { bedGraph } = await this.configure(opts)
    return bedGraph.bytesForRegions(regions, opts)
  }

  async getHeader() {
    const { header } = await this.configure()
    return header
  }

  public getFeatures(query: Region, opts: BaseOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      const { bedGraph } = await this.configure(opts)
      const { columnNumbers } = await bedGraph.getMetadata()
      const colRef = columnNumbers.ref - 1
      const valueStart = firstValueColumn(columnNumbers)
      const rowFeatures = bedGraphRowFeatures(await this.valueColumnNames())
      await downloadStatus(
        'Downloading features',
        opts.statusCallback,
        onProgress =>
          bedGraph.getLines(query.refName, query.start, query.end, {
            lineCallback: (line, fileOffset, start, end) => {
              const cols = line.split('\t')
              for (const feat of rowFeatures({
                uniqueId: `${fileOffset}`,
                refName: cols[colRef]!,
                start,
                end,
                values: cols.slice(valueStart),
              })) {
                observer.next(feat)
              }
            },
            ...opts,
            onProgress,
          }),
        opts.signal,
      )
      observer.complete()
    }, opts.signal)
  }
}
