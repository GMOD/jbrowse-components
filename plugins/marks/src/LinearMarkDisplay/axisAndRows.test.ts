import { setConf } from '@jbrowse/core/configuration'
import { bandChipRowWidth } from '@jbrowse/display-kit/groupLabelStyle'
import { rowSlot } from '@jbrowse/render-core/marks'

import {
  REGION,
  createTestEnvironment,
  createLoadedDisplay,
  features,
  workerResult,
} from './testEnv.ts'

test('a link standing at a y folds into the axis whichever side its far foot lies', () => {
  const { display, view } = createTestEnvironment({
    marks: [
      {
        mark: { type: 'link', interpolate: 'linear' },
        encoding: { y: 'score', x2: { refName: 'chrom2', pos: 'start2' } },
      },
    ],
  }).createDisplay()
  const feats = features([
    { start: 5000, end: 5001, chrom2: 'ctgA', start2: 7000, score: 1 },
    { start: 6000, end: 6001, chrom2: 'ctgA', start2: 200, score: 50 },
    { start: 6500, end: 6501, chrom2: 'ctgB', start2: 100, score: 80 },
  ])
  display.setRpcData(0, workerResult(display, feats), REGION)
  view.navTo({ refName: 'ctgA', start: 5500, end: 7000 })
  expect(display.domain![1]).toBeGreaterThanOrEqual(80)
})

test('a link crossing the screen between two other sequences holds the axis, both feet off it', () => {
  const contig = (refName: string) => ({ ...REGION, refName })
  const link = (start: number, chrom2: string, start2: number, score: number) =>
    features([{ start, end: start + 1, chrom2, start2, score }])
  const { display, view } = createLoadedDisplay({
    config: {
      marks: [
        {
          mark: 'link',
          encoding: { y: 'score', x2: { refName: 'chrom2', pos: 'start2' } },
        },
      ],
    },
    regions: [
      { ...contig('ctgA'), features: link(9500, 'ctgC', 500, 80) },
      { ...contig('ctgB'), features: link(1000, 'ctgB', 1200, 10) },
      { ...contig('ctgC'), features: link(500, 'ctgA', 9500, 80) },
      { ...contig('ctgD'), features: link(9000, 'ctgD', 9200, 300) },
    ],
  })
  view.navTo({ refName: 'ctgB', start: 0, end: 5000 })
  expect(display.domain).toEqual([0, 80])
  view.navTo({ refName: 'ctgD', start: 0, end: 5000 })
  expect(display.domain).toBeUndefined()
})

test('a link whose stroke alone reaches the canvas trains the axis', () => {
  // 800 px over bp 1000-1800, so a bp reads as its px plus 1000: the first
  // pair's near foot is a px off the left edge, where its 2 px stroke still
  // inks the canvas, and the second's is five px off, where nothing of it does
  const { display, view } = createLoadedDisplay({
    config: {
      marks: [
        {
          mark: 'link',
          encoding: { y: 'score', x2: { refName: 'chrom2', pos: 'start2' } },
        },
      ],
    },
    regions: [
      {
        ...REGION,
        features: features([
          { start: 998, end: 999, chrom2: 'ctgA', start2: 999, score: 10 },
          { start: 994, end: 995, chrom2: 'ctgA', start2: 995, score: 80 },
        ]),
      },
    ],
  })
  view.navTo({ refName: 'ctgA', start: 1000, end: 1800 })
  expect(display.domain).toEqual([0, 10])
})

test('a region split on the outgoing rows field leaves the axis and the row list with its instances', () => {
  const { display } = createTestEnvironment({
    marks: [{ mark: 'bar', encoding: { y: 'score' } }],
    rows: { field: 'source' },
  }).createDisplay()
  display.setRpcData(
    0,
    workerResult(
      display,
      features([
        { source: 'a', type: 'x', start: 0, end: 100, score: 4 },
        { source: 'b', type: 'y', start: 200, end: 300, score: 1000 },
      ]),
    ),
    REGION,
  )
  expect(display.domain![1]).toBeGreaterThanOrEqual(1000)
  expect(display.drawnRows.map(r => r.name)).toEqual(['a', 'b'])
  setConf(display.conf, ['rows', 'field'], 'type')
  const { rowTable } = display.renderState
  const drawn = [...display.rpcDataMap.values()]
    .flatMap(r => r.layers)
    .reduce(
      (n, l) =>
        n +
        [...l.x.keys()].filter(i => rowSlot(l.row, i, rowTable) !== undefined)
          .length,
      0,
    )
  expect(drawn).toBe(0)
  expect(display.drawnRows).toEqual([])
  expect(display.domain).toBeUndefined()
})

