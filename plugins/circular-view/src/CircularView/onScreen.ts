import { clamp } from '@jbrowse/core/util'

import { turnAt } from '../rings/warpRing.ts'

/** The view's box and where the circle sits in it, in CSS px. */
export interface CircleInBox {
  canvasWidth: number
  canvasHeight: number
  centerX: number
  centerY: number
  offsetRadians: number
}

/** A stretch of the circle, in turns of the unrotated figure. */
export interface Turns {
  startRadians: number
  endRadians: number
}

const TWO_PI = 2 * Math.PI

/**
 * The stretches of a circle of `radiusPx` that lie in the box, at least
 * `insetPx` from its edges. The box's four edges cut the circle, and each
 * stretch between two cuts is wholly in or out. Turn 0, where the first slice
 * starts, is a cut as well, so no stretch wraps.
 */
export function turnsOnScreen(
  { canvasWidth, canvasHeight, centerX, centerY, offsetRadians }: CircleInBox,
  radiusPx: number,
  insetPx: number,
): Turns[] {
  const right = canvasWidth - insetPx
  const bottom = canvasHeight - insetPx
  const cuts = [0, TWO_PI]
  const cutAt = (angle: number) => {
    cuts.push(turnAt(Math.cos(angle), Math.sin(angle), offsetRadians))
  }
  for (const x of [insetPx, right]) {
    const cos = (x - centerX) / radiusPx
    if (Math.abs(cos) < 1) {
      cutAt(Math.acos(cos))
      cutAt(-Math.acos(cos))
    }
  }
  for (const y of [insetPx, bottom]) {
    const sin = (y - centerY) / radiusPx
    if (Math.abs(sin) < 1) {
      cutAt(Math.asin(sin))
      cutAt(Math.PI - Math.asin(sin))
    }
  }
  cuts.sort((a, b) => a - b)
  return cuts.slice(1).flatMap((endRadians, i) => {
    const startRadians = cuts[i]!
    const middle = (startRadians + endRadians) / 2 + offsetRadians
    const x = centerX + radiusPx * Math.cos(middle)
    const y = centerY + radiusPx * Math.sin(middle)
    return endRadians > startRadians &&
      x >= insetPx &&
      x <= right &&
      y >= insetPx &&
      y <= bottom
      ? [{ startRadians, endRadians }]
      : []
  })
}

/** The stretches that are in both `a` and `b`. */
export function inBoth(a: readonly Turns[], b: readonly Turns[]): Turns[] {
  return a.flatMap(s =>
    b.flatMap(t => {
      const startRadians = Math.max(s.startRadians, t.startRadians)
      const endRadians = Math.min(s.endRadians, t.endRadians)
      return endRadians > startRadians ? [{ startRadians, endRadians }] : []
    }),
  )
}

/** Whether the box cuts off a circle that reaches `reachPx` from its middle. */
export function isCutOff(
  { canvasWidth, canvasHeight, centerX, centerY }: CircleInBox,
  reachPx: number,
) {
  return (
    Math.min(centerX, canvasWidth - centerX, centerY, canvasHeight - centerY) <
    reachPx
  )
}

/** The longest stretch of `arc` that is on screen, undefined for none. */
export function longestOnScreen(arc: Turns, onScreen: readonly Turns[]) {
  let longest: Turns | undefined
  for (const run of onScreen) {
    const startRadians = Math.max(arc.startRadians, run.startRadians)
    const endRadians = Math.min(arc.endRadians, run.endRadians)
    if (
      endRadians - startRadians >
      (longest ? longest.endRadians - longest.startRadians : 0)
    ) {
      longest = { startRadians, endRadians }
    }
  }
  return longest
}

/**
 * The stretch of `arc` that a label taking `needPx` of a circle of `radiusPx`
 * is centred on: the whole of it, or while a zoom cuts the circle off at the
 * box, the longest stretch on screen, undefined where the label would not fit
 * there.
 */
export function labelStretch(
  arc: Turns,
  radiusPx: number,
  needPx: number,
  onScreen: readonly Turns[] | undefined,
) {
  if (!onScreen) {
    return arc
  }
  const shown = longestOnScreen(arc, onScreen)
  const px = (t: Turns) => (t.endRadians - t.startRadians) * radiusPx
  // an arc shorter than its label keeps it while all of the arc shows
  return shown && px(shown) >= Math.min(needPx, px(arc)) - 1e-6
    ? shown
    : undefined
}

export function middleOf({ startRadians, endRadians }: Turns) {
  return (startRadians + endRadians) / 2
}

/**
 * The circle's middle, or where a zoom has carried that off screen, the point
 * of the box nearest it: an offset from the middle in the screen frame, `padX`
 * and `padY` inside the box.
 */
export function middleOnScreen(
  { canvasWidth, canvasHeight, centerX, centerY }: CircleInBox,
  padX: number,
  padY: number,
): [number, number] {
  const toward = (center: number, size: number, pad: number) =>
    clamp(center, Math.min(pad, size / 2), Math.max(size - pad, size / 2)) -
    center
  return [
    toward(centerX, canvasWidth, padX),
    toward(centerY, canvasHeight, padY),
  ]
}
