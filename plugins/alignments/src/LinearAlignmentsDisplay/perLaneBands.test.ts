import { namesToBlock } from '@jbrowse/alignments-core'
import { SAM_FLAG_PAIRED } from '@jbrowse/cigar-utils'
import {
  axisGutterLeft,
  axisGutterWidth,
  rightAxisStackInsets,
} from '@jbrowse/display-ui'
import { SCALE_TYPE_LOG } from '@jbrowse/render-core/scoreScale'
import { pointRowYPx, pointYPx } from '@jbrowse/render-core/shaders/pointMark'

import { nextRefsToTable } from '../shared/readNextRefs.ts'
import { ARC_BAND_INSET_PX, arcBandScale } from './renderers/arcMarks.ts'
import {
  createTestAlignmentsDisplay,
  makeEmptyPileupData,
  oneReadWithMate as oneRead,
} from './testUtils.ts'

import type { WorkerPileupData } from '../RenderAlignmentDataRPC/types.ts'

// The second lane's record identity. A read id names one record in one lane, so
// two lanes holding the SAME one is a state production cannot reach — and the
// arc pass, which buckets every lane's reads under one QNAME before chaining,
// reads it as one molecule split across the two.
const LANE_B = { key: 'r1', name: 'readB' }

// `n` reads stacked at one position, so the lane lays out exactly `n` rows —
// enough of them that the fit pitch lands under the Normal cap and a change in
// the budget is visible in it. `mateBp` pairs the FIRST read, which is all
// `computeArcsFromPileupData` needs to give the lane an arc.
function stackedLane(
  n: number,
  mateBp: number | undefined,
  tag: string,
): WorkerPileupData {
  const positions = new Uint32Array(n * 2)
  for (let i = 0; i < n; i++) {
    positions[i * 2] = 1000
    positions[i * 2 + 1] = 1100
  }
  const paired = (i: number) => mateBp !== undefined && i === 0
  return {
    ...makeEmptyPileupData(),
    readKeys: Array.from({ length: n }, (_, i) => `${tag}r${i}`),
    ...namesToBlock(Array.from({ length: n }, (_, i) => `${tag}read${i}`)),
    readPositions: positions,
    readFlags: Uint16Array.from(
      Array.from({ length: n }, (_, i) => (paired(i) ? SAM_FLAG_PAIRED : 0)),
    ),
    readMapqs: new Uint8Array(n),
    readStrands: new Int8Array(n).fill(1),
    readInsertSizes: new Float32Array(n).fill(500),
    readPairOrientations: new Uint8Array(n).fill(1),
    ...nextRefsToTable(
      Array.from({ length: n }, (_, i) => (paired(i) ? 'ctgA' : '')),
    ),
    readNextPositions: Uint32Array.from(
      Array.from({ length: n }, (_, i) => (paired(i) ? mateBp! : 0)),
    ),
  }
}

import type { YAxis } from '@jbrowse/display-ui'
import type { ValueScale } from '@jbrowse/wiggle-core'

type Lane = { key: string; label: string; data: WorkerPileupData }

// The per-lane band decision is exercised through the actual `arcsByGroup` →
// `sections` chain rather than by calling `computeStackedSections` directly
// (sectionLayout.test.ts covers the pure function).
function connectionsConfig(
  mark: 'link' | 'rule',
  placement: 'above' | 'below' | 'overlay',
  rest: Record<string, unknown> = {},
) {
  return {
    ...rest,
    readConnections: { show: true, mark: { type: mark }, placement },
  }
}

function laneDisplay(groups: Lane[], config: Record<string, unknown> = {}) {
  console.warn = jest.fn()
  return createTestAlignmentsDisplay({
    config,
    regions: [{ groups }],
  }).display
}

// Two lanes, only the second holding a pair, with below-mode arcs on so the band
// is a reserved strip rather than a coverage overlay.
function twoLanes() {
  return {
    display: laneDisplay(
      [
        { key: 'notsplit', label: 'Not split', data: oneRead() },
        { key: 'split', label: 'Split (SA)', data: oneRead(2000, LANE_B) },
      ],
      connectionsConfig('link', 'below'),
    ),
  }
}

test('only the lane with arcs reserves the arc band', () => {
  const { display } = twoLanes()
  const layout = display.sections
  const sections = layout.sections
  expect(
    sections.map(s => [s.groupKey, s.bands.reserved.readConnections > 0]),
  ).toEqual([
    ['notsplit', false],
    ['split', true],
  ])
  // The arc-less lane's pileup starts right at its coverage bottom; the lane
  // with arcs is pushed down by the whole band.
  const [notsplit, split] = sections
  expect(notsplit!.pileupTop - notsplit!.sectionTop).toBe(
    display.coverageHeight,
  )
  expect(split!.pileupTop - split!.sectionTop).toBe(
    display.coverageHeight + display.readConnectionsHeight,
  )
})

