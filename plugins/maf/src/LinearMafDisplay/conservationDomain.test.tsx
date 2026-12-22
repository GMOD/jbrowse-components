import { setConf } from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { MockHal } from '@jbrowse/render-core/hal'
import { GpuMarkBackend } from '@jbrowse/render-core/marks/backend'
import { UNIFORM_OFFSET_F32 } from '@jbrowse/render-core/shaders/barMarkIface'
import { ThemeProvider } from '@mui/material'
import { autorun } from 'mobx'
import { renderToString } from 'react-dom/server'

import { MAF_CONSERVATION_MARK } from '../LinearMafRenderer/mafMarks.ts'
import {
  emptyMafCoverage,
  emptyMafWireRegionData,
} from './components/coverage.fixture.ts'
import { renderSvg } from './renderSvg.tsx'
import { createMafTestEnvironment, stageDetailRegion } from './testEnv.ts'

import type { LinearMafDisplayModel } from './stateModel.ts'
import type { MarkContext2D } from '@jbrowse/render-core/marks'

jest.mock('@jbrowse/core/svg/svgReady', () => ({
  ...jest.requireActual('@jbrowse/core/svg/svgReady'),
  awaitSvgReady: () => Promise.resolve(),
}))

const START = 400
const STRIP = 'rgb(198,40,40)'
const IDENTITIES = [0.95, 0.5, 1]

function displayWith(scale: Record<string, number>) {
  const { display, view } = createMafTestEnvironment({
    displayConfig: {
      coverage: { show: true, height: 30 },
      conservation: { show: true, height: 60, encoding: { y: { scale } } },
    },
  }).createDisplay()
  view.zoomTo(0.1)
  view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
  stageDetailRegion(display, 0, {
    ...emptyMafWireRegionData(),
    coverage: {
      ...emptyMafCoverage(START),
      identityScores: Float32Array.from(IDENTITIES),
    },
  })
  return display
}

interface Bar {
  top: number
  height: number
  strip: boolean
}

const round = (n: number) => Math.round(n * 1000) / 1000

/** What the screen's Canvas2D painter draws, measured from the band's top. */
function painted(display: LinearMafDisplayModel) {
  const bars: Bar[] = []
  const ctx = {
    fillStyle: '',
    fillRect(_x: number, y: number, _w: number, h: number) {
      bars.push({
        top: round(y - display.renderState.conservation.top),
        height: round(h),
        strip: this.fillStyle === 'rgba(198,40,40,1)',
      })
    },
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
  }
  for (const block of display.renderBlocks) {
    MAF_CONSERVATION_MARK.paintBlock(
      ctx as unknown as MarkContext2D,
      display.encodedUpload.get(block.displayedRegionIndex)!,
      block,
      display.renderState,
    )
  }
  return bars
}

/** What the SVG export draws in the band, measured from its top. */
async function exported(display: LinearMafDisplayModel): Promise<Bar[]> {
  const svg = renderToString(
    <ThemeProvider theme={createJBrowseTheme()}>
      <svg>{await renderSvg(display, {})}</svg>
    </ThemeProvider>,
  )
  return [
    ...svg.matchAll(
      /<rect x="[^"]+" y="([^"]+)" width="[^"]+" height="([^"]+)" fill="([^"]+)"\/>/g,
    ),
  ].map(([, y, h, fill]) => ({
    top: round(Number(y)),
    height: round(Number(h)),
    strip: fill === STRIP,
  }))
}

/** The domain the WebGPU and WebGL backends hand the band's shader. */
function gpuDomain(display: LinearMafDisplayModel) {
  const hal = new MockHal([MAF_CONSERVATION_MARK.pass])
  const backend = new GpuMarkBackend(hal, [MAF_CONSERVATION_MARK])
  const regions = display.encodedUpload
  for (const [index, region] of regions) {
    backend.upload(index, region)
  }
  backend.renderBlocks(display.renderBlocks, regions, display.renderState)
  const uniforms = hal.uniformsOf(hal.draws()[0]!)!
  return [
    uniforms[UNIFORM_OFFSET_F32.domainMin],
    uniforms[UNIFORM_OFFSET_F32.domainMax],
  ]
}

