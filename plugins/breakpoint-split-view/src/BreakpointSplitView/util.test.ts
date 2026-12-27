import { createAbortRotation } from '@jbrowse/core/util/createAbortRotation'

import {
  OFFSCREEN_Y_SENTINEL,
  computeOverlayX,
  computeOverlayY,
  isOffscreenLayout,
  layoutUnknown,
  linksOwnReads,
  overlayLevel,
  makeOffscreenLayout,
  pickRows,
  placeOnRow,
  inEveryRow,
} from './util.ts'

import type { LayoutRecord } from './types.ts'
import type { OverlayDisplay, OverlayTrack } from './util.ts'

const ANY_DISPLAY = {
  adapterConfig: {},
  featureWidgetType: { type: 'BaseFeatureWidget', id: 'baseFeature' },
  clickRotation: createAbortRotation({}, { setStatusMessage: () => {} }),
}

function trackWith(display: OverlayDisplay) {
  return { displays: [display] } as OverlayTrack
}

// Compile-time half of the contract. This used to typecheck, and a missing
// layoutReady reads as falsy — precisely the "no layout" verdict — so every
// overlay curve silently vanished.
test('declaring searchFeatureByID without layoutReady is a type error', () => {
  // @ts-expect-error searchFeatureByID requires layoutReady alongside it
  const bad: OverlayDisplay = {
    height: 100,
    ...ANY_DISPLAY,
    searchFeatureByID: () => undefined,
  }
  expect(bad).toBeDefined()
})

describe('layoutUnknown', () => {
  test('a display with a populated layout knows off-display from missing', () => {
    expect(
      layoutUnknown(
        trackWith({
          height: 100,
          ...ANY_DISPLAY,
          searchFeatureByID: () => undefined,
          layoutReady: true,
        }),
      ),
    ).toBe(false)
  })

  test('a display whose data is cleared cannot place anything', () => {
    expect(
      layoutUnknown(
        trackWith({
          height: 100,
          ...ANY_DISPLAY,
          searchFeatureByID: () => undefined,
          layoutReady: false,
        }),
      ),
    ).toBe(true)
  })

  test('a display that keeps no layout at all keeps the bottom-edge behavior', () => {
    expect(layoutUnknown(trackWith({ height: 100, ...ANY_DISPLAY }))).toBe(
      false,
    )
  })
})

describe('linksOwnReads', () => {
  test('a display drawing its own connectors links every read in the row', () => {
    expect(
      linksOwnReads({ height: 100, ...ANY_DISPLAY, drawsConnectors: true }),
    ).toBe(true)
  })

  test('a display drawing no connectors leaves the row to the overlay', () => {
    expect(
      linksOwnReads({ height: 100, ...ANY_DISPLAY, drawsConnectors: false }),
    ).toBe(false)
    expect(linksOwnReads({ height: 100, ...ANY_DISPLAY })).toBe(false)
  })
})

describe('makeOffscreenLayout / isOffscreenLayout', () => {
  test('round-trips through the predicate', () => {
    const c = makeOffscreenLayout(100, 200)
    expect(isOffscreenLayout(c)).toBe(true)
    expect(c[0]).toBe(100)
    expect(c[2]).toBe(200)
    expect(c[1]).toBe(OFFSCREEN_Y_SENTINEL)
    expect(c[3]).toBe(OFFSCREEN_Y_SENTINEL)
  })

  test('a real layout with finite y is not offscreen', () => {
    expect(isOffscreenLayout([100, 0, 200, 8])).toBe(false)
    expect(isOffscreenLayout([100, 1199, 200, 1200])).toBe(false)
  })
})

