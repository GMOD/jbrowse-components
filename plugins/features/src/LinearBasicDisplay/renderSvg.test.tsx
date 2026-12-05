import React from 'react'

import { createJBrowseTheme, legendSpecOf } from '@jbrowse/core/ui'
import { measureText } from '@jbrowse/core/util/measureText'
import { SvgLegend } from '@jbrowse/display-kit/renderDisplaySvg'
import { ThemeProvider } from '@mui/material'
import { renderToString } from 'react-dom/server'

import { createFieldPalette } from '../RenderFeatureDataRPC/colorClasses.ts'
import { LABEL_FONT_SIZE } from '../RenderFeatureDataRPC/constants.ts'
import {
  labelsMap,
  makeFeatureData,
  makeFlatbushItem,
  packFixtureRects,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { PEPTIDE_TEXT_MAX_BP_PER_PX } from '../RenderFeatureDataRPC/zoomThresholds.ts'
import { renderSvg } from './renderSvg.tsx'

import type { FeatureDataResult } from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { RenderSvgModel } from './renderSvg.tsx'
import type { LegendSpec } from '@jbrowse/core/ui'

// The model is a plain object here, not an MST node, so `getContainingView`
// is intercepted.
function makeDefaultMockView() {
  return {
    visibleRegionsPx: [
      {
        displayedRegionIndex: 0,
        start: 1000,
        end: 2000,
        reversed: false,
        screenStartPx: 0,
        screenEndPx: 800,
      },
    ],
    bpPerPx: 1,
    width: 800,
    totalWidthPx: 800,
    dynamicBlocks: { totalWidthPx: 800 },
  }
}

let mockView = makeDefaultMockView()

// The barrel is stubbed rather than spread from the real one, which pulls in
// tracks.ts and the whole config layer; `measureText` is stubbed because
// SvgColorLegend calls it.
jest.mock('@jbrowse/core/util', () => ({
  getContainingView: () => mockView,
  measureText: (str: unknown, fontSize = 10) =>
    String(str).length * fontSize * 0.6,
  measuredFont: (fontSize: number, family: string) => ({
    css: `${fontSize}px ${family}`,
    measure: (str: string) => str.length * fontSize * 0.6,
  }),
}))
// foundationView.ts resolves `getContainingView` through this leaf module,
// not the barrel above, so it needs its own mock.
jest.mock('@jbrowse/core/util/mstUtils', () => ({
  getContainingView: () => mockView,
}))

afterEach(() => {
  mockView = makeDefaultMockView()
})

jest.mock('mobx', () => ({
  ...jest.requireActual('mobx'),
  when: () => Promise.resolve(),
}))

function makeData(
  features: { startBp: number; endBp: number }[] = [],
): FeatureDataResult {
  return makeFeatureData({
    ...packFixtureRects(features),
    flatbushItems: features.map((f, i) =>
      makeFlatbushItem({
        featureId: `f${i}`,
        startBp: f.startBp,
        endBp: f.endBp,
      }),
    ),
    featureCount: features.length,
  })
}

// The shell draws the legend off `LegendMixin`'s members, so the fake carries
// the two it detects the mixin by. `scrollTop` feeds its render state.
type LegendModel = RenderSvgModel & {
  showLegend: boolean
  legendSpec: LegendSpec
  scrollTop: number
}

function makeModel(overrides: Partial<LegendModel> = {}): LegendModel {
  return {
    id: 'test',
    height: 100,
    scrollTop: 0,
    get renderState() {
      return {
        scrollY: this.scrollTop,
        canvasWidth: 798,
        canvasHeight: this.height,
        outlineColor: 0,
        hideChevrons: false,
      }
    },
    fieldPalette: undefined,
    error: undefined,
    regionTooLarge: false,
    svgReady: true,
    laidOutDataMap: new Map([[0, makeData([{ startBp: 1100, endBp: 1200 }])]]),
    pinnedInk: [],
    renderedLabels: {
      showLabels: true,
      showSubfeatureLabels: true,
      showDescriptions: true,
      fontSize: LABEL_FONT_SIZE,
    },
    showsGroupLabels: false,
    groupSections: [],
    showLegend: true,
    legendSpec: { sections: [] },
    ...overrides,
  }
}

function renderResult(result: React.ReactNode) {
  return renderToString(
    <ThemeProvider theme={createJBrowseTheme()}>
      <svg width={800} height={100} viewBox="0 0 800 100">
        {result as React.ReactElement}
      </svg>
    </ThemeProvider>,
  )
}

describe('renderSvg', () => {
  it('returns the chrome wrapper with no features when laidOutDataMap is empty', async () => {
    const result = await renderSvg(makeModel({ laidOutDataMap: new Map() }))
    expect(result).not.toBeNull()
    const html = renderResult(result)
    expect(html).toMatchSnapshot()
  })

  it('rejects when model.error is set, rather than drawing the error', async () => {
    await expect(
      renderSvg(
        makeModel({
          laidOutDataMap: new Map(),
          error: new Error('fetch failed'),
        }),
      ),
    ).rejects.toThrow('Cannot export: Error: fetch failed')
  })

  it('generates SVG with features in visible region', async () => {
    const data = makeData([
      { startBp: 1100, endBp: 1200 },
      { startBp: 1400, endBp: 1600 },
    ])
    const result = await renderSvg(
      makeModel({ laidOutDataMap: new Map([[0, data]]) }),
    )
    expect(result).not.toBeNull()
    const html = renderResult(result)
    expect(html).toMatchSnapshot()
  })

  it('generates empty SVG when data is not in visible region', async () => {
    const result = await renderSvg(
      makeModel({ laidOutDataMap: new Map([[99, makeData()]]) }),
    )
    expect(result).not.toBeNull()
    const html = renderResult(result)
    expect(html).toMatchSnapshot()
  })

  it('generates SVG with reversed region', async () => {
    mockView = {
      visibleRegionsPx: [
        {
          displayedRegionIndex: 0,
          start: 1000,
          end: 2000,
          reversed: true,
          screenStartPx: 0,
          screenEndPx: 800,
        },
      ],
      bpPerPx: 1,
      width: 800,
      totalWidthPx: 800,
      dynamicBlocks: { totalWidthPx: 800 },
    }

    const data = makeData([
      { startBp: 1100, endBp: 1200 },
      { startBp: 1400, endBp: 1600 },
    ])
    const result = await renderSvg(
      makeModel({ laidOutDataMap: new Map([[0, data]]) }),
    )
    expect(result).not.toBeNull()
    const html = renderResult(result)
    expect(html).toMatchSnapshot()
  })

  // The shell draws the pinned guide off `pinnedInk`, over the body, so the
  // display bakes no box of its own and the geometry is the model's.
  it('bakes the pinned highlight box the model declares, in the highlight hue', async () => {
    const data = makeData([
      { startBp: 1100, endBp: 1200 },
      { startBp: 1400, endBp: 1600 },
    ])
    const result = await renderSvg(
      makeModel({
        laidOutDataMap: new Map([[0, data]]),
        pinnedInk: [{ left: 318, top: 0, width: 204, height: 14 }],
      }),
    )
    const html = renderResult(result)
    expect(html).toContain('fill="rgb(255,177,29)" fill-opacity="0.25"')
    expect(html).toContain('stroke="rgb(255,177,29)"')
    expect(html).toContain('stroke-opacity="0.9"')
    expect(html).toContain('x="318"')
  })

  it('paints a box its color field value through the display palette', async () => {
    const data = {
      ...makeData([{ startBp: 1100, endBp: 1200 }]),
      rectColorValues: new Uint32Array([1]),
      colorValues: {
        field: 'biotype',
        values: ['lncRNA'],
        painted: [{ rowIndex: 0, valueIndex: 0 }],
        rows: [{ strand: undefined, groupKey: undefined }],
      },
    }
    const html = renderResult(
      await renderSvg(
        makeModel({
          laidOutDataMap: new Map([[0, data]]),
          fieldPalette: createFieldPalette('biotype', () => '#123456'),
        }),
      ),
    )
    expect(html).toContain('rgb(18,52,86)')
  })

  it('emits no highlight box when nothing is pinned', async () => {
    const data = makeData([{ startBp: 1100, endBp: 1200 }])
    const result = await renderSvg(
      makeModel({ laidOutDataMap: new Map([[0, data]]) }),
    )
    expect(renderResult(result)).not.toContain('rgb(255,177,29)')
  })

  // The exporting view draws the key off `legendSpec` beside the plot, so the
  // display's own export carries none: the same rows the chrome shows on
  // screen, or nothing when the reader put the key away.
  it('leaves the color key to the view, which draws it from the same spec', async () => {
    const data = makeData([{ startBp: 1100, endBp: 1200 }])
    const modelWith = (showLegend: boolean) =>
      makeModel({
        laidOutDataMap: new Map([[0, data]]),
        showLegend,
        legendSpec: legendSpecOf([
          {
            kind: 'categorical',
            id: 'impact',
            entries: [
              { value: 'HIGH', label: 'HIGH', color: '#d32f2f' },
              { value: 'LOW', label: 'LOW', color: '#fbc02d' },
            ],
          },
        ]),
      })
    const keyOf = (showLegend: boolean) =>
      renderResult(
        <SvgLegend model={modelWith(showLegend)} width={800} height={100} />,
      )
    expect(renderResult(await renderSvg(modelWith(true)))).not.toContain('HIGH')
    expect(keyOf(true)).toContain('HIGH')
    expect(keyOf(true)).toContain('#d32f2f')
    expect(keyOf(false)).not.toContain('HIGH')
  })

  // Runs last: SvgCanvas numbers clip ids from a module-global counter, so
  // extra renders here would renumber the snapshot tests' ids.
  it('offsets features and text by scrollTop so a scrolled track exports its viewport', async () => {
    const data = makeData([{ startBp: 1100, endBp: 1200 }])
    const render = renderResult
    const at = async (scrollTop: number) =>
      render(
        await renderSvg(
          makeModel({ laidOutDataMap: new Map([[0, data]]), scrollTop }),
        ),
      )
    expect(await at(0)).toContain('<rect x="80" y="0"')
    expect(await at(5)).toContain('<rect x="80" y="-5"')
    expect(await at(30)).not.toContain('<rect x="80"')
  })

  it('places label text on the same baseline the DOM overlay uses', async () => {
    const data = makeFeatureData({
      ...packFixtureRects([{ startBp: 1400, endBp: 1600 }]),
      flatbushItems: [
        makeFlatbushItem({ featureId: 'f0', startBp: 1400, endBp: 1600 }),
      ],
      floatingLabelsData: labelsMap({
        f0: {
          featureId: 'f0',
          minX: 1400,
          maxX: 1600,
          topY: 0,
          featureHeight: 10,
          nameLabel: {
            text: 'GENE1',
            textWidth: 40,
          },
        },
      }),
      featureCount: 1,
    })
    const html = renderResult(
      await renderSvg(makeModel({ laidOutDataMap: new Map([[0, data]]) })),
    )
    expect(html).toContain('y="21"')
    expect(html).toContain('GENE1')
  })

  it('exports the collapsed badge and drops the expanded one', async () => {
    const withBadge = async (expanded: boolean) => {
      const data = makeFeatureData({
        ...packFixtureRects([{ startBp: 1400, endBp: 1600 }]),
        flatbushItems: [
          makeFlatbushItem({ featureId: 'f0', startBp: 1400, endBp: 1600 }),
        ],
        floatingLabelsData: labelsMap({
          f0: {
            featureId: 'f0',
            minX: 1400,
            maxX: 1600,
            topY: 0,
            featureHeight: 10,
            nameLabel: {
              text: 'GENE1',
              textWidth: 40,
            },
            moreIsoformsLabel: {
              text: expanded ? 'show fewer' : '+3 more',
              textWidth: 30,
              hidden: 3,
              expanded,
            },
          },
        }),
        featureCount: 1,
      })
      return renderResult(
        await renderSvg(makeModel({ laidOutDataMap: new Map([[0, data]]) })),
      )
    }
    const collapsed = await withBadge(false)
    expect(collapsed).toContain('GENE1')
    expect(collapsed).toContain('+3 more')
    const expanded = await withBadge(true)
    expect(expanded).toContain('GENE1')
    expect(expanded).not.toContain('show fewer')
  })

  it('omits labels whose feature is scrolled far outside the exported viewport', async () => {
    const label = (text: string) => ({
      text,
      textWidth: 40,
    })
    const data = makeFeatureData({
      ...packFixtureRects([{ startBp: 1400, endBp: 1600 }]),
      flatbushItems: [
        makeFlatbushItem({ featureId: 'near', startBp: 1400, endBp: 1600 }),
        makeFlatbushItem({ featureId: 'far', startBp: 1400, endBp: 1600 }),
      ],
      floatingLabelsData: labelsMap({
        near: {
          featureId: 'near',
          minX: 1400,
          maxX: 1600,
          topY: 0,
          featureHeight: 10,
          nameLabel: label('IN-VIEWPORT'),
        },
        far: {
          featureId: 'far',
          minX: 1400,
          maxX: 1600,
          topY: 5000,
          featureHeight: 10,
          nameLabel: label('OFF-VIEWPORT'),
        },
      }),
      featureCount: 2,
    })
    const html = renderResult(
      await renderSvg(makeModel({ laidOutDataMap: new Map([[0, data]]) })),
    )
    expect(html).toContain('IN-VIEWPORT')
    expect(html).not.toContain('OFF-VIEWPORT')

    const scrolled = renderResult(
      await renderSvg(
        makeModel({ laidOutDataMap: new Map([[0, data]]), scrollTop: 5000 }),
      ),
    )
    expect(scrolled).toContain('OFF-VIEWPORT')
    expect(scrolled).not.toContain('IN-VIEWPORT')
  })

  it('writes only the labels and peptide letters the exported viewport shows', async () => {
    const label = (text: string) => ({ text, textWidth: 40 })
    const at = (featureId: string, topY: number, text: string) => ({
      featureId,
      minX: 1400,
      maxX: 1600,
      topY,
      featureHeight: 10,
      nameLabel: label(text),
    })
    const peptide = (aminoAcid: string, topPx: number) => ({
      startBp: 1400,
      endBp: 1403,
      aminoAcid,
      proteinIndex: 0,
      topPx,
      heightPx: 10,
      isStopOrNonTriplet: false,
      isTranslExcept: false,
      flatbushIdx: 0,
    })
    mockView = { ...mockView, bpPerPx: PEPTIDE_TEXT_MAX_BP_PER_PX }
    const data = {
      ...makeFeatureData({
        ...packFixtureRects([{ startBp: 1400, endBp: 1600 }]),
        flatbushItems: ['a', 'b', 'c'].map(featureId =>
          makeFlatbushItem({ featureId, startBp: 1400, endBp: 1600 }),
        ),
        floatingLabelsData: labelsMap({
          a: at('a', 70, 'AT-EDGE'),
          b: at('b', 300, 'BELOW-FOLD'),
          c: at('c', 1000, 'FAR-BELOW'),
        }),
        featureCount: 3,
      }),
      aminoAcidOverlay: [peptide('W', 20), peptide('Q', 300)],
    }
    const html = renderResult(
      await renderSvg(makeModel({ laidOutDataMap: new Map([[0, data]]) })),
    )
    expect(html).toContain('AT-EDGE')
    expect(html).not.toContain('BELOW-FOLD')
    expect(html).not.toContain('FAR-BELOW')
    expect(html).toContain('>W<')
    expect(html).not.toContain('>Q<')

    const scrolled = renderResult(
      await renderSvg(
        makeModel({ laidOutDataMap: new Map([[0, data]]), scrollTop: 280 }),
      ),
    )
    expect(scrolled).toContain('BELOW-FOLD')
    expect(scrolled).not.toContain('AT-EDGE')
    expect(scrolled).toContain('>Q<')
    expect(scrolled).not.toContain('>W<')
  })

  // 1000bp over 800px: a feature at 1900-1960bp spans 720-768px, and a name
  // the baked width says fits it runs past the view's 800px right edge in the
  // export's font, so it is anchored by its end at the edge, where a wider
  // renderer face cannot carry it past. One at 80px below a
  // 100px display starts 2px from the bottom, and is dropped.
  it('ends a label the right edge would cut at that edge, and drops one the bottom would cut', async () => {
    const cutRight = 'CUT AT THE RIGHT EDGE OF THE VIEW'
    expect(
      720 + measureText(cutRight, LABEL_FONT_SIZE, 'sans-serif'),
    ).toBeGreaterThan(800)
    const feature = (
      featureId: string,
      minX: number,
      maxX: number,
      topY: number,
      text: string,
    ) => ({
      featureId,
      minX,
      maxX,
      topY,
      featureHeight: 10,
      nameLabel: { text, textWidth: 40 },
    })
    const data = makeFeatureData({
      ...packFixtureRects([{ startBp: 1400, endBp: 1600 }]),
      flatbushItems: ['whole', 'right', 'bottom'].map(featureId =>
        makeFlatbushItem({ featureId, startBp: 1400, endBp: 1600 }),
      ),
      floatingLabelsData: labelsMap({
        whole: feature('whole', 1400, 1600, 0, 'WHOLE'),
        right: feature('right', 1900, 1960, 0, cutRight),
        bottom: feature('bottom', 1400, 1600, 80, 'CUT AT THE BOTTOM'),
      }),
      featureCount: 3,
    })
    const html = renderResult(
      await renderSvg(makeModel({ laidOutDataMap: new Map([[0, data]]) })),
    )
    const openingTag = (text: string) =>
      new RegExp(`(<text[^>]*>)${text}<`).exec(html)?.[1]
    expect(openingTag('WHOLE')).toContain('text-anchor="start"')
    expect(openingTag(cutRight)).toMatch(/ x="800" .*text-anchor="end"/)
    expect(html).not.toContain('CUT AT THE BOTTOM')
  })
})
