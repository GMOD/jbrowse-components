import { createOverviewLayout } from '@jbrowse/core/util/Base1DUtils'
import calculateDynamicBlocks from '@jbrowse/core/util/calculateDynamicBlocks'
import { render } from '@testing-library/react'

import { HEADER_OVERVIEW_HEIGHT } from '../consts.ts'
import Cytobands from './Cytobands.tsx'

import type { Cytoband } from '@jbrowse/core/assemblyManager/assembly'

// hg19 chr1, trimmed to the bands around the centromere
const cytobands: Cytoband[] = [
  { refName: '1', start: 0, end: 121500000, stain: 'gneg', name: 'p11.2' },
  {
    refName: '1',
    start: 121500000,
    end: 125000000,
    stain: 'acen',
    name: 'p11.1',
  },
  {
    refName: '1',
    start: 125000000,
    end: 128900000,
    stain: 'acen',
    name: 'q11',
  },
  {
    refName: '1',
    start: 128900000,
    end: 249250621,
    stain: 'gvar',
    name: 'q12',
  },
]

function acenPoints(
  regions: { start: number; end: number; reversed?: boolean }[],
) {
  const displayedRegions = regions.map(r => ({
    assemblyName: 'hg19',
    refName: '1',
    reversed: false,
    ...r,
  }))
  const overview = createOverviewLayout({ displayedRegions, width: 800 })
  return displayedRegions.map((r, displayedRegionIndex) => {
    const { container } = render(
      <svg>
        <Cytobands
          overview={overview}
          cytobands={cytobands}
          block={{
            ...r,
            type: 'ContentBlock',
            key: `${displayedRegionIndex}`,
            displayedRegionIndex,
            offsetPx: 0,
            widthPx: 800,
          }}
        />
      </svg>,
    )
    return [...container.querySelectorAll('polygon')].map(p =>
      describeTriangle(p.getAttribute('points')!),
    )
  })
}

// the apex is the vertex at mid-height; it sits at the triangle's right edge
// when the triangle points right
function describeTriangle(points: string) {
  const [x1, y1, x2, , x3] = points.split(',').map(Number)
  const apex = y1 === HEADER_OVERVIEW_HEIGHT / 2 ? x1! : x2!
  return { apex, dir: apex === Math.max(x1!, x2!, x3!) ? '>' : '<' }
}

test('centromere halves meet at the centromere pointing at each other', () => {
  expect(acenPoints([{ start: 0, end: 249250621 }])).toEqual([
    [
      { apex: 401, dir: '>' },
      { apex: 401, dir: '<' },
    ],
  ])
})

test('centromere halves point at each other on a region that states no orientation', () => {
  const overview = createOverviewLayout({
    displayedRegions: [
      { assemblyName: 'hg19', refName: '1', start: 0, end: 249250621 },
    ],
    width: 800,
  })
  const [block] = calculateDynamicBlocks(overview).contentBlocks
  const { container } = render(
    <svg>
      <Cytobands overview={overview} cytobands={cytobands} block={block!} />
    </svg>,
  )
  expect(
    [...container.querySelectorAll('polygon')].map(
      p => describeTriangle(p.getAttribute('points')!).dir,
    ),
  ).toEqual(['>', '<'])
})

test('centromere halves still point at each other when reversed', () => {
  expect(acenPoints([{ start: 0, end: 249250621, reversed: true }])).toEqual([
    [
      { apex: 399, dir: '<' },
      { apex: 399, dir: '>' },
    ],
  ])
})

test('bands are clipped to their own block, not drawn in every block', () => {
  expect(
    acenPoints([
      { start: 121000000, end: 124000000 },
      { start: 196000000, end: 198000000 },
    ]),
  ).toEqual([[{ apex: 480, dir: '>' }], []])
})

function renderChromosome(bands: Omit<Cytoband, 'refName'>[], end: number) {
  const region = {
    assemblyName: 'a',
    refName: '1',
    start: 0,
    end,
    reversed: false,
  }
  return render(
    <svg>
      <Cytobands
        overview={createOverviewLayout({
          displayedRegions: [region],
          width: 800,
        })}
        cytobands={bands.map(b => ({ refName: '1', ...b }))}
        block={{
          ...region,
          type: 'ContentBlock',
          key: '0',
          displayedRegionIndex: 0,
          offsetPx: 0,
          widthPx: 800,
        }}
      />
    </svg>,
  ).container
}

test('a centromere given as one row draws both halves', () => {
  const container = renderChromosome(
    [
      { start: 0, end: 400, stain: 'gneg' },
      { start: 400, end: 500, stain: 'acen' },
      { start: 500, end: 1000, stain: 'gneg' },
    ],
    1000,
  )
  expect(
    [...container.querySelectorAll('polygon')].map(p =>
      p.getAttribute('points'),
    ),
  ).toEqual(['320,0,400,20,400,0,320,20'])
})

test('the rounded ends span the bands, whatever order the file lists them in', () => {
  const container = renderChromosome(
    [
      { start: 20, end: 900, stain: 'gpos50' },
      { start: 900, end: 950, stain: 'gneg' },
      { start: 10, end: 20, stain: 'gneg' },
    ],
    1000,
  )
  const clip = container.querySelector('clipPath rect')!
  expect(
    ['x', 'width', 'rx'].map(name => Number(clip.getAttribute(name))),
  ).toEqual([8, 752, 8])
})

test('two strips on one page each clip to their own ends', () => {
  const clips = [500, 1000].map(end => {
    const container = renderChromosome(
      [{ start: 0, end, stain: 'gpos50' }],
      1000,
    )
    const id = container.querySelector('clipPath')!.id
    expect(
      container.querySelector('g[clip-path]')!.getAttribute('clip-path'),
    ).toBe(`url(#${id})`)
    return id
  })
  expect(new Set(clips).size).toBe(2)
})