describe('computeOverlayY', () => {
  const base = { yOffset: 1000, height: 200, stickyTop: 40, scrollTop: 0 }

  test('off-display features snap to the track bottom edge', () => {
    expect(
      computeOverlayY({ ...base, layout: makeOffscreenLayout(100, 200) }),
    ).toBe(base.yOffset + base.height)
  })

  test('uses the layout rectangle vertical midpoint', () => {
    expect(computeOverlayY({ ...base, layout: [0, 90, 0, 130] })).toBe(
      1000 + 110,
    )
  })

  test('`at` picks a point down the rectangle, 0 its top and 1 its bottom', () => {
    expect(computeOverlayY({ ...base, layout: [0, 90, 0, 130], at: 0 })).toBe(
      1000 + 90,
    )
    expect(computeOverlayY({ ...base, layout: [0, 90, 0, 130], at: 1 })).toBe(
      1000 + 130,
    )
  })

  test('vertical scroll shifts the endpoint up', () => {
    expect(
      computeOverlayY({ ...base, scrollTop: 30, layout: [0, 90, 0, 130] }),
    ).toBe(1000 + 80)
  })

  test('clamps up to the sticky bands when the midpoint scrolled under them', () => {
    expect(
      computeOverlayY({ ...base, scrollTop: 1000, layout: [0, 90, 0, 130] }),
    ).toBe(1000 + base.stickyTop)
  })

  // A grouped display scrolls its whole stack, so nothing is sticky and a
  // read near the top of a scrolled lane sits at its own y.
  test('nothing sticky, nothing clamps a read near the top', () => {
    expect(
      computeOverlayY({
        ...base,
        stickyTop: 0,
        scrollTop: 500,
        layout: [0, 505, 0, 515],
      }),
    ).toBe(1000 + 10)
  })

  test('clamps down to the track height when the midpoint is below it', () => {
    expect(computeOverlayY({ ...base, layout: [0, 5000, 0, 5000] })).toBe(
      1000 + base.height,
    )
  })

  test('result always lands within [yOffset+stickyTop, yOffset+height]', () => {
    for (const scrollTop of [-500, 0, 75, 5000]) {
      for (const top of [0, 60, 1000]) {
        const y = computeOverlayY({
          ...base,
          scrollTop,
          layout: [0, top, 0, top + 20],
        })
        expect(y).toBeGreaterThanOrEqual(base.yOffset + base.stickyTop)
        expect(y).toBeLessThanOrEqual(base.yOffset + base.height)
      }
    }
  })
})

