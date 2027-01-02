import { SimpleFeature } from '@jbrowse/core/util'

import {
  axisSegments,
  axisSpan,
  axisTickXs,
  axisPlacement,
  displayedRegionSpans,
} from './anchorAxis.ts'
import { laneGeometry } from './laneStack.ts'
import {
  anchorCentresOn,
  anchorSpansOn,
  decideLanesOn,
  laneFrameOn,
  laneStackOn,
  windowGroupsOn,
} from './laneStage.ts'
import { groupFeatures, laneIndelsOf } from './layoutMultiWay.ts'
import { createDisplay } from './testEnv.ts'

import type { AnchorStage } from './laneStage.ts'

// The harness displays ctgA:0..1000 and nothing else.
function pairFeature(start: number, end: number) {
  return new SimpleFeature({
    uniqueId: `${start}-${end}`,
    refName: 'ctgA',
    start,
    end,
    strand: 1,
    name: `g-${start}`,
    assemblyName: 'volvox',
    mate: {
      assemblyName: 'volvox_random',
      refName: 'ctgB',
      start: 5000 + start,
      end: 5000 + end,
      name: `m-${start}`,
    },
  })
}

test('an interval straddling the displayed region draws the half on the axis', () => {
  const view = createDisplay().lgv

  expect(view.bpToPx({ refName: 'ctgA', coord: 1500 })).toBeUndefined()

  const inside = axisSpan(view, 'ctgA', 100, 200)
  const straddling = axisSpan(view, 'ctgA', 900, 1500)
  expect(inside).toBeDefined()
  expect(straddling).toBeDefined()
  expect(straddling![1]).toBe(axisSpan(view, 'ctgA', 900, 1000)![1])
})

test('an interval no displayed region reaches has no span', () => {
  const view = createDisplay().lgv
  expect(axisSpan(view, 'ctgA', 2000, 3000)).toBeUndefined()
  expect(axisSpan(view, 'ctgZ', 100, 200)).toBeUndefined()
})

test('a group straddling the region edge keeps its anchor span and its seed', () => {
  const display = createDisplay()
  display.setFeatures([pairFeature(100, 200), pairFeature(700, 1500)])

  expect(display.groups.map(g => g.key)).toEqual(['g-100', 'g-700'])
  expect([
    ...anchorSpansOn(display.anchorStage, display.visibleGroups).keys(),
  ]).toEqual(['g-100', 'g-700'])
  expect([
    ...anchorCentresOn(display.anchorStage, display.fitGroups).keys(),
  ]).toEqual(['g-100', 'g-700'])
})

test('each displayed region spans what axisSpan maps the whole region to', () => {
  const view = createDisplay().lgv
  view.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 300, assemblyName: 'volvox' },
    {
      refName: 'ctgA',
      start: 500,
      end: 800,
      assemblyName: 'volvox',
      reversed: true,
    },
    { refName: 'ctgB', start: 0, end: 200, assemblyName: 'volvox' },
  ])
  expect(displayedRegionSpans(view, 40)).toEqual(
    view.displayedRegions.map(r =>
      axisSpan(view, r.refName, r.start, r.end, 40),
    ),
  )
})

test('an interval across two displayed regions of one refName opens a gap at the seam', () => {
  const view = createDisplay().lgv
  view.setDisplayedRegions([
    { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 400 },
    {
      assemblyName: 'volvox',
      refName: 'ctgA',
      start: 600,
      end: 1000,
      reversed: true,
    },
  ])
  const spans = axisSegments(view, 'ctgA', 300, 700).map(({ px }) => px)
  const seam = axisSpan(view, 'ctgA', 399, 400)![1]
  expect(spans).toHaveLength(2)
  expect(spans[0]![1]).toBe(seam)
  // the reversed region reads right to left from its end at the seam
  expect(spans[1]![0]).toBeGreaterThan(spans[1]![1])
  expect(Math.max(...spans[1]!)).toBeLessThanOrEqual(seam + 400 / view.bpPerPx)
})