test('the reserved band tracks the arc feed, not just the setting', () => {
  const { display } = twoLanes()
  const withArcs = display.sections.contentHeight
  // Same reads, but now nothing pairs => neither lane has an arc to draw, so
  // both strips go away and the whole stack shortens by one band.
  display.setRpcData(
    0,
    {
      groups: [
        { key: 'notsplit', label: 'Not split', data: oneRead() },
        { key: 'split', label: 'Split (SA)', data: oneRead(undefined, LANE_B) },
      ],
    },
    display.view.displayedRegions[0]!,
  )
  const layout = display.sections
  expect(
    layout.sections.every(s => s.bands.reserved.readConnections === 0),
  ).toBe(true)
  expect(display.sections.contentHeight).toBe(
    withArcs - display.readConnectionsHeight,
  )
})

test('turning read connections off drops the band from the lane that had one', () => {
  const { display } = twoLanes()
  const withArcs = display.sections.contentHeight
  display.setDrawnReadConnections('off')
  // Connections are an rpcProps setting — the worker skips the per-read SA tag
  // walk when they are off — so toggling drops the fetched data. Re-seed it
  // here, standing in for the refetch, since what this test is about is the
  // band the layout reserves rather than the invalidation.
  display.setRpcData(
    0,
    {
      groups: [
        { key: 'notsplit', label: 'Not split', data: oneRead() },
        { key: 'split', label: 'Split (SA)', data: oneRead(2000, LANE_B) },
      ],
    },
    display.view.displayedRegions[0]!,
  )
  const layout = display.sections
  expect(
    layout.sections.every(s => s.bands.reserved.readConnections === 0),
  ).toBe(true)
  expect(display.sections.contentHeight).toBe(
    withArcs - display.readConnectionsHeight,
  )
})

// Arc strips are reserved PER SECTION, so a grouped read cloud has one band per
// lane — and the ruler that labels the |TLEN| axis has to have one per lane too.
// It did not: `insertSizeTicks` built a single bar from
// the display-wide arc band input, a section-RELATIVE band, and both hosts
// placed it at content y 0. The values were right for every lane (the domain is
// pooled across groups by `arcsYDomainBp`) but only the first lane's band had
// anything beside it. The insert-size scale now lists a band per lane.
describe('the read cloud rules every lane that reserves an arc band', () => {
  // Both lanes carrying a pair, so both reserve a band. Read cloud rather than
  // arc mode, since only read cloud puts |TLEN| on the axis at all.
  function twoCloudLanes() {
    return {
      display: laneDisplay(
        [
          { key: 'a', label: 'Lane A', data: oneRead(2000) },
          { key: 'b', label: 'Lane B', data: oneRead(3000, LANE_B) },
        ],
        connectionsConfig('rule', 'below'),
      ),
    }
  }

  // The insert-size scale the display declares, as the chrome places it: one
  // band per lane that reserves an arc band, in stacking order.
  const tlen = (display: { valueScales: ValueScale[] }) =>
    display.valueScales.find(s => s.caption === 'TLEN')

  test('one band per banded lane, in lane order', () => {
    const { display } = twoCloudLanes()
    const layout = display.sections
    expect(
      layout.sections.every(s => s.bands.reserved.readConnections > 0),
    ).toBe(true)
    expect(tlen(display)?.bandTops).toHaveLength(2)
  })

  test('each band sits on its own lane’s arc band, in content space', () => {
    const { display } = twoCloudLanes()
    const bands = display.renderSections
    const scale = tlen(display)!
    // Below mode hangs the band from its top, so the baseline tick (value 1,
    // log fraction 0) lands an inset below it — where the bars plotting it
    // sit — and each band's top is its lane's own.
    expect(scale.ticks!.items[0]!.value).toBe(1)
    expect(scale.ticks!.items[0]!.y).toBe(ARC_BAND_INSET_PX)
    expect(scale.bandTops).toEqual(bands.map(b => b.arcBand?.top))
  })

  test('the second lane’s band is genuinely lower than the first', () => {
    // The regression this exists for: one bar for the whole track put every
    // section's ticks at the first section's band.
    const { display } = twoCloudLanes()
    const [a, b] = tlen(display)!.bandTops!
    expect(b).toBeGreaterThan(a!)
  })

  test('a lane with no arc band gets no band', () => {
    // Same gate the renderers use to skip the pass: no arcs, no band, so
    // nothing to label. Lane A pairs, lane B does not.
    const display = laneDisplay(
      [
        { key: 'a', label: 'Lane A', data: oneRead(2000) },
        { key: 'b', label: 'Lane B', data: oneRead(undefined, LANE_B) },
      ],
      connectionsConfig('rule', 'below'),
    )
    const bands = display.renderSections
    expect(tlen(display)?.bandTops).toEqual([bands[0]!.arcBand?.top])
  })

  test('a cloud heading a later lane keeps its axis clear of the lane chips', () => {
    const display = laneDisplay(
      [
        { key: 'a', label: 'Lane A', data: oneRead() },
        { key: 'b', label: 'Lane B', data: oneRead(2000, LANE_B) },
      ],
      connectionsConfig('rule', 'above'),
    )
    expect(display.bandChips.heading.get(1)?.band).toBe('readConnections')
    expect(tlen(display)?.side).toBe('right')
  })

  test('arc mode has no |TLEN| axis to rule', () => {
    const { display } = twoCloudLanes()
    display.setDrawnReadConnections('link')
    expect(tlen(display)).toBeUndefined()
  })
})