describe('pickRows', () => {
  // each row's window by the bp at its left edge, at 1 bp per px, 1000 px wide
  function rowsFor(lefts: number[], a: number, b: number) {
    const ends = (bp: number) =>
      lefts.map((left, level) => ({
        level,
        x: bp - left,
        width: 1000,
        bpPerPx: 1,
      }))
    return pickRows(ends(a), ends(b))?.map(end => end.level)
  }

  test('an end goes to the row that shows it', () => {
    expect(rowsFor([0, 50_000], 500, 50_500)).toEqual([0, 1])
    expect(rowsFor([50_000, 0], 500, 50_500)).toEqual([1, 0])
    expect(rowsFor([0, 20_000, 50_000], 500, 50_500)).toEqual([0, 2])
    // neither row shows both, though the windows are close
    expect(rowsFor([0, 400], 50, 1250)).toEqual([0, 1])
  })

  test('two rows on one window, or nudged off it, cross nothing', () => {
    for (const nudge of [0, 1e-7, 1, -1, 20, -20]) {
      for (const [a, b] of [
        [300, 700],
        [700, 300],
        [800, 900],
        [500, 5000],
        [-5000, 500],
      ] as const) {
        expect(rowsFor([0, nudge], a, b)).toEqual([0, 0])
      }
    }
    expect(rowsFor([0, 0, 0], 300, 700)).toEqual([0, 0])
  })

  // the windows of a launch, each centered on its own end
  test.each([20, 100, 300, 499, 700, 5000])(
    'a launch at the ends of a %i bp call crosses',
    length => {
      expect(rowsFor([500, 500 + length], 1000, 1000 + length)).toEqual([0, 1])
      expect(rowsFor([500 + length, 500], 1000, 1000 + length)).toEqual([1, 0])
    },
  )

  // rows by the bp at each window's middle, its bp per px, and whether it is
  // reversed, holding a call of 10,000 to 15,000
  function rowsOf(...rows: [center: number, bpPerPx: number, rev?: boolean][]) {
    const ends = (bp: number) =>
      rows.map(([center, bpPerPx, rev], level) => ({
        level,
        x: 500 + (rev ? center - bp : bp - center) / bpPerPx,
        width: 1000,
        bpPerPx: rev ? -bpPerPx : bpPerPx,
      }))
    return pickRows(ends(10_000), ends(15_000))?.map(end => end.level)
  }

  test.each([0.1, 0.4, 2.5, 10])(
    'a launched call crosses whichever row is zoomed by %d',
    zoom => {
      expect(rowsOf([10_000, 12], [15_000, 12 * zoom])).toEqual([0, 1])
      expect(rowsOf([10_000, 12 * zoom], [15_000, 12])).toEqual([0, 1])
      expect(rowsOf([10_000, 12], [12_500, 12], [15_000, 12 * zoom])).toEqual([
        0, 2,
      ])
    },
  )

  test('two rows on one window cross nothing, however zoomed or reversed', () => {
    for (const zoom of [0.6, 1, 2.5, 10]) {
      for (const nudge of [0, 12, -12, 100, -100]) {
        for (const rev of [false, true]) {
          const [a, b] = rowsOf([12_500, 12], [12_500 + nudge, 12 * zoom, rev])!
          expect(a).toBe(b)
        }
      }
    }
  })

  // a variant row is left out of an end its window does not show
  test('a nudge that pushes one end off a row crosses nothing', () => {
    const end = (level: number, x: number) => ({
      level,
      x,
      width: 1000,
      bpPerPx: 1,
    })
    expect(
      pickRows([end(0, 120), end(1, 90)], [end(1, 990)])?.map(e => e.level),
    ).toEqual([1, 1])
  })

  // each row shows 10 kb forward beside 10 kb reversed, end to end
  test.each([50, 100, 200, -50, -100, -200])(
    'a forward region beside a reversed one, panned %i px in one row, crosses nothing',
    pan => {
      const rowsAt = (x: number, reversed: boolean) =>
        [0, pan].map((shift, level) => ({
          level,
          x: x - shift,
          width: 1000,
          bpPerPx: reversed ? -20 : 20,
        }))
      // 6,000 in 0-10,000 and 14,000 in 10,000-20,000 reversed
      const picked = pickRows(rowsAt(300, false), rowsAt(800, true))!
      expect(picked[0].level).toBe(picked[1].level)
      // an equal distance either side of the middle
      const even = pickRows(rowsAt(250, false), rowsAt(750, true))!
      expect(even[0].level).toBe(even[1].level)
    },
  )

  test('a launched call crosses to a reversed row', () => {
    expect(rowsOf([10_000, 12], [15_000, 12, true])).toEqual([0, 1])
    expect(rowsOf([10_000, 12, true], [15_000, 12, true])).toEqual([0, 1])
  })

  test('a call beside the one launched stays in one row', () => {
    expect(rowsFor([500, 800], 600, 650)).toEqual([0, 0])
    expect(rowsFor([500, 800], 1400, 1450)).toEqual([0, 0])
  })

  test('panning a launched view drops the crossing once, and never flickers', () => {
    const changes = (rows: (step: number) => number[]) => {
      let last = true
      let n = 0
      for (let step = 0; step <= 600; step++) {
        const [row1, row2] = rowsFor(rows(step), 1000, 1300)!
        const now = row1 !== row2
        n += now === last ? 0 : 1
        last = now
      }
      return n
    }
    for (const sign of [1, -1]) {
      expect(changes(d => [500 + sign * d, 800])).toBeLessThanOrEqual(1)
      expect(changes(d => [500, 800 + sign * d])).toBeLessThanOrEqual(1)
      expect(
        changes(d => [500 + sign * d, 800 + sign * d]),
      ).toBeLessThanOrEqual(1)
    }
  })

  test('both ends stay in the one row that shows both', () => {
    expect(rowsFor([0, 50_000], 300, 700)).toEqual([0, 0])
    expect(rowsFor([50_000, 0], 300, 700)).toEqual([1, 1])
  })

  test('an end no row shows goes to the nearest window', () => {
    expect(rowsFor([0, 50_000], 500, 3000)).toEqual([0, 0])
    expect(rowsFor([0, 50_000], 500, 48_000)).toEqual([0, 1])
  })

  test('an end no row holds picks nothing', () => {
    expect(
      pickRows([{ level: 0, x: 5, width: 1000, bpPerPx: 1 }], []),
    ).toBeUndefined()
  })
})

