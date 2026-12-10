import {
  SimpleFeature,
  doesIntersect2,
  fetchAndMaybeUnzipText,
} from '../../util/index.ts'
import { openLocation } from '../../util/io/index.ts'
import { ObservableCreate } from '../../util/rxjs.ts'
import { BaseFeatureDataAdapter, cachedSetup } from '../BaseAdapter/index.ts'

import type { Feature, Region } from '../../util/index.ts'
import type { BaseOptions } from '../BaseAdapter/types.ts'
import type { CytobandAdapterConfig } from './configSchema.ts'

function parseLine(line: string, i: number) {
  const [refName, start, end, name, type] = line.split('\t')
  return new SimpleFeature({
    uniqueId: `${i}`,
    refName: refName!,
    start: +start!,
    end: +end!,
    name,
    type,
    gieStain: type || 'n/a',
  })
}

export default class CytobandAdapter extends BaseFeatureDataAdapter<CytobandAdapterConfig> {
  private loadData = cachedSetup({ setup: opts => this.loadDataP(opts) })

  private async loadDataP(opts: BaseOptions) {
    const conf = this.getConf('cytobandLocation')
    const text = conf
      ? await fetchAndMaybeUnzipText(
          openLocation(conf, this.pluginManager),
          opts,
          'Downloading cytobands',
        )
      : ''
    const features = text
      .split(/\n|\r\n|\r/)
      .filter(line => !!line.trim() && !line.startsWith('#'))
      .map(parseLine)
    return Map.groupBy(features, f => f.get('refName'))
  }

  async getData(opts?: BaseOptions) {
    return [...(await this.loadData(opts)).values()].flat()
  }

  async getRefNames(opts?: BaseOptions) {
    return [...(await this.loadData(opts)).keys()]
  }

  getFeatures({ refName, start, end }: Region, opts: BaseOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      for (const band of (await this.loadData(opts)).get(refName) ?? []) {
        if (doesIntersect2(band.get('start'), band.get('end'), start, end)) {
          observer.next(band)
        }
      }
      observer.complete()
    }, opts.signal)
  }
}
