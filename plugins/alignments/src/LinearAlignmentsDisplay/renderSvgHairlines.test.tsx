import { namesToBlock } from '@jbrowse/alignments-core'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { PaletteProvider } from '@jbrowse/core/ui/PaletteContext'
import { resolvePalette } from '@jbrowse/core/ui/palette'
import { ThemeProvider } from '@mui/material'
import { renderToString } from 'react-dom/server'

import { INTERBASE_SOFTCLIP } from '../shared/types.ts'
import {
  createTestAlignmentsDisplay,
  makeEmptyPileupData,
} from './testUtils.ts'

import type { WorkerPileupData } from '../RenderAlignmentDataRPC/types.ts'
import type React from 'react'

jest.mock('@jbrowse/core/svg/svgReady', () => ({
  ...jest.requireActual('@jbrowse/core/svg/svgReady'),
  awaitSvgReady: () => Promise.resolve(),
}))

const CLIPPED_READ: WorkerPileupData = {
  ...makeEmptyPileupData(),
  readKeys: ['r0'],
  ...namesToBlock(['read0']),
  readPositions: new Uint32Array([1000, 1100]),
  readFlags: new Uint16Array(1),
  readMapqs: new Uint8Array(1),
  readStrands: new Int8Array([1]),
  readInsertSizes: new Float32Array(1),
  readPairOrientations: new Uint8Array(1),
  interbasePositions: new Uint32Array([1000]),
  interbaseReadIndices: new Uint32Array([0]),
  interbaseLengths: new Uint32Array([20]),
  interbaseTypes: new Uint8Array([INTERBASE_SOFTCLIP]),
  interbaseFrequencies: new Uint8Array([255]),
  interbaseSequences: [''],
  numSoftclips: 1,
}

async function exportedAt(dpr: number) {
  Object.defineProperty(globalThis, 'devicePixelRatio', {
    value: dpr,
    writable: true,
    configurable: true,
  })
  const { display } = createTestAlignmentsDisplay({
    view: { bpPerPx: 0.1, offsetPx: 9900 },
    regions: [{ groups: [{ data: CLIPPED_READ }] }],
  })
  const body = await display.renderSvg({})
  return {
    onScreen: display.renderState.hairlinePx,
    svg: renderToString(
      <ThemeProvider theme={createJBrowseTheme()}>
        <PaletteProvider palette={resolvePalette()}>
          <svg>{body as React.ReactElement}</svg>
        </PaletteProvider>
      </ThemeProvider>,
    ),
  }
}

test("an export draws a clip 1 px wide whatever the screen's pixel ratio", async () => {
  const [one, fractional] = [await exportedAt(1), await exportedAt(1.5)]
  expect(one.onScreen).toBe(1)
  expect(fractional.onScreen).toBeCloseTo(4 / 3)
  expect(one.svg).toMatch(/<rect [^>]*width="1" /)
  expect(fractional.svg).toMatch(/<rect [^>]*width="1" /)
})
