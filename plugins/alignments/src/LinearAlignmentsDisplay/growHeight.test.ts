import { namesToBlock } from '@jbrowse/alignments-core'
import { readConfObject, setConf } from '@jbrowse/core/configuration'
import { GROW_MAX_HEIGHT } from '@jbrowse/display-kit/heightMode'

import {
  bootAlignmentsDisplay,
  makeEmptyAlignmentsResult,
  makeEmptyPileupData,
} from './testUtils.ts'

// Boots a real LinearAlignmentsDisplay with an assemblyManager mock so the
// containing LGV can actually initialize (measured width + ready assembly) —
// grow mode's `height` getter routes to `grownHeight` only once the view is
// initialized.
//
// The view is left UNMEASURED here on purpose: a case asserts that the slot
// reads back pre-init instead of throwing. `createEnvWithPileup` measures it.
function createEnv(splitView = false) {
  console.warn = jest.fn()
  const { baseSession, mount } = bootAlignmentsDisplay()
  const asm = {
    initialized: true,
    regions: [
      { refName: 'ctgA', start: 0, end: 50_000, assemblyName: 'volvox' },
    ],
    getCanonicalRefName: (refName: string) => refName,
    getCanonicalRefName2: (refName: string) => refName,
  }
  const Session = baseSession
    .volatile(() => ({
      rpcManager: {
        call: jest.fn(() => Promise.resolve(makeEmptyAlignmentsResult())),
      },
      assemblyManager: {
        get: (name: string) => (name === 'volvox' ? asm : undefined),
        isValidRefName: () => true,
      },
    }))
    .views(() => ({
      // what the breakpoint split view declares over its rows
      get readsJunctionRecords() {
        return splitView
      },
    }))
  const { view, display } = mount(Session)
  return { view, display }
}

// A measured view with `depth` reads all covering the same interval, so the
// pileup packs to exactly `depth` rows and the content height is predictable.
// `offScreen` of them start past the 800 px window, still inside the fetch.
function pileupOf(depth: number, offScreen = 0) {
  const readPositions = new Uint32Array(depth * 2)
  for (let i = 0; i < depth; i++) {
    const start = i < depth - offScreen ? 100 : 2000
    readPositions[i * 2] = start
    readPositions[i * 2 + 1] = 5000
  }
  const names = Array.from({ length: depth }, (_, i) => `r${i}`)
  return {
    groups: [
      {
        key: '',
        label: '',
        data: {
          ...makeEmptyPileupData(),
          readKeys: names,
          ...namesToBlock(names),
          readPositions,
          readFlags: new Uint16Array(depth),
          readMapqs: new Uint8Array(depth),
          readStrands: new Int8Array(depth),
        },
      },
    ],
  }
}

type Display = ReturnType<typeof createEnv>['display']

const REGION = {
  refName: 'ctgA',
  start: 0,
  end: 10_000,
  assemblyName: 'volvox',
}

function createEnvWithPileup(depth: number, splitView = false, offScreen = 0) {
  const { view, display } = createEnv(splitView)
  view.setWidth(800)
  view.setDisplayedRegions([
    { assemblyName: 'volvox', start: 0, end: 10_000, refName: 'ctgA' },
  ])
  display.setRpcData(0, pileupOf(depth, offScreen), REGION)
  return { view, display }
}

