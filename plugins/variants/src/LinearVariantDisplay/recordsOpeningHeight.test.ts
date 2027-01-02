import { setConf } from '@jbrowse/core/configuration'
import { diffTrackConfig } from '@jbrowse/core/util'
import { baseDisplayConfig } from '@jbrowse/core/util/baseDisplayConfig'
import { stageByteEstimate } from '@jbrowse/display-test-utils'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { MIN_GROW_HEIGHT } from '@jbrowse/plugin-features/band'

import { BANNER_HEIGHT } from './configSchema.ts'
import { recordsCellData, recordsDisplayAt } from './recordsBand.fixture.ts'
import { createTestEnvironment } from './testEnv.ts'
import {
  BAND_CHIPS_HEIGHT,
  DEFAULT_RECORDS_HEIGHT,
  DEFAULT_ROWS_TRACK_HEIGHT,
} from './variantTopBands.ts'

import type { BandRecord } from './recordsBand.fixture.ts'

const SPARSE: BandRecord[] = [
  ['rs1', 1000, 1001, 'A -> G', ''],
  ['rs2', 3000, 3002, 'AT -> A', ''],
]

// 40 records piled on one span: a `full` stack past the 200px slot
const PILE: BandRecord[] = Array.from({ length: 40 }, (_, i) => [
  `p${i}`,
  100,
  1500 + i,
  '<DEL>',
  'DEL',
])

const NO_ROWS = false

describe('with no rows the first layout sizes the track once', () => {
  test('a sparse window opens at its stack, under the slot height', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, NO_ROWS)
    expect(display.height).toBeGreaterThanOrEqual(MIN_GROW_HEIGHT)
    expect(display.height).toBeLessThan(200)
    expect(display.scrollableHeight).toBe(0)
    expect(display.recordsFitStage).toMatchObject({ level: 'full', scale: 1 })
  })

  test('a dense window opens at the slot height and fits its stack in', () => {
    const { display } = recordsDisplayAt(PILE, 1, {}, NO_ROWS)
    expect(display.height).toBe(200)
    expect(display.recordsFitStage.scale).toBeLessThan(1)
  })

  test('a too-large banner opens short, and leaves a settled or written height', () => {
    const banner = (display: Record<string, unknown> = {}) => {
      const env = createTestEnvironment({
        displayConfig: display,
      }).createDisplay()
      env.view.zoomTo(100)
      env.display.setSources([])
      stageByteEstimate(env.display, 1_500_000)
      expect(env.display.regionTooLarge).toBe(true)
      return env.display
    }
    const short = banner()
    expect(short.height).toBe(BANNER_HEIGHT)
    short.view.zoomTo(1)
    stageByteEstimate(short, 10)
    expect(short.regionTooLarge).toBe(false)
    expect(short.height).toBe(BANNER_HEIGHT)
    short.setCellData(recordsCellData(PILE), [0])
    expect(short.height).toBe(200)
    expect(banner({ height: 180 }).height).toBe(180)

    const { display } = recordsDisplayAt(PILE, 1, {}, NO_ROWS)
    display.view.zoomTo(100)
    stageByteEstimate(display, 1_500_000)
    expect(display.regionTooLarge).toBe(true)
    expect(display.height).toBe(200)
  })

  test('a pan into a denser window keeps the height', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, NO_ROWS)
    const opened = display.height
    display.view.setNewView(1, 0)
    display.setCellData(recordsCellData(PILE), [0])
    expect(display.height).toBe(opened)
    expect(display.recordsFitStage.scale).toBeLessThan(1)
  })

  test('a pan from a dense window into a sparse one keeps the height', () => {
    const { display } = recordsDisplayAt(PILE, 1, {}, NO_ROWS)
    display.view.setNewView(10, 0)
    display.setCellData(recordsCellData(SPARSE), [0])
    expect(display.height).toBe(200)
  })

  test('a resize holds across later loads', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, NO_ROWS)
    const opened = display.height
    display.resizeHeight(40)
    display.setCellData(recordsCellData(PILE), [0])
    display.setCellData(recordsCellData(SPARSE), [0])
    expect(display.height).toBe(opened + 40)
  })

  test('the double click still sizes to the whole stack', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, NO_ROWS, {
      heightMode: 'fixed',
    })
    display.view.setNewView(1, 0)
    display.setCellData(recordsCellData(PILE), [0])
    const stack = display.scrollContentHeight
    expect(stack).toBeGreaterThan(200)
    display.expandToContentHeight()
    expect(display.height).toBe(stack)
  })

  test('an empty window keeps the slot height until a record lands', () => {
    const { display } = recordsDisplayAt([], 10, {}, NO_ROWS)
    expect(display.height).toBe(200)
    display.setCellData(recordsCellData(SPARSE), [0])
    expect(display.height).toBeLessThan(200)
  })
})

