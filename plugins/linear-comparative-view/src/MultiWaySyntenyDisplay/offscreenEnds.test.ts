import { createElement } from 'react'

import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { act, render } from '@testing-library/react'
import { when } from 'mobx'

import { NO_OPS } from './alignmentOps.ts'
import LaneUnelectedMarks from './components/LaneUnelectedMarks.tsx'
import { offscreenEndsOf } from './offscreenEnds.ts'
import { createDisplayWithSession } from './testEnv.ts'

import type { Lane } from './laneStack.ts'

const B = 'volvox_random'
const C = 'volvox_ins'
const TRANS_COLOR = '#9acd32'

interface Row {
  id: string
  start: number
  bp?: number
  lane?: string
  mateRef?: string
  mateStart: number
  kind?: string
  name?: string
}

function record(
  { id, start, bp = 40, lane = B, mateRef, mateStart, kind, name }: Row,
  refName = 'ctgA',
) {
  return new SimpleFeature({
    uniqueId: id,
    ...(name ? { name } : {}),
    ...(kind ? { kind } : {}),
    refName,
    start,
    end: start + bp,
    strand: 1,
    mate: {
      assemblyName: lane,
      refName: mateRef ?? (lane === B ? 'ctgB' : 'ctgC'),
      start: mateStart,
      end: mateStart + bp,
    },
  })
}

// what puts each lane on its contig, across the whole window
const PLACED: Row[] = [
  { id: 'b', start: 0, bp: 1000, mateStart: 0, kind: 'SYN' },
  { id: 'c', start: 0, bp: 1000, lane: C, mateStart: 0, kind: 'SYN' },
]

type Display = ReturnType<typeof createDisplayWithSession>['display']

function landLinks(display: Display, links: Row[]) {
  const specs = display.laneLinksFetchSpecs
  display.setLaneLinks(
    new Map(
      specs.map(({ lane, key }) => [
        lane,
        {
          key,
          ops: NO_OPS,
          links: links.map(r => record({ lane: C, ...r }, 'ctgB')),
        },
      ]),
    ),
    specs,
    display.anchorAssemblyName,
  )
}

async function shown(
  rows: Row[],
  {
    field = 'kind',
    links = [] as Row[],
    placed = PLACED,
    reversed = false,
  } = {},
) {
  const { display } = createDisplayWithSession({
    syntenyAdapter: {
      type: 'MCScanBlocksAdapter',
      attributeColumns: ['kind'],
    },
    trackAssemblyNames: ['volvox', B, C],
    geneTracks: [],
    rpc: () => new Promise(() => {}),
  })
  display.lgv.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox', reversed },
  ])
  display.lgv.showAllRegions()
  setConf(display, ['ribbons', 'encoding', 'color'], {
    field,
    scale: { domain: ['SYN', 'TRANS'], range: ['#cccccc', TRANS_COLOR] },
  })
  display.setFeatures([...placed, ...rows].map(r => record(r)))
  await when(() => display.laneDecisions.get(C) !== undefined, {
    timeout: 5000,
  })
  landLinks(display, links)
  return display
}

const AWAY: Row = {
  id: 'away',
  start: 300,
  mateRef: 'ctgZ',
  mateStart: 5000,
  kind: 'TRANS',
}

const idsOf = (display: Awaited<ReturnType<typeof shown>>) =>
  display.offscreenEnds.map(e => e.record.id())

test('an alignment to another contig is marked on the anchor, over its own bases', async () => {
  const display = await shown([AWAY])
  expect(idsOf(display)).toEqual(['away'])
  const [end] = display.offscreenEnds
  const anchor = display.laneStack.lanes[0]!
  expect([end!.x1, end!.x2]).toEqual(anchor.spanOf('ctgA', 300, 340))
  expect(end!.top).toBe(anchor.glyphTop + display.laneStack.glyphHeight)
})

