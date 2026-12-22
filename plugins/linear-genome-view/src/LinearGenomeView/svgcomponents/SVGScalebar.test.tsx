import calculateDynamicBlocks from '@jbrowse/core/util/calculateDynamicBlocks'
import { MINIMUM_BLOCK_WIDTH } from '@jbrowse/core/util/calculateStaticBlocks'
import { render } from '@testing-library/react'

import SVGScalebar from './SVGScalebar.tsx'

import type { LgvSvgChromeView } from './util.ts'

const region = (refName: string, end: number) => ({
  assemblyName: 'volvox',
  refName,
  start: 0,
  end,
})

test('the bar is labelled with the regions too narrow to draw, which it spans', () => {
  const layout = {
    displayedRegions: [
      region('ctgA', 6000),
      ...Array.from({ length: 1000 }, (_, i) => region(`scaffold${i}`, 7)),
    ],
    offsetPx: 0,
    bpPerPx: 16.25,
    width: 800,
    minimumBlockWidth: MINIMUM_BLOCK_WIDTH,
  }
  const model = {
    ...layout,
    dynamicBlocks: calculateDynamicBlocks(layout),
  } as unknown as LgvSvgChromeView
  const { container } = render(
    <svg>
      <SVGScalebar model={model} fontSize={10} />
    </svg>,
  )
  expect(container.querySelector('text')?.textContent).toBe('13Kbp')
})