// The ungrouped sticky band and the fit row budget both read the lanes' own
// band stacks, so with connections on and nothing paired neither spends a
// strip no lane draws in.
describe('the sticky band and the fit budget follow the lanes', () => {
  function ungrouped(mateBp?: number) {
    return laneDisplay(
      [{ key: '', label: '', data: oneRead(mateBp) }],
      connectionsConfig('link', 'below'),
    )
  }

  test('an unpaired ungrouped pileup reserves no arc strip', () => {
    const display = ungrouped()
    expect(display.sections.sections[0]!.bands.reserved.readConnections).toBe(0)
    expect(display.stickyBandHeight).toBe(display.coverageHeight)
  })

  test('a paired ungrouped pileup reserves it', () => {
    const display = ungrouped(2000)
    expect(
      display.sections.sections[0]!.bands.reserved.readConnections,
    ).toBeGreaterThan(0)
    expect(display.stickyBandHeight).toBe(
      display.coverageHeight + display.readConnectionsHeight,
    )
  })

  // `fitGroupMaxRows` subtracts each lane's band stack
  // before dividing the viewport into rows. With no lane paired, connections on
  // has exactly as much room for rows as connections off.
  test('the fit row budget spends nothing on a strip no lane has', () => {
    const seedTwoUnpairedLanes = (show: boolean) =>
      laneDisplay(
        [
          { key: '+', label: 'Forward strand', data: oneRead() },
          {
            key: '-',
            label: 'Reverse strand',
            data: oneRead(undefined, LANE_B),
          },
        ],
        {
          readConnections: { show, mark: { type: 'link' }, placement: 'below' },
        },
      )
    const on = seedTwoUnpairedLanes(true)
    const off = seedTwoUnpairedLanes(false)
    for (const display of [on, off]) {
      expect(
        display.sections.sections.map(s => s.bands.reserved.readConnections),
      ).toEqual([0, 0])
    }
    expect(on.stickyBandHeight).toBe(off.stickyBandHeight)
    expect(on.fittedFeatureHeight).toBe(off.fittedFeatureHeight)
    expect(on.sections.contentHeight).toBe(off.sections.contentHeight)
  })

  // And the half above leaves open: the budget is a SUM over the lanes, not one
  // lane's answer times the lane count. `computeStackedSections` reserves the
  // strip per lane, so a stack where only one lane pairs draws one strip — and a
  // budget charging every lane for it withholds the others' worth of viewport
  // from the rows, which is dead space at the bottom of a mode whose whole
  // promise is filling the display.
  test('a strip one lane of two has is charged once, not twice', () => {
    const seed = (secondLaneMate: number | undefined) =>
      laneDisplay(
        [
          {
            key: '+',
            label: 'Forward strand',
            data: stackedLane(20, 2000, 'a'),
          },
          {
            key: '-',
            label: 'Reverse strand',
            data: stackedLane(20, secondLaneMate, 'b'),
          },
        ],
        connectionsConfig('link', 'below'),
      )
    const bothPaired = seed(3000)
    const onePaired = seed(undefined)
    // The premise: two strips drawn against one.
    expect(
      bothPaired.sections.sections.map(
        s => s.bands.reserved.readConnections > 0,
      ),
    ).toEqual([true, true])
    expect(
      onePaired.sections.sections.map(
        s => s.bands.reserved.readConnections > 0,
      ),
    ).toEqual([true, false])
    // So the lane without one hands its strip's height back to the rows. Both
    // stacks have the same 40 rows, so the pitch grows by exactly the strip
    // spread over them.
    const rows = 40
    expect(onePaired.fittedFeatureHeight).toBeCloseTo(
      bothPaired.fittedFeatureHeight + onePaired.readConnectionsHeight / rows,
      6,
    )
  })
})