// Mirrors the feature display's grow-mode contract: `height` follows the laid-out
// content reactively via the getter (no autorun writes the height config slot),
// and leaving grow bakes the height the user was seeing into the slot.
describe('alignments grow-mode reactive height', () => {
  // Before the view is measured, grow's content-height chain would throw
  // (view-geometry getters). The getter is guarded on `view.initialized` and
  // falls back to the slot, so hydrating a grow-mode session never throws.
  it('returns the slot pre-init instead of throwing', () => {
    const { display } = createEnv()
    display.setHeightMode('grow')
    expect(display.autoHeight).toBe(true)
    // alignments overrides the base height slot default to 250
    expect(display.height).toBe(250)
  })

  // No layout yet means the content height is unknown, not the bare coverage
  // band: the track holds the slot rather than collapsing to the band and
  // growing again when the reads land.
  it('holds the slot while no layout exists', () => {
    const { view, display } = createEnv()
    view.setWidth(800)
    view.setDisplayedRegions([
      { assemblyName: 'volvox', start: 0, end: 10_000, refName: 'ctgA' },
    ])
    expect(view.initialized).toBe(true)
    expect(display.layoutReady).toBe(false)

    display.setHeightMode('grow')
    expect(display.sections.contentHeight).not.toBe(250)
    expect(display.height).toBe(250)
  })

  it('drives height from content without writing the slot; exit bakes it', () => {
    const { view, display } = createEnvWithPileup(20)
    expect(view.initialized).toBe(true)

    display.setHeightMode('grow')
    const grown = display.grownHeight
    expect(grown).toBe(display.sections.contentHeight)
    expect(grown).not.toBe(250)
    // height tracks the content, but the persisted slot is untouched.
    expect(display.height).toBe(grown)
    expect(readConfObject(display.configuration, 'height')).toBeUndefined()

    // Leaving grow bakes the visual height into the slot (one deliberate write).
    display.setHeightMode('fixed')
    expect(readConfObject(display.configuration, 'height')).toBe(grown)
    expect(display.height).toBe(grown)
  })

  // An undo or a reset puts the settings back, height included, so nothing may
  // write the grown height over them.
  it('takes the stated height when the mode is reset without setHeightMode', () => {
    const { display } = createEnvWithPileup(20)
    display.setHeightMode('grow')
    expect(display.height).not.toBe(250)

    display.configuration.setSlot('heightMode', undefined)
    expect(display.autoHeight).toBe(false)
    expect(readConfObject(display.configuration, 'height')).toBeUndefined()
    expect(display.height).toBe(250)
  })

  // A drag-resize leaves grow mode AND applies a delta in the same action. The
  // bake must not clobber the drag delta: the height ends at grown + distance,
  // not just the baked grown height.
  it('a drag-resize leaving grow keeps the drag delta on top of the grown height', () => {
    const { display } = createEnvWithPileup(20)

    display.setHeightMode('grow')
    const grown = display.grownHeight
    expect(display.autoHeight).toBe(true)

    display.resizeHeight(40)
    expect(display.autoHeight).toBe(false)
    expect(display.heightMode).toBe('fixed')
    expect(display.height).toBe(grown + 40)
  })
})

// The grow ceiling is the `growMaxHeight` config slot, not a hardcoded constant.
// A pileup deeper than the ceiling is what makes "autogrow" read as inert: the
// track pins to the ceiling and scrolls the rest, which is indistinguishable
// from a fixed track of that height. Raising the slot has to actually raise it.
describe('the grow ceiling', () => {
  // The slot default is written as a literal so the generated config doc shows a
  // number rather than an identifier; this is what keeps it equal to the shared
  // default the feature display's own slot uses.
  it('defaults to the shared GROW_MAX_HEIGHT', () => {
    const { display } = createEnv()
    expect(display.growMaxHeight).toBe(GROW_MAX_HEIGHT)
  })

  it('pins the track at the ceiling once the pileup outgrows it', () => {
    const { display } = createEnvWithPileup(300)
    display.setHeightMode('grow')
    expect(display.sections.contentHeight).toBeGreaterThan(
      display.growMaxHeight,
    )
    expect(display.height).toBe(display.growMaxHeight)
    expect(display.scrollableHeight).toBeGreaterThan(0)
  })

  it('grows past the default ceiling when the slot is raised', () => {
    const { display } = createEnvWithPileup(300)
    display.setHeightMode('grow')
    const contentHeight = display.sections.contentHeight
    display.configuration.setSlot('growMaxHeight', contentHeight + 100)
    expect(display.height).toBe(contentHeight)
    expect(display.scrollableHeight).toBe(0)
  })

  it('leaves a pileup that already fits under the ceiling alone', () => {
    const { display } = createEnvWithPileup(20)
    display.setHeightMode('grow')
    expect(display.height).toBe(display.sections.contentHeight)
    expect(display.height).toBeLessThan(display.growMaxHeight)
  })
})

// Grow's `height` runs ahead of the slot, so a handle clamped against it banked
// px the band never drew and the drag back had to spend them first.
describe('a band drag in grow mode', () => {
  it('banks no height the band does not draw', () => {
    const { display } = createEnvWithPileup(60)
    display.setHeightMode('grow')
    expect(display.height).toBeGreaterThan(display.fitTargetHeight)
    for (let i = 0; i < 40; i++) {
      display.setCoverageHeight(display.coverageHeight + 10)
    }
    expect(display.coverageHeight).toBe(display.bandHeights.coverageHeight)
    const drawn = display.bandHeights.coverageHeight
    display.setCoverageHeight(display.coverageHeight - 10)
    expect(display.bandHeights.coverageHeight).toBe(drawn - 10)
  })
})