const region = (
  start: number,
  end: number,
  { refName = 'chr1', reversed = false } = {},
) => ({ assemblyName: 'volvox', refName, start, end, reversed })
const layoutOf = (...displayedRegions: ReturnType<typeof region>[]) => ({
  displayedRegions,
  bpPerPx: 1,
  offsetPx: 0,
})
const inverted = layoutOf(
  region(0, 100),
  region(100, 200, { reversed: true }),
  region(200, 300),
)
const swapped = layoutOf(region(100, 200), region(0, 100))

test('an interval ending on an edge two regions share ends in the region it runs through', () => {
  expect(axisSpan(inverted, 'chr1', 0, 100)).toEqual([0, 100])
  expect(axisSpan(inverted, 'chr1', 100, 200)).toEqual([200, 100])
  expect(axisSpan(inverted, 'chr1', 200, 300)).toEqual([200, 300])
  expect(axisSpan(swapped, 'chr1', 50, 100)).toEqual([150, 200])
  expect(axisSpan(swapped, 'chr1', 100, 150)).toEqual([0, 50])
  expect(axisPlacement(swapped, 'chr1', 100, 400)).toMatchObject({
    start: 100,
    end: 200,
    centre: { coord: 150 },
  })
})

test('an interval over several regions reaches the last it meets, whether it ends on an edge, past it or before the first', () => {
  const gapped = layoutOf(region(0, 200), region(300, 500), region(600, 800))
  expect(axisSpan(gapped, 'chr1', 100, 600)).toEqual([100, 400])
  expect(axisSpan(gapped, 'chr1', 200, 700)).toEqual([200, 500])
  expect(
    axisSpan(layoutOf(region(100, 300), region(500, 700)), 'chr1', 50, 750),
  ).toEqual([0, 400])
})

test('an interval touching a region’s edge draws nothing in it, and one with no length draws there', () => {
  const split = layoutOf(
    region(0, 100),
    region(0, 50, { refName: 'chr2' }),
    region(100, 200),
  )
  expect(axisSegments(split, 'chr1', 90, 100)).toEqual([
    { start: 90, end: 100, px: [90, 100] },
  ])
  expect(axisSpan(split, 'chr1', 200, 210)).toBeUndefined()
  expect(axisSpan(split, 'chr1', 200, 200)).toEqual([250, 250])
})

test('a group starting on an edge two regions share, past the view’s end, keeps what is displayed', () => {
  const [group] = groupFeatures([pairFeature(100, 400)])
  const { shown } = windowGroupsOn(
    {
      layout: layoutOf(
        region(0, 100, { refName: 'ctgA' }),
        region(100, 200, { refName: 'ctgA' }),
      ),
      canon: refName => refName,
    },
    [group!],
    [{ refName: 'ctgA', start: 0, end: 200 }],
    new Map(),
  )
  expect(shown[0]!.anchor).toMatchObject({ start: 100, end: 200 })
})

test('a region shown twice ticks each copy where it draws', () => {
  const view = layoutOf(region(0, 100), region(0, 100))
  expect(axisTickXs(view, 25, [0, 200])).toEqual([
    0, 25, 50, 75, 100, 125, 150, 175,
  ])
})