test('hidden rows under a too-large banner leave it room', () => {
  const { display } = recordsDisplayAt(SPARSE, 10)
  display.setSources([{ name: 'S0' }, { name: 'S1' }])
  display.setShowGenotypes(false)
  expect(display.height).toBeLessThan(BANNER_HEIGHT)
  display.view.zoomTo(100)
  stageByteEstimate(display, 1_500_000)
  expect(display.regionTooLarge).toBe(true)
  expect(display.height).toBe(BANNER_HEIGHT)
})

test('a grown track of few records leaves a too-large banner room', () => {
  const { display } = recordsDisplayAt(SPARSE, 10, {}, NO_ROWS, {
    heightMode: 'grow',
  })
  expect(display.height).toBeLessThan(BANNER_HEIGHT)
  display.view.zoomTo(100)
  stageByteEstimate(display, 1_500_000)
  expect(display.height).toBe(BANNER_HEIGHT)
})

test('a grown track keeps its height while a pan waits for its records', () => {
  const { display } = recordsDisplayAt(PILE, 1, {}, NO_ROWS, {
    heightMode: 'grow',
  })
  const load = (start: number, end: number) => {
    const region = display.view.displayedRegions[0]!
    display.setLoadedRegion(0, { ...region, start, end }, undefined)
  }
  load(0, 5000)
  const grown = display.height
  expect(grown).toBeGreaterThan(200)
  display.view.scrollTo(30_000)
  expect(display.height).toBe(grown)
  load(29_000, 35_000)
  display.setCellData(recordsCellData([['far', 30_100, 30_200, 'A -> G']]), [0])
  // the fetch can land before the blocks the stack is measured over settle
  expect(display.height).toBe(grown)
  display.view.settleCoarseBlocks()
  expect(display.height).toBeLessThan(grown)
})

test('the band takes no opening height from records a pan left behind', () => {
  // past the label density and piled over the collapse depth
  const dense: BandRecord[] = Array.from({ length: 3000 }, (_, i) => [
    `d${i}`,
    i,
    i + 1,
    'A -> G',
    '',
  ])
  const { display } = recordsDisplayAt([], 2)
  const region = display.view.displayedRegions[0]!
  display.setLoadedRegion(0, { ...region, start: 0, end: 5000 }, undefined)
  display.setCellData(recordsCellData(dense), [0])
  expect(display.recordsHeightHeld).toBe(false)
  display.view.setNewView(2, 10_000)
  expect(display.recordsHeightHeld).toBe(false)
  // marked loaded by an earlier batch, whose payload this one replaced
  display.setCellData(recordsCellData(dense), [])
  display.setLoadedRegion(0, region, undefined)
  expect(display.viewportWithinLoadedData).toBe(true)
  expect(display.recordsHeightHeld).toBe(false)
})

describe('the first layout keeps the height it has', () => {
  test('a height the config or session wrote', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, NO_ROWS, {
      height: 150,
    })
    expect(display.height).toBe(150)
  })

  test('over genotype rows, and after genotypes go off', () => {
    const { display } = recordsDisplayAt(SPARSE, 10)
    display.setSources([{ name: 'S0' }, { name: 'S1' }])
    expect(display.recordsOnly).toBe(false)
    expect(display.height).toBe(DEFAULT_ROWS_TRACK_HEIGHT)
    display.setShowGenotypes(false)
    expect(display.recordsOnly).toBe(false)
    expect(display.configuredHeight).toBe(DEFAULT_ROWS_TRACK_HEIGHT)
  })

  test('under grow, which follows its records itself', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, NO_ROWS, {
      heightMode: 'grow',
    })
    expect(display.height).toBeLessThan(200)
    expect(display.configuredHeight).toBe(200)
  })
})

// SNVs past the density budget over rows, collapsing into one row, over a
// pile of DELs a zoom in stacks
const DENSE_OVER_PILE: BandRecord[] = [
  ...Array.from({ length: 4000 }, (_, i): BandRecord => [
    `s${i}`,
    100 + i * 5,
    101 + i * 5,
    'A -> G',
    '',
  ]),
  ...Array.from({ length: 30 }, (_, i): BandRecord => [
    `d${i}`,
    200,
    600 + i * 10,
    '<DEL>',
    'DEL',
  ]),
]

describe('over rows the band settles at a stack it packed', () => {
  test('the stack itself, up to the default', () => {
    const sparse = recordsDisplayAt(SPARSE, 10).display
    expect(sparse.recordsStackHeight).toBeLessThan(DEFAULT_RECORDS_HEIGHT)
    expect(sparse.openingRecordsHeight).toBe(sparse.recordsStackHeight)
    const pile = recordsDisplayAt(PILE, 1).display
    expect(pile.recordsStackHeight).toBeGreaterThan(DEFAULT_RECORDS_HEIGHT)
    expect(pile.openingRecordsHeight).toBe(DEFAULT_RECORDS_HEIGHT)
  })

  test('not while the records collapse past the density budget', () => {
    const { display } = recordsDisplayAt(DENSE_OVER_PILE, 10)
    expect(display.recordsPackCollapsed).toBe(true)
    expect(display.recordsHeightHeld).toBe(false)
  })

  test('the zoom in that packs them settles it, every DEL shown', () => {
    const { display } = recordsDisplayAt(DENSE_OVER_PILE, 10)
    display.view.setNewView(0.5, 0)
    expect(display.recordsPackCollapsed).toBe(false)
    expect(display.recordsHeightHeld).toBe(true)
    expect(display.topBands.reserved.records).toBeGreaterThan(100)
  })
})

