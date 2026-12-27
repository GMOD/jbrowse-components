import { createJBrowseTheme } from '@jbrowse/core/ui'
import { PaletteProvider } from '@jbrowse/core/ui/PaletteContext'
import { getPaletteHost } from '@jbrowse/core/util'
import { ThemeProvider } from '@mui/material'
import { renderToString } from 'react-dom/server'

import { junctionData } from '../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { createTestAlignmentsDisplay, oneReadWithMate } from './testUtils.ts'

import type { WorkerPileupData } from '../RenderAlignmentDataRPC/types.ts'
import type React from 'react'

// The export waits on the fetch reaching a terminal state, and this harness
// never fetches.
jest.mock('@jbrowse/core/svg/svgReady', () => ({
  ...jest.requireActual('@jbrowse/core/svg/svgReady'),
  awaitSvgReady: () => Promise.resolve(),
}))

type TestDisplay = ReturnType<typeof createTestAlignmentsDisplay>['display']

const READ_PAIR = oneReadWithMate(5000)

const JUNCTION = junctionData([{ start: 1000, end: 5000, count: 20 }])

// Wide enough that both feet of the arc are on screen.
function booted(
  config: Record<string, unknown>,
  data: Partial<WorkerPileupData>,
) {
  return createTestAlignmentsDisplay({
    config,
    view: { bpPerPx: 10, offsetPx: 0 },
    regions: [{ groups: [{ data }] }],
  }).display
}

async function exportedSvg(display: TestDisplay) {
  const body = await display.renderSvg({})
  return renderToString(
    <ThemeProvider theme={createJBrowseTheme()}>
      <PaletteProvider palette={getPaletteHost(display).palette}>
        <svg>{body as React.ReactElement}</svg>
      </PaletteProvider>
    </ThemeProvider>,
  )
}

// The one arc the export draws: the rect its band clips it to, the y its feet
// stand at, and whether it bows toward the top of the page.
async function exportedArc(display: TestDisplay) {
  const svg = await exportedSvg(display)
  const clip = /<clipPath[^>]*><path d="M0,([\d.]+)h[\d.]+v([\d.]+)h/.exec(svg)
  const arc =
    /<path d="M([\d.]+),([\d.]+)L[^A]*A[\d.]+,[\d.]+ 0 0 ([01]) ([\d.]+),/.exec(
      svg,
    )
  return clip && arc
    ? {
        clipTop: Number(clip[1]),
        clipHeight: Number(clip[2]),
        footY: Math.round(Number(arc[2])),
        rises: (arc[3] === '1') === Number(arc[1]) < Number(arc[4]),
      }
    : undefined
}

describe('the read connections export where their placement puts them', () => {
  test('above: in the strip over coverage, standing on its floor', async () => {
    const display = booted(
      { readConnections: { show: true, placement: 'above' } },
      READ_PAIR,
    )
    const strip = display.readConnectionsHeight
    expect(await exportedArc(display)).toEqual({
      clipTop: 0,
      clipHeight: strip,
      footY: strip,
      rises: true,
    })
    expect(display.renderState.sections[0]!.coverageTopOffset).toBe(strip)
  })

  test('below: in the strip under coverage, hanging from its top', async () => {
    const display = booted(
      { readConnections: { show: true, placement: 'below' } },
      READ_PAIR,
    )
    expect(await exportedArc(display)).toEqual({
      clipTop: display.coverageHeight,
      clipHeight: display.readConnectionsHeight,
      footY: display.coverageHeight,
      rises: false,
    })
    expect(display.renderState.sections[0]!.coverageTopOffset).toBe(0)
  })

  test('overlay, coverage hidden: the arcs rise in a strip of their own', async () => {
    const display = booted(
      {
        coverage: { show: false },
        readConnections: { show: true, placement: 'overlay' },
      },
      READ_PAIR,
    )
    const strip = display.readConnectionsHeight
    expect(await exportedArc(display)).toEqual({
      clipTop: 0,
      clipHeight: strip,
      footY: strip,
      rises: true,
    })
  })
})

describe('the junction arcs export where their placement puts them', () => {
  test('above: in the strip over coverage, standing on its floor', async () => {
    const display = booted(
      { junctions: { show: true, placement: 'above' } },
      JUNCTION,
    )
    const strip = display.junctionsHeight
    expect(await exportedArc(display)).toEqual({
      clipTop: 0,
      clipHeight: strip,
      footY: strip,
      rises: true,
    })
    expect(display.renderState.sections[0]!.coverageTopOffset).toBe(strip)
  })

  test('below: in the strip under coverage, hanging from its top', async () => {
    const display = booted(
      { junctions: { show: true, placement: 'below' } },
      JUNCTION,
    )
    expect(await exportedArc(display)).toEqual({
      clipTop: display.coverageHeight,
      clipHeight: display.junctionsHeight,
      footY: display.coverageHeight,
      rises: false,
    })
    expect(display.renderState.sections[0]!.coverageTopOffset).toBe(0)
  })

  // The strip above is the arcs' own, so they keep it, rising, with the
  // coverage band hidden.
  test('above, coverage hidden: the strip keeps its place', async () => {
    const display = booted(
      {
        coverage: { show: false },
        junctions: { show: true, placement: 'above' },
      },
      JUNCTION,
    )
    const strip = display.junctionsHeight
    expect(await exportedArc(display)).toEqual({
      clipTop: 0,
      clipHeight: strip,
      footY: strip,
      rises: true,
    })
  })

  test('overlay, coverage hidden: the arcs hang in a strip of their own', async () => {
    const display = booted(
      {
        coverage: { show: false },
        junctions: { show: true, placement: 'overlay' },
      },
      JUNCTION,
    )
    expect(await exportedArc(display)).toEqual({
      clipTop: 0,
      clipHeight: display.junctionsHeight,
      footY: 0,
      rises: false,
    })
  })
})

test("an exported arc is as wide whatever the screen's pixel ratio", async () => {
  const screenRatio = globalThis.devicePixelRatio
  async function strokeAt(value: number) {
    Object.defineProperty(globalThis, 'devicePixelRatio', {
      value,
      writable: true,
      configurable: true,
    })
    const svg = await exportedSvg(
      booted(
        { readConnections: { show: true, placement: 'above' } },
        READ_PAIR,
      ),
    )
    return /<path d="M[^"]*A[^>]*stroke-width="([\d.]+)"/.exec(svg)?.[1]
  }
  expect(await strokeAt(1)).toBe('1.5')
  expect(await strokeAt(2)).toBe('1.5')
  await strokeAt(screenRatio)
})
