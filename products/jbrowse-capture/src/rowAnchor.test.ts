/**
 * @jest-environment <rootDir>/config/jest/jsdom.cjs
 */
/// <reference types="jest" />
import { locateViewInPage } from './annotationOverlay.ts'
import { rowRectInPage } from './rowAnchor.ts'

const TRACK = { left: 10, top: 100, width: 800, height: 300 }

const rows = (...names: string[]) =>
  names.map(name => ({ name, label: `${name} label` }))

interface DisplayOverrides {
  drawnRows?: { name: string; label?: string }[]
  stackedRows?: { name: string; label?: string }[]
  rowBands?: { key: string; label: string; start: number; end: number }[]
  rowsTopOffset?: number
  effectiveRowHeight?: number
  scrollTop?: number
  scrollViewportHeight?: number
  facetLayout?: {
    rows: boolean
    sections: {
      key: string
      label: string
      firstRow: number
      rowCount: number
    }[]
  }
  drawsGenomicCoordinates?: boolean
  columnGeometry?: { n: number; columnWidth: number; left: number }
  rowGenotypesAt?: (
    rowNames: string[],
    region: { refName: string; start: number; end: number },
  ) => { row: string; record: string; genotype: string }[]
  cellData?: {
    simplifiedFeatures: {
      data: { refName: string; start: number; end: number }
    }[]
  }
}

function setSession(overrides: DisplayOverrides = {}) {
  const drawnRows = overrides.drawnRows ?? rows('a', 'b', 'c', 'd')
  const display = {
    drawnRows,
    stackedRows: overrides.stackedRows ?? drawnRows,
    rowBands: [],
    rowsTopOffset: 40,
    effectiveRowHeight: 20,
    scrollTop: 0,
    scrollViewportHeight: 200,
    ...overrides,
  }
  const el = document.createElement('div')
  el.dataset.testid = 'trackRenderingContainer-lgv-vcf'
  el.getBoundingClientRect = () => TRACK as DOMRect
  document.body.append(el)
  ;(window as unknown as { JBrowseSession: unknown }).JBrowseSession = {
    assemblyManager: {
      get: () => ({
        // the assembly spells it `1`, aliased `chr1`
        getCanonicalRefName2: (refName: string) => refName.replace(/^chr/, ''),
      }),
    },
    views: [
      {
        id: 'lgv',
        assemblyNames: ['hg38'],
        getHighlightCoords: ({
          start,
          end,
        }: {
          start: number
          end: number
        }) => ({ left: start / 10, width: (end - start) / 10 }),
        tracks: [
          {
            configuration: { trackId: 'vcf' },
            displays: [{ drawnRows: 'not rows' }, display],
          },
        ],
      },
    ],
  }
}

const rect = (name: string, region?: { start: number; end: number }) =>
  rowRectInPage(
    locateViewInPage([0], 'vcf'),
    name,
    region && { refName: 'chr1', ...region },
  )

beforeAll(() => {
  ;(globalThis as { CSS?: unknown }).CSS ??= { escape: (s: string) => s }
})

beforeEach(() => {
  document.body.replaceChildren()
})

test('a row is its strip under the bands above the rows, across the track', () => {
  setSession()
  expect(rect('c')).toEqual({ left: 10, top: 180, width: 800, height: 20 })
})

test('a display that does not scroll its rows shows them all', () => {
  setSession({ scrollViewportHeight: 0 })
  expect(rect('d')).toEqual({ left: 10, top: 200, width: 800, height: 20 })
})

test('a row answers to the label its sidebar shows', () => {
  setSession()
  expect(rect('b label')).toEqual(rect('b'))
})

test('a loc narrows the strip to the locus, and a point locus to a line', () => {
  setSession()
  expect(rect('a', { start: 1000, end: 3000 })).toEqual({
    left: 110,
    top: 140,
    width: 200,
    height: 20,
  })
  expect(rect('a', { start: 1000, end: 1000 })?.width).toBe(0)
})

test('the rows scroll under the bands, and a row scrolled away misses', () => {
  setSession({ scrollTop: 30 })
  expect(rect('b')).toEqual({ left: 10, top: 140, width: 800, height: 10 })
  expect(rect('a')).toBeUndefined()
})

test('a row below the rows viewport misses, and one it cuts is cut', () => {
  setSession({ scrollViewportHeight: 50 })
  expect(rect('d')).toBeUndefined()
  expect(rect('c')?.height).toBe(10)
})

test('a row past the bottom of the track misses', () => {
  setSession({ scrollViewportHeight: 1000, effectiveRowHeight: 100 })
  expect(rect('d')).toBeUndefined()
})

test('a name no drawn row has misses', () => {
  setSession({ drawnRows: rows('a', 'c') })
  expect(rect('b')).toBeUndefined()
})

test('a name two rows answer to misses rather than picking one', () => {
  setSession({ drawnRows: [{ name: 'a' }, { name: 'b', label: 'a' }] })
  expect(rect('a')).toBeUndefined()
})

