import { computeVisibleLabels } from './computeVisibleLabels.ts'
import { emptyMafCoverage } from './coverage.fixture.ts'

import type { MafRegionData } from '../../LinearMafRenderer/mafRenderingBackendTypes.ts'

const enc = new TextEncoder()

function regionData(refSeq: string, alignment: string): MafRegionData {
  return {
    blocks: [
      {
        startBp: 100,
        endBp: 100 + refSeq.replaceAll('-', '').length,
        refSeqBytes: enc.encode(refSeq),
        rows: [{ rowIndex: 0, alignmentBytes: enc.encode(alignment) }],
        empties: [],
      },
    ],
    coverage: emptyMafCoverage(100),
  }
}

const view = {
  displayedRegions: [{ start: 100, end: 110 }],
  visibleRegionsPx: [
    {
      displayedRegionIndex: 0,
      start: 100,
      end: 110,
      screenStartPx: 0,
      reversed: false,
    },
  ],
  // small bpPerPx → scale >= CHAR_SIZE_WIDTH so labels are computed
  bpPerPx: 0.05,
}

test('mismatched bases produce labels', () => {
  const rpcDataMap = new Map<number, MafRegionData>([
    [0, regionData('AAAAA', 'ACGTA')],
  ])
  const labels = computeVisibleLabels({
    view,
    rpcDataMap,
    rowHeight: 15,
    rowProportion: 0.8,
    paints: { mismatches: true, everyBase: false },
  })
  expect(labels.map(l => l.text)).toEqual(['C', 'G', 'T'])
  // Cell centers: scale = 1/0.05 = 20, center = (bp + 0.5 - start) * 20.
  // C at bp 101 → 30, G at 102 → 50, T at 103 → 70.
  expect(labels.map(l => l.x)).toEqual([30, 50, 70])
})

test('reversed region mirrors label x positions through the region end', () => {
  const rpcDataMap = new Map<number, MafRegionData>([
    [0, regionData('AAAAA', 'ACGTA')],
  ])
  const labels = computeVisibleLabels({
    view: {
      ...view,
      visibleRegionsPx: [{ ...view.visibleRegionsPx[0]!, reversed: true }],
    },
    rpcDataMap,
    rowHeight: 15,
    rowProportion: 0.8,
    paints: { mismatches: true, everyBase: false },
  })
  expect(labels.map(l => l.text)).toEqual(['C', 'G', 'T'])
  // Reversed: center = (end - (bp + 0.5)) * 20, end = 110.
  // C at bp 101 → 170, G at 102 → 150, T at 103 → 130.
  expect(labels.map(l => l.x)).toEqual([170, 150, 130])
})

test('space chars in alignment are treated as gaps, not labeled', () => {
  // Some adapters emit ' ' for missing bases in a sub-block. Renderers treat
  // these as gap cells (resolveCellColor.ts). The label overlay must agree —
  // otherwise users see a phantom space character drawn over a gap.
  const rpcDataMap = new Map<number, MafRegionData>([
    [0, regionData('AAAAA', 'A   A')],
  ])
  const labels = computeVisibleLabels({
    view,
    rpcDataMap,
    rowHeight: 15,
    rowProportion: 0.8,
    paints: { mismatches: true, everyBase: true },
  })
  // Only the two 'A' matches would produce labels (under the base layer);
  // the 3 spaces should NOT be labeled.
  expect(labels.map(l => l.text)).toEqual(['A', 'A'])
})

test('columns outside the visible span emit no label', () => {
  // One stanza can span the whole buffered region — three canvases wide — so
  // the block-level cull the sibling overlays use isn't enough here. The
  // visible [100, 110) keeps the cells whose centers fall inside it, bp
  // 100..109 out of the block's 100..129.
  const rpcDataMap = new Map<number, MafRegionData>([
    [0, regionData('A'.repeat(30), 'A'.repeat(30))],
  ])
  const labels = computeVisibleLabels({
    view,
    rpcDataMap,
    rowHeight: 15,
    rowProportion: 0.8,
    paints: { mismatches: true, everyBase: true },
  })
  expect(labels).toHaveLength(10)
  expect(labels[0]!.x).toBe(10)
  expect(labels.at(-1)!.x).toBe(190)
})

