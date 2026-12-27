import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'

import { testWireRegionData } from '../LinearMafGetAlignmentDataRpc/mafWire.fixture.ts'
import {
  emptyMafCoverage,
  emptyMafWireRegionData,
} from './components/coverage.fixture.ts'
import {
  createMafTestEnvironment,
  stageDetailRegion,
  zoomPastBaseLevel,
} from './testEnv.ts'

import type { MenuItem } from '@jbrowse/core/ui'

// Four settings on this menu can be on, correctly on, and doing nothing
// observable — the two band toggles past the summary floor, the codon row
// coloring away from base level, and the CDS strip whose frames read came to
// nothing. In each case the tick deliberately keeps reporting what
// the user chose (so the state is restored without a second click), which is
// what makes silence the wrong answer: the setting is not what is wrong.
// The hint lives in the label, after an em dash (`withHint`), so rows are found
// by their base label and the assertion is on what got appended. Splitting on
// the separator rather than slicing by the base label's length means a reworded
// base label fails as "no such row" rather than as a mangled hint.
const SEP = ' — '

// Annotated because it recurses into its own return type (TS7023 otherwise).
function findRow(items: MenuItem[], label: string): string | undefined {
  for (const item of items) {
    if (
      'label' in item &&
      typeof item.label === 'string' &&
      item.label.split(SEP)[0] === label
    ) {
      return item.label
    }
    if ('subMenu' in item) {
      const hit = findRow(resolveSubMenu(item), label)
      if (hit) {
        return hit
      }
    }
  }
  return undefined
}

// The hint on that row, or undefined where the row is bare.
function hintOn(items: MenuItem[], label: string) {
  return findRow(items, label)?.split(SEP)[1]
}

// The tooltip a disabled row shows in place of its help text, which is where
// the reason has to live once the row cannot be clicked at all.
function disabledHintOn(items: MenuItem[], label: string) {
  for (const item of items) {
    if (
      'label' in item &&
      typeof item.label === 'string' &&
      item.label.split(SEP)[0] === label &&
      'disabledHelpText' in item
    ) {
      return item.disabledHelpText
    }
  }
  return undefined
}

const BAND_ROWS = ['Show coverage', 'Show conservation']
const HINT = 'zoom in past the summary tier'

describe('the band toggles say when the summary tier has overridden them', () => {
  it('adds the hint past the floor', () => {
    const { display, view } = createMafTestEnvironment({
      summaryAdapter: { type: 'BigBedAdapter' },
    }).createDisplay()
    view.zoomTo(100)
    expect(display.coarseTierActive).toBe(true)

    const items = display.trackMenuItems()
    for (const label of BAND_ROWS) {
      expect(hintOn(items, label)).toBe(HINT)
    }
  })

  it('drops it below the floor, where the ticks do what they say', () => {
    const { display, view } = createMafTestEnvironment({
      summaryAdapter: { type: 'BigBedAdapter' },
    }).createDisplay()
    view.zoomTo(1)
    expect(display.coarseTierActive).toBe(false)

    const items = display.trackMenuItems()
    for (const label of BAND_ROWS) {
      expect(hintOn(items, label)).toBeUndefined()
    }
  })

  // A track with no summary file never enters the tier, so it never earns the
  // hint however far out it is zoomed — it gets the force-load prompt instead.
  it('never adds it to a track with no summary file', () => {
    const { display, view } = createMafTestEnvironment().createDisplay()
    view.zoomTo(400)
    const items = display.trackMenuItems()
    for (const label of BAND_ROWS) {
      expect(hintOn(items, label)).toBeUndefined()
    }
  })
})

// The right-click sort is the third row the summary tier overrides. It reads
// `rpcDataMap`, which the summary fetch clears on purpose, so past the floor it
// was enabled and silently did nothing.
describe('the right-click sort says when the summary tier has its data', () => {
  const SORT = 'Sort rows by base here'

  function contextItems(bpPerPx: number) {
    const { display, view } = createMafTestEnvironment({
      summaryAdapter: { type: 'BigBedAdapter' },
    }).createDisplay()
    view.zoomTo(bpPerPx)
    display.openContextMenu({
      clientX: 0,
      clientY: 0,
      refName: 'ctgA',
      pos: 100,
    })
    return {
      items: display.contextMenuItems(),
      coarseTierActive: display.coarseTierActive,
    }
  }

  it('hints and disables past the floor', () => {
    const { items, coarseTierActive } = contextItems(100)
    expect(coarseTierActive).toBe(true)
    expect(hintOn(items, SORT)).toBe(HINT)
    expect(disabledHintOn(items, SORT)).toBe(HINT)
  })

  it('leaves the row alone below it, where the sort has blocks to read', () => {
    const { items, coarseTierActive } = contextItems(1)
    expect(coarseTierActive).toBe(false)
    expect(hintOn(items, SORT)).toBeUndefined()
    expect(disabledHintOn(items, SORT)).toBe('Needs at least two rows to sort')
  })
})