test('one with a ribbon in view has no mark, and one past the lane window on its own contig has', async () => {
  const display = await shown([
    { id: 'near', start: 300, mateStart: 600, kind: 'TRANS' },
    { id: 'far', start: 400, mateStart: 9_000_000, kind: 'TRANS' },
  ])
  expect(idsOf(display)).toEqual(['far'])
})

test('between two mate lanes the upper one is marked', async () => {
  const display = await shown([], {
    links: [
      { id: 'link', start: 500, mateRef: 'ctgZ', mateStart: 0, kind: 'TRANS' },
    ],
  })
  expect(idsOf(display)).toEqual(['link'])
  expect(display.offscreenEnds[0]!.row).toBe(1)
})

test('ribbons colored by strand, or by nothing, mark none', async () => {
  const display = await shown([AWAY], { field: 'strand' })
  expect(display.offscreenEnds).toEqual([])
})

test('a gene-pair source keeps its grey ticks alone', async () => {
  const display = await shown([{ ...AWAY, name: 'g' }], {
    placed: PLACED.map(r => ({ ...r, name: r.id })),
  })
  expect(display.offscreenEnds).toEqual([])
  expect(display.unelectedLanes.length).toBeGreaterThan(0)
})

test('ribbons.filter and offscreen.show both leave marks out', async () => {
  const display = await shown([AWAY])
  setConf(display, ['ribbons', 'filter'], [{ field: 'length', gte: 100 }])
  expect(display.offscreenEnds).toEqual([])
  setConf(display, ['ribbons', 'filter'], [])
  expect(idsOf(display)).toEqual(['away'])
  display.setOffscreenDrawn(false)
  expect(display.offscreenEnds).toEqual([])
})

test('marks that would cover over a quarter of the edge are left out, and overlapping ones count once', async () => {
  const many = (step: number) =>
    Array.from({ length: 20 }, (_, i) => ({
      ...AWAY,
      id: `m${i}`,
      start: i * step,
    }))
  expect((await shown(many(45))).offscreenEnds).toEqual([])
  expect((await shown(many(1))).offscreenEnds).toHaveLength(20)
})

test('a mark is drawn in its category color, and a hover names where the other end is', async () => {
  const display = await shown([AWAY])
  const [box] = display.offscreenEndBoxes
  expect(box!.color & 0xffffff).toBe(0x32cd9a)
  const hit = display.hitTest(
    box!.x + box!.width / 2,
    box!.y + 1 - display.scrollTop,
  )
  expect(hit?.feature.id()).toBe('away')
  expect(hit?.label).toContain('ctgZ:5,001-5,040, not in view')
  expect(hit?.label).toContain('TRANS')
  expect(display.hitTest(box!.x - 20, box!.y + 1)?.feature.id()).not.toBe(
    'away',
  )
})

test('a mark narrower than it can be seen is widened about its middle', async () => {
  const display = await shown([{ ...AWAY, bp: 1 }])
  const [box] = display.offscreenEndBoxes
  expect(box!.width).toBeGreaterThanOrEqual(2.5)
})

test('the key explains a mark only while one is drawn', async () => {
  const ids = (d: Awaited<ReturnType<typeof shown>>) =>
    d.colorScales.map(s => s.id)
  const marked = await shown([AWAY])
  expect(ids(marked).filter(id => id !== 'lane-sequence')).toEqual([
    'ribbons',
    'offscreen-ends',
  ])
  // no ribbon has the color, so the marks alone put it in the key
  const ribbons = marked.colorScales.find(s => s.id === 'ribbons')
  expect(
    ribbons?.kind === 'categorical' && ribbons.entries.map(e => e.value),
  ).toContain('TRANS')
  expect(ids(await shown([]))).not.toContain('offscreen-ends')
})