// computeOverlayY snaps an off-display segment to the track's bottom edge to be
// the one sign it exists; that is only visible if x is in the panel too, which
// is the whole job of computeOverlayX. Pinned because the two have to move
// together — an x clamp without the y snap, or vice versa, draws a line to
// nowhere.
describe('computeOverlayX', () => {
  const WIDTH = 800

  test('leaves an on-display endpoint alone, even off-panel', () => {
    // a long read whose alignment runs past the window has a real row and a
    // real x, and the connector genuinely points off to the side
    const onDisplay: LayoutRecord = [100, 10, 200, 20]
    expect(computeOverlayX(-20000, WIDTH, onDisplay)).toBe(-20000)
    expect(computeOverlayX(9000, WIDTH, onDisplay)).toBe(9000)
    expect(computeOverlayX(400, WIDTH, onDisplay)).toBe(400)
  })

  test('clamps an off-display endpoint into its panel', () => {
    const off = makeOffscreenLayout(100, 200)
    expect(computeOverlayX(-20000, WIDTH, off)).toBe(0)
    expect(computeOverlayX(9000, WIDTH, off)).toBe(WIDTH)
    // one already in the panel is untouched, so the terminus keeps the side it
    // was on rather than snapping to an edge
    expect(computeOverlayX(400, WIDTH, off)).toBe(400)
  })
})

// A junction's end sits on the seam between two regions, where the pixel
// belongs to the region on the right.
test('placeOnRow reports the orientation of the region that placed the bp', () => {
  const layout = {
    displayedRegions: [
      { refName: 'chr1', start: 0, end: 1000, assemblyName: 'a' },
      {
        refName: 'chr1',
        start: 1000,
        end: 2000,
        assemblyName: 'a',
        reversed: true,
      },
    ],
    bpPerPx: 1,
    offsetPx: 100,
    width: 800,
    minimumBlockWidth: 3,
  }
  expect(placeOnRow(layout, 'chr1', 1000)).toEqual({ x: 900, reversed: false })
  expect(placeOnRow(layout, 'chr1', 1500)).toEqual({ x: 1400, reversed: true })
  expect(placeOnRow(layout, 'chr2', 10)).toBeUndefined()
})

describe('inEveryRow', () => {
  const t = (trackId: string) => ({ configuration: { trackId } })
  const tracksInEveryRow = (rows: ReturnType<typeof t>[][]) =>
    inEveryRow(rows, x => x.configuration.trackId)

  test('one row keeps all its tracks', () => {
    expect(tracksInEveryRow([[t('a'), t('b')]])).toEqual([t('a'), t('b')])
  })

  test('several rows keep the shared ones, in the first row order', () => {
    expect(
      tracksInEveryRow([
        [t('a'), t('b'), t('c')],
        [t('c'), t('a')],
        [t('a'), t('c'), t('d')],
      ]),
    ).toEqual([t('a'), t('c')])
  })

  test('no rows, no tracks', () => {
    expect(tracksInEveryRow([])).toEqual([])
  })
})

describe('overlayLevel', () => {
  const display = { height: 200, svgControlsStrip: { top: 40, height: 30 } }

  test('an exported record the band does not lay out snaps to the exported track bottom', () => {
    const level = overlayLevel({
      display,
      screenTop: 500,
      exportedTop: 100,
      offsetPx: 0,
    })
    expect(
      computeOverlayY({ ...level, layout: makeOffscreenLayout(10, 20) }),
    ).toBe(270)
  })

  test('on screen the controls stay in the track', () => {
    expect(
      overlayLevel({
        display,
        screenTop: 500,
        exportedTop: undefined,
        offsetPx: 0,
      }),
    ).toMatchObject({ yOffset: 500, height: 200 })
  })

  test('a display with no controls strip exports at its height', () => {
    expect(
      overlayLevel({
        display: { height: 200 },
        screenTop: 500,
        exportedTop: 100,
        offsetPx: 0,
      }).height,
    ).toBe(200)
  })
  describe('over a pileup the export cuts', () => {
    const cutDisplay = { height: 200, svgPileupCut: { cutY: 150 } }
    const exported = overlayLevel({
      display: cutDisplay,
      screenTop: 500,
      exportedTop: 100,
      offsetPx: 0,
    })

    test('a read in a row below the cut ends at the cut', () => {
      expect(computeOverlayY({ ...exported, layout: [10, 170, 20, 180] })).toBe(
        250,
      )
    })

    test('an off-display read ends at the cut, not under the caption', () => {
      expect(
        computeOverlayY({ ...exported, layout: makeOffscreenLayout(10, 20) }),
      ).toBe(250)
    })

    test('a read above the cut keeps its row', () => {
      expect(computeOverlayY({ ...exported, layout: [10, 40, 20, 50] })).toBe(
        145,
      )
    })

    test('on screen the whole track is the overlay height', () => {
      expect(
        overlayLevel({
          display: cutDisplay,
          screenTop: 500,
          exportedTop: undefined,
          offsetPx: 0,
        }).height,
      ).toBe(200)
    })
  })
})