function conservationAxis(display: LinearMafDisplayModel) {
  return display.axes.find(
    a => a.bandTops?.[0] === display.topBands.rects.conservation.top,
  )!
}

const tickY = (display: LinearMafDisplayModel, label: string) =>
  conservationAxis(display).ticks.items.find(t => t.label === label)!.y

const f32 = (domain: number[]) => [...Float32Array.from(domain)]

test('unset, the band runs 0 to 100%', async () => {
  const display = displayWith({})
  expect(conservationAxis(display).domain).toEqual([0, 100])
  expect(gpuDomain(display)).toEqual([0, 1])
  const bars = painted(display)
  expect(bars.map(b => [b.height, b.strip])).toEqual([
    [47.5, false],
    [25, false],
    [50, false],
  ])
  expect(bars[1]!.top).toBe(tickY(display, '50%'))
  expect(await exported(display)).toEqual(bars)
})

test('the mark, the axis and the SVG export draw one raised domain', async () => {
  const display = displayWith({ domainMin: 0.9 })
  expect(conservationAxis(display).domain).toEqual([90, 100])
  expect(gpuDomain(display)).toEqual(f32([0.9, 1]))

  const bars = painted(display)
  const [relative, conserved, ...cut] = bars
  expect(relative).toEqual({
    top: tickY(display, '95%'),
    height: 25,
    strip: false,
  })
  expect(conserved).toEqual({
    top: tickY(display, '100%'),
    height: 50,
    strip: false,
  })
  // 0.5 has no bar, only the strip every cut bar wears
  expect(cut).toEqual([
    { top: tickY(display, '90%') - 2, height: 2, strip: true },
  ])
  expect(await exported(display)).toEqual(bars)
})

test('an identity over domainMax draws a full bar under the strip', async () => {
  const display = displayWith({ domainMax: 0.5 })
  expect(conservationAxis(display).domain).toEqual([0, 50])
  expect(gpuDomain(display)).toEqual([0, 0.5])
  const full = { top: tickY(display, '50%'), height: 50, strip: false }
  const strip = { top: full.top, height: 2, strip: true }
  const bars = painted(display)
  expect(bars).toEqual([full, full, full, strip, strip])
  expect(await exported(display)).toEqual(bars)
})

test('ends the wrong way round draw in order, and a notice says so', () => {
  const display = displayWith({ domainMin: 1, domainMax: 0.9 })
  expect(display.conservationDomain).toEqual([0.9, 1])
  expect(display.notices).toEqual([
    expect.stringMatching(
      /^conservation\.encoding\.y\.scale\.domainMax: domainMax is below domainMin/,
    ),
  ])
  expect(displayWith({ domainMin: 0.9 }).notices).toEqual([])
})

test('an end written as a percent is named in a notice', () => {
  expect(displayWith({ domainMin: 90 }).notices).toEqual([
    expect.stringMatching(
      /^conservation\.encoding\.y\.scale\.domainMin: .*not a percent/,
    ),
  ])
  expect(displayWith({ domainMin: 0, domainMax: 1 }).notices).toEqual([])
})

test('a domain of no width stands nothing on the axis at that value', async () => {
  const display = displayWith({ domainMin: 1 })
  expect(display.conservationDomain).toEqual([1, 1])
  const bars = painted(display)
  expect(bars.every(b => b.strip)).toBe(true)
  expect(conservationAxis(display).ticks.items).toEqual([
    { value: 100, y: 55, label: '100%' },
  ])
  expect(await exported(display)).toEqual(bars)
})

test('the tooltip reads an identity the axis cut', () => {
  const display = displayWith({ domainMin: 0.9 })
  expect(display.conservationHoverInfo(0, START + 1)?.identity).toBe(0.5)
})

test('a domain edit redraws without encoding again', () => {
  const display = displayWith({})
  const dispose = autorun(() => {
    void display.encodedUpload
  })
  const encoded = display.encodedUpload.get(0)
  setConf(display, ['conservation', 'encoding', 'y', 'scale', 'domainMin'], 0.9)
  expect(display.renderState.conservation.domain).toEqual([0.9, 1])
  expect(display.encodedUpload.get(0)).toBe(encoded)
  dispose()
})