describe('a region scrolled partly off screen', () => {
  const rpcDataMap = new Map<number, MafRegionData>([
    [0, regionData('A'.repeat(30), 'A'.repeat(30))],
  ])
  const labelXs = (reversed: boolean) =>
    computeVisibleLabels({
      view: {
        ...view,
        displayedRegions: [{ start: 100, end: 130 }],
        visibleRegionsPx: [
          { ...view.visibleRegionsPx[0]!, start: 100, end: 104.4, reversed },
        ],
      },
      rpcDataMap,
      rowHeight: 15,
      rowProportion: 0.8,
      paints: { mismatches: true, everyBase: true },
    }).map(l => Math.round(l.x))

  test('a half-visible cell at the screen edge keeps its letter', () => {
    expect(labelXs(false)).toContain(90)
  })

  test('so does one in a reversed region', () => {
    expect(labelXs(true)).toContain(-2)
  })

  test('the cull still stops the walk near the screen', () => {
    expect(labelXs(false).length).toBeLessThan(10)
  })
})

describe('two visible regions', () => {
  const twoRegions = (reversed: boolean) => ({
    bpPerPx: 0.05,
    displayedRegions: [
      { start: 100, end: 105 },
      { start: 5000, end: 5005 },
    ],
    visibleRegionsPx: [
      {
        displayedRegionIndex: 0,
        start: 100,
        end: 105,
        screenStartPx: 0,
        reversed,
      },
      {
        displayedRegionIndex: 1,
        start: 5000,
        end: 5005,
        screenStartPx: 102,
        reversed,
      },
    ],
  })
  const labelsIn = (reversed: boolean) =>
    computeVisibleLabels({
      view: twoRegions(reversed),
      rpcDataMap: new Map([[0, regionData('A'.repeat(30), 'A'.repeat(30))]]),
      rowHeight: 15,
      rowProportion: 0.8,
      paints: { mismatches: true, everyBase: true },
    })

  test('letters stay inside the region they belong to', () => {
    const xs = labelsIn(false).map(l => l.x)
    expect(xs).toEqual([10, 30, 50, 70, 90])
  })

  test('letters stay inside a reversed region', () => {
    const xs = labelsIn(true).map(l => l.x)
    expect(xs).toEqual([90, 70, 50, 30, 10])
  })
})

test('dashes in alignment are treated as gaps', () => {
  const rpcDataMap = new Map<number, MafRegionData>([
    [0, regionData('AAAAA', 'A---A')],
  ])
  const labels = computeVisibleLabels({
    view,
    rpcDataMap,
    rowHeight: 15,
    rowProportion: 0.8,
    paints: { mismatches: true, everyBase: true },
  })
  expect(labels.map(l => l.text)).toEqual(['A', 'A'])
})

test('letters keep the case the file gives them', () => {
  const labels = computeVisibleLabels({
    view,
    rpcDataMap: new Map([[0, regionData('AAAAA', 'AcGtA')]]),
    rowHeight: 15,
    rowProportion: 0.8,
    paints: { mismatches: true, everyBase: false },
  })
  expect(labels.map(l => l.text)).toEqual(['c', 'G', 't'])
})

test('a walk starting mid-block counts the reference gaps before it', () => {
  const letters = 'abcdefghijklmnopqrstuvwxyzabcd'
  const withGap = (s: string, gap: string) =>
    `${s.slice(0, 5)}${gap}${s.slice(5)}`
  const rpcDataMap = new Map<number, MafRegionData>([
    [0, regionData(withGap('A'.repeat(30), '---'), withGap(letters, 'NNN'))],
  ])
  const labels = computeVisibleLabels({
    view: {
      ...view,
      displayedRegions: [{ start: 100, end: 130 }],
      visibleRegionsPx: [
        { ...view.visibleRegionsPx[0]!, start: 110, end: 120 },
      ],
    },
    rpcDataMap,
    rowHeight: 15,
    rowProportion: 0.8,
    paints: { mismatches: true, everyBase: true },
  })
  const texts = labels.map(l => l.text).join('')
  expect(texts).toContain('klmnopqrst')
  expect(texts).not.toContain('a')
  expect(texts).not.toContain('N')
  expect(labels.find(l => l.text === 'k')!.x).toBe(10)
})
