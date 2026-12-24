import { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import { getSequenceSubAdapter } from '@jbrowse/core/data_adapters/getSequenceSubAdapter'
import {
  SimpleFeature,
  createStatusFanOut,
  updateStatus,
} from '@jbrowse/core/util'
import { createAbortBreakpoint } from '@jbrowse/core/util/aborting'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import { resolveGCWindow } from './gcWindow.ts'

import type { GCContentAdapterConfig } from './configSchema.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, Region } from '@jbrowse/core/util'
import type { RawFeatureArrays } from '@jbrowse/plugin-wiggle'

// the wiggle display's points per pixel, which an `auto` step follows
interface GCOptions extends BaseOptions {
  resolution?: number
}

const G = 1
const C = 2
const VALID = 4
const BASE_CLASS = new Uint8Array(256)
for (const [letters, kind] of [
  ['AaTtUu', VALID],
  ['Gg', G | VALID],
  ['Cc', C | VALID],
] as const) {
  for (const letter of letters) {
    BASE_CLASS[letter.charCodeAt(0)] = kind
  }
}

export default class GCContentAdapter extends BaseFeatureDataAdapter<GCContentAdapterConfig> {
  // #region subAdapter
  public async configure() {
    // the assembly's sequence, unless the config names another one
    return getSequenceSubAdapter(this, this.getConf('sequenceAdapter'))
  }
  // #endregion

  public async getRefNames(opts?: BaseOptions) {
    const adapter = await this.configure()
    return adapter.getRefNames(opts)
  }

  /**
   * GC content is a fraction of the bases in a window, so [0, 1] is the
   * quantity's own range and holds the axis across loci. Skew is left to
   * autoscale: its range is [-1, 1], but real skew sits within roughly ±0.3,
   * and a [-1, 1] axis would flatten the sign flip at the replication origin
   * the track is read for. Cumulative skew is a count with no bound.
   */
  public async getValueDomain(): Promise<[number, number] | undefined> {
    return this.getConf('op') === 'content' ? [0, 1] : undefined
  }

  /**
   * One byte per base read, the window's flanks included, so a zoomed-out
   * track meets the display's region-too-large gate instead of reading and
   * scanning the whole chromosome. Cumulative skew counts from the first base
   * of the sequence, so there a region costs everything up to its end. A
   * sequence adapter reports no estimate of its own, so this counts what the
   * scan holds rather than what the wire carries. The gate compares the
   * largest region, so a whole-genome view of a fragmented assembly still
   * scans every contig.
   */
  public async getRegionByteSize(regions: Region[]) {
    const cumulative = this.getConf('op') === 'cumulativeSkew'
    const width = this.getConf('window')
    return regions.reduce(
      (bytes, r) => bytes + (cumulative ? r.end : r.end - r.start + width),
      0,
    )
  }

  /** The zoom an `auto` step's rung serves; a fixed step serves every zoom. */
  public async getZoomRange(opts?: GCOptions) {
    return this.gcWindow(opts).zoomRange
  }

  private gcWindow(opts?: GCOptions) {
    return resolveGCWindow({
      window: this.getConf('window'),
      step: this.getConf('step'),
      bpPerPx: opts?.bpPerPx,
      resolution: opts?.resolution,
    })
  }

  /**
   * The scored bins as the typed arrays the wiggle displays consume, one per
   * region, written straight out of the sliding window. `getFeatures` boxes
   * these on demand; the render path never asks it to.
   */
  public async getFeatureArrays(
    regions: Region[],
    opts?: GCOptions,
  ): Promise<RawFeatureArrays[]> {
    const slot = createStatusFanOut(opts?.statusCallback)
    return Promise.all(
      regions.map(region =>
        this.regionArrays(region, { ...opts, statusCallback: slot() }),
      ),
    )
  }

  private async regionArrays(
    query: Region,
    opts?: GCOptions,
  ): Promise<RawFeatureArrays> {
    const { statusCallback, signal } = opts ?? {}
    const sequenceAdapter = await this.configure()
    const { window: width, step } = this.gcWindow(opts)
    const op = this.getConf('op')
    const cumulative = op === 'cumulativeSkew'

    // The window's middle `step` bases are the bin it is drawn as, so bins
    // tile. Bins sit on a grid of the step whatever the query, so panning
    // extends the curve instead of sliding it.
    const flank = cumulative ? 0 : (width - step) >> 1
    const firstBin = Math.floor((query.start - flank) / step) * step + flank
    const lastBin = Math.ceil((query.end - flank) / step) * step + flank - step
    // a window past either end of the sequence slides back inside it, so the
    // read reaches a whole window beyond the outer bins
    const readStart = cumulative ? 0 : Math.max(0, firstBin - width)
    const readEnd = cumulative
      ? lastBin + step
      : Math.max(width, lastBin - flank + width)

    const residues =
      (await sequenceAdapter.getSequence(
        { ...query, start: readStart, end: readEnd },
        opts,
      )) ?? ''
    // getSequence clamps to the end of the sequence
    const sequenceEnd = readStart + residues.length

    return updateStatus(
      'Calculating GC',
      statusCallback,
      async () => {
        const capacity = Math.max(
          0,
          Math.ceil((Math.min(lastBin + step, sequenceEnd) - firstBin) / step),
        )
        const starts = new Uint32Array(capacity)
        const ends = new Uint32Array(capacity)
        const scores = new Float32Array(capacity)
        let n = 0

        // lo and hi only advance, so each base enters and leaves the window
        // once: O(residues) however much the windows overlap
        let ng = 0
        let nc = 0
        let valid = 0
        let lo = 0
        let hi = 0
        const breakpoint = createAbortBreakpoint(signal)
        for (let i = 0; i < capacity; i++) {
          if (breakpoint.due()) {
            await breakpoint.yield()
          }
          const bin = firstBin + i * step
          const binEnd = Math.min(bin + step, sequenceEnd)
          const windowStart = cumulative
            ? 0
            : Math.max(0, Math.min(bin - flank, sequenceEnd - width))
          const windowEnd = cumulative
            ? binEnd
            : Math.min(windowStart + width, sequenceEnd)
          while (hi < windowEnd - readStart) {
            const k = BASE_CLASS[residues.charCodeAt(hi++) & 255]!
            ng += k & G
            nc += (k & C) >> 1
            valid += k >> 2
          }
          while (lo < windowStart - readStart) {
            const k = BASE_CLASS[residues.charCodeAt(lo++) & 255]!
            ng -= k & G
            nc -= (k & C) >> 1
            valid -= k >> 2
          }
          const denominator = cumulative ? 1 : op === 'skew' ? ng + nc : valid
          if (denominator > 0) {
            starts[n] = Math.max(0, bin)
            ends[n] = binEnd
            scores[n] = (op === 'content' ? ng + nc : ng - nc) / denominator
            n++
          }
        }

        return {
          starts: n < capacity ? starts.subarray(0, n) : starts,
          ends: n < capacity ? ends.subarray(0, n) : ends,
          scores: n < capacity ? scores.subarray(0, n) : scores,
          count: n,
        }
      },
      signal,
    )
  }

  public getFeatures(query: Region, opts?: BaseOptions) {
    return ObservableCreate<Feature>(async observer => {
      const { starts, ends, scores, count } = await this.regionArrays(
        query,
        opts,
      )
      for (let i = 0; i < count; i++) {
        const start = starts[i]!
        observer.next(
          new SimpleFeature({
            uniqueId: `${query.refName}-${start}`,
            refName: query.refName,
            start,
            end: ends[i]!,
            score: scores[i]!,
          }),
        )
      }
      observer.complete()
    })
  }
}
