import {
  buttonTurn,
  wheelTurn,
  wheelZoomLog,
  zoomAnchor,
  zoomedPoint,
} from './navigation.ts'
import { buildChordAxis, layoutSlices } from './slices.ts'

import type { CircleLayout } from './navigation.ts'

const SPACING_PX = 10
const RINGS_PX = 100
const GENOME_BP = 1e9

// a long chromosome and four short ones, so the gaps bunch round one side
const regions = [600, 100, 100, 100, 100].map((bp, i) => ({
  assemblyName: 'test',
  refName: `chr${i + 1}`,
  start: 0,
  end: bp * 1e6,
  widthBp: bp * 1e6,
  elided: false as const,
}))

function layoutAt(radiusPx: number): CircleLayout {
  const basesPx = 2 * Math.PI * radiusPx - regions.length * SPACING_PX
  return {
    radiusPx,
    chordRadiusPx: radiusPx - RINGS_PX,
    chordAxis: buildChordAxis(regions),
    chordScale: {
      radiansPerBp: basesPx / GENOME_BP / radiusPx,
      gapRadians: SPACING_PX / radiusPx,
    },
  }
}

// where a layout draws the middle of a chromosome, `r` px from the centre
function at(layout: CircleLayout, index: number, r: number) {
  const slice = layoutSlices(layout.chordAxis, layout.chordScale)[index]!
  const angle = (slice.startRadians + slice.endRadians) / 2
  return [r * Math.cos(angle), r * Math.sin(angle)] as const
}

describe('zoomedPoint', () => {
  const before = layoutAt(240)
  const after = layoutAt(2400)

  test.each([
    ['a ruler label stays its px off the rim', 270, 2430],
    ['the rim lands on the rim', 240, 2400],
    ['a point 60 px into the rings stays 60 px in', 180, 2340],
    ['a chord foot stays on the chords', 140, 2300],
  ])('%s, over the same base', (_name, r, r2) => {
    for (const index of [0, 2, 4]) {
      const [x, y] = zoomedPoint(at(before, index, r), 0, before, after)
      const [x2, y2] = at(after, index, r2)
      expect(x).toBeCloseTo(x2, 6)
      expect(y).toBeCloseTo(y2, 6)
    }
  })

  test('a chord halfway in stays halfway in, and the middle stays put', () => {
    const halfway = zoomedPoint(at(before, 2, 70), 0, before, after)
    expect(Math.hypot(...halfway)).toBeCloseTo(1150)
    expect(Math.hypot(...zoomedPoint([0, 0], 0, before, after))).toBe(0)
  })

  test('a point in a gap stays the same way through it', () => {
    const middleOfGap = (layout: CircleLayout) => {
      const { chordAxis, chordScale, radiusPx } = layout
      const [first] = layoutSlices(chordAxis, chordScale)
      const angle = first!.endRadians + chordScale.gapRadians / 2
      return [radiusPx * Math.cos(angle), radiusPx * Math.sin(angle)] as const
    }
    const [x, y] = zoomedPoint(middleOfGap(before), 0, before, after)
    const [x2, y2] = middleOfGap(after)
    expect(x).toBeCloseTo(x2, 6)
    expect(y).toBeCloseTo(y2, 6)
  })

  test('zooming back out undoes it, on a turned circle too', () => {
    for (const r of [140, 180, 240, 270]) {
      const point = at(before, 3, r)
      const there = zoomedPoint(point, 1.3, before, after)
      const [x, y] = zoomedPoint(there, 1.3, after, before)
      expect(x).toBeCloseTo(point[0])
      expect(y).toBeCloseTo(point[1])
    }
  })
})

describe('zoomAnchor', () => {
  test.each([
    ['a fitted circle', 800, 600, [400, 300], 240, [0, -240]],
    ['one under the middle', 800, 600, [400, 1060], 1000, [0, -1000]],
    ['one at the top of a tall pane', 300, 900, [150, 194], 154, [0, -154]],
  ] as const)(
    '%s holds the top of its rim',
    (_name, width, height, circleCenterXY, radiusPx, expected) => {
      expect(zoomAnchor({ width, height, circleCenterXY, radiusPx })).toEqual(
        expected,
      )
    },
  )

  test('a circle zoomed on its right rim holds the right rim', () => {
    const [dx, dy] = zoomAnchor({
      width: 800,
      height: 600,
      circleCenterXY: [-400, 300],
      radiusPx: 1000,
    })
    expect(dx).toBeCloseTo(1000)
    expect(dy).toBeCloseTo(0)
  })

  test('a few px to one side is still the top', () => {
    expect(
      zoomAnchor({
        width: 300,
        height: 900,
        circleCenterXY: [160, 452],
        radiusPx: 420,
      }),
    ).toEqual([0, -420])
  })

  test('a view inside the chords holds its middle', () => {
    expect(
      zoomAnchor({
        width: 800,
        height: 600,
        circleCenterXY: [500, 200],
        radiusPx: 3000,
      }),
    ).toEqual([-100, 100])
  })
})

test('a rotate button turns a twelfth, and on a large circle half the view', () => {
  expect(buttonTurn(240, 600)).toBeCloseTo(Math.PI / 6)
  expect(buttonTurn(5000, 600) * 5000).toBeCloseTo(300)
})

test('a sideways wheel never moves the rim further than the wheel went', () => {
  expect(wheelTurn(100, 100)).toBeCloseTo(0.3)
  expect(wheelTurn(100, 5000) * 5000).toBeCloseTo(100)
})

// a pinch sends a few px an event where a wheel notch sends 100, so at the
// notch's rate a whole pinch zoomed 11%
test('a pinch zooms by what the linear views zoom by', () => {
  const pinch = Math.exp(-25 * wheelZoomLog(-4, true))
  expect(pinch).toBeCloseTo((1 + 4 / 25) ** 25)
  expect(Math.exp(-wheelZoomLog(-100, false))).toBeCloseTo(Math.exp(0.1))
})