const framesEnv = () =>
  createMafTestEnvironment({ framesAdapter: { type: 'BigBedAdapter' } })

// `zoomedToBaseLevel` reads the throttled coarse zoom, which the headless view
// only publishes when asked.
function zoomAndSettle(
  view: ReturnType<
    ReturnType<typeof createMafTestEnvironment>['createDisplay']
  >['view'],
  bpPerPx: number,
) {
  view.zoomTo(bpPerPx)
  view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
}

// The codon option is the other tick that can sit on a rendering that is not
// painting: codons only exist at base level, and `rowPlan` falls
// back to the bases without moving the tick (deliberately — a radio that
// re-picks itself as you zoom reads as the menu changing the setting behind
// your back). The two identity options have carried an explanation of their own
// swap for a while; this is the same sentence for the one that never had it.
describe('the codon row coloring says when it is out of zoom range', () => {
  const CODON = 'Codon changes (amino acids)'
  const ZOOM_HINT = 'zoom in to base level'

  it('hints while zoomed out', () => {
    const { display, view } = framesEnv().createDisplay()
    zoomAndSettle(view, 100)
    expect(display.zoomedToBaseLevel).toBe(false)
    expect(hintOn(display.trackMenuItems(), CODON)).toBe(ZOOM_HINT)
  })

  it('drops the hint at base level, where the option does what it says', () => {
    const { display, view } = framesEnv().createDisplay()
    zoomAndSettle(view, 0.5)
    expect(display.zoomedToBaseLevel).toBe(true)
    expect(hintOn(display.trackMenuItems(), CODON)).toBeUndefined()
  })

  // The option only exists where a mafFrames adapter can define a reading
  // frame, so a track without one has no row to hint on.
  it('is not offered at all without a frames adapter', () => {
    const { display, view } = createMafTestEnvironment().createDisplay()
    zoomAndSettle(view, 100)
    expect(findRow(display.trackMenuItems(), CODON)).toBeUndefined()
  })
})

// Under the X-Y plot the fill colors the bars, but a bar has no cells for the
// per-base layer to draw over, so its rows say so.
describe('the per-base rows say when the identity bar plot draws bars', () => {
  const HINT = 'the identity bar plot draws bars, not cells'

  it('hints on the per-base rows, and not the fills, while y is identity', () => {
    const { display, view } = createMafTestEnvironment().createDisplay()
    zoomPastBaseLevel(view)
    display.setYField('identity')
    const items = display.trackMenuItems()
    expect(hintOn(items, 'Every base')).toBe(HINT)
    expect(hintOn(items, 'Show mismatches')).toBe(HINT)
    expect(hintOn(items, 'Source sequence')).toBeUndefined()
    expect(hintOn(items, 'Identity to reference')).toBeUndefined()
  })

  it('is quiet with the cells drawn', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    expect(hintOn(display.trackMenuItems(), 'Every base')).toBeUndefined()
  })

  it('is quiet at base level, where the identity bar plot yields to the cells', () => {
    const { display, view } = createMafTestEnvironment().createDisplay()
    zoomAndSettle(view, 0.5)
    display.setYField('identity')
    expect(display.rowPlan.mark).toBe('rect')
    expect(hintOn(display.trackMenuItems(), 'Every base')).toBeUndefined()
  })
})

