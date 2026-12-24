import {
  BaseFeatureDataAdapter,
  cachedSetup,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import { intervalTreeFeatures } from '@jbrowse/core/data_adapters/intervalTreeFeatures'
import {
  IntervalTree,
  SimpleFeature,
  fetchAndMaybeUnzip,
  getFileName,
} from '@jbrowse/core/util'
import { openLocation } from '@jbrowse/core/util/io'
import { groupLinesByRef } from '@jbrowse/core/util/parseLineByLine'
import { samplesTsvRowListing } from '@jbrowse/core/util/samplesTsv'

import {
  bedFeatureLocus,
  featureData,
  makeParser,
  resolveColumnNames,
} from '../util.ts'

import type { BedAdapterConfig } from './configSchema.ts'
import type BED from '@gmod/bed'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, Region } from '@jbrowse/core/util'

export default class BedAdapter extends BaseFeatureDataAdapter<BedAdapterConfig> {
  // No `label`: `fetchAndMaybeUnzip` narrates the download from inside.
  loadData = cachedSetup({ setup: opts => this.loadDataP(opts) })

  private samplesListing = cachedSetup({
    setup: opts =>
      samplesTsvRowListing({
        location: this.getConf('samplesTsvLocation'),
        pluginManager: this.pluginManager,
        opts,
      }),
  })

  // the parser needs the column names, which come from the header, so it can
  // only be built once the file is loaded
  private getParser = cachedSetup({
    setup: async (): Promise<BED> =>
      makeParser({
        autoSql: this.getConf('autoSql'),
        columnNames: await this.getNames(),
        fileName: getFileName(this.getConf('bedLocation')),
        coordinateColumns: [
          this.getConf('refNameColumn'),
          this.getConf('startColumn'),
          this.getConf('endColumn'),
        ],
      }),
  })

  public static capabilities = ['getFeatures', 'getRefNames']

  private async loadDataP(opts?: BaseOptions) {
    const buffer = await fetchAndMaybeUnzip(
      openLocation(this.getConf('bedLocation'), this.pluginManager),
      opts,
    )
    const { headerLines, linesByRef } = groupLinesByRef(
      buffer,
      opts?.statusCallback,
      {
        refColumn: this.getConf('refNameColumn'),
        startColumn: this.getConf('startColumn'),
        skipUcscDirectives: true,
      },
    )
    return { header: headerLines.join('\n'), features: linesByRef }
  }

  /** Each column the parser reads, as its autoSql or the header declares it. */
  public async getAutoSqlFields() {
    return (await this.getParser()).autoSql.fields
  }

  async listRowSources(opts: BaseOptions = {}) {
    return this.samplesListing(opts)
  }

  public async getRefNames(opts: BaseOptions = {}) {
    const { features } = await this.loadData(opts)
    return Object.keys(features)
  }

  async getHeader(opts: BaseOptions = {}) {
    const { header } = await this.loadData(opts)
    return header
  }

  async getNames() {
    return resolveColumnNames(
      this.getConf('columnNames'),
      async () => (await this.loadData()).header,
    )
  }

  private async loadFeatureIntervalTreeHelper(refName: string) {
    const { features } = await this.loadData()
    const lines = features[refName]
    if (!lines) {
      return undefined
    }
    const names = await this.getNames()
    const parser = await this.getParser()
    const scoreColumn = this.getConf('scoreColumn')
    const colRef = this.getConf('refNameColumn')
    const colStart = this.getConf('startColumn')
    const colEnd = this.getConf('endColumn')
    const disableGeneHeuristic = this.getConf('disableGeneHeuristic')

    const intervalTree = new IntervalTree<Feature>()

    for (let i = 0; i < lines.length; i++) {
      const splitLine = lines[i]!.split('\t')
      const feat = new SimpleFeature(
        featureData({
          splitLine,
          ...bedFeatureLocus({ splitLine, colRef, colStart, colEnd }),
          scoreColumn,
          parser,
          uniqueId: `${refName}-${i}`,
          names,
          disableGeneHeuristic,
        }),
      )
      intervalTree.insert([feat.get('start'), feat.get('end')], feat)
    }

    return intervalTree
  }

  private treeFeatures = intervalTreeFeatures(
    opts => this.loadData(opts),
    refName => this.loadFeatureIntervalTreeHelper(refName),
  )

  public getFeatures(query: Region, opts?: BaseOptions) {
    return this.treeFeatures(query, opts)
  }
}