test('marks are painted for a lane pair whose alignments land after the first paint', async () => {
  const display = await shown([AWAY])
  let painted: string[] = []
  const ctx = {
    setTransform() {},
    clearRect() {
      painted = []
    },
    fillStyle: '',
    fillRect() {
      painted.push(this.fillStyle)
    },
  }
  const getContext = jest
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation(
      (() => ctx) as unknown as HTMLCanvasElement['getContext'],
    )
  render(createElement(LaneUnelectedMarks, { model: display }))
  expect(painted).toEqual([TRANS_COLOR])
  act(() => {
    landLinks(display, [
      { id: 'link', start: 500, mateRef: 'ctgZ', mateStart: 0, kind: 'TRANS' },
    ])
  })
  expect(painted).toEqual([TRANS_COLOR, TRANS_COLOR])
  getContext.mockRestore()
})

test('two mate lanes whose ribbon runs off screen have no mark as well', async () => {
  const display = await shown([], {
    links: [{ id: 'link', start: 500, mateStart: 1400, kind: 'TRANS' }],
  })
  const lower = display.laneStack.lanes[2]!
  expect(Math.min(...lower.spanOf('ctgC', 1400, 1440)!)).toBeGreaterThan(
    display.canvasWidthPx,
  )
  expect(display.offscreenEnds).toEqual([])
})

test('marks stand clear of gene names, under a lane that has genes alone', () => {
  const lane = (assemblyName: string, isAnchor: boolean, glyphTop: number) =>
    ({
      assemblyName,
      isAnchor,
      glyphTop,
      layerTop: glyphTop,
      frame: {},
      canon: (r: string) => r,
      spanOf: (r: string) => (r === 'ctgA' ? [10, 20] : undefined),
    }) as unknown as Lane
  const top = (namesPx: number) =>
    offscreenEndsOf({
      stack: {
        lanes: [lane('volvox', true, 0), lane(B, false, 100)],
        glyphHeight: 20,
        bandHeight: 40,
      },
      anchorRecords: [record(AWAY)],
      laneLinks: new Map(),
      namesPxOf: () => namesPx,
      width: 800,
      field: 'kind',
      ribbonColor: 'grey',
      attributeRanges: {
        kind: { labels: ['TRANS'], colors: {} },
      },
      opacity: {},
      filter: [],
    })[0]!.top
  expect(top(0)).toBe(20)
  expect(top(12)).toBe(32)
})

test('a reversed region and a scrolled stack keep a mark over its bases and under the pointer', async () => {
  const middleOf = (d: Display) => {
    const box = d.offscreenEndBoxes[0]!
    return box.x + box.width / 2
  }
  expect(middleOf(await shown([AWAY]))).toBeLessThan(400)
  const display = await shown([AWAY], { reversed: true })
  expect(middleOf(display)).toBeGreaterThan(400)
  display.setHeight(60)
  display.setScrollTop(5)
  expect(display.scrollTop).toBe(5)
  const { y } = display.offscreenEndBoxes[0]!
  const hit = display.hitTest(middleOf(display), y + 1 - 5)
  expect(hit?.feature.id()).toBe('away')
})

test('the SVG export draws each mark, two at one place included', async () => {
  const errors = jest.spyOn(console, 'error').mockImplementation(() => {})
  const { display } = createDisplayWithSession({
    syntenyAdapter: {
      type: 'MCScanBlocksAdapter',
      attributeColumns: ['kind'],
    },
    geneTracks: [],
  })
  setConf(display, ['ribbons', 'encoding', 'color'], { field: 'kind' })
  // the harness's empty fetch would wipe features set before it lands
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures(
    [PLACED[0]!, AWAY, { ...AWAY, id: 'twin', mateStart: 8000 }].map(r =>
      record(r),
    ),
  )
  await when(() => display.svgReady && display.offscreenEnds.length === 2, {
    timeout: 5000,
  })
  const { container } = render(
    createElement('svg', {}, await display.renderSvg()),
  )
  expect(
    container.querySelectorAll('[data-testid="multiway-offscreen-end"]'),
  ).toHaveLength(2)
  expect(errors.mock.calls.flat().join(' ')).not.toContain('same key')
  errors.mockRestore()
})