// A frames read that came to nothing changes nothing else on screen, so the
// display says why the strip or the codons are missing.
describe('a frames read that brought back nothing is reported', () => {
  const STRIP = 'Show CDS frames'
  const REGIONS = [0, 1].map(i => ({
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: i * 1000,
    end: i * 1000 + 500,
  }))
  const TOO_LARGE = { kind: 'tooLarge', bpPerPx: 1 } as const

  function framesDisplay() {
    const { display } = framesEnv().createDisplay({ regions: REGIONS })
    display.setShowFrames(true)
    return display
  }
  const land = (
    display: ReturnType<typeof framesDisplay>,
    index: number,
    outcome: Parameters<typeof stageDetailRegion>[3],
  ) => {
    stageDetailRegion(display, index, emptyMafWireRegionData(), outcome)
  }

  it('in the menu and a notice, over the size limit', () => {
    const display = framesDisplay()
    land(display, 0, { framesProblem: TOO_LARGE })
    expect(hintOn(display.trackMenuItems(), STRIP)).toBe(
      'too much frame data here, zoom in',
    )
    expect(display.liveNotices).toEqual([
      'CDS frames: too much frame data here, zoom in',
    ])
  })

  it('in the menu and a notice carrying the error, when it failed', () => {
    const display = framesDisplay()
    land(display, 0, {
      framesProblem: { kind: 'failed', error: new Error('HTTP 404') },
    })
    expect(hintOn(display.trackMenuItems(), STRIP)).toBe(
      'the frames file could not be read',
    )
    expect(display.liveNotices).toEqual([
      'CDS frames could not be read: Error: HTTP 404',
    ])
  })

  it('still, after a good batch for another region', () => {
    const display = framesDisplay()
    land(display, 0, { framesProblem: TOO_LARGE })
    land(display, 1, { frames: [] })
    expect(display.liveNotices).toHaveLength(1)
    land(display, 0, { frames: [] })
    expect(display.liveNotices).toEqual([])
  })

  it('once for a batch of regions', () => {
    const display = framesDisplay()
    land(display, 0, { framesProblem: TOO_LARGE })
    land(display, 1, { framesProblem: TOO_LARGE })
    expect(display.liveNotices).toHaveLength(1)
  })

  it('only while something draws frames', () => {
    const display = framesDisplay()
    land(display, 0, { framesProblem: TOO_LARGE })
    display.setShowFrames(false)
    expect(display.liveNotices).toEqual([])
    expect(hintOn(display.trackMenuItems(), STRIP)).toBeUndefined()
    display.setBasesField('codon')
    expect(display.liveNotices).toHaveLength(1)
  })

  it('only for a region on screen', () => {
    const display = framesDisplay()
    land(display, 0, { framesProblem: TOO_LARGE })
    land(display, 1, { frames: [] })
    display.view.zoomTo(0.1)
    display.view.centerAt(1250, 'ctgA', 1)
    expect(display.view.visibleBlocks.map(b => b.displayedRegionIndex)).toEqual(
      [1],
    )
    expect(display.liveNotices).toEqual([])
    expect(hintOn(display.trackMenuItems(), STRIP)).toBeUndefined()
    display.view.centerAt(250, 'ctgA', 0)
    expect(display.liveNotices).toHaveLength(1)
  })

  it('and not before the view is measured', () => {
    const { display } = framesEnv().createDisplay({ skipWidth: true })
    display.setShowFrames(true)
    expect(display.liveNotices).toEqual([])
  })

  it('until the data it describes is cleared', () => {
    const display = framesDisplay()
    land(display, 0, { framesProblem: TOO_LARGE })
    display.clearAllRpcData()
    expect(display.liveNotices).toEqual([])
  })
})

test('the reference row says when the samples list leaves the reference out', () => {
  const { display } = createMafTestEnvironment().createDisplay()
  display.setSamples({
    samples: ['panTro6', 'mm10'].map(name => ({ name, label: name })),
    treeNewick: undefined,
    samplesCanonical: true,
  })
  const hint = () => hintOn(display.trackMenuItems(), 'Show reference row')
  const land = (refSampleId?: string) => {
    stageDetailRegion(
      display,
      0,
      testWireRegionData(
        [
          {
            startBp: 100,
            refSeq: 'AAAA',
            rows: [{ sampleId: 'panTro6', seq: 'AAAA' }],
          },
        ],
        { coverage: emptyMafCoverage(0), refSampleId },
      ),
    )
  }
  expect(hint()).toBeUndefined()
  land()
  expect(hint()).toBe('the samples list leaves the reference out')
  land('panTro6')
  expect(hint()).toBeUndefined()
})

describe('identity says it yields to the bases at base level', () => {
  const HINT = 'zoom out past base level'

  it('hints on the Identity row and the plot type there, and not zoomed out', () => {
    const { display, view } = createMafTestEnvironment().createDisplay()
    display.setYField('identity')
    expect(display.zoomedToBaseLevel).toBe(true)
    expect(hintOn(display.trackMenuItems(), 'Identity to reference')).toBe(HINT)
    expect(
      display.trackMenuItems().map(i => 'label' in i && i.label),
    ).toContain(`Plot type — ${HINT}`)

    zoomPastBaseLevel(view)
    expect(
      hintOn(display.trackMenuItems(), 'Identity to reference'),
    ).toBeUndefined()
  })
})