describe('a split view opens a pileup at the height its reads on screen need', () => {
  test('a shallow one leaves no blank', () => {
    const { display } = createEnvWithPileup(12, true)
    expect(display.height).toBe(Math.ceil(display.sections.contentHeight))
    expect(display.height).toBeLessThan(250)
    expect(readConfObject(display.configuration, 'height')).toBeUndefined()
  })

  test('reads fetched past the window add nothing', () => {
    const { display } = createEnvWithPileup(16, true, 4)
    expect(display.sections.contentHeight).toBeGreaterThan(display.height)
    expect(display.height).toBe(createEnvWithPileup(12, true).display.height)
  })

  test('a deep one, and a plain view, keep the default', () => {
    expect(createEnvWithPileup(200, true).display.height).toBe(250)
    expect(createEnvWithPileup(12).display.height).toBe(250)
  })

  test('an empty window opens at the least, and deeper reads later do not move it', () => {
    const { display } = createEnvWithPileup(0, true)
    expect(display.height).toBe(100)
    display.setRpcData(0, pileupOf(200), REGION)
    expect(display.height).toBe(100)
  })

  test('a new place decides again, holding the height until its reads land', () => {
    const { view, display } = createEnvWithPileup(1, true)
    expect(display.height).toBe(100)
    const next = { ...REGION, start: 0, end: 9000 }
    view.setDisplayedRegions([next])
    expect(display.height).toBe(100)
    display.setRpcData(0, pileupOf(200), next)
    expect(display.height).toBe(250)
  })

  test('a place reached with the pileup hidden is sized when it shows', () => {
    const { view, display } = createEnvWithPileup(200, true)
    setConf(display, ['pileup', 'show'], false)
    expect(display.height).toBe(100)
    const next = { ...REGION, start: 0, end: 9000 }
    view.setDisplayedRegions([next])
    display.setRpcData(0, pileupOf(12), next)
    setConf(display, ['pileup', 'show'], true)
    expect(display.height).toBe(createEnvWithPileup(12, true).display.height)
  })

  // A reload opens the track in whatever state the session saved.
  test.each<[string, (d: Display) => void, (d: Display) => void]>([
    [
      'fit',
      d => {
        d.setHeightMode('fit')
      },
      d => {
        d.setHeightMode('fixed')
      },
    ],
    [
      'grow, which another panel then leaves',
      d => {
        d.setHeightMode('grow')
      },
      d => {
        setConf(d, 'heightMode', 'fixed')
      },
    ],
    [
      'groups',
      d => {
        d.facetByField('strand')
      },
      d => {
        d.facetByField('')
      },
    ],
    [
      'a written height',
      d => {
        setConf(d, 'height', 300)
      },
      d => {
        setConf(d, 'height', undefined)
      },
    ],
  ])('a place opened in %s is sized once that is gone', (_, enter, leave) => {
    const { view, display } = createEnvWithPileup(200, true)
    enter(display)
    const next = { ...REGION, start: 0, end: 9000 }
    view.setDisplayedRegions([next])
    display.setRpcData(0, pileupOf(12), next)
    leave(display)
    // ungrouping refetches
    display.setRpcData(0, pileupOf(12), next)
    expect(display.height).toBe(createEnvWithPileup(12, true).display.height)
  })

  test('a shallow place opened in fit takes the height its reads need unsqueezed', () => {
    const { view, display } = createEnvWithPileup(200, true)
    display.setHeightMode('fit')
    const next = { ...REGION, start: 0, end: 9000 }
    view.setDisplayedRegions([next])
    display.setRpcData(0, pileupOf(12), next)
    expect(display.height).toBe(createEnvWithPileup(12, true).display.height)
  })

  test('grouping gives the lanes the default to share, and ungrouping returns', () => {
    const { display } = createEnvWithPileup(12, true)
    const opened = display.height
    display.facetByField('strand')
    expect(display.height).toBe(250)
    display.facetByField('')
    expect(display.height).toBe(opened)
  })

  test('a height somebody wrote wins, and clearing it returns', () => {
    const { display } = createEnvWithPileup(12, true)
    const opened = display.height
    display.setHeight(180)
    expect(display.height).toBe(180)
    display.setPanelHeight(undefined)
    expect(display.height).toBe(opened)
    setConf(display, 'height', 190)
    expect(display.height).toBe(190)
  })
})