test('a log axis under bars is not pulled toward an origin it cannot reach', () => {
  const domainOf = (mark: string) => {
    const { display } = createLoadedDisplay({
      config: {
        marks: [{ mark, encoding: { y: 'score' } }],
        encoding: { y: { scale: { type: 'log' } } },
      },
      regions: [
        {
          ...REGION,
          features: features([
            { start: 0, end: 100, score: 0.002 },
            { start: 200, end: 300, score: 0.5 },
          ]),
        },
      ],
    })
    return display.domain!
  }
  expect(domainOf('bar')).toEqual(domainOf('point'))
  expect(domainOf('bar')[0]).toBeLessThanOrEqual(0.002)
})

test('hiding a section leaves a log stroke width scale over the positive values it strokes', () => {
  const { display } = createLoadedDisplay({
    config: {
      marks: [
        {
          mark: 'link',
          encoding: {
            x2: 'end',
            strokeWidth: { field: 'score', scale: { type: 'log' } },
          },
        },
      ],
      facet: 'kind',
    },
    regions: [
      {
        ...REGION,
        features: features([
          { kind: 'a', start: 100, end: 900, score: 0 },
          { kind: 'a', start: 200, end: 800, score: 5 },
          { kind: 'a', start: 300, end: 700, score: 50 },
          { kind: 'b', start: 400, end: 600, score: 500 },
        ]),
      },
    ],
  })
  expect(display.sizeScales[0]!.domain).toEqual([5, 500])
  display.hideGroup('b')
  expect(display.sizeScales[0]!.domain).toEqual([5, 50])
})

describe('prefersOffset', () => {
  const BAR = [{ mark: 'bar', encoding: { y: 'score' } }]
  const AXIS_OFF = { encoding: { y: { axis: { show: false } } } }

  function offsetBeforeAndAfterData(displayConfig: Record<string, unknown>) {
    const { display } = createTestEnvironment(displayConfig).createDisplay()
    const before = { offset: display.prefersOffset, axes: display.axes.length }
    display.setRpcData(
      0,
      workerResult(
        display,
        features([
          { source: 'a', kind: 'k1', start: 0, end: 100, score: 4 },
          { source: 'b', kind: 'k2', start: 200, end: 300, score: 1000 },
        ]),
      ),
      REGION,
    )
    const after = { offset: display.prefersOffset, axes: display.axes.length }
    return { before, after }
  }

  test('offsets a valued plot before its axis exists', () => {
    expect(offsetBeforeAndAfterData({ marks: BAR })).toEqual({
      before: { offset: true, axes: 0 },
      after: { offset: true, axes: 1 },
    })
  })

  test('overlaps a valued plot whose axis is hidden', () => {
    const { before, after } = offsetBeforeAndAfterData({
      marks: BAR,
      ...AXIS_OFF,
    })
    expect(before.offset).toBe(false)
    expect(after).toEqual({ offset: false, axes: 1 })
  })

  test('overlaps marks that stand at no value, which never draw an axis', () => {
    expect(offsetBeforeAndAfterData({ marks: [{ mark: 'rect' }] })).toEqual({
      before: { offset: false, axes: 0 },
      after: { offset: false, axes: 0 },
    })
  })

  test('offsets rows and facet sections with the axis hidden', () => {
    for (const config of [{ rows: { field: 'source' } }, { facet: 'kind' }]) {
      const { before, after } = offsetBeforeAndAfterData({
        marks: BAR,
        ...AXIS_OFF,
        ...config,
      })
      expect(before.offset).toBe(true)
      expect(after.offset).toBe(true)
    }
  })
})

describe('where the value axis stands', () => {
  function axisOf(config: Record<string, unknown>) {
    const { display } = createLoadedDisplay({
      config: {
        marks: [{ mark: 'bar', encoding: { y: 'score', color: 'kind' } }],
        ...config,
      },
      regions: [
        {
          ...REGION,
          features: features([
            { kind: 'a', start: 100, end: 900, score: 5 },
            { kind: 'a longer name', start: 400, end: 600, score: 9 },
          ]),
        },
      ],
    })
    return display.axes[0]!
  }
  const LONGEST = 'kind: a longer name'

  test('is the left, past the widest section chip', () => {
    const { side, left } = axisOf({ facet: 'kind' })
    expect(side).toBeUndefined()
    expect(left).toBe(bandChipRowWidth([LONGEST]))
  })

  test('clears the button that brings a hidden section back', () => {
    const { left } = axisOf({ facet: { field: 'kind', hidden: ['a'] } })
    expect(left).toBe(bandChipRowWidth([LONGEST, 'Show 1 hidden']))
  })

  test('is the left edge where no chip or panel shows', () => {
    expect(axisOf({}).left).toBe(0)
  })
})
