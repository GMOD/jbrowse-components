import { getTickDisplayStr, toLocale } from '@jbrowse/core/util'
import { chooseGridPitch } from '@jbrowse/core/util/chooseGridPitch'

import { bpToRadians } from './slices.ts'

import type { Slice } from './slices.ts'

// the least arc, in css px at the ruler, between two labelled ticks and
// between any two
const MAJOR_PITCH_PX = 80
const MINOR_PITCH_PX = 12

export interface RulerTick {
  /** 1-based, the base whose left edge the tick marks */
  base: number
  radians: number
  /** set on a major tick: the base as the linear view's scalebar writes it */
  label?: string
}

function pitchOf(slice: Slice, radiusPx: number) {
  return chooseGridPitch(
    slice.bpPerRadian / radiusPx,
    MAJOR_PITCH_PX,
    MINOR_PITCH_PX,
  )
}

/**
 * Whether the circle labels its ticks: where the slices long enough to hold a
 * label hold half the bases drawn. Below that the labels name a base on the
 * longest one or two chromosomes and nowhere else.
 */
export function labelsTicks(slices: readonly Slice[], radiusPx: number) {
  const [first] = slices
  if (!first) {
    return false
  }
  // every slice is on one scale
  const { majorPitch } = pitchOf(first, radiusPx)
  let labelledBp = 0
  let totalBp = 0
  for (const { region } of slices) {
    totalBp += region.widthBp
    if (!region.elided) {
      const last = Math.floor(region.end / majorPitch) * majorPitch
      labelledBp += last > region.start ? region.widthBp : 0
    }
  }
  return labelledBp * 2 >= totalBp
}

/**
 * A slice's base-pair ticks: one at every multiple of the pitch its arc
 * affords, a label on each major one, on the 1/2/5 ladder the linear view's
 * scalebar uses, or on none (`labelled`). An elided slice has none.
 *
 * A slice that closes the ring on itself (`seam`) has no gap to show where it
 * starts, so its first base gets a labelled tick too, and a major tick too
 * close to share the seam's room goes unlabelled.
 */
export function rulerTicks(
  slice: Slice,
  radiusPx: number,
  {
    seam = false,
    labelled = true,
  }: { seam?: boolean; labelled?: boolean } = {},
): RulerTick[] {
  const { region } = slice
  if (region.elided) {
    return []
  }
  const bpPerPx = slice.bpPerRadian / radiusPx
  const { majorPitch, minorPitch } = pitchOf(slice, radiusPx)
  const pitch = minorPitch || majorPitch
  const first = region.start + 1
  const ticks: RulerTick[] = seam
    ? [
        {
          base: first,
          radians: bpToRadians(slice, region.start),
          label: toLocale(first),
        },
      ]
    : []
  // the seam is both the first base's left edge and the last base's right
  const nearSeam = (base: number) =>
    seam &&
    Math.min(base - 1 - region.start, region.end - base + 1) < majorPitch / 2
  for (
    let base = Math.ceil(first / pitch) * pitch;
    base <= region.end;
    base += pitch
  ) {
    if (!seam || base !== first) {
      ticks.push({
        base,
        radians: bpToRadians(slice, base - 1),
        label:
          !labelled || base % majorPitch || nearSeam(base)
            ? undefined
            : getTickDisplayStr(base, bpPerPx),
      })
    }
  }
  return ticks
}
