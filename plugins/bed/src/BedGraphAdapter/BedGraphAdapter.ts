import {
  BaseFeatureDataAdapter,
  cachedSetup,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import { intervalTreeFeatures } from '@jbrowse/core/data_adapters/intervalTreeFeatures'
import { IntervalTree, fetchAndMaybeUnzip } from '@jbrowse/core/util'
import { openLocation } from '@jbrowse/core/util/io'
import { groupLinesByRef } from '@jbrowse/core/util/parseLineByLine'

import {
  bedGraphRowFeatures,
  bedGraphSamplesTsvSources,
} from '../bedGraphUtil.ts'
import { resolveColumnNames } from '../util.ts'

import type { BedGraphAdapterConfig } from './configSchema.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, Region } from '@jbrowse/core/util'

export default class BedGraphAdapter extends BaseFeatureDataAdapter<BedGraphAdapterConfig> {
  // No `label`: `fetchAndMaybeUnzip` narrates the download from inside.
  loadData = cachedSetup({ setup: opts => this.loadDataP(opts) })

  async getNames() {
    return resolveColumnNames(
      this.getConf('columnNames'),
      async () => (await this.loadData()).header,
    )
  }
  async getSourcesAndWarnings(opts?: BaseOptions) {
    return bedGraphSamplesTsvSources({
      location: this.getConf('samplesTsvLocation'),
      names: (await this.getNames())?.slice(3) ?? [],
      pluginManager: this.pluginManager,
      opts,
    })
  }

  private async loadFeatureIntervalTreeHelper(refName: string) {
    const { features } = await this.loadData()
    const lines = features[refName]
    if (!lines) {
      return undefined
    }
    const rowFeatures = bedGraphRowFeatures(
      (await this.getNames())?.slice(3) ?? [],
    )
    const intervalTree = new IntervalTree<Feature>()
    for (let i = 0, l = lines.length; i < l; i++) {
      const [refName, s, e, ...values] = lines[i]!.split('\t')
      const start = +s!
      const end = +e!
      for (const feat of rowFeatures({
        uniqueId: `${refName}-${i}`,
        refName: refName!,
        start,
        end,
        values,
      })) {
        intervalTree.insert([start, end], feat)
      }
    }

    return intervalTree
  }
  public async getRefNames(opts: BaseOptions = {}) {
    const { features } = await this.loadData(opts)
    return Object.keys(features)
  }
  private async loadDataP(opts: BaseOptions = {}) {
    const buffer = await fetchAndMaybeUnzip(
      openLocation(this.getConf('bedGraphLocation'), this.pluginManager),
      opts,
    )
    const { headerLines, linesByRef } = groupLinesByRef(
      buffer,
      opts.statusCallback,
      { startColumn: 1, skipUcscDirectives: true },
    )
    return { header: headerLines.join('\n'), features: linesByRef }
  }

  private treeFeatures = intervalTreeFeatures(
    opts => this.loadData(opts),
    refName => this.loadFeatureIntervalTreeHelper(refName),
  )

  public getFeatures(query: Region, opts?: BaseOptions) {
    return this.treeFeatures(query, opts)
  }
}