// the opening heights live on the display: opening a track edits no session,
// shows no track as overridden, and leaves Reset and undo nothing to fight
describe('an opening height writes nothing', () => {
  test('with no rows', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, NO_ROWS)
    expect(display.height).toBeLessThan(200)
    expect(getSnapshot(display.configuration)).not.toHaveProperty('height')
  })

  test('over rows, for the band', () => {
    const { display } = recordsDisplayAt(SPARSE, 10)
    expect(display.topBands.reserved.records).toBeGreaterThan(0)
    expect(display.recordsHeightHeld).toBe(true)
    expect(display.recordsHeightWritten).toBe(false)
  })

  test('a drag starts from the opening height and writes where it ends', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, NO_ROWS)
    const opened = display.height
    display.resizeHeight(10)
    expect(display.height).toBe(opened + 10)
    expect(getSnapshot(display.configuration).height).toBe(opened + 10)
  })

  test('a reset returns to the opening height', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, NO_ROWS)
    const opened = display.height
    display.resizeHeight(40)
    display.view.setNewView(1, 0)
    display.setCellData(recordsCellData(PILE), [0])
    setConf(display, 'height', undefined)
    expect(display.height).toBe(opened)
  })

  test('a written height of the default holds', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, NO_ROWS, {
      height: 200,
    })
    expect(display.height).toBe(200)
  })
})

test('hiding the rows of a cohort writes false and showing them clears it', () => {
  const { display } = recordsDisplayAt(SPARSE, 10, {}, true, { genotypes: {} })
  display.setSources([{ name: 'S0' }, { name: 'S1' }])
  display.setShowGenotypes(false)
  expect(display.genotypesShowWritten).toBe(true)
  display.setShowGenotypes(true)
  expect(display.genotypesShowWritten).toBe(false)
  expect(display.drawsGenotypeRows).toBe(true)
})

describe('a one-sample VCF opening as its records', () => {
  test('gives its row the default track once the row is asked for', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, true, {
      genotypes: {},
    })
    expect(display.recordsOnly).toBe(true)
    expect(display.height).toBeLessThan(200)
    display.setShowGenotypes(true)
    expect(display.recordsOnly).toBe(false)
    expect(display.height).toBe(DEFAULT_ROWS_TRACK_HEIGHT)
    expect(display.availableHeight).toBe(
      DEFAULT_ROWS_TRACK_HEIGHT -
        BAND_CHIPS_HEIGHT -
        display.topBands.reserved.records,
    )
  })

  test('asking for the row and then not returns to the opening state', () => {
    const { display } = recordsDisplayAt(SPARSE, 10, {}, true, {
      genotypes: {},
    })
    const opening = display.height
    display.setShowGenotypes(true)
    display.setShowGenotypes(false)
    expect(display.genotypesShowWritten).toBe(false)
    expect(display.recordsOnly).toBe(true)
    expect(display.height).toBe(opening)
  })
})

describe('toggling the rows against the track entry the display came from', () => {
  const withGenotypes = (genotypes: Record<string, unknown>) =>
    recordsDisplayAt(SPARSE, 10, {}, true, { genotypes }).display

  const deltaAgainstBase = (display: ReturnType<typeof withGenotypes>) =>
    diffTrackConfig(
      baseDisplayConfig(display),
      getSnapshot(display.configuration),
    )

  test('a one-sample base that writes false is returned to by writing false', () => {
    const display = withGenotypes({ show: false })
    display.setShowGenotypes(true)
    expect(deltaAgainstBase(display)).toMatchObject({
      genotypes: { show: true },
    })
    display.setShowGenotypes(false)
    expect(deltaAgainstBase(display).genotypes).toBeUndefined()
    expect(display.showGenotypes).toBe(false)
  })

  test('a cohort base that writes true is returned to by writing true', () => {
    const display = withGenotypes({ show: true })
    display.setSources([{ name: 'S0' }, { name: 'S1' }])
    display.setShowGenotypes(false)
    expect(display.showGenotypes).toBe(false)
    display.setShowGenotypes(true)
    expect(display.showGenotypes).toBe(true)
    expect(deltaAgainstBase(display).genotypes).toBeUndefined()
  })

  test('a base that writes nothing clears the slot when the value is the default', () => {
    const display = withGenotypes({})
    display.setShowGenotypes(true)
    display.setShowGenotypes(false)
    expect(display.genotypesShowWritten).toBe(false)
  })

  test('asking for rows before the samples load writes the value', () => {
    const { display } = createTestEnvironment({
      displayConfig: { genotypes: {} },
    }).createDisplay()
    expect(display.adapterSamples).toBeUndefined()
    display.setShowGenotypes(true)
    expect(display.genotypesShowWritten).toBe(true)
    display.setSources([{ name: 'S0' }])
    expect(display.showGenotypes).toBe(true)
  })
})