test('a record across the seam of two regions of one refName pivots its lane on a displayed point', () => {
  const stage = {
    layout: {
      displayedRegions: [
        { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
        { assemblyName: 'volvox', refName: 'ctgA', start: 2000, end: 3000 },
      ],
      bpPerPx: 2.5,
      offsetPx: 0,
    },
    originPx: 0,
    width: 800,
    canon: (refName: string) => refName,
  }
  const groups = groupFeatures([
    pairFeature(200, 300),
    pairFeature(900, 2300),
    pairFeature(2600, 2700),
  ])
  const decisions = decideLanesOn(stage, {
    groups,
    assemblyNames: ['volvox_random'],
    previous: new Map(),
    openingsOf: laneIndelsOf(groups).openings,
  })
  expect(decisions.get('volvox_random')?.pivotAnchor).toEqual({
    refName: 'ctgA',
    coord: 2150,
  })
})

test('beside a forward region, a lane under a reversed one is mirrored with it', () => {
  const flippedUnder = (regionStart: number, pieces: number[]) => {
    let start = regionStart
    const groups = groupFeatures(
      pieces.map(length => {
        const at = start
        start += length
        return new SimpleFeature({
          uniqueId: `${at}`,
          syntenyId: `${at}`,
          refName: 'chr1',
          start: at,
          end: start,
          strand: 1,
          assemblyName: 'anchor',
          mate: {
            assemblyName: 'peach',
            refName: 'Pp1',
            start: 50_000 + at,
            end: 50_000 + start,
          },
        })
      }),
    )
    const stage: AnchorStage = {
      layout: layoutOf(region(0, 1000), region(2000, 3000, { reversed: true })),
      originPx: regionStart ? 1000 : 0,
      width: 1000,
      canon: refName => refName,
    }
    const decision = decideLanesOn(stage, {
      groups,
      assemblyNames: ['peach'],
      previous: new Map(),
      openingsOf: laneIndelsOf(groups).openings,
    }).get('peach')!
    return laneFrameOn(stage, decision, () => [])!.flipped
  }
  for (const pieces of [[1000], [720, 70, 70, 70, 70]]) {
    expect(flippedUnder(0, pieces)).toBe(false)
    expect(flippedUnder(2000, pieces)).toBe(true)
  }
})

test('a lane across regions facing both ways holds still while a pan moves the seam over mid-screen', () => {
  // which way the lane is drawn at each of `offsets`, each settle told the last
  const flippedOver = (
    regions: ReturnType<typeof region>[],
    offsets: number[],
    names?: (at: number) => string,
  ) => {
    const end = Math.max(...regions.map(r => r.end))
    const step = names ? 250 : 50
    const groups = groupFeatures(
      Array.from({ length: end / step }, (_, i) => {
        const start = i * step
        return new SimpleFeature({
          uniqueId: `${start}`,
          ...(names ? { name: names(start) } : { syntenyId: `${start}` }),
          refName: 'chr1',
          start,
          end: start + 40,
          strand: 1,
          assemblyName: 'anchor',
          mate: {
            assemblyName: 'peach',
            refName: 'Pp1',
            start: 50_000 + start,
            end: 50_040 + start,
          },
        })
      }),
    )
    const { openings } = laneIndelsOf(groups)
    let previous: ReturnType<typeof decideLanesOn> = new Map()
    return offsets.map(originPx => {
      const stage: AnchorStage = {
        layout: layoutOf(...regions),
        originPx,
        width: 1000,
        canon: refName => refName,
      }
      const shown = groups.filter(({ anchor }) => {
        const [a, b] = axisSpan(
          stage.layout,
          'chr1',
          anchor.start,
          anchor.end,
          originPx,
        )!
        return Math.max(a, b) > 0 && Math.min(a, b) < 1000
      })
      previous = decideLanesOn(stage, {
        groups: shown,
        assemblyNames: ['peach'],
        previous,
        openingsOf: openings,
      })
      return laneFrameOn(stage, previous.get('peach')!, () => [])!.flipped
    })
  }
  const held = (n: number) => Array.from({ length: n }, () => false)
  const seam = [region(0, 600, { reversed: true }), region(600, 5000)]
  expect(flippedOver(seam, [60, 140, 60, 140])).toEqual(held(4))

  const between = [
    region(0, 2000),
    region(2000, 4000, { reversed: true }),
    region(4000, 6000),
  ]
  const across = Array.from({ length: 21 }, (_, i) => i * 250)
  expect(flippedOver(between, across, at => `g${at}`)).toEqual(held(21))
  // a window wholly on a region facing the other way turns it
  expect(flippedOver(between, [2500, 0])).toEqual([true, false])
})

test('the anchor lane spans an interval in the order its ends are given, its rows.spans stretch included', () => {
  const [anchor] = laneStackOn(
    {
      layout: layoutOf(region(0, 1000)),
      originPx: 0,
      width: 1000,
      canon: refName => refName,
    },
    {
      assemblyNames: ['volvox'],
      groups: [],
      rowFrames: new Map(),
      contigOf: () => undefined,
      refNameAliasOf: () => undefined,
      geometry: laneGeometry(100, 1),
      anchorSpan: { refName: 'chr1', start: 200, end: 800 },
    },
  ).lanes
  expect(anchor!.spanOf('chr1', 100, 500)).toEqual([200, 500])
  expect(anchor!.spanOf('chr1', 500, 100)).toEqual([500, 200])
})