test('a band is the strip its drawn rows take', () => {
  setSession({
    rowBands: [
      { key: 'std', label: 'Standard', start: 0, end: 2 },
      { key: 'inv', label: 'In(2L)t', start: 2, end: 4 },
    ],
  })
  expect(rect('In(2L)t')).toEqual({
    left: 10,
    top: 180,
    width: 800,
    height: 40,
  })
  expect(rect('std')).toEqual({ left: 10, top: 140, width: 800, height: 40 })
})

test('a band spans only its drawn rows where the display drops one', () => {
  setSession({
    drawnRows: rows('b', 'c'),
    stackedRows: rows('ref', 'b', 'c'),
    rowBands: [
      { key: 'one', label: 'One', start: 0, end: 2 },
      { key: 'two', label: 'Two', start: 2, end: 3 },
    ],
  })
  expect(rect('One')).toEqual(rect('b'))
  expect(rect('Two')).toEqual(rect('c'))
})

test('a band whose name a row also answers to misses', () => {
  setSession({
    rowBands: [{ key: 'a', label: 'A', start: 0, end: 2 }],
  })
  expect(rect('a')).toBeUndefined()
})

// A LinearMarkDisplay faceted into panels draws no named rows, so its panels
// were reachable only by a fraction of the track.
const panels = (rows = false) => ({
  rows,
  sections: [
    { key: 'pos', label: 'Plus strand', firstRow: 0, rowCount: 3 },
    { key: 'neg', label: 'Minus strand', firstRow: 3, rowCount: 1 },
  ],
})

test('a facet panel is the strip its rows take, by label or key', () => {
  setSession({ drawnRows: [], facetLayout: panels() })
  expect(rect('Plus strand')).toEqual({
    left: 10,
    top: 140,
    width: 800,
    height: 60,
  })
  expect(rect('neg')).toEqual({ left: 10, top: 200, width: 800, height: 20 })
  expect(rect('neg', { start: 1000, end: 3000 })).toEqual({
    left: 110,
    top: 200,
    width: 200,
    height: 20,
  })
})

test('under rows the facet sections are the rows, which name themselves', () => {
  setSession({ drawnRows: rows('pos', 'neg'), facetLayout: panels(true) })
  expect(rect('pos')).toEqual({ left: 10, top: 140, width: 800, height: 20 })
})

// A VariantTrack in columns layout draws each record in an equal-width column,
// not at its genomic x, so a loc through getHighlightCoords landed beside the
// column it named.
const columns = {
  drawsGenomicCoordinates: false,
  columnGeometry: { n: 3, columnWidth: 50, left: 100 },
  cellData: {
    simplifiedFeatures: [
      { data: { refName: '1', start: 99, end: 100 } },
      { data: { refName: '1', start: 5000, end: 5001 } },
      { data: { refName: '1', start: 90000, end: 90001 } },
    ],
  },
}

test("in columns a point loc names the centre of its record's column", () => {
  setSession(columns)
  // chr1:5,001, aliased to the records' canonical '1'
  expect(rect('b', { start: 5000, end: 5000 })).toEqual({
    left: 10 + 175,
    top: 160,
    width: 0,
    height: 20,
  })
})

test('in columns a range loc spans the columns of the records it covers', () => {
  setSession(columns)
  expect(rect('b', { start: 0, end: 6000 })).toEqual({
    left: 10 + 100,
    top: 160,
    width: 100,
    height: 20,
  })
})

// a VCF whose CHROM spells it `chr1` on an assembly spelling it `1`: the
// records keep the file's spelling, and the locus says it the other way
test("in columns a record's own refName spelling is resolved too", () => {
  setSession({
    ...columns,
    cellData: {
      simplifiedFeatures: columns.cellData.simplifiedFeatures.map(f => ({
        data: { ...f.data, refName: 'chr1' },
      })),
    },
  })
  expect(
    rowRectInPage(locateViewInPage([0], 'vcf'), 'b', {
      refName: '1',
      start: 5000,
      end: 5000,
    })?.left,
  ).toBe(10 + 175)
})

test('in columns a loc holding no record misses', () => {
  setSession(columns)
  expect(rect('b', { start: 7000, end: 8000 })).toBeUndefined()
})

test('a display at genomic x keeps the genomic loc whatever its columns say', () => {
  setSession({ ...columns, drawsGenomicCoordinates: true })
  expect(rect('b', { start: 5000, end: 5000 })?.left).toBe(10 + 500)
})

test('a track with no row display misses', () => {
  setSession()
  expect(
    rowRectInPage(locateViewInPage([0], 'genes'), 'a', undefined),
  ).toBeUndefined()
})

test('a strip carries the genotypes of every row in it, only when asked', () => {
  const rowGenotypesAt = jest.fn(() => [])
  setSession({
    rowGenotypesAt,
    rowBands: [{ key: 'k', label: 'band', start: 1, end: 3 }],
  })
  const read = (withGenotypes: boolean) =>
    rowRectInPage(
      locateViewInPage([0], 'vcf'),
      'band',
      { refName: 'chr1', start: 99, end: 99 },
      withGenotypes,
    )?.genotypes
  expect(read(false)).toBeUndefined()
  expect(rowGenotypesAt).not.toHaveBeenCalled()
  expect(read(true)).toEqual([])
  expect(rowGenotypesAt).toHaveBeenCalledWith(['b', 'c'], {
    refName: 'chr1',
    start: 99,
    end: 99,
  })
})
