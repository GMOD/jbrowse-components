import { fetchWindowSignature } from './regionSignature.ts'
import {
  PAN_BUFFER_PX,
  rowFetchRegions,
  syntenyPanBufferPx,
} from './syntenyFetchWindow.ts'

const ASM = 'test'

// A whole chromosome as the displayed region; wide enough that the fetch window
// never clamps unless a test intends it to.
const wholeChr = {
  refName: 'chr1',
  assemblyName: ASM,
  start: 0,
  end: 200_000_000,
}

// the window of a row showing `region`, scrolled so `start` is at its left edge
function windowAt(
  start: number,
  { region = wholeChr, width = 800, bpPerPx = 1000 } = {},
) {
  return rowFetchRegions({
    displayedRegions: [region],
    minimumBlockWidth: 0,
    width,
    bpPerPx,
    offsetPx: (start - region.start) / bpPerPx,
  })
}

describe('syntenyPanBufferPx', () => {
  it('floors at PAN_BUFFER_PX on narrow views', () => {
    expect(syntenyPanBufferPx(800)).toBe(PAN_BUFFER_PX)
  })
  it('widens to half the viewport on wide views', () => {
    expect(syntenyPanBufferPx(8000)).toBe(4000)
  })
})

describe('rowFetchRegions', () => {
  it('is a superset of the [start - buffer, end + buffer] cull window', () => {
    const bufferBp = syntenyPanBufferPx(800) * 1000
    const [r] = windowAt(50_000_000)
    expect(r!.start).toBeLessThanOrEqual(50_000_000 - bufferBp)
    expect(r!.end).toBeGreaterThanOrEqual(50_800_000 + bufferBp)
  })

  it('snaps to a buffer-sized grid so sub-buffer pans reuse the same window', () => {
    const base = windowAt(50_000_000)
    // pans smaller than one buffer (2_000_000 bp) stay in the same grid cell
    for (const shift of [100_000, 500_000, 1_000_000]) {
      expect(windowAt(50_000_000 + shift)).toEqual(base)
    }
    // a pan past the buffer moves the snapped window
    expect(windowAt(53_000_000)).not.toEqual(base)
  })

  it('is the whole displayed region, and stays it on a pan, where the buffer covers it', () => {
    const region = {
      refName: 'chr1',
      assemblyName: ASM,
      start: 1000,
      end: 1_001_000,
    }
    for (const start of [1000, 201_000, 601_000]) {
      expect(windowAt(start, { region, bpPerPx: 250 })).toEqual([region])
    }
  })

  // 2px contigs: each one that came on screen used to change the window
  it('moves once per buffer over contigs thinner than the buffer', () => {
    const displayedRegions = Array.from({ length: 6000 }, (_, i) => ({
      refName: `c${i}`,
      assemblyName: ASM,
      start: 0,
      end: 1000,
    }))
    const keyAt = (offsetPx: number) =>
      fetchWindowSignature(
        rowFetchRegions({
          displayedRegions,
          minimumBlockWidth: 3,
          width: 800,
          bpPerPx: 500,
          offsetPx,
        }),
      )
    const keys = new Set<string>()
    for (let offsetPx = 4100; offsetPx <= 4400; offsetPx += 10) {
      keys.add(keyAt(offsetPx))
    }
    expect(keys.size).toBe(1)
    expect(keyAt(7000)).not.toBe(keyAt(4400))
  })
})

// The invariant the emit window rests on: the worker emits geometry for the
// fetch window and nothing past it, and the fetch key is that window's
// signature, so every viewport that shares the key must sit inside the window —
// with the band's overdraw, capped at PAN_BUFFER_PX, on each side, since a
// ribbon edge that far outside the viewport still draws. Once broken, the
// trailing strip of a pan draws nothing while `dataCurrent` reports true.
//
// Checked over a sweep of viewport starts rather than a pair: within one grid
// cell of the snap the window is constant and the viewport moves, and the
// clamp then pins the window to the displayed region over a pan the region
// alone bounds, which is where a fixed-pad emit window was wrong.
describe('every viewport sharing a fetch key sits inside its window', () => {
  function violations({
    width,
    bpPerPx,
    regionEnd,
  }: {
    width: number
    bpPerPx: number
    regionEnd: number
  }) {
    const region = {
      refName: 'chr1',
      assemblyName: ASM,
      start: 0,
      end: regionEnd,
    }
    const overdrawBp = PAN_BUFFER_PX * bpPerPx
    const held = new Map<string, { start: number; end: number }>()
    const out: { start: number; reach: number[]; window: number[] }[] = []
    const step = Math.max(1, Math.floor((37 * bpPerPx) / 3))
    for (let start = 0; start < regionEnd; start += step) {
      const end = Math.min(regionEnd, start + width * bpPerPx)
      const regions = windowAt(start, { region, width, bpPerPx })
      const key = fetchWindowSignature(regions)
      const window = held.get(key) ?? regions[0]!
      held.set(key, window)
      const reach = [
        Math.max(0, start - overdrawBp),
        Math.min(regionEnd, end + overdrawBp),
      ]
      // px through bp and back is a rounding error out where the two are equal
      if (reach[0]! < window.start - 1e-3 || reach[1]! > window.end + 1e-3) {
        out.push({ start, reach, window: [window.start, window.end] })
      }
    }
    return out
  }

  // The regime the fixed-pad emit window was wrong in: a region a few buffers
  // wide, where the clamp holds the key over a pan of most of the region.
  it('holds on the 500kb region at 100bp/px the defect was worked at', () => {
    expect(
      violations({ width: 1400, bpPerPx: 100, regionEnd: 500_000 }),
    ).toEqual([])
  })

  it('holds across random widths, zooms and region lengths', () => {
    let seed = 0x2f6e2b1
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 0x100000000
    }
    for (let i = 0; i < 40; i++) {
      const width = 400 + Math.floor(rand() * 7600)
      const bpPerPx = 2 ** (rand() * 16 - 4)
      const bufferBp = syntenyPanBufferPx(width) * bpPerPx
      const regionEnd = Math.ceil(bufferBp * (0.5 + rand() * 8))
      expect({
        width,
        bpPerPx,
        regionEnd,
        violations: violations({ width, bpPerPx, regionEnd }),
      }).toEqual({ width, bpPerPx, regionEnd, violations: [] })
    }
  })
})
