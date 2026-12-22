import { clamp } from '@jbrowse/core/util'

// `zoomAndPan` is equation (9) of van Wijk & Nuij, "Smooth and efficient zooming
// and panning", InfoVis 2003, doi:10.1109/INFVIS.2003.1249004

export interface FlightViewport {
  centerBp: number
  windowWidthBp: number
}

export interface Flight {
  durationMs: number
  at: (t: number) => FlightViewport
}

const RHO = Math.sqrt(2)

const MS_PER_UNIT = 90
const MIN_MS = 250
const MAX_MS = 1100

// relative to the window: the general solution divides by distance and goes NaN
const STATIONARY = 1e-6

export function planFlight(from: FlightViewport, to: FlightViewport): Flight {
  const w0 = from.windowWidthBp
  const w1 = to.windowWidthBp
  const delta = to.centerBp - from.centerBp
  const dist = Math.abs(delta)
  const at =
    dist > Math.max(w0, w1) * STATIONARY
      ? zoomAndPan(from, to, dist, Math.sign(delta))
      : zoomInPlace(from, to)
  return {
    durationMs: at ? clamp(at.S * MS_PER_UNIT, MIN_MS, MAX_MS) : 0,
    // the closed form reaches the destination only to within rounding
    at: t => (at && t < 1 ? at.at(t) : to),
  }
}

function zoomAndPan(
  from: FlightViewport,
  to: FlightViewport,
  dist: number,
  direction: number,
) {
  const w0 = from.windowWidthBp
  const w1 = to.windowWidthBp
  const rho2 = RHO * RHO
  const rho4 = rho2 * rho2
  const b0 = (w1 * w1 - w0 * w0 + rho4 * dist * dist) / (2 * w0 * rho2 * dist)
  const b1 = (w1 * w1 - w0 * w0 - rho4 * dist * dist) / (2 * w1 * rho2 * dist)
  // asinh, not the paper's ln(-b + sqrt(b*b + 1)), which cancels badly for large b
  const r0 = Math.asinh(-b0)
  const r1 = Math.asinh(-b1)
  const S = (r1 - r0) / RHO
  const coshR0 = Math.cosh(r0)
  const sinhR0 = Math.sinh(r0)
  return S > 0
    ? {
        S,
        at: (t: number) => {
          const s = t * S * RHO + r0
          return {
            centerBp:
              from.centerBp +
              direction *
                ((w0 / rho2) * coshR0 * Math.tanh(s) - (w0 / rho2) * sinhR0),
            windowWidthBp: (w0 * coshR0) / Math.cosh(s),
          }
        },
      }
    : undefined
}

function zoomInPlace(from: FlightViewport, to: FlightViewport) {
  const ratio = to.windowWidthBp / from.windowWidthBp
  const S = Math.abs(Math.log(ratio)) / RHO
  return S > 0
    ? {
        S,
        at: (t: number) => ({
          centerBp: from.centerBp + (to.centerBp - from.centerBp) * t,
          windowWidthBp: from.windowWidthBp * ratio ** t,
        }),
      }
    : undefined
}
