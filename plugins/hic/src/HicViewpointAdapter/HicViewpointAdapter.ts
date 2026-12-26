import { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import {
  SimpleFeature,
  downloadStatus,
  parseLocString,
} from '@jbrowse/core/util'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import HicAdapter from '../HicAdapter/HicAdapter.ts'
import { autoBinSizeIdx } from '../autoBinSize.ts'
import { resolveNormalization } from '../normalization.ts'

import type { HicViewpointAdapterConfig } from './configSchema.ts'
import type { Chromosome, HicFile, HicRegion } from '@gmod/hic'
import type {
  BaseOptions,
  ZoomRange,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature } from '@jbrowse/core/util'
import type { Region } from '@jbrowse/core/util/types'

// the wiggle display's points per pixel, which an unset `binSize` follows
interface ViewpointOptions extends BaseOptions {
  resolution?: number
}

export default class HicViewpointAdapter extends BaseFeatureDataAdapter<HicViewpointAdapterConfig> {
  private async matrix() {
    const { dataAdapter } = await this.getSubAdapter({
      type: 'HicAdapter',
      hicLocation: this.getConf('hicLocation'),
    })
    if (!(dataAdapter instanceof HicAdapter)) {
      throw new Error('HicViewpointAdapter found no HicAdapter to read through')
    }
    return dataAdapter
  }

  async getRefNames(opts?: BaseOptions) {
    return (await this.matrix()).getRefNames(opts)
  }

  private async binSizes(opts?: BaseOptions) {
    const { resolutions } = await (await this.matrix()).getMetadata(opts)
    if (resolutions.length === 0) {
      throw new Error('No contact-matrix resolutions found in this .hic file')
    }
    return [...resolutions].sort((a, b) => a - b)
  }

  /** The zooms an unset `binSize`'s pick serves; a fixed one serves them all. */
  async getZoomRange(opts?: ViewpointOptions): Promise<ZoomRange | undefined> {
    const { bpPerPx, resolution = 1 } = opts ?? {}
    if (this.getConf('binSize') !== undefined || bpPerPx === undefined) {
      return undefined
    }
    const binSizes = await this.binSizes(opts)
    const i = autoBinSizeIdx(binSizes, bpPerPx / resolution)
    return {
      minBpPerPx: i === 0 ? 0 : (binSizes[i]! / 2) * resolution,
      maxBpPerPx: ((binSizes[i + 1] ?? Infinity) / 2) * resolution,
    }
  }

  private async binSizeFor(opts: ViewpointOptions) {
    const { bpPerPx, resolution = 1 } = opts
    const binSizes = await this.binSizes(opts)
    const fixed = this.getConf('binSize')
    if (fixed !== undefined) {
      if (!binSizes.includes(fixed)) {
        throw new Error(
          `binSize: the file has no ${fixed} bp bins, only ${binSizes.join(', ')}`,
        )
      }
      return fixed
    }
    if (bpPerPx === undefined) {
      throw new Error(
        `binSize: unset, it follows the zoom, and this read has none; set one of ${binSizes.join(', ')}`,
      )
    }
    return binSizes[autoBinSizeIdx(binSizes, bpPerPx / resolution)]!
  }

  private viewpoint(chromosomes: Chromosome[]): HicRegion {
    const text = this.getConf('viewpoint')
    const names = chromosomes.map(c => c.name)
    try {
      const { refName, start, end } = parseLocString(text, name =>
        names.includes(name),
      )
      if (start === undefined || end === undefined) {
        throw new Error(`"${text}" needs a start and an end`)
      }
      const { size } = chromosomes.find(c => c.name === refName)!
      if (start >= size) {
        throw new Error(`"${text}" is past the end of ${refName}, at ${size}`)
      }
      return { chr: refName, start, end }
    } catch (e) {
      throw new Error(
        `viewpoint: ${e instanceof Error ? e.message : e} (the file's chromosomes are ${names.slice(0, 4).join(', ')}, ...)`,
        { cause: e },
      )
    }
  }

  getFeatures(region: Region, opts: ViewpointOptions = {}) {
    const { signal, statusCallback } = opts
    return ObservableCreate<Feature>(async observer => {
      const matrix = await this.matrix()
      const [side, { norms }, binSize] = await Promise.all([
        matrix.side(opts),
        matrix.getHeader(opts),
        this.binSizeFor(opts),
      ])
      const { hic } = side
      const chromosomes = side.chromosomes.filter(
        c => c.name.toUpperCase() !== 'ALL',
      )
      const viewpoint = this.viewpoint(chromosomes)
      const size = chromosomes.find(c => c.name === region.refName)?.size
      if (size !== undefined) {
        const [{ records, appliedNormalization }, scale] = await Promise.all([
          downloadStatus('Downloading contacts', statusCallback, onProgress =>
            hic.getContactRecords(
              resolveNormalization(norms, this.getConf('normalization')),
              viewpoint,
              { chr: region.refName, start: region.start, end: region.end },
              binSize,
              { signal, onProgress, bothOrientations: true },
            ),
          ),
          this.scale(hic),
        ])
        const scores = new Map<number, number>()
        records.bin2.forEach((bin, i) => {
          scores.set(bin, (scores.get(bin) ?? 0) + records.counts[i]!)
        })
        for (const [bin, score] of [...scores].sort(([a], [b]) => a - b)) {
          const start = bin * binSize
          observer.next(
            new SimpleFeature({
              uniqueId: `${this.id}-${region.refName}-${binSize}-${bin}`,
              refName: region.refName,
              start,
              end: Math.min(start + binSize, size),
              score: score * scale,
              // a chromosome the file did not balance comes back raw
              normalization: appliedNormalization,
            }),
          )
        }
      }
      observer.complete()
    }, signal)
  }

  private async scale(hic: HicFile) {
    if (this.getConf('unit') === 'contacts') {
      return 1
    }
    const total = await hic.getTotalContacts()
    // hictk writes the total as 1
    if (total === undefined || total <= 1) {
      throw new Error(
        "unit: the file does not record its library's total contacts, so its counts cannot be put per billion",
      )
    }
    return 1e9 / total
  }
}