function withCoverage(data: WorkerPileupData): WorkerPileupData {
  return {
    ...data,
    coverageDepths: new Float32Array(10_000).fill(20),
    coverageMaxDepth: 20,
    coverageStartPos: 0,
  }
}

// Overlay mode draws the read cloud over the coverage histogram, so its TLEN axis
// rules the coverage axis's rows, and the lane chips put both on the right.
test('overlay-mode read cloud beside the lane chips draws its axis beside the coverage axis', () => {
  const display = laneDisplay(
    [
      { key: 'a', label: 'Lane A', data: withCoverage(oneRead(2000)) },
      { key: 'b', label: 'Lane B', data: withCoverage(oneRead(3000, LANE_B)) },
    ],
    connectionsConfig('rule', 'overlay'),
  )
  const axes = display.axes
  expect(axes.map(a => [a.caption === 'TLEN', a.side])).toEqual([
    [false, 'right'],
    [true, 'right'],
  ])
  expect(axes[0]!.bandTops).toEqual(axes[1]!.bandTops)
  const insets = rightAxisStackInsets(axes)
  const [coverageLeft, tlenLeft] = axes.map((a, i) =>
    axisGutterLeft(a, 800, insets[i]!),
  )
  expect(tlenLeft! + axisGutterWidth(axes[1]!)).toBeLessThanOrEqual(
    coverageLeft!,
  )
})

// The read cloud's ruler marks the band that parts short, normal and long
// pairs, so a bar's height says which side of it the pair is on.
describe('the read cloud rules the normal insert range', () => {
  // The one pair's |TLEN| is 500, so each band leaves it outside, where the
  // cloud draws it rather than hiding it as an ordinary pair.
  function cloud(
    placement: 'overlay' | 'below',
    band?: { lower: number; upper: number },
    displayConfig?: Record<string, unknown>,
  ) {
    const data = oneRead(2000)
    return laneDisplay(
      [
        {
          key: 'a',
          label: 'Lane A',
          data: band ? { ...data, insertSizeStats: band } : data,
        },
      ],
      connectionsConfig('rule', placement, displayConfig),
    )
  }
  const tlenAxis = (display: { axes: YAxis[] }) =>
    display.axes.find(a => a.caption === 'TLEN')

  test('a line at each end of the sampled band', () => {
    const display = cloud('below', { lower: 100, upper: 400 })
    expect(tlenAxis(display)?.rules?.map(r => r.value)).toEqual([100, 400])
  })

  test('no band, no lines', () => {
    expect(tlenAxis(cloud('below'))?.rules ?? []).toEqual([])
  })

  test('a pinned band wins over the sampled one', () => {
    const display = cloud(
      'below',
      { lower: 100, upper: 400 },
      { normalInsertSize: { min: 120, max: 450 } },
    )
    expect(tlenAxis(display)?.rules?.map(r => r.value)).toEqual([120, 450])
  })

  test('a band end past the tallest bar draws no line', () => {
    const display = cloud('below', { lower: 600, upper: 5000 })
    expect(tlenAxis(display)?.ruleMarks?.map(m => m.value)).toEqual([600])
  })

  // The chrome's line against the bar the point mark plots at the same
  // |TLEN|, through the band scale the renderer reads.
  test.each(['overlay', 'below'] as const)(
    '%s: each line lies on the bars at its |TLEN|',
    placement => {
      const display = cloud(placement, { lower: 100, upper: 400 })
      const axis = tlenAxis(display)!
      const scale = arcBandScale(
        { height: axis.height, down: placement === 'below' },
        1,
        display.arcsYDomainBp,
      )
      const barY = (tlen: number) =>
        pointRowYPx(
          0,
          scale.reachPx,
          scale.reverse ? 1 : 0,
          pointYPx(
            tlen,
            scale.domain![0],
            scale.domain![1],
            scale.reachPx,
            SCALE_TYPE_LOG,
            scale.insetPx,
            1,
          ),
        )
      expect(axis.ruleMarks?.map(m => m.y)).toEqual([barY(100), barY(400)])
    },
  )
})
