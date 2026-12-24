import {
  BaseFeatureDataAdapter,
  cachedSetup,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import {
  buildPairedIntervalTree,
  intervalTreeFeatures,
} from '@jbrowse/core/data_adapters/intervalTreeFeatures'
import { fetchAndMaybeUnzip } from '@jbrowse/core/util'
import { openLocation } from '@jbrowse/core/util/io'
import {
  groupLinesByRef,
  refNameRecord,
} from '@jbrowse/core/util/parseLineByLine'

import { resolveColumnNames } from '../util.ts'
import { UNMAPPED, featureData } from './util.ts'

import type { BedpeAdapterConfig } from './configSchema.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Region } from '@jbrowse/core/util'

export default class BedpeAdapter extends BaseFeatureDataAdapter<BedpeAdapterConfig> {
  // No `label`: `fetchAndMaybeUnzip` narrates the download from inside.
  private loadData = cachedSetup({ setup: opts => this.loadDataP(opts) })

  public static capabilities = ['getFeatures', 'getRefNames']

  private async loadDataP(opts?: BaseOptions) {
    const buffer = await fetchAndMaybeUnzip(
      openLocation(this.getConf('bedpeLocation'), this.pluginManager),
      opts,
    )

    const { headerLines, linesByRef: feats1 } = groupLinesByRef(
      buffer,
      opts?.statusCallback,
      { startColumn: 1, skipUcscDirectives: true },
    )
    const feats2 = refNameRecord<string[]>()
    for (const lines of Object.values(feats1)) {
      for (const line of lines) {
        const mateRef = line.split('\t', 4)[3]!
        if (mateRef !== UNMAPPED) {
          ;(feats2[mateRef] ??= []).push(line)
        }
      }
    }
    delete feats1[UNMAPPED]
    return { header: headerLines.join('\n'), feats1, feats2 }
  }

  public async getRefNames(opts: BaseOptions = {}) {
    const { feats1, feats2 } = await this.loadData(opts)
    return [...new Set([...Object.keys(feats1), ...Object.keys(feats2)])]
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

  private async loadFeatureTreeP(refName: string) {
    const { feats1, feats2 } = await this.loadData()
    const names = await this.getNames()
    return buildPairedIntervalTree(
      feats1,
      feats2,
      refName,
      'bedpe',
      (line, uniqueId, flip) => featureData(line, uniqueId, flip, names),
    )
  }

  private treeFeatures = intervalTreeFeatures(
    opts => this.loadData(opts),
    refName => this.loadFeatureTreeP(refName),
  )

  public getFeatures(query: Region, opts?: BaseOptions) {
    return this.treeFeatures(query, opts)
  }
}
