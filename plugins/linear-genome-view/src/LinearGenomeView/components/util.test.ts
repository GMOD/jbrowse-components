import { createOverviewLayout } from '@jbrowse/core/util/Base1DUtils'

import { cytobandAt, overviewHoverAt, overviewPxToBp } from './util.ts'

// 1000bp shown in 100px of overview, sitting to the right of a 40px gutter that
// the chromosome name is drawn in — the geometry cytobandOffset produces
const CYTOBAND_OFFSET = 40
const overview = createOverviewLayout({
  displayedRegions: [
    { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
  ],
  width: 100,
})

describe('overviewPxToBp', () => {
  test('reads out the bp under a pixel of the strip', () => {
    expect(
      overviewPxToBp(overview, CYTOBAND_OFFSET + 50, CYTOBAND_OFFSET),
    ).toMatchObject({
      refName: 'ctgA',
      coord: 501,
      oob: false,
    })
  })

  // the strip spans the whole view, so these pixels are hoverable and clickable
  // even though the overview layout does not start until after them
  test('the chromosome-name gutter reads as the genome start, not a negative coord', () => {
    for (const x of [0, 1, CYTOBAND_OFFSET - 1]) {
      expect(overviewPxToBp(overview, x, CYTOBAND_OFFSET)).toMatchObject({
        refName: 'ctgA',
        coord: 1,
        oob: false,
      })
    }
  })

  test('the far right edge reads as the last base, not past the end', () => {
    expect(
      overviewPxToBp(overview, CYTOBAND_OFFSET + 100, CYTOBAND_OFFSET),
    ).toMatchObject({
      refName: 'ctgA',
      coord: 1000,
      offset: 1000,
      oob: false,
    })
  })

  test('a reversed region reads its last base at the left and its first at the right', () => {
    const reversed = createOverviewLayout({
      displayedRegions: [
        {
          assemblyName: 'volvox',
          refName: 'ctgA',
          start: 0,
          end: 1000,
          reversed: true,
        },
      ],
      width: 100,
    })
    expect(
      [0, CYTOBAND_OFFSET, CYTOBAND_OFFSET + 100].map(
        x => overviewPxToBp(reversed, x, CYTOBAND_OFFSET).coord,
      ),
    ).toEqual([1000, 1000, 1])
  })
})

describe('cytobandAt takes a 0-based coordinate against half-open bands', () => {
  const bands = [
    { refName: '1', start: 0, end: 100, name: 'p11', stain: 'gneg' },
    { refName: '1', start: 100, end: 200, name: 'q11', stain: 'gpos50' },
  ]

  test('0-based 99 is the last base of the first band', () => {
    expect(cytobandAt(bands, 99)?.name).toBe('p11')
  })

  test('0-based 100 is the first base of the next band', () => {
    expect(cytobandAt(bands, 0)?.name).toBe('p11')
    expect(cytobandAt(bands, 100)?.name).toBe('q11')
  })

  test('0-based 200 is past the last band', () => {
    expect(cytobandAt(bands, 200)).toBeUndefined()
  })
})

describe('overviewHoverAt', () => {
  const onePxPerBp = createOverviewLayout({
    displayedRegions: [
      { assemblyName: 'hg', refName: '1', start: 0, end: 200 },
    ],
    width: 200,
  })
  const bands = [
    { refName: '1', start: 0, end: 100, name: 'p11', stain: 'gneg' },
    { refName: '1', start: 100, end: 200, name: 'q11', stain: 'gpos50' },
  ]

  test('the last base of a band names that band, not the next one', () => {
    const { bp, cytoband } = overviewHoverAt(
      onePxPerBp,
      CYTOBAND_OFFSET + 99,
      CYTOBAND_OFFSET,
      () => bands,
    )
    expect(bp.coord).toBe(100)
    expect(cytoband?.name).toBe('p11')
  })

  test('the first base of a band names that band', () => {
    expect(
      overviewHoverAt(
        onePxPerBp,
        CYTOBAND_OFFSET + 100,
        CYTOBAND_OFFSET,
        () => bands,
      ).cytoband?.name,
    ).toBe('q11')
  })
})
