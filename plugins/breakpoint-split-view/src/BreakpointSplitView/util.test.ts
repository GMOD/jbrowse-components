import {
  OFFSCREEN_Y_SENTINEL,
  computeOverlayX,
  computeOverlayY,
  findFeatureViewLevel,
  isOffscreenLayout,
  layoutUnknown,
  linksOwnReads,
  overlayFilters,
  overlayLevel,
  makeOffscreenLayout,
  placeOnRow,
  inEveryRow,
} from './util.ts'

import type { LayoutRecord } from './types.ts'
import type { OverlayDisplay, OverlayTrack } from './util.ts'

const ANY_DISPLAY = {
  adapterConfig: {},
  featureWidgetType: { type: 'BaseFeatureWidget', id: 'baseFeature' },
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

describe('findFeatureViewLevel', () => {
  // Stub views: bpToPx returns truthy only for refNames it owns.
  const make = (refs: string[]) => ({
    bpToPx: ({ refName }: { refName: string; coord: number }) =>
      refs.includes(refName) ? { offsetPx: 0 } : undefined,
  })
  // rows that spell contigs the way the file does
  const noAliases = [undefined, undefined]

  test('returns the first level whose view contains the feature refName', () => {
    const views = [make(['chr1']), make(['chr2'])]
    expect(findFeatureViewLevel(views, noAliases, 'chr2', 500)).toBe(1)
  })

  test('returns the lower index when both views contain the refName', () => {
    const views = [make(['chr1', 'chr2']), make(['chr2'])]
    expect(findFeatureViewLevel(views, noAliases, 'chr2', 500)).toBe(0)
  })

  test('returns undefined when no view contains the refName', () => {
    const views = [make(['chr1']), make(['chr2'])]
    expect(findFeatureViewLevel(views, noAliases, 'chrUn', 0)).toBeUndefined()
  })

  // The rows are independently assembly-picked, so the file's spelling resolves
  // differently on each. One shared resolver — row 0's, which is what this used
  // to be handed — renames the name into row 0's namespace and then asks every
  // other row about a contig it has never heard of.
  test('each level resolves the refName against its own assembly', () => {
    const views = [make(['chr1']), make(['sampleCtg'])]
    const assemblies = [
      { getCanonicalRefName2: (r: string) => (r === '1' ? 'chr1' : r) },
      { getCanonicalRefName2: (r: string) => (r === '1' ? 'sampleCtg' : r) },
    ]
    expect(findFeatureViewLevel([views[1]!], [assemblies[1]!], '1', 0)).toBe(0)
    expect(findFeatureViewLevel(views, assemblies, '1', 0)).toBe(0)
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

describe('overlayFilters', () => {
  const display = {
    height: 100,
    ...ANY_DISPLAY,
    configuredFilters: () => ['jexl:a'],
  }

  test('follows the filter slot', () => {
    expect(overlayFilters(display)).toEqual(['jexl:a'])
    expect(overlayFilters({ ...display, configuredFilters: () => [] })).toEqual(
      [],
    )
  })

  test("reads a variant display's record predicates, which hold its expressions", () => {
    const filters = [
      { field: 'FILTER', equal: 'PASS' },
      { field: 'jexl:a', equal: true },
    ]
    expect(overlayFilters({ ...display, filters })).toEqual(filters)
  })

  test('a display with no filter contract filters nothing', () => {
    expect(overlayFilters({ height: 100, ...ANY_DISPLAY })).toEqual([])
    expect(overlayFilters(undefined)).toEqual([])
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
