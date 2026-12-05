import { PLOT_SCAN_MAX_BP, plotScanRegions } from './fetchPlotFields.ts'

import type { RegionHost } from '@jbrowse/display-kit/regionHost'

function hostOf(
  displayedRegions: { start: number; end: number; refName?: string }[],
  visible: { start: number; end: number; displayedRegionIndex: number }[],
) {
  const named = displayedRegions.map(r => ({
    ...r,
    refName: r.refName ?? 'chr1',
    assemblyName: 'hg38',
  }))
  return {
    displayedRegions: named,
    visibleRegionsPx: visible.map(r => ({
      ...r,
      refName: named[r.displayedRegionIndex]!.refName,
      assemblyName: 'hg38',
    })),
  } as unknown as RegionHost
}

const onTrack = () => true

test('the scan covers the screen, not the padding left of it', () => {
  const host = hostOf(
    [{ start: 0, end: 10_000_000 }],
    [{ start: 1_134_567, end: 1_144_567, displayedRegionIndex: 0 }],
  )
  expect(plotScanRegions(host, onTrack)).toEqual([
    {
      refName: 'chr1',
      start: 1_130_000,
      end: 1_150_000,
      assemblyName: 'hg38',
    },
  ])
})

// A 20 kb read from the grid line below a 15 kb screen at 19,000 stopped at
// 30,000, and a sparse track with its features past that drew blank
test('a screen within the budget is read to its right edge', () => {
  const scans = plotScanRegions(
    hostOf(
      [{ start: 0, end: 10_000_000 }],
      [{ start: 19_000, end: 34_000, displayedRegionIndex: 0 }],
    ),
    onTrack,
  )
  expect(Math.max(...scans.map(({ end }) => end))).toBeGreaterThanOrEqual(
    34_000,
  )
  expect(
    scans.reduce((sum, r) => sum + r.end - r.start, 0),
  ).toBeLessThanOrEqual(PLOT_SCAN_MAX_BP)
})

test('a screen within half the budget is read whole wherever it sits', () => {
  for (let start = 0; start < 30_000; start += 1_234) {
    const [scan, ...rest] = plotScanRegions(
      hostOf(
        [{ start: 0, end: 10_000_000 }],
        [{ start, end: start + PLOT_SCAN_MAX_BP / 2, displayedRegionIndex: 0 }],
      ),
      onTrack,
    )
    expect(rest).toEqual([])
    expect(scan!.start).toBeLessThanOrEqual(start)
    expect(scan!.end).toBeGreaterThanOrEqual(start + PLOT_SCAN_MAX_BP / 2)
  }
})

test('a pan within the grid step reads the same window', () => {
  const at = (start: number) =>
    plotScanRegions(
      hostOf(
        [{ start: 0, end: 10_000_000 }],
        [{ start, end: start + 1_000, displayedRegionIndex: 0 }],
      ),
      onTrack,
    )
  expect(at(1_131_000)).toEqual(at(1_139_000))
  expect(at(1_131_000)).not.toEqual(at(1_141_000))
})

test('a screen wider than the budget is sampled across every region', () => {
  const host = hostOf(
    [
      { start: 3_000, end: 15_000 },
      { start: 0, end: 50_000 },
      { start: 0, end: 5_000 },
    ],
    [
      { start: 3_000, end: 15_000, displayedRegionIndex: 0 },
      { start: 0, end: 50_000, displayedRegionIndex: 1 },
      { start: 0, end: 5_000, displayedRegionIndex: 2 },
    ],
  )
  const scans = plotScanRegions(host, onTrack)
  expect(scans.map(({ start }) => start)).toEqual([
    3_000, 13_000, 8_000, 18_000, 28_000, 38_000, 48_000,
  ])
  expect(
    scans.reduce((sum, r) => sum + r.end - r.start, 0),
  ).toBeLessThanOrEqual(PLOT_SCAN_MAX_BP)
})

// hap-ibd's blocks start ~15 Mb into chr1: a read of the screen's left edge
// found none and the track drew nothing
test('a whole chromosome is read across its length, not at its left edge', () => {
  const chr1 = 248_956_422
  const scans = plotScanRegions(
    hostOf(
      [{ start: 0, end: chr1 }],
      [{ start: 0, end: chr1, displayedRegionIndex: 0 }],
    ),
    onTrack,
  )
  expect(scans.length).toBeGreaterThanOrEqual(4)
  expect(scans.at(-1)!.start).toBeGreaterThan(chr1 / 2)
  expect(
    scans.reduce((sum, r) => sum + r.end - r.start, 0),
  ).toBeLessThanOrEqual(PLOT_SCAN_MAX_BP)
})

// A grid in each chromosome's own coordinates put every window of a
// whole-genome view on a first base: TCGA's segments start past the
// telomeres, the scan came back empty and the cohort drew nothing
test('a whole genome is sampled inside its chromosomes', () => {
  const lengths = [
    248_956_422, 242_193_529, 198_295_559, 190_214_555, 181_538_259,
  ]
  const regions = lengths.map((end, i) => ({
    start: 0,
    end,
    refName: `${i + 1}`,
  }))
  const scans = plotScanRegions(
    hostOf(
      regions,
      regions.map((r, displayedRegionIndex) => ({
        ...r,
        displayedRegionIndex,
      })),
    ),
    onTrack,
  )
  expect(
    new Set(scans.map(({ refName }) => refName)).size,
  ).toBeGreaterThanOrEqual(4)
  expect(scans.filter(({ start }) => start > 0).length).toBeGreaterThan(
    scans.length / 2,
  )
})

test('a pan that moves no grid point past the edge reads the same windows', () => {
  const at = (start: number) =>
    plotScanRegions(
      hostOf(
        [{ start: 0, end: 248_956_422 }],
        [{ start, end: start + 100_000_000, displayedRegionIndex: 0 }],
      ),
      onTrack,
    )
  expect(at(1_000_000)).toEqual(at(9_000_000))
  expect(at(1_000_000)).not.toEqual(at(11_000_000))
})

test('a view showing none of the track reads nothing', () => {
  const host = hostOf(
    [{ start: 0, end: 5_000 }],
    [{ start: 0, end: 5_000, displayedRegionIndex: 0 }],
  )
  expect(plotScanRegions(host, () => false)).toEqual([])
})
