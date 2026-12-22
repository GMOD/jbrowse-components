import { TabixIndexedFile } from '@gmod/tabix'
import { readConfObject } from '@jbrowse/core/configuration'
import {
  BaseFeatureDataAdapter,
  cachedSetup,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import { SimpleFeature, downloadStatus, getFileName } from '@jbrowse/core/util'
import { sharedBgzfWorkerPool } from '@jbrowse/core/util/bgzfWorkerPool'
import { decompressedBytesBudget } from '@jbrowse/core/util/cacheBudgets'
import { openLocation, openTabixIndexFilehandle } from '@jbrowse/core/util/io'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'
import { samplesTsvRowListing } from '@jbrowse/core/util/samplesTsv'

import { featureData, makeParser, parseNamesFromHeader } from '../util.ts'

import type { FeatureData } from '../util.ts'
import type { BedTabixAdapterConfig } from './configSchema.ts'
import type BED from '@gmod/bed'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { getSubAdapterType } from '@jbrowse/core/data_adapters/dataAdapterCache'
import type { Feature, FileLocation, Region } from '@jbrowse/core/util'

export default class BedTabixAdapter extends BaseFeatureDataAdapter<BedTabixAdapterConfig> {
  // the parser needs the column names, which come from the file's header, so
  // it cannot be built in the constructor
  private getParser = cachedSetup({
    setup: async (): Promise<BED> => {
      const [names, { columnNumbers }] = await Promise.all([
        this.getNames(),
        this.getMetadata(),
      ])
      return makeParser({
        autoSql: readConfObject(this.config, 'autoSql'),
        columnNames: names,
        fileName: getFileName(this.bedGzLoc),
        coordinateColumns: [
          columnNumbers.ref - 1,
          columnNumbers.start - 1,
          columnNumbers.end - 1,
        ],
      })
    },
  })

  private readonly bedGzLoc: FileLocation

  protected bed: TabixIndexedFile

  public static capabilities = ['getFeatures', 'getRefNames']

  // `label` because the index metadata download narrates nothing itself; the
  // helper shows it only while the first attempt is in flight, so pan/zoom
  // re-entry (every getFeatures awaits it) doesn't re-flash "Downloading index"
  getMetadata = cachedSetup({
    label: 'Downloading index',
    setup: opts => this.bed.getMetadata({ signal: opts.signal }),
  })

  // Memoized: getFeatures needs the names on every query, and reading them goes
  // to the file's leading blocks — a fetch and a decompress that was being
  // repeated on every pan and zoom. Resolves undefined when the file declares
  // no column names — parseNamesFromHeader's answer for a header it can't read
  // names out of.
  getNames = cachedSetup({ setup: opts => this.readNames(opts.signal) })

  private samplesListing = cachedSetup({
    setup: opts =>
      samplesTsvRowListing({
        location: this.getConf('samplesTsvLocation'),
        pluginManager: this.pluginManager,
        opts,
      }),
  })

  public constructor(
    config: BedTabixAdapterConfig,
    getSubAdapter?: getSubAdapterType,
    pluginManager?: PluginManager,
  ) {
    super(config, getSubAdapter, pluginManager)
    this.bedGzLoc = readConfObject(this.config, 'bedGzLocation')
    const type = readConfObject(this.config, ['index', 'indexType'])
    const loc = readConfObject(this.config, ['index', 'location'])
    const pm = this.pluginManager

    this.bed = new TabixIndexedFile({
      filehandle: openLocation(this.bedGzLoc, pm),
      ...openTabixIndexFilehandle(loc, type, pm),
      chunkCacheBudget: decompressedBytesBudget,
      bgzfWorkerPool: sharedBgzfWorkerPool(),
    })
  }

  freeResources() {
    this.bed.clearChunkCache()
  }

  /** Each column the parser reads, as its autoSql or the header declares it. */
  public async getAutoSqlFields() {
    return (await this.getParser()).autoSql.fields
  }

  async listRowSources(opts: BaseOptions = {}) {
    return this.samplesListing(opts)
  }

  public async getRefNames(opts: BaseOptions = {}) {
    return downloadStatus(
      'Downloading index',
      opts.statusCallback,
      onProgress => this.bed.getReferenceSequenceNames({ ...opts, onProgress }),
      opts.signal,
    )
  }

  async getHeader(opts?: BaseOptions) {
    return this.bed.getHeader(opts)
  }

  /**
   * Estimate compressed bytes for regions straight from the tabix index — no
   * feature download. Lets wrapping adapters (e.g. MafTabix) byte-budget a
   * fetch before pulling the (potentially huge) per-line payload.
   */
  async getRegionByteSize(regions: Region[], opts?: BaseOptions) {
    return this.bed.bytesForRegions(regions, opts)
  }

  private async readNames(signal?: AbortSignal) {
    const columnNames = readConfObject(this.config, 'columnNames')
    if (columnNames.length) {
      return columnNames
    }
    // getHeaderLines covers both ways a tabix file keeps a header: a
    // `#`-commented block, which getHeader() returns, and a plain row skipped
    // via `tabix -S N`, which it does not.
    return parseNamesFromHeader(
      (await this.bed.getHeaderLines({ signal })).join('\n'),
    )
  }

  // a subclass can choose by the file's columns, which are read by now
  protected async getScoreColumn() {
    return readConfObject(this.config, 'scoreColumn')
  }

  // a subclass rewrites a parsed row here, before it is a feature
  protected featureOf(data: FeatureData, _scoreColumn?: string): Feature {
    return new SimpleFeature(data)
  }

  public getFeatures(query: Region, opts?: BaseOptions) {
    const { signal, statusCallback } = opts ?? {}
    return ObservableCreate<Feature>(async observer => {
      // warms the index under its own status label — getLines would otherwise
      // download it under "Downloading features"
      await this.getMetadata(opts)
      const disableGeneHeuristic = readConfObject(
        this.config,
        'disableGeneHeuristic',
      )
      // The names come from the file's leading blocks, so they are a read of
      // their own that the region read does not need: both start now, and
      // lines that arrive before the parser wait for it.
      type Row = {
        splitLine: string[]
        start: number
        end: number
        offset: number
      }
      let ready:
        | { names: string[] | undefined; parser: BED; scoreColumn: string }
        | undefined
      const early: Row[] = []
      const emit = (
        { names, parser, scoreColumn }: NonNullable<typeof ready>,
        { splitLine, start, end, offset }: Row,
      ) => {
        observer.next(
          this.featureOf(
            featureData({
              splitLine,
              refName: query.refName,
              start,
              end,
              scoreColumn,
              parser,
              uniqueId: `${offset}`,
              names,
              disableGeneHeuristic,
            }),
            scoreColumn,
          ),
        )
      }
      const loaded = Promise.all([
        this.getNames(),
        this.getParser(),
        this.getScoreColumn(),
      ]).then(([names, parser, scoreColumn]) => {
        ready = { names, parser, scoreColumn }
        for (const row of early.splice(0)) {
          emit(ready, row)
        }
      })
      await Promise.all([
        loaded,
        downloadStatus(
          'Downloading features',
          statusCallback,
          onProgress =>
            // start/end come from @gmod/tabix rather than being re-derived from
            // the line: it located the coordinate columns to find these lines at
            // all, and already applied the index's coordinate offset (-1 for a
            // 1-based-closed preset) and its no-end-column convention (a single
            // position becomes start..start+1). refName is likewise the query's
            // — getLines only calls back for lines whose ref column matches it.
            this.bed.getLines(query.refName, query.start, query.end, {
              lineCallback: (line, offset, start, end) => {
                const row = { splitLine: line.split('\t'), start, end, offset }
                if (ready) {
                  emit(ready, row)
                } else {
                  early.push(row)
                }
              },
              onProgress,
              signal,
            }),
          signal,
        ),
      ])
      observer.complete()
    }, signal)
  }
}
