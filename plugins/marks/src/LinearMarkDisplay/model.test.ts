import { createElement } from 'react'

import Plugin from '@jbrowse/core/Plugin'
import {
  ConfigurationSchema,
  getConfigurationSchemaDefinition,
  getConfigurationSchemaUnion,
  isSlotDefinitionEntry,
  setConf,
} from '@jbrowse/core/configuration'
import WidgetType from '@jbrowse/core/pluggableElementTypes/WidgetType'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { runTransforms } from '@jbrowse/core/util/featureTransforms'
import { MAX_GROUPS } from '@jbrowse/core/util/groupKeys'
import {
  DEFAULT_MARK_COLOR,
  NO_VALUE_ABGR,
  encodeFeatures,
} from '@jbrowse/core/util/markEncoding'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'
import { thresholdPalette } from '@jbrowse/core/util/thresholdScale'
import {
  clickMenuItem,
  createDisplayTestEnvironment,
  menuSubItems,
} from '@jbrowse/display-test-utils'
import { YSCALEBAR_LABEL_OFFSET, axisPlotBox } from '@jbrowse/display-ui'
import { asArrayType, destroy, isType, types } from '@jbrowse/mobx-state-tree'
import LinearGenomeViewPlugin, {
  linearGenomeViewStateModelFactory,
} from '@jbrowse/plugin-linear-genome-view'
import WigglePlugin from '@jbrowse/plugin-wiggle'
import {
  LINK_NO_REGION,
  pointInsetPx,
  rowSlot,
} from '@jbrowse/render-core/marks'
import { render, screen, waitFor } from '@testing-library/react'
import { autorun } from 'mobx'

import MarkFacetChips from './components/MarkFacetChips.tsx'
import { configSchemaFactory } from './configSchema.ts'
import { findMarkHit, hitLocString } from './findMarkHit.ts'
import { markTransformStep } from './markTransformConfigSchema.ts'
import { stateModelFactory } from './model.ts'
import { defaultPlot } from './plotDefault.ts'
import { placeTextMarks } from './textMarks.ts'

import type { LinearMarkDisplayModel } from './model.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { MenuItem } from '@jbrowse/core/ui'
import type { EncodedLayersResult } from '@jbrowse/core/util/markEncoding'
import type { IAnyType } from '@jbrowse/mobx-state-tree'
import type { MarkRamp } from '@jbrowse/render-core/marks'

const REGION = {
  refName: 'ctgA',
  start: 0,
  end: 10_000,
  assemblyName: 'volvox',
}

const WIDE_REGION = {
  refName: 'ctgA',
  start: 0,
  end: 8_000_000,
  assemblyName: 'volvox',
}

function createTestEnvironment(
  marks: unknown[],
  region: typeof REGION | (typeof REGION)[] = REGION,
  adapterType = 'BedAdapter',
  display: Record<string, unknown> = {},
  rpcCall?: (sessionId: string, method: string, args: unknown) => unknown,
) {
  const regions = Array.isArray(region) ? region : [region]
  return createDisplayTestEnvironment<LinearMarkDisplayModel>({
    plugins: [new LinearGenomeViewPlugin(), new WigglePlugin()],
    trackType: 'FeatureTrack',
    adapter: { name: adapterType, config: { type: adapterType } },
    displayName: 'LinearMarkDisplay',
    configSchema: () => configSchemaFactory(),
    stateModel: (pm, schema) => stateModelFactory(pm, schema),
    viewModel: linearGenomeViewStateModelFactory,
    displayConfig: { marks, ...display },
    regions,
    assemblyRegions: regions,
    onViewReady: view => {
      view.showAllRegions()
    },
    rpcCall,
  })
}

type Layer = EncodedLayersResult['layers'][number]

function ramp(
  extent: [number, number],
  pinnedDomain?: [number, number],
): Extract<Layer['scale'], { kind: 'ramp' }> {
  return {
    kind: 'ramp',
    field: 'score',
    scale: 'linear',
    domain: pinnedDomain ?? extent,
    pinned: [pinnedDomain !== undefined, pinnedDomain !== undefined],
    extent,
    lut: new Uint8Array(256 * 4),
  }
}

function extremes(y: number[]) {
  let yMin = Infinity
  let yMax = -Infinity
  for (const v of y) {
    yMin = v < yMin ? v : yMin
    yMax = v > yMax ? v : yMax
  }
  return { yMin, yMax }
}

function result(
  layers: {
    y: number[]
    row?: number[]
    color?: number[]
    scale?: Layer['scale']
    shapeScale?: Layer['shapeScale']
  }[],
  facet?: EncodedLayersResult['facet'],
): EncodedLayersResult {
  return {
    facet,
    layers: layers.map(({ y, row, color, scale, shapeScale }) => ({
      count: y.length,
      skipped: 0,
      x: Uint32Array.from(y.map((_, i) => i * 100)),
      x2: Uint32Array.from(y.map((_, i) => i * 100 + 50)),
      y: Float32Array.from(y),
      row: row ? Uint32Array.from(row) : undefined,
      color: color ? Uint32Array.from(color) : new Uint32Array(y.length),
      shape: new Uint8Array(y.length),
      featureIndex: Uint32Array.from(y.map((_, i) => i)),
      ...extremes(y),
      scale,
      shapeScale,
    })),
  }
}

test('unwritten, the tooltip names no feature and no layer asks for the lane; written, each mark a hover reaches reads it', () => {
  const marks = [
    { mark: 'point', encoding: { y: 'score' } },
    { mark: 'rect' },
    { mark: 'text' },
  ]
  const tooltipOf = (display: Record<string, unknown>) =>
    createTestEnvironment(marks, REGION, 'BedAdapter', display)
      .createDisplay()
      .display.rpcProps()
      .layers.map(l => [l.encoding.tooltip, l.lanes.includes('tooltip')])
  expect(tooltipOf({})).toEqual([
    [undefined, false],
    [undefined, false],
    [undefined, false],
  ])
  expect(tooltipOf({ tooltip: 'name' })).toEqual([
    ['name', true],
    ['name', true],
    [undefined, false],
  ])
  expect(tooltipOf({ tooltip: { show: false, field: 'name' } })).toEqual([
    [undefined, false],
    [undefined, false],
    [undefined, false],
  ])
})

test('the config reaches the worker as one encoding per mark, jexl unevaluated', () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'bar',
      encoding: {
        y: 'score',
        color: { field: 'strand', scale: { type: 'ordinal', domain: [1, -1] } },
      },
    },
    {
      mark: 'point',
      encoding: {
        x: "jexl:get(feature,'thickStart')",
        y: 'jexl:feature.score*2',
        color: { value: "jexl:get(feature,'name')=='a'?'red':'blue'" },
        shape: { value: 'triangle-down' },
      },
    },
    {
      mark: 'rect',
      encoding: {
        color: {
          field: 'score',
          scale: {
            type: 'log',
            domainMin: 1,
            domainMax: 1000,
            range: ['white', 'red'],
          },
        },
      },
    },
  ])
  const { display } = createDisplay()
  expect(display.markTypes).toEqual(['bar', 'point', 'rect'])
  expect(display.rpcProps()).toEqual({
    transform: [],
    layers: [
      {
        encoding: {
          x: 'start',
          x2: 'end',
          y: 'score',
          row: undefined,
          color: { field: 'strand', scale: 'ordinal' },
        },
        lanes: ['y', 'row', 'colorKey'],
      },
      {
        encoding: {
          x: "jexl:get(feature,'thickStart')",
          x2: 'end',
          y: 'jexl:feature.score*2',
          row: undefined,
          color: "jexl:get(feature,'name')=='a'?'red':'blue'",
          shape: 'triangle-down',
        },
        lanes: ['y', 'row', 'color', 'glyph', 'index'],
      },
      {
        encoding: {
          x: 'start',
          x2: 'end',
          y: undefined,
          row: undefined,
          color: { field: 'score', scale: 'threshold' },
        },
        lanes: ['row', 'colorValue'],
      },
    ],
  })
  expect(display.markList.map(m => m.pass.id)).toEqual([
    'bar#0',
    'point#1',
    'rect#2',
  ])
})

test('the filter list reaches the worker: each expression a step, the field tests one step', () => {
  const { display } = createTestEnvironment(
    [{ mark: 'point', encoding: { y: 'score' } }],
    REGION,
    'BedAdapter',
    {
      filter: [
        { field: 'score', gte: 5 },
        "jexl:get(feature,'name') != 'x'",
        { field: 'strand', equal: 1 },
      ],
    },
  ).createDisplay()
  expect(display.plotRequest().transform).toEqual([
    { type: 'filter', expr: "jexl:get(feature,'name') != 'x'" },
    {
      type: 'filter',
      predicates: [
        { field: 'score', gte: 5 },
        { field: 'strand', equal: 1 },
      ],
    },
  ])
})

test('a text mark asks the worker for the text lane and no hit index, and takes no place in the mark list', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'text', encoding: { y: 'score' } },
    { mark: 'bar', encoding: { y: 'score' } },
  ])
  const { display } = createDisplay()
  const [text, bar] = display.rpcProps().layers
  expect(text).toMatchObject({
    encoding: { y: 'score', text: 'name' },
    lanes: ['y', 'row', 'text'],
  })
  expect(bar!.lanes).toEqual(['y', 'row'])
  expect(display.markList.map(m => [m.pass.id, m.markIndex])).toEqual([
    ['bar#1', 1],
  ])
})

test("a text mark's values fold into the axis, and one naming no y asks for no y lane and draws without one", () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'text', encoding: { y: 'score' } },
  ])
  const { display } = createDisplay()
  expect(display.notices).toEqual([])
  display.setRpcData(0, result([{ y: [3, 90] }]), REGION)
  expect(display.domain![1]).toBeGreaterThanOrEqual(90)
  const banded = createTestEnvironment([{ mark: 'text' }]).createDisplay()
    .display
  expect(banded.notices).toEqual([])
  expect(banded.textMarkEntries[0]).toMatchObject({
    placed: true,
    valued: false,
    ownColor: false,
  })
  expect(banded.rpcProps().layers[0]!.lanes).toEqual(['row', 'text'])
  banded.setRpcData(0, result([{ y: [] }]), REGION)
  expect(banded.domain).toBeUndefined()
})

test('a text mark beside points keeps the points where they were', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'point', encoding: { y: 'score', size: 6 } },
    { mark: 'text', encoding: { y: 'score', color: { value: 'red' } } },
  ])
  const { display } = createDisplay()
  expect(display.valueInsetPx).toBe(pointInsetPx(6))
  expect(display.textMarkEntries[1]!.ownColor).toBe(true)
  const alone = createTestEnvironment([
    { mark: 'text', encoding: { y: 'score' } },
  ]).createDisplay().display
  expect(alone.valueInsetPx).toBe(0)
})

test.each([
  ['rect', pointInsetPx(6)],
  ['line', pointInsetPx(6)],
  ['link', 0],
  ['bar', 0],
])('points beside a %s get %d px at the axis ends', (mark, inset) => {
  const { createDisplay } = createTestEnvironment([
    { mark, encoding: mark === 'rect' ? {} : { y: 'score' } },
    { mark: 'point', encoding: { y: 'score', size: 6 } },
  ])
  expect(createDisplay().display.valueInsetPx).toBe(inset)
})

test('a slot write only a label reads leaves the mark list as it was, so the backend stands', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'point', encoding: { y: 'score' } },
    { mark: 'text', encoding: { y: 'score' } },
  ])
  const { display } = createDisplay()
  // Tracked, as the chrome tracks it: outside a reaction a computed answers
  // afresh on every read, so identity is a question only an observer can ask.
  const lists: unknown[] = []
  const stop = autorun(() => {
    lists.push(display.markList)
  })
  display.setPointSize(9)
  expect(display.textMarkEntries[1]!.ownColor).toBe(false)
  setConf(display.conf.marks[1]!, ['encoding', 'color', 'value'], 'red')
  expect(display.textMarkEntries[1]!.ownColor).toBe(true)
  stop()
  expect(lists).toHaveLength(1)
})

test('the worker fills the text lane the request names, and the placement reads it back', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
    { mark: 'text', encoding: { y: 'score' } },
    { mark: 'text', encoding: { text: 'type' } },
  ])
  const { display } = createDisplay()
  const feats = [
    new SimpleFeature({
      uniqueId: 'a',
      refName: 'ctgA',
      start: 1000,
      end: 2000,
      score: 5,
      name: 'geneA',
      type: 'gene',
    }),
    new SimpleFeature({
      uniqueId: 'b',
      refName: 'ctgA',
      start: 6000,
      end: 7000,
      score: 9,
      name: 'geneB',
    }),
  ]
  const { layers } = display.rpcProps()
  display.setRpcData(
    0,
    {
      layers: layers.map(request =>
        encodeFeatures(feats, request.encoding, request.lanes),
      ),
    },
    REGION,
  )
  const [, named, typed] = display.rpcDataMap.get(0)!.layers
  expect(named!.text).toEqual(['geneA', 'geneB'])
  expect(named!.y).toBeDefined()
  expect(typed!.text).toEqual(['gene', ''])
  expect(typed!.y).toBeUndefined()
  const labels = placeTextMarks(
    display.textMarkEntries,
    display.rpcDataMap,
    display.renderBlocks,
    display.renderState,
    { size: 11, family: 'sans-serif' },
    'black',
  )
  expect(labels.map(l => [l.markIndex, l.text])).toEqual([
    [1, 'geneA'],
    [2, 'gene'],
    [1, 'geneB'],
  ])
  const { canvasHeight } = display.renderState
  // the typed label names no y, so it sits in the middle of the one band
  expect(labels[1]!.baseline).toBeCloseTo(canvasHeight / 2 + 11 * 0.34)
  expect(labels[0]!.baseline).toBeLessThan(canvasHeight / 2)
})

test('a hover on a mark after a text mark lights its own ink', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'text', encoding: { row: 'sampleIndex' } },
    { mark: 'rect', encoding: { row: 'sampleIndex' } },
  ])
  const { display } = createDisplay()
  display.setRpcData(
    0,
    result([
      { y: [0], row: [0] },
      { y: [0, 0], row: [0, 1] },
    ]),
    REGION,
  )
  display.setHoveredFeature(hitOn(display, 1, 1))
  const [box] = display.hoverInk
  expect(box!.height).toBe(display.renderState.canvasHeight / 2)
  expect(box!.top).toBeGreaterThan(display.renderState.canvasHeight / 2)
})

test('the domain spans every valued layer and widens to the origin for a bar', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
    { mark: 'point', encoding: { y: 'other' } },
  ])
  const { display } = createDisplay()
  expect(display.domain).toBeUndefined()
  display.setRpcData(0, result([{ y: [3, 8] }, { y: [12, 20] }]), REGION)
  expect(display.domain).toEqual([0, 20])
  expect(display.renderState.domainY).toEqual([0, 20])
})

// A multi-BigWig's features arrive source after source, and a faceted layer's
// section after section, so `x` is no sorted list a window can be searched in.
test('the domain folds every instance in the window, whatever order x arrives in', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
  ])
  const { display, view } = createDisplay()
  const x = [5000, 6000, 7000, 8000, 9000, 100, 1000, 2000, 3000, 4000]
  const y = [50, 60, 70, 80, 90, 1, 2, 3, 4, 5]
  display.setRpcData(
    0,
    {
      layers: [
        {
          count: x.length,
          skipped: 0,
          x: Uint32Array.from(x),
          x2: Uint32Array.from(x, v => v + 50),
          y: Float32Array.from(y),
          color: new Uint32Array(x.length),
          featureIndex: Uint32Array.from(x, (_, i) => i),
          ...extremes(y),
        },
      ],
    },
    REGION,
  )
  view.setNewView(5, 600)
  expect(display.domain).toEqual([0, 60])
})

test("the display's y scale is the axis: its type and its pinned ends", () => {
  const { createDisplay } = createTestEnvironment(
    [{ mark: 'bar', encoding: { y: 'score' } }],
    REGION,
    'BedAdapter',
    {
      encoding: {
        y: { scale: { type: 'log', domainMin: 1, domainMax: 1000 } },
      },
    },
  )
  const { display } = createDisplay()
  expect(display.scaleType).toBe('log')
  expect(display.resolvedDomainMin).toBe(1)
  expect(display.resolvedDomainMax).toBe(1000)
  display.setRpcData(0, result([{ y: [3, 8] }]), REGION)
  expect(display.domain).toEqual([1, 1000])
  expect(display.valueScales[0]!.scaleType).toBe('log')
  expect(display.renderState.scaleTypeY).toBe('log')
})

test('nothing declared is the linear autoscaled form it always was', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
  ])
  const { display } = createDisplay()
  expect(display.scaleType).toBe('linear')
  expect(display.pinsDomain).toBe(false)
  display.setRpcData(0, result([{ y: [3, 8] }]), REGION)
  expect(display.domain).toEqual([0, 8])
})

// A spiky distribution is what tells the quantiles apart: 1 spends the whole
// axis on the one outlier, a quantile below it clips it and leaves the
// baseline readable.
test('the fence encoding.y names is the one the domain takes', () => {
  const spiky = [...Array.from({ length: 99 }, () => 2), 1000]
  const local = createTestEnvironment(
    [{ mark: 'bar', encoding: { y: 'score' } }],
    REGION,
    'BedAdapter',
    { encoding: { y: { scale: { fenceQuantile: 1 } } } },
  ).createDisplay().display
  local.setRpcData(0, result([{ y: spiky }]), REGION)
  expect(local.domain![1]).toBe(1000)

  const clipped = createTestEnvironment(
    [{ mark: 'bar', encoding: { y: 'score' } }],
    REGION,
    'BedAdapter',
    { encoding: { y: { scale: { fenceQuantile: 0.99 } } } },
  ).createDisplay().display
  clipped.setRpcData(0, result([{ y: spiky }]), REGION)
  expect(clipped.domain![1]).toBeLessThan(10)

  const symlogTop = (constant: number) => {
    const { display } = createTestEnvironment(
      [{ mark: 'bar', encoding: { y: 'score' } }],
      REGION,
      'BedAdapter',
      {
        encoding: {
          y: { scale: { type: 'symlog', constant, fenceQuantile: 0.99 } },
        },
      },
    ).createDisplay()
    display.setRpcData(0, result([{ y: spiky }]), REGION)
    return display.autoscaleRange![1]
  }
  expect(symlogTop(0)).toBeCloseTo(65.3, 1)
  expect(symlogTop(0.1)).toBeCloseTo(44)
})

// Every value scale opens the one Y axis widget, which holds the scale type
// and Clip outliers among the rest.
test('the track menu offers the Y axis row', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
  ])
  const { display } = createDisplay()
  expect(
    display.trackMenuItems().map(item => ('label' in item ? item.label : '')),
  ).toContain('Y axis...')
})

test('the track menu offers the mark form and, under Advanced, the plot as text', () => {
  const { display } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
  ]).createDisplay()
  const items = display.trackMenuItems()
  expect(items.map(i => ('label' in i ? i.label : ''))).toContain(
    'Edit marks...',
  )
  expect(
    menuSubItems(items, 'Advanced').map(i => ('label' in i ? i.label : '')),
  ).toEqual(['Edit plot...'])
})

test('one end of the declared domain pins and the other autoscales', () => {
  const { createDisplay } = createTestEnvironment(
    [{ mark: 'bar', encoding: { y: 'score' } }],
    REGION,
    'BedAdapter',
    { encoding: { y: { scale: { domainMax: 50 } } } },
  )
  const { display } = createDisplay()
  expect(display.resolvedDomainMin).toBeUndefined()
  expect(display.resolvedDomainMax).toBe(50)
})

test("pinning the current range lands on the display's scale", () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
  ])
  const { display } = createDisplay()
  display.setRpcData(0, result([{ y: [3, 40] }]), REGION)
  const drawn = display.domain!
  expect(drawn[1]).toBeGreaterThanOrEqual(40)
  display.setDomainMin(drawn[0])
  display.setDomainMax(drawn[1])
  expect([
    display.conf.encoding.y.scale.domainMin,
    display.conf.encoding.y.scale.domainMax,
  ]).toEqual(drawn)
  expect(display.pinsDomain).toBe(true)
})

test('the score menu edits encoding.y, the one place the axis is written', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
    { mark: 'point', encoding: { y: 'other' } },
  ])
  const { display } = createDisplay()
  display.setDomainMax(200)
  expect(display.conf.encoding.y.scale.domainMax).toBe(200)
  expect(display.resolvedDomainMax).toBe(200)
  display.setScaleType('log')
  expect(display.conf.encoding.y.scale.type).toBe('log')
  expect(display.scaleType).toBe('log')
  display.setDomainMax(undefined)
  expect(display.conf.encoding.y.scale.domainMax).toBeUndefined()
  expect(display.pinsDomain).toBe(false)
})

test('an unpinned ramp domain is the union of the loaded regions extremes', () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'bar',
      encoding: {
        y: 'score',
        color: { field: 'score', scale: { type: 'linear' } },
      },
    },
  ])
  const { display } = createDisplay()
  display.setRpcData(0, result([{ y: [3, 8], scale: ramp([3, 8]) }]), REGION)
  expect((display.paintScales[0] as MarkRamp).domain).toEqual([3, 8])
  display.setRpcData(1, result([{ y: [1, 20], scale: ramp([1, 20]) }]), REGION)
  expect((display.paintScales[0] as MarkRamp).domain).toEqual([1, 20])
  expect(display.colorScales[0]).toMatchObject({
    kind: 'ramp',
    domain: [1, 20],
  })
})

test('a pinned ramp domain is every region s, whatever they hold', () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'bar',
      encoding: {
        y: 'score',
        color: {
          field: 'score',
          scale: { type: 'linear', domainMin: 0, domainMax: 100 },
        },
      },
    },
  ])
  const { display } = createDisplay()
  display.setRpcData(
    0,
    result([{ y: [3, 8], scale: ramp([3, 8], [0, 100]) }]),
    REGION,
  )
  display.setRpcData(
    1,
    result([{ y: [1, 20], scale: ramp([1, 20], [0, 100]) }]),
    REGION,
  )
  expect((display.paintScales[0] as MarkRamp).domain).toEqual([0, 100])
})

// Two marks measuring two quantities is two plots, not two axes: the display
// declares one scale and every drawing mark folds into it.
test('two valued marks share the one axis, whatever they measure', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
    { mark: 'point', encoding: { y: 'coverage' } },
  ])
  const { display } = createDisplay()
  display.setRpcData(0, result([{ y: [3, 8] }, { y: [200, 900] }]), REGION)
  expect(display.domain).toEqual([0, 900])
  expect(display.renderState.domainY).toEqual([0, 900])
  expect(display.valueScales).toHaveLength(1)
  const [only] = display.valueScales
  expect(only).toMatchObject({ domain: [0, 900] })
  expect(only!.side).toBeUndefined()
  expect(only!.caption).toBe('')
  expect(display.axes.map(a => a.side)).toEqual([undefined])
})

function ruleMarksOf(display: LinearMarkDisplayModel) {
  return display.axes[0]?.ruleMarks ?? []
}

test('a rule widens the axis to reach it and lands on its own value', () => {
  const { createDisplay } = createTestEnvironment(
    [{ mark: 'point', encoding: { y: 'neg_log10_p' } }],
    REGION,
    'BedAdapter',
    {
      encoding: {
        y: { rules: [20, { value: 5, color: 'red', label: 'suggestive' }] },
      },
    },
  )
  const { display } = createDisplay()
  expect(ruleMarksOf(display)).toEqual([])
  display.setRpcData(0, result([{ y: [3, 8] }]), REGION)
  expect(display.domain).toEqual([0, 20])
  const [axis] = display.axes
  const { yTop, yBottom } = axis!.ticks
  const [top, suggestive] = ruleMarksOf(display)
  expect(top).toEqual({ value: 20, y: yTop })
  expect(suggestive).toMatchObject({
    value: 5,
    color: 'red',
    label: 'suggestive',
  })
  expect(suggestive!.y).toBeCloseTo(yBottom - (5 / 20) * (yBottom - yTop))
})

test('a rule at zero is a rule, and a pinned end that excludes one drops it', () => {
  const { createDisplay } = createTestEnvironment(
    [{ mark: 'point', encoding: { y: 'log_ratio' } }],
    REGION,
    'BedAdapter',
    { encoding: { y: { scale: { domainMax: 10 }, rules: [0, 100] } } },
  )
  const { display } = createDisplay()
  display.setRpcData(0, result([{ y: [2, 8] }]), REGION)
  expect(display.domain).toEqual([0, 10])
  expect(ruleMarksOf(display).map(r => r.value)).toEqual([0])
})

test('a rule on a log axis sits where the log places its value', () => {
  const { createDisplay } = createTestEnvironment(
    [{ mark: 'point', encoding: { y: 'score' } }],
    REGION,
    'BedAdapter',
    {
      encoding: {
        y: {
          scale: { type: 'log', domainMin: 1, domainMax: 100 },
          rules: [10],
        },
      },
    },
  )
  const { display } = createDisplay()
  display.setRpcData(0, result([{ y: [3, 8] }]), REGION)
  const { yTop, yBottom } = display.axes[0]!.ticks
  expect(ruleMarksOf(display)[0]!.y).toBeCloseTo((yTop + yBottom) / 2)
})

// The axis resolves symlog's constant from the domain inside `computeYTicks`,
// the bars from the render state; both are far from the 1 the bars once took.
test.each([
  ['derived from the domain, 0.05', {}],
  ['configured, 5', { constant: 5 }],
])(
  'a symlog axis ticks each value at the height its bar reaches, its constant %s',
  (_label, constant) => {
    const { createDisplay } = createTestEnvironment(
      [{ mark: 'bar', encoding: { y: 'score' } }],
      REGION,
      'BedAdapter',
      {
        encoding: {
          y: {
            scale: {
              type: 'symlog',
              domainMin: -20,
              domainMax: 50,
              ...constant,
            },
            rules: [7],
          },
        },
      },
    )
    const { display } = createDisplay()
    display.setRpcData(0, result([{ y: [1] }]), REGION)
    const { ticks } = display.axes[0]!
    const tickAt = (value: number) =>
      ticks.items.find(t => t.value === value)!.y
    const valued = ticks.items.map(t => t.value).filter(v => v !== 0)
    expect(valued.length).toBeGreaterThan(3)
    const values = [...valued, 7]
    display.setRpcData(0, result([{ y: values }]), REGION)
    const [rule] = ruleMarksOf(display)
    values.forEach((value, i) => {
      display.setHoveredFeature(hitOn(display, 0, i))
      const [box] = display.hoverInk
      const [valueEnd, originEnd] =
        value > 0
          ? [box!.top, box!.top + box!.height]
          : [box!.top + box!.height, box!.top]
      expect(valueEnd).toBeCloseTo(value === 7 ? rule!.y : tickAt(value), 3)
      expect(originEnd).toBeCloseTo(tickAt(0), 3)
    })
  },
)

test('a rule in a banded plot is placed in the band every row repeats', () => {
  const { createDisplay } = createTestEnvironment(
    [{ mark: 'bar', encoding: { y: 'score' } }],
    REGION,
    'BedAdapter',
    { facet: 'source', encoding: { y: { rules: [4] } } },
  )
  const { display } = createDisplay()
  display.setRpcData(
    0,
    result(
      [{ y: [3, 8], row: [0, 1] }],
      [
        { key: 'a', firstRow: 0, rowCount: 1 },
        { key: 'b', firstRow: 1, rowCount: 1 },
      ],
    ),
    REGION,
  )
  const [axis] = display.axes
  expect(axis!.bandTops).toHaveLength(2)
  const [rule] = ruleMarksOf(display)
  const { yTop, yBottom } = axis!.ticks
  expect(yBottom).toBeLessThanOrEqual(axis!.height)
  expect(rule!.y).toBe(yBottom - (4 / 8) * (yBottom - yTop))
})

test('the axis carries only the caption title writes, at every zoom', () => {
  const multiscale = [
    { mark: 'bar', encoding: { y: 'score' }, maxBpPerPx: 4 },
    { mark: 'bar', encoding: { y: 'count' }, minBpPerPx: 4 },
  ]
  const captions = (y: Record<string, unknown>) => {
    const { display, view } = createTestEnvironment(
      multiscale,
      REGION,
      'BedAdapter',
      { encoding: { y: { axis: y } } },
    ).createDisplay()
    view.zoomTo(2)
    const zoomedIn = display.valueScales[0]!.caption
    view.zoomTo(8)
    return [zoomedIn, display.valueScales[0]!.caption]
  }
  expect(captions({})).toEqual(['', ''])
  expect(captions({ title: 'Alu copies' })).toEqual([
    'Alu copies',
    'Alu copies',
  ])
})

test('two fields, or an expression, leave the axis untitled until title names it', () => {
  const caption = (marks: unknown[], y: Record<string, unknown> = {}) =>
    createTestEnvironment(marks, REGION, 'BedAdapter', {
      encoding: { y: { axis: y } },
    }).createDisplay().display.valueScales[0]!.caption
  const expression = [{ mark: 'bar', encoding: { y: 'jexl:feature.score*2' } }]
  expect(caption(expression)).toBe('')
  expect(caption(expression, { title: 'doubled score' })).toBe('doubled score')
  expect(
    caption(
      [
        { mark: 'bar', encoding: { y: 'score' } },
        { mark: 'point', encoding: { y: 'score' } },
      ],
      { title: '-log10 p' },
    ),
  ).toBe('-log10 p')
})

test('an unset or empty title leaves the axis bare, and a reset returns it there', () => {
  const marks = [{ mark: 'bar', encoding: { y: 'score' } }]
  const titled = (y: Record<string, unknown>) =>
    createTestEnvironment(marks, REGION, 'BedAdapter', {
      encoding: { y: { axis: y } },
    }).createDisplay().display
  expect(titled({}).valueScales[0]!.caption).toBe('')
  expect(titled({ title: '' }).valueScales[0]!.caption).toBe('')
  const display = titled({ title: 'score' })
  expect(display.valueScales[0]!.caption).toBe('score')
  setConf(display, ['encoding', 'y', 'axis', 'title'], undefined)
  expect(display.valueScales[0]!.caption).toBe('')
})

test('a banded plot carries its one caption, which the chrome draws once', () => {
  const { createDisplay } = createTestEnvironment(
    [{ mark: 'bar', encoding: { y: 'score' } }],
    REGION,
    'BedAdapter',
    { facet: 'source', encoding: { y: { axis: { title: 'score' } } } },
  )
  const { display } = createDisplay()
  display.setRpcData(
    0,
    result(
      [{ y: [3, 8], row: [0, 1] }],
      [
        { key: 'a', firstRow: 0, rowCount: 1 },
        { key: 'b', firstRow: 1, rowCount: 1 },
      ],
    ),
    REGION,
  )
  expect(display.valueScales[0]!.bandTops).toHaveLength(2)
  expect(display.valueScales[0]!.caption).toBe('score')
})

function noticesOf(marks: unknown[], display: Record<string, unknown> = {}) {
  return createTestEnvironment(
    marks,
    REGION,
    'BedAdapter',
    display,
  ).createDisplay().display.notices
}

// The encoder reads a missing y as 0 for every feature, so a bar with only a
// color was an empty track with no message, and then a track that would not
// load. It loads, draws nothing for that mark, and says so.
test('a bar or point naming no y loads, draws nothing and says so', () => {
  expect(
    noticesOf([{ mark: 'bar', encoding: { color: { value: 'red' } } }]),
  ).toEqual([
    'mark 0 encoding.y: a bar stands at a value, and names no y field while no step before it writes one — a coverage, or an aggregate with one op — so it draws nothing',
  ])
  expect(noticesOf([{ mark: 'point', encoding: { y: '' } }])).toHaveLength(1)
  expect(noticesOf([{ mark: 'rect', encoding: {} }])).toEqual([])
  const { display } = createTestEnvironment([
    { mark: 'bar', encoding: { color: { value: 'red' } } },
    { mark: 'bar', encoding: { y: 'score' } },
  ]).createDisplay()
  expect(display.markView.visible).toEqual([false, true])
})

// the undeclared keys a config names on the console as it loads, off the
// mock the test environment puts over `console.warn`
function namedOnLoad(...args: Parameters<typeof createTestEnvironment>) {
  createTestEnvironment(...args).createDisplay()
  return (console.warn as jest.Mock).mock.calls
    .map(([message]) => message as string)
    .filter(message => message.includes('does not declare'))
}

test('a key an encoding channel does not declare is named as the config loads', () => {
  expect(
    namedOnLoad([{ mark: 'rect', encoding: { color: { colour: 'strand' } } }]),
  ).toEqual(['MarkColor does not declare colour: loading without it'])
  expect(
    namedOnLoad([
      { mark: 'point', encoding: { y: 'score', shape: { glyph: 'circle' } } },
    ]),
  ).toEqual(['MarkShape does not declare glyph: loading without it'])
  expect(
    namedOnLoad(
      [{ mark: 'bar', encoding: { y: 'score' } }],
      REGION,
      'BedAdapter',
      {
        encoding: { y: { scale: { min: 0 } } },
      },
    ),
  ).toEqual(['YScale does not declare min: loading without it'])
  expect(
    namedOnLoad(
      [{ mark: 'bar', encoding: { y: 'score' } }],
      REGION,
      'BedAdapter',
      {
        encoding: { y: { rules: [{ value: 5, colour: 'red' }] } },
      },
    ),
  ).toEqual(['ValueScaleRule does not declare colour: loading without it'])
})

// Each of these loaded and painted something else: a scheme name inside a
// list of color stops painted the invalid-color sentinel, and a shape range
// or value naming no shape drew a circle under a key saying otherwise, or made
// the worker throw for every mark.
test.each([
  [
    { field: 'score', scale: { type: 'linear', range: ['magma'] } },
    undefined,
    '"magma" is not a color',
  ],
  [
    { field: 'score', scale: { type: 'linear', scheme: 'rainbow' } },
    undefined,
    '(ColorScheme | undefined)',
  ],
  [
    undefined,
    { field: 'svtype', scale: { range: ['star', 'triangle-down'] } },
    '"star"',
  ],
  [undefined, { value: 'triangl' }, '"triangl"'],
])(
  'a color %j or shape %j naming nothing the display paints fails the load',
  (color, shape, message) => {
    expect(() =>
      createTestEnvironment([
        {
          mark: 'point',
          encoding: {
            y: 'score',
            ...(color ? { color } : {}),
            ...(shape ? { shape } : {}),
          },
        },
      ]).createDisplay(),
    ).toThrow(message)
  },
)

// Every mark's ramp resolves on the display over the extent the regions
// union, a text's as a span's, so an open end says nothing.
test('an unpinned color ramp says nothing, on a text or a span', () => {
  const ramp = {
    field: 'score',
    scale: { type: 'linear', range: ['white', 'red'] },
  }
  expect(
    noticesOf([{ mark: 'text', encoding: { text: 'name', color: ramp } }]),
  ).toEqual([])
  expect(noticesOf([{ mark: 'rect', encoding: { color: ramp } }])).toEqual([])
})

test('a channel the mark does not read is named, and the rest still draws', () => {
  expect(noticesOf([{ mark: 'rect', encoding: { y: 'score' } }])).toEqual([
    'mark 0 encoding.y: a rect does not read y',
  ])
  expect(
    noticesOf([
      {
        mark: 'bar',
        encoding: { y: 'score', shape: { value: 'triangle-down' } },
      },
    ]),
  ).toEqual(['mark 0 encoding.shape: a bar does not read shape'])
  expect(
    noticesOf([
      {
        mark: 'point',
        encoding: { y: 'score', shape: { value: 'triangle-down' } },
      },
    ]),
  ).toEqual([])
})

test('a mark type the display does not draw is named as the problem, not the channels it carries', () => {
  expect(() =>
    createTestEnvironment([
      { mark: 'area', encoding: { y: 'score' } },
    ]).createDisplay(),
  ).toThrow(/marks.0.mark is "area", and a mark is one of bar, point, rule/)
  expect(() =>
    createTestEnvironment([
      { mark: { type: 'area' }, encoding: { y: 'score' } },
    ]).createDisplay(),
  ).toThrow(/marks.0.mark is "area"/)
})

test('a mistyped key on a mark, a step or an op is named as the config loads', () => {
  expect(
    namedOnLoad([{ mark: 'bar', encoding: { y: 'score' }, transforms: [] }]),
  ).toEqual(['Mark does not declare transforms: loading without it'])
  expect(
    namedOnLoad([
      {
        mark: 'bar',
        encoding: { y: 'count' },
        transform: [{ type: 'aggregate', groupBy: ['type'] }],
      },
    ]),
  ).toEqual(['aggregate does not declare groupBy: loading without it'])
  expect(
    namedOnLoad([
      {
        mark: 'bar',
        encoding: { y: 'score' },
        transform: [{ type: 'filter', expr: 'jexl:true', step: 50 }],
      },
    ]),
  ).toEqual(['filter does not declare step: loading without it'])
  expect(
    namedOnLoad([
      {
        mark: 'bar',
        encoding: { y: 'mean_score' },
        transform: [
          { type: 'aggregate', ops: [{ op: 'mean', fields: 'score' }] },
        ],
      },
    ]),
  ).toEqual(['MarkAggregateOp does not declare fields: loading without it'])
})

test('a transform step naming no type is refused where the config is read', () => {
  expect(() =>
    createTestEnvironment([
      { mark: 'bar', encoding: { y: 'score' }, transform: [{ step: 1000 }] },
    ]).createDisplay(),
  ).toThrow(
    'a MarkTransform names its type, one of filter, formula, bin, aggregate, window, coverage, flatten, cells, pileup and mate, and names none',
  )
})

// A ramp spelled with the pair `domain` used to be how its ends were pinned,
// so a config written that way loads, paints over each region's extremes, and
// says the domain is not what a ramp reads.
test('a color ramp pins the end it names, and a domain beside it is named as unread', () => {
  const { display } = createTestEnvironment([
    {
      mark: 'bar',
      encoding: {
        y: 'score',
        color: {
          field: 'score',
          scale: { type: 'linear', domainMin: 0, domain: ['0', '10'] },
        },
      },
    },
  ]).createDisplay()
  expect(display.notices).toEqual([
    expect.stringMatching(
      /^mark 0 encoding.color.scale.domain: a linear, log or symlog scale reads no domain/,
    ),
  ])
  // a color over the plotted field is the display's own, not a fetch input
  expect(display.encodings[0]!.color).toBe(DEFAULT_MARK_COLOR)
  expect(display.markColors[0]).toMatchObject({
    kind: 'numbers',
    fromY: true,
    encoding: {
      field: 'score',
      scale: 'linear',
      domainMin: 0,
      domainMax: undefined,
    },
  })
})

test('a span-only display has no score domain', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'rect', encoding: {} },
  ])
  const { display } = createDisplay()
  display.setRpcData(0, result([{ y: [0, 0], row: [0, 0] }]), REGION)
  expect(display.domain).toBeUndefined()
  expect(display.rowCount).toBe(1)
})

test('a span stacked by a row field asks the worker for the row lane and bands the plot by the highest row', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'rect', encoding: { row: 'sampleIndex' } },
  ])
  const { display } = createDisplay()
  expect(display.rpcProps().layers[0]).toEqual({
    encoding: {
      x: 'start',
      x2: 'end',
      y: undefined,
      row: 'sampleIndex',
      color: DEFAULT_MARK_COLOR,
    },
    lanes: ['row'],
  })
  display.setRpcData(0, result([{ y: [0, 0, 0], row: [0, 2, 1] }]), REGION)
  expect(display.rowCount).toBe(3)
  expect(display.renderState.rowHeight).toBe(
    Math.floor(axisPlotBox(display.height).plotHeight / 3),
  )
})

test('rows deeper than the plot squash into it, and rows that fit keep whole px', () => {
  const { createDisplay } = createTestEnvironment(
    [{ mark: 'rect', encoding: { row: 'sampleIndex' } }],
    WIDE_REGION,
  )
  const { display } = createDisplay()
  const rows = (n: number) => Array.from({ length: n }, (_, i) => i)
  const lastRowInk = (n: number) => {
    display.setRpcData(0, result([{ y: rows(n), row: rows(n) }]), WIDE_REGION)
    display.setHoveredFeature({
      ...hitOn(display, 0, n - 1),
      start: (n - 1) * 100,
      end: (n - 1) * 100 + 50,
    })
    return display.hoverInk[0]!
  }
  const { yTop, plotHeight } = axisPlotBox(display.height)

  const fits = lastRowInk(40)
  expect(fits.height).toBe(Math.floor(plotHeight / 40))
  expect(fits.top + fits.height).toBeLessThanOrEqual(yTop + plotHeight)

  const deep = lastRowInk(400)
  expect(deep.height).toBe(1)
  expect(deep.top + deep.height).toBeLessThanOrEqual(yTop + plotHeight + 0.5)
  expect(deep.top).toBeGreaterThan(yTop + plotHeight - 2)
})

test('a span outside its zoom range adds no bands', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'rect', encoding: { row: 'sampleIndex' }, minBpPerPx: 4 },
    { mark: 'rect', encoding: {} },
  ])
  const { display, view } = createDisplay()
  display.setRpcData(
    0,
    result([{ y: [0, 0, 0], row: [0, 2, 1] }, { y: [0] }]),
    REGION,
  )
  view.zoomTo(2)
  expect(display.rowCount).toBe(1)
  view.zoomTo(8)
  expect(display.rowCount).toBe(3)
})

test("a transform list reaches the worker as its own layer's steps, every slot written out", () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'bar',
      encoding: { y: 'count' },
      transform: [
        { type: 'filter', expr: "jexl:get(feature,'score') > 1" },
        { type: 'formula', expr: 'jexl:feature.score*2', as: 'twice' },
        { type: 'bin', step: 5000 },
        { type: 'bin', step: 10, field: 'end', as: ['b0', 'b1'] },
        {
          type: 'aggregate',
          groupby: ['start', 'end'],
          ops: [{ op: 'count' }, { op: 'mean', field: 'twice', as: 'm' }],
        },
        { type: 'coverage' },
        { type: 'coverage', as: 'depth' },
        { type: 'flatten' },
        { type: 'flatten', field: 'exons', index: 'nth' },
        { type: 'pileup' },
        { type: 'pileup', as: 'lane', fields: ['s', 'e'], padding: 20 },
      ],
    },
    { mark: 'bar', encoding: { y: 'score' } },
  ])
  const { display } = createDisplay()
  const { layers } = display.rpcProps()
  expect(layers[0]!.transform).toEqual([
    { type: 'filter', expr: "jexl:get(feature,'score') > 1" },
    { type: 'formula', expr: 'jexl:feature.score*2', as: 'twice' },
    { type: 'bin', step: 5000, field: 'start', as: ['start', 'end'] },
    { type: 'bin', step: 10, field: 'end', as: ['b0', 'b1'] },
    {
      type: 'aggregate',
      groupby: ['start', 'end'],
      ops: [
        { op: 'count', field: undefined, as: 'count' },
        { op: 'mean', field: 'twice', as: 'm' },
      ],
    },
    { type: 'coverage', as: 'coverage' },
    { type: 'coverage', as: 'depth' },
    {
      type: 'flatten',
      field: 'subfeatures',
      index: '',
      key: '',
      keepEmpty: false,
    },
    {
      type: 'flatten',
      field: 'exons',
      index: 'nth',
      key: '',
      keepEmpty: false,
    },
    { type: 'pileup', as: 'row', fields: ['start', 'end'], padding: 0 },
    { type: 'pileup', as: 'lane', fields: ['s', 'e'], padding: 20 },
  ])
  expect(layers[1]).not.toHaveProperty('transform')
})

// Each of these is a restatement a config author had to write out, and each
// has one answer the step or the channel beside it already knows.
test('a bin hands its edges to the aggregate behind it, and a pileup the row to the mark', () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'bar',
      transform: [
        { type: 'bin', step: 5000 },
        { type: 'aggregate', ops: [{ op: 'count' }] },
      ],
      encoding: { y: 'count' },
    },
    {
      mark: 'bar',
      transform: [
        { type: 'bin', step: 5000, as: ['lo', 'hi'] },
        { type: 'aggregate', ops: [{ op: 'count' }] },
      ],
      encoding: { y: 'count' },
    },
    {
      mark: 'bar',
      transform: [{ type: 'aggregate', ops: [{ op: 'count' }] }],
      encoding: { y: 'count' },
    },
    { mark: 'rect', transform: [{ type: 'pileup' }], encoding: {} },
    {
      mark: 'rect',
      transform: [{ type: 'pileup', as: 'lane' }],
      encoding: {},
    },
    { mark: 'rect', encoding: {} },
  ])
  const { display } = createDisplay()
  const { layers } = display.rpcProps()
  const groupbyOf = (i: number) =>
    (layers[i]!.transform![1] as { groupby: string[] }).groupby
  expect(groupbyOf(0)).toEqual(['start', 'end'])
  expect(groupbyOf(1)).toEqual(['lo', 'hi'])
  // with no bin in front, an empty groupby still folds the whole region
  expect((layers[2]!.transform![0] as { groupby: string[] }).groupby).toEqual(
    [],
  )
  expect(layers.slice(3).map(l => l.encoding.row)).toEqual([
    'row',
    'lane',
    undefined,
  ])
})

test('a step fills the y and the far end its mark leaves unwritten', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', transform: [{ type: 'coverage' }] },
    { mark: 'link', transform: [{ type: 'mate' }] },
    {
      mark: 'bar',
      transform: [
        {
          type: 'aggregate',
          ops: [{ op: 'count' }, { op: 'mean', field: 'score' }],
        },
      ],
      encoding: { y: 'mean_score' },
    },
    {
      mark: 'link',
      transform: [{ type: 'mate' }],
      encoding: { x2: { refName: 'chrom2', pos: 'start2' } },
    },
  ])
  const { display } = createDisplay()
  const { layers } = display.rpcProps()
  expect(layers.map(l => [l.encoding.y, l.encoding.x2])).toEqual([
    ['coverage', 'end'],
    [undefined, { refName: 'mate.refName', pos: 'mate.start' }],
    ['mean_score', 'end'],
    [undefined, { refName: 'chrom2', pos: 'start2' }],
  ])
  expect(layers[0]!.lanes).toContain('y')
  expect(display.markEntries[0]!.valued).toBe(true)
  expect(display.notices).toEqual([])
})

// Group by → None keeps the facet's steps, so with no field to split on they
// run over the one section there is, or a mark grouping by the bin they wrote
// folds every feature into one group.
test("a facet with no field still runs its steps, on the shared list after the display's", () => {
  const { createDisplay } = createTestEnvironment(
    [
      {
        mark: 'bar',
        transform: [{ type: 'aggregate', ops: [{ op: 'count' }] }],
        encoding: { y: 'count' },
      },
    ],
    undefined,
    undefined,
    {
      transform: [{ type: 'filter', expr: 'jexl:true' }],
      facet: { transform: [{ type: 'bin', step: 500, as: ['lo', 'hi'] }] },
    },
  )
  const { display } = createDisplay()
  const props = display.rpcProps()
  expect(props.facet).toBeUndefined()
  expect(props.transform).toEqual([
    { type: 'filter', expr: 'jexl:true' },
    { type: 'bin', step: 500, field: 'start', as: ['lo', 'hi'] },
  ])
  expect(
    (props.layers[0]!.transform![0] as { groupby: string[] }).groupby,
  ).toEqual(['lo', 'hi'])
})

test("the facet's steps ride the request per section, hand their bin to the marks, and survive a field change", () => {
  const { createDisplay } = createTestEnvironment(
    [
      {
        mark: 'bar',
        transform: [{ type: 'aggregate', ops: [{ op: 'count' }] }],
        encoding: { y: 'count' },
      },
    ],
    undefined,
    undefined,
    {
      facet: {
        field: 'sample',
        transform: [{ type: 'bin', step: 500, as: ['lo', 'hi'] }],
      },
    },
  )
  const { display } = createDisplay()
  expect(display.rpcProps().facet).toEqual({
    field: 'sample',
    transform: [{ type: 'bin', step: 500, field: 'start', as: ['lo', 'hi'] }],
  })
  expect(
    (display.rpcProps().layers[0]!.transform![0] as { groupby: string[] })
      .groupby,
  ).toEqual(['lo', 'hi'])
  display.facetByField('name')
  expect(display.rpcProps().facet).toMatchObject({
    field: 'name',
    transform: [{ type: 'bin' }],
  })
})

test("a mark's aggregate behind a bin in the display's transform groups by that bin's edges", () => {
  const { createDisplay } = createTestEnvironment(
    [
      {
        mark: 'bar',
        transform: [{ type: 'aggregate', ops: [{ op: 'count' }] }],
        encoding: { y: 'count' },
      },
      {
        mark: 'bar',
        transform: [
          { type: 'bin', step: 500, as: ['a', 'b'] },
          { type: 'aggregate', ops: [{ op: 'count' }] },
        ],
        encoding: { y: 'count' },
      },
    ],
    undefined,
    undefined,
    { transform: [{ type: 'bin', step: 1000, as: ['lo', 'hi'] }] },
  )
  const { display } = createDisplay()
  const { layers } = display.rpcProps()
  const groupbyOf = (i: number, step: number) =>
    (layers[i]!.transform![step] as { groupby: string[] }).groupby
  expect(groupbyOf(0, 0)).toEqual(['lo', 'hi'])
  expect(groupbyOf(1, 1)).toEqual(['a', 'b'])
})

test('a flatten keeping its empty features says so on the wire', () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'rect',
      transform: [
        { type: 'flatten', keepEmpty: true },
        { type: 'flatten', field: 'exons' },
      ],
      encoding: {},
    },
  ])
  const { display } = createDisplay()
  expect(display.rpcProps().layers[0]!.transform).toEqual([
    {
      type: 'flatten',
      field: 'subfeatures',
      index: '',
      key: '',
      keepEmpty: true,
    },
    {
      type: 'flatten',
      field: 'exons',
      index: '',
      key: '',
      keepEmpty: false,
    },
  ])
})

type StepPair = [Record<string, unknown>, Record<string, unknown>]

// What a step writes at its defaults, as pairs of snapshots meaning the same
// step: the slot left off, and the slot written at its default. An array of
// sub-schemas (an aggregate's ops) contributes each of its entry's pairs.
function defaultWrites(schema: IAnyType): StepPair[] {
  return Object.entries(getConfigurationSchemaDefinition(schema)!).flatMap(
    ([slot, entry]): StepPair[] => {
      if (isSlotDefinitionEntry(entry)) {
        return [[{}, { [slot]: entry.defaultValue }]]
      }
      const array = isType(entry) ? asArrayType(entry) : undefined
      return array
        ? defaultWrites(array.getChildType()).map(([left, written]) => [
            { [slot]: [left] },
            { [slot]: [written] },
          ])
        : []
    },
  )
}

function stepFetch(steps: Record<string, unknown>[]) {
  return createTestEnvironment(
    [{ mark: 'bar', encoding: { y: 'score' } }],
    REGION,
    'BedAdapter',
    { transform: steps },
  )
    .createDisplay()
    .display.rpcProps()
}

// A step on the wire that leaned on a worker default for a slot would be one
// fetch left off and another written at that default, drawing one picture
// from two cache entries: every slot is written out instead.
test('every step type reaches the worker with each of its slots written out', () => {
  const { members } = getConfigurationSchemaUnion(markTransformStep)!
  const types = Object.keys(members)
  const written = (steps: Record<string, unknown>[]) =>
    stepFetch(steps).transform.map(step =>
      Object.entries(step).flatMap(([key, value]) =>
        value === undefined ? [] : [key],
      ),
    )
  // A bin names the field it places by or the interval it cuts, never both.
  const either: Record<string, string> = { bin: 'fields' }
  expect(written(types.map(type => ({ type })))).toEqual(
    types.map(type => [
      'type',
      ...Object.keys(getConfigurationSchemaDefinition(members[type]!)!).filter(
        slot => slot !== either[type],
      ),
    ]),
  )
  expect(written([{ type: 'bin', fields: ['start', 'end'] }])).toEqual([
    ['type', 'step', 'fields', 'as'],
  ])
  const [weighted] = stepFetch([
    {
      type: 'aggregate',
      ops: [{ op: 'mean', field: 'match', weight: 'overlap' }, { op: 'count' }],
    },
  ]).transform
  expect(weighted).toMatchObject({
    ops: [
      { op: 'mean', field: 'match', weight: 'overlap', as: 'mean_match' },
      { op: 'count', field: undefined, weight: undefined, as: 'count' },
    ],
  })
})

test('a step slot left at its default and one written at it are one fetch, for every step type and an aggregate op named its own output name', () => {
  const { members } = getConfigurationSchemaUnion(markTransformStep)!
  const aggregateAs = (op: Record<string, unknown>, as: string): StepPair => [
    { type: 'aggregate', ops: [op] },
    { type: 'aggregate', ops: [{ ...op, as }] },
  ]
  const pairs = [
    ...Object.entries(members).flatMap(([type, member]) =>
      defaultWrites(member).map(([left, written]): StepPair => [
        { type, ...left },
        { type, ...written },
      ]),
    ),
    aggregateAs({ op: 'count' }, 'count'),
    aggregateAs({ op: 'mean', field: 'score' }, 'mean_score'),
  ]
  const fetchKey = (step: Record<string, unknown>) =>
    JSON.stringify(stepFetch([step]))
  expect(pairs.map(([, written]) => written)).toContainEqual({
    type: 'aggregate',
    ops: [{ field: '' }],
  })
  for (const [left, written] of pairs) {
    expect([written, fetchKey(written)]).toEqual([written, fetchKey(left)])
  }
})

test('a mark outside its zoom range leaves the shared domain and the legend', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' }, maxBpPerPx: 4 },
    {
      mark: 'bar',
      encoding: {
        y: 'count',
        color: { field: 'type', scale: { type: 'ordinal' } },
      },
      minBpPerPx: 4,
    },
  ])
  const { display, view } = createDisplay()
  display.setRpcData(
    0,
    result([
      { y: [3, 8] },
      {
        y: [500, 900],
        scale: {
          kind: 'categorical',
          field: 'type',
          domain: [],
          entries: [{ value: 'gene', color: 0xff0000ff }],
        },
      },
    ]),
    REGION,
  )
  view.zoomTo(2)
  expect(display.markView.visible).toEqual([true, false])
  expect(display.domain).toEqual([0, 8])
  expect(display.legendSections).toEqual([])
  expect(display.renderState.bpPerPx).toBe(2)
  view.zoomTo(8)
  expect(display.markView.visible).toEqual([false, true])
  expect(display.domain).toEqual([0, 900])
  expect(display.legendSections.flatMap(s => s.markIndexes)).toEqual([1])
})

test('the legend reads the scale table the worker resolved', () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'bar',
      encoding: {
        y: 'score',
        color: { field: 'type', scale: { type: 'ordinal' } },
      },
    },
  ])
  const { display } = createDisplay()
  display.setRpcData(
    0,
    result([
      {
        y: [1],
        color: [0xff0000ff],
        scale: {
          kind: 'categorical',
          field: 'type',
          domain: [],
          entries: [{ value: 'gene', color: 0xff0000ff }],
        },
      },
    ]),
    REGION,
  )
  expect(display.legendSections).toEqual([
    {
      markIndexes: [0],
      channel: 'color',
      scale: {
        kind: 'categorical',
        field: 'type',
        domain: [],
        entries: [{ value: 'gene', color: 0xff0000ff }],
      },
      title: 'type',
      key: expect.any(Object),
    },
  ])
  expect(display.showLegend).toBe(true)
})

// The view fetches wider than it shows: a value only in the buffer keyed a
// row for nothing on screen (ADR-093).
test('the key lists the categories on screen and a pan moves no color', () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'bar',
      encoding: {
        y: 'score',
        color: { field: 'type', scale: { type: 'ordinal' } },
      },
    },
  ])
  const { display, view } = createDisplay()
  const RED = 0xff0000ff
  const GREEN = 0xff00ff00
  const BLUE = 0xffff0000
  display.setRpcData(
    0,
    result([
      {
        y: [1, 2, 3],
        color: [RED, GREEN, BLUE],
        scale: {
          kind: 'categorical',
          field: 'type',
          domain: [],
          entries: [
            { value: 'gene', color: RED },
            { value: 'exon', color: GREEN },
            { value: 'CDS', color: BLUE },
          ],
        },
      },
    ]),
    REGION,
  )
  const keyed = () =>
    display.legendSections.flatMap(s =>
      s.scale.kind === 'categorical' ? s.scale.entries.map(e => e.value) : [],
    )
  const colors = () => [
    ...(display.scaleDataMap.get(0)!.layers[0]!.color as Uint32Array),
  ]
  expect(keyed()).toEqual(['gene', 'exon', 'CDS'])
  view.setNewView(0.05, 0)
  expect(display.keyWindows[0]!.end).toBeLessThan(100)
  expect(keyed()).toEqual(['gene'])
  expect(colors()).toEqual([RED, GREEN, BLUE])
  view.setNewView(0.25, 600)
  expect(display.keyWindows[0]!.start).toBe(150)
  expect(keyed()).toEqual(['CDS'])
  expect(colors()).toEqual([RED, GREEN, BLUE])
})

test("the color's title heads its key, and a write retitles it without a fetch", () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'point',
      encoding: {
        y: 'score',
        color: {
          field: 'score',
          scale: { type: 'linear' },
          legend: { title: 'Mapping quality' },
        },
      },
    },
  ])
  const { display } = createDisplay()
  display.setRpcData(
    0,
    result([{ y: [10, 60], scale: ramp([10, 60]) }]),
    REGION,
  )
  const heading = () => display.colorScales.map(s => s.title)
  expect(heading()).toEqual(['Mapping quality'])
  const fetched = display.rpcProps()
  const { color } = display.conf.marks[0]!.encoding
  setConf(color, ['legend', 'title'], '')
  expect(heading()).toEqual([undefined])
  setConf(color, ['legend', 'title'], undefined)
  expect(heading()).toEqual(['score'])
  expect(display.rpcProps()).toEqual(fetched)
})

// Two marks over one field through one declaration paint a value alike, so
// two keys listing the same rows said it twice.
test('two marks coloring by one field through one range share a key', () => {
  const strandTable = (
    entries: { value: string; color: number }[],
    range?: string[],
  ): Layer['scale'] => ({
    kind: 'categorical',
    field: 'strand',
    domain: [],
    ...(range ? { range } : {}),
    entries,
  })
  const marks = [
    {
      mark: 'bar',
      encoding: {
        y: 'score',
        color: { field: 'strand', scale: { type: 'ordinal' } },
      },
    },
    {
      mark: 'bar',
      encoding: {
        y: 'score',
        color: { field: 'strand', scale: { type: 'ordinal' } },
      },
    },
  ]
  const shared = createTestEnvironment(marks).createDisplay().display
  shared.setRpcData(
    0,
    result([
      {
        y: [1],
        color: [0xff0000ff],
        scale: strandTable([{ value: '1', color: 0xff0000ff }]),
      },
      {
        y: [2],
        color: [0xff00ff00],
        scale: strandTable([{ value: '-1', color: 0xff00ff00 }]),
      },
    ]),
    REGION,
  )
  expect(shared.legendSections).toEqual([
    {
      markIndexes: [0, 1],
      channel: 'color',
      scale: strandTable([
        { value: '1', color: 0xff0000ff },
        { value: '-1', color: 0xff00ff00 },
      ]),
      title: 'strand',
      key: expect.any(Object),
    },
  ])
  expect(shared.colorScales.map(s => s.id)).toEqual(['mark-0-1-color'])

  const apart = createTestEnvironment(marks).createDisplay().display
  const both = [
    { value: '1', color: 0xff0000ff },
    { value: '-1', color: 0xff00ff00 },
  ]
  apart.setRpcData(
    0,
    result([
      {
        y: [1, 2],
        color: [0xff0000ff, 0xff00ff00],
        scale: strandTable(both, ['red']),
      },
      {
        y: [1, 2],
        color: [0xff0000ff, 0xff00ff00],
        scale: strandTable(both, ['blue']),
      },
    ]),
    REGION,
  )
  expect(apart.colorScales.map(s => s.id)).toEqual([
    'mark-0-color',
    'mark-1-color',
  ])
})

// Color and shape over one field listed the same values twice under one
// title, and on a short display the second key ran past the bottom edge.
test('a shape scale over the field the color classifies folds into one key', () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'point',
      encoding: {
        y: 'score',
        color: { field: 'strand', scale: { type: 'ordinal' } },
        shape: { field: 'strand', scale: { type: 'ordinal' } },
      },
    },
  ])
  const { display } = createDisplay()
  display.setRpcData(
    0,
    result([
      {
        y: [1, 2],
        color: [0xff0000ff, 0xff00ff00],
        scale: {
          kind: 'categorical',
          field: 'strand',
          domain: [],
          entries: [
            { value: '1', color: 0xff0000ff },
            { value: '-1', color: 0xff00ff00 },
          ],
        },
        shapeScale: {
          kind: 'shape',
          field: 'strand',
          domain: [],
          entries: [
            { value: '1', shape: 'triangle-down' },
            { value: '-1', shape: 'diamond' },
          ],
        },
      },
    ]),
    REGION,
  )
  expect(display.legendSections).toHaveLength(2)
  expect(display.colorScales).toEqual([
    {
      kind: 'categorical',
      id: 'mark-0-color',
      title: 'strand',
      domain: ['1', '-1', '0'],
      entries: [
        {
          value: '1',
          values: ['1'],
          label: 'Forward strand',
          color: 'rgba(255,0,0,1)',
          swatches: [{ color: 'rgba(255,0,0,1)', shape: 'triangle-down' }],
        },
        {
          value: '-1',
          values: ['-1'],
          label: 'Reverse strand',
          color: 'rgba(0,255,0,1)',
          swatches: [{ color: 'rgba(0,255,0,1)', shape: 'diamond' }],
        },
      ],
    },
  ])
})

test("a shape scale reaches the worker beside the color, and its key draws the shapes in the mark's color", () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'point',
      encoding: {
        y: 'score',
        color: { value: 'red' },
        shape: {
          field: 'strand',
          scale: {
            type: 'ordinal',
            domain: [1, -1],
            range: ['triangle-down', 'diamond'],
          },
        },
      },
    },
  ])
  const { display } = createDisplay()
  expect(display.rpcProps().layers[0]?.encoding.shape).toEqual({
    field: 'strand',
    scale: 'ordinal',
    domain: ['1', '-1'],
    range: ['triangle-down', 'diamond'],
  })
  display.setRpcData(
    0,
    result([
      {
        y: [1, 2],
        shapeScale: {
          kind: 'shape',
          field: 'strand',
          domain: [],
          entries: [
            { value: '1', shape: 'triangle-down' },
            { value: '-1', shape: 'diamond' },
          ],
        },
      },
    ]),
    REGION,
  )
  expect(display.legendSections).toEqual([
    {
      markIndexes: [0],
      channel: 'shape',
      scale: {
        kind: 'shape',
        field: 'strand',
        domain: [],
        entries: [
          { value: '1', shape: 'triangle-down' },
          { value: '-1', shape: 'diamond' },
        ],
      },
      title: 'strand',
      key: expect.any(Object),
    },
  ])
  expect(display.colorScales).toEqual([
    {
      kind: 'categorical',
      id: 'mark-0-shape',
      title: 'strand',
      entries: [
        {
          value: '1',
          label: 'Forward strand',
          swatches: [{ color: 'red', shape: 'triangle-down' }],
        },
        {
          value: '-1',
          label: 'Reverse strand',
          swatches: [{ color: 'red', shape: 'diamond' }],
        },
      ],
    },
  ])
})

test('the hovered instance lights the box its mark painted, inset by the plot top', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'rect', encoding: { row: 'sampleIndex' } },
  ])
  const { display } = createDisplay()
  display.setRpcData(0, result([{ y: [0, 0], row: [0, 1] }]), REGION)
  expect(display.hoverInk).toEqual([])
  display.setHoveredFeature(hitOn(display, 0, 1))
  const [box] = display.hoverInk
  const block = display.renderBlocks[0]!
  const pxPerBp = (block.screenEndPx - block.screenStartPx) / 10_000
  expect(box!.left).toBeCloseTo(block.screenStartPx + 100 * pxPerBp)
  expect(box!.width).toBeCloseTo(50 * pxPerBp)
  expect(box!.height).toBe(display.renderState.canvasHeight / 2)
  expect(box!.top).toBeGreaterThan(display.renderState.canvasHeight / 2)
  expect(display.highlightStyle).toBe('shade')
  display.clearHoveredFeature()
  expect(display.hoverInk).toEqual([])
})

// A wash over a 4 px glyph is invisible, so a point lights as a ring a fixed
// margin outside it, never smaller than 6 px across the radius.
test('a hovered point lights as a ring around its glyph', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'point', encoding: { y: 'score', size: 4 } },
  ])
  const { display } = createDisplay()
  const points = result([{ y: [5, 8] }])
  display.setRpcData(
    0,
    { layers: points.layers.map(l => ({ ...l, glyph: new Uint8Array(2) })) },
    REGION,
  )
  display.setHoveredFeature(hitOn(display, 0, 1))
  expect(display.highlightStyle).toBe('ring')
  const [ring] = display.hoverInk
  expect(ring).toMatchObject({ width: 12, height: 12 })
})

// A rule is as long as its interval, so its ring runs the rule's length rather
// than circling its middle.
test('a hovered rule lights a ring along its whole length', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'rule', encoding: { y: 'score', strokeWidth: 2 } },
  ])
  const { display } = createDisplay()
  const [layer] = result([{ y: [5] }]).layers
  display.setRpcData(
    0,
    {
      layers: [
        { ...layer!, x: Uint32Array.of(1000), x2: Uint32Array.of(9000) },
      ],
    },
    REGION,
  )
  display.setHoveredFeature(hitOn(display, 0, 0))
  expect(display.highlightStyle).toBe('ring')
  const [ring] = display.hoverInk
  const block = display.renderBlocks[0]!
  const pxPerBp = (block.screenEndPx - block.screenStartPx) / 10_000
  expect(ring!.left).toBeLessThan(block.screenStartPx + 1000 * pxPerBp)
  expect(ring!.left + ring!.width).toBeGreaterThan(
    block.screenStartPx + 9000 * pxPerBp,
  )
  expect(ring!.height).toBe(12)
})

const DENSITY_MARKS = [
  { mark: 'bar', encoding: { y: 'score' } },
  {
    mark: 'bar',
    transform: [
      { type: 'bin', step: 1000 },
      { type: 'aggregate', ops: [{ op: 'count' }] },
    ],
    encoding: { y: 'count' },
  },
]

async function loadedThroughTheWorker(
  display: LinearMarkDisplayModel,
  mock: jest.Mock,
  readBack: unknown,
) {
  mock.mockImplementation((_sessionId: string, method: string) =>
    method === 'CoreGetEncodedLayers'
      ? Promise.resolve(result([{ y: [3, 8] }, { y: [2] }]))
      : method === 'CoreGetEncodedFeature'
        ? Promise.resolve(readBack)
        : new Promise(() => {}),
  )
  display.fetchNeeded([{ region: REGION, displayedRegionIndex: 0 }])
  await waitFor(() => {
    expect(display.featurePayloads.get(0)?.request).toBeDefined()
  })
}

function callsOf(mock: jest.Mock, method: string) {
  return mock.mock.calls.filter(call => call[1] === method)
}

function hitOn(
  display: LinearMarkDisplayModel,
  markIndex: number,
  featureIndex: number,
) {
  return {
    request: display.featurePayloads.get(0)?.request,
    markIndex,
    regionIndex: 0,
    instance: featureIndex,
    featureIndex,
    refName: 'ctgA',
    start: 0,
    end: 50,
    bp: 0,
    y: undefined,
    color: undefined,
    colorValue: undefined,
    glyph: undefined,
    row: undefined,
    screenX: 0,
    screenY: 0,
  }
}

test('a click asks the worker which feature the instance is, under the request its region was fetched by', async () => {
  const { createDisplay } = createTestEnvironment(DENSITY_MARKS)
  const { display, session, mockRpcCall } = createDisplay()
  const made = {
    uniqueId: 'ctgA:1000-2000#1',
    refName: 'ctgA',
    start: 1000,
    end: 2000,
    count: 2,
  }
  await loadedThroughTheWorker(display, mockRpcCall, made)
  const [, , fetched] = callsOf(mockRpcCall, 'CoreGetEncodedLayers').at(-1)!
  display.selectFeature(hitOn(display, 1, 1))
  await waitFor(() => {
    expect(session.openedWidgets).toHaveLength(1)
  })
  expect(session.openedWidgets[0]!.featureData).toEqual(made)
  const [, , asked] = callsOf(mockRpcCall, 'CoreGetEncodedFeature')[0]!
  const { region, layers, transform, bpPerPx, adapterConfig } = fetched
  expect(asked).toMatchObject({
    region,
    layers,
    transform,
    bpPerPx,
    adapterConfig,
    layer: 1,
    featureIndex: 1,
  })
  expect(asked).not.toHaveProperty('byteLimit')
})

test('a refetch under an open context menu leaves its feature the one clicked', async () => {
  const { createDisplay } = createTestEnvironment(DENSITY_MARKS)
  const { display, view, mockRpcCall } = createDisplay()
  const clicked = { uniqueId: 'a', refName: 'ctgA', start: 100, end: 150 }
  await loadedThroughTheWorker(display, mockRpcCall, clicked)
  const hit = hitOn(display, 0, 1)
  display.openContextMenu({ clientX: 0, clientY: 0, hit })

  view.zoomTo(view.bpPerPx / 2)
  display.setRpcData(0, result([{ y: [5, 6, 7] }, { y: [3] }]), REGION)
  expect(display.featurePayloads.get(0)!.request).not.toEqual(hit.request)
  clickMenuItem(display.contextMenuItems(), 'Open feature details')
  await waitFor(() => {
    expect(callsOf(mockRpcCall, 'CoreGetEncodedFeature')).toHaveLength(1)
  })
  const [, , asked] = callsOf(mockRpcCall, 'CoreGetEncodedFeature')[0]!
  expect(asked).toMatchObject({ ...hit.request, layer: 0, featureIndex: 1 })
})

test("a refetch drops the hover and the open menu's highlight, and the next move takes the instance now there", () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
  ])
  const { display } = createDisplay()
  display.setRpcData(0, result([{ y: [3, 8] }]), REGION)
  const hit = hitOn(display, 0, 1)
  display.setHoveredFeature(hit)
  display.openContextMenu({ clientX: 0, clientY: 0, hit })
  expect(display.hoverInk).toHaveLength(1)

  display.setRpcData(0, result([{ y: [5, 3, 8] }]), REGION)
  expect(display.hoveredFeature).toBeUndefined()
  expect(display.hoverInk).toEqual([])
  display.closeContextMenu()
  const now = hitOn(display, 0, 1)
  display.setHoveredFeature(now)
  expect(display.hoveredFeature).toBe(now)
  expect(display.hoverInk).toHaveLength(1)
})

test('a region staged with setRpcData is stored under the request a fetch sends, its zoom included', async () => {
  const { createDisplay } = createTestEnvironment(DENSITY_MARKS)
  const { display, view, mockRpcCall } = createDisplay()
  await loadedThroughTheWorker(display, mockRpcCall, {})
  const { region: _, ...fetched } = display.featurePayloads.get(0)!.request!
  display.setRpcData(1, result([{ y: [3] }, { y: [2] }]), REGION)
  const { region, ...staged } = display.featurePayloads.get(1)!.request!
  expect(region).toEqual(REGION)
  expect(staged).toEqual(fetched)
  expect(staged.bpPerPx).toBe(view.bpPerPx)
})

const VARIANT_WIDGET = { type: 'VariantFeatureWidget', id: 'variantFeature' }

class StubVariantWidgetPlugin extends Plugin {
  name = 'StubVariantWidgetPlugin'

  install(pm: PluginManager) {
    pm.addWidgetType(
      () =>
        new WidgetType({
          name: VARIANT_WIDGET.type,
          configSchema: ConfigurationSchema(VARIANT_WIDGET.type, {}),
          stateModel: types.model(VARIANT_WIDGET.type, {}),
          ReactComponent: () => null,
        }),
    )
  }
}

async function widgetOpenedByAClickOn({
  trackType,
  featureWidget,
  widgetRegistered,
}: {
  trackType: string
  featureWidget?: typeof VARIANT_WIDGET
  widgetRegistered: boolean
}) {
  const { createDisplay } =
    createDisplayTestEnvironment<LinearMarkDisplayModel>({
      plugins: [
        new LinearGenomeViewPlugin(),
        new WigglePlugin(),
        ...(widgetRegistered ? [new StubVariantWidgetPlugin()] : []),
      ],
      trackType,
      featureWidget,
      adapter: { name: 'VcfAdapter', config: { type: 'VcfAdapter' } },
      displayName: 'LinearMarkDisplay',
      configSchema: () => configSchemaFactory(),
      stateModel: (pm, schema) => stateModelFactory(pm, schema),
      viewModel: linearGenomeViewStateModelFactory,
      displayConfig: { marks: DENSITY_MARKS },
      regions: [REGION],
      assemblyRegions: [REGION],
      onViewReady: view => {
        view.showAllRegions()
      },
    })
  const { display, session, mockRpcCall } = createDisplay()
  await loadedThroughTheWorker(display, mockRpcCall, {
    uniqueId: 'bnd1',
    refName: 'ctgA',
    start: 99,
    end: 100,
    type: 'breakend',
  })
  display.selectFeature(hitOn(display, 0, 0))
  await waitFor(() => {
    expect(session.openedWidgets).toHaveLength(1)
  })
  return session.openedWidgets[0]!
}

test("a click on a mark opens the widget its track declares, so a breakend reaches the variant widget's split-view launch", async () => {
  const opened = await widgetOpenedByAClickOn({
    trackType: 'VariantTrack',
    featureWidget: VARIANT_WIDGET,
    widgetRegistered: true,
  })
  expect(opened).toMatchObject(VARIANT_WIDGET)
})

test('a track declaring a widget no loaded plugin registers opens the generic one', async () => {
  const opened = await widgetOpenedByAClickOn({
    trackType: 'VariantTrack',
    featureWidget: VARIANT_WIDGET,
    widgetRegistered: false,
  })
  expect(opened).toMatchObject({
    type: 'BaseFeatureWidget',
    id: 'baseFeature',
  })
})

test('a track declaring no widget opens the generic one, whatever its adapter holds', async () => {
  const opened = await widgetOpenedByAClickOn({
    trackType: 'FeatureTrack',
    widgetRegistered: true,
  })
  expect(opened).toMatchObject({
    type: 'BaseFeatureWidget',
    id: 'baseFeature',
  })
})

const AUTO_BIN_MARKS = [
  {
    mark: 'bar',
    transform: [
      { type: 'bin', step: 'auto' },
      { type: 'aggregate', groupby: ['start', 'end'], ops: [{ op: 'count' }] },
    ],
    encoding: { y: 'count' },
  },
]

test('an auto bin resolves to the 1/2/5 rung above four pixels of bp', () => {
  const { createDisplay } = createTestEnvironment(AUTO_BIN_MARKS, WIDE_REGION)
  const { display, view } = createDisplay()
  const stepAt = (bpPerPx: number) => {
    view.zoomTo(bpPerPx)
    // `plotRequest`, not `rpcProps`: the settings key leaves the width the
    // zoom resolves to the zoom tier (`zoomFrame.test.ts`)
    const [step] = display.plotRequest().layers[0]!.transform!
    return (step as { step: number }).step
  }
  expect(stepAt(0.5)).toBe(2)
  expect(stepAt(1)).toBe(5)
  expect(stepAt(2)).toBe(10)
  expect(stepAt(4)).toBe(20)
  expect(stepAt(10)).toBe(50)
  expect(stepAt(1000)).toBe(5000)
})

// The multiscale pair: the raw mark below the handoff and a zoom-following
// binned count at or above it.
const BINNED_HANDOFF = 100

test('an auto bin on a mark outside its zoom range refetches nothing as the view zooms', () => {
  const { createDisplay } = createTestEnvironment(
    [
      {
        mark: 'bar',
        encoding: { y: 'score' },
        maxBpPerPx: BINNED_HANDOFF,
      },
      {
        mark: 'bar',
        encoding: { y: 'count' },
        transform: [
          { type: 'bin', step: 'auto' },
          {
            type: 'aggregate',
            groupby: ['start', 'end'],
            ops: [{ op: 'count' }],
          },
        ],
        minBpPerPx: BINNED_HANDOFF,
      },
    ],
    WIDE_REGION,
  )
  const { display, view } = createDisplay()
  let fetches = 0
  for (let bpPerPx = 0.3; bpPerPx < BINNED_HANDOFF; bpPerPx *= 1.125) {
    view.zoomTo(bpPerPx)
    expect(display.markView.visible).toEqual([true, false])
    if (!display.isCacheValid(0)) {
      fetches++
      display.setRpcData(0, result([{ y: [1] }, { y: [1] }]), WIDE_REGION)
    }
  }
  expect(fetches).toBe(1)
})

test('a zoom sweep over a BigWig refetches once per tier, not once per step', () => {
  const { createDisplay } = createTestEnvironment(
    [{ mark: 'bar', encoding: { y: 'score' } }],
    WIDE_REGION,
    'BigWigAdapter',
  )
  const { display, view } = createDisplay()
  // tiers 4x apart, as a BigWig writes them; bbi picks the finest whose
  // reduction fits twice into a pixel
  const levels = [4, 16, 64, 256, 1024, 4096]
  const tierAt = (bpPerPx: number) =>
    levels.filter(l => l <= 2 * bpPerPx).length
  let fetches = 0
  const tiers = new Set<number>()
  let bpPerPx = 1
  for (let i = 0; i < 64; i++) {
    view.zoomTo(bpPerPx)
    const tier = tierAt(view.bpPerPx)
    tiers.add(tier)
    if (!display.isCacheValid(0)) {
      fetches++
      display.setRpcData(
        0,
        {
          ...result([{ y: [1, 2] }]),
          zoomRange: {
            minBpPerPx: tier === 0 ? 0 : levels[tier - 1]! / 2,
            maxBpPerPx: tier === levels.length ? Infinity : levels[tier]! / 2,
          },
        },
        WIDE_REGION,
      )
    }
    bpPerPx *= 1.125
  }
  // 64 steps of 1.125x, 1 to 1,600 bp/px, touch six tiers
  expect(tiers.size).toBe(6)
  expect(fetches).toBe(6)
})

test('a payload without a zoom range is never refetched for a zoom', () => {
  const { createDisplay } = createTestEnvironment(AUTO_BIN_MARKS, WIDE_REGION)
  const { display, view } = createDisplay()
  view.zoomTo(1)
  display.setRpcData(0, result([{ y: [1, 2] }]), WIDE_REGION)
  view.zoomTo(1000)
  expect(display.regionHasData(0)).toBe(true)
})

test('a fixed bin width ignores the zoom, and its fetch key with it', () => {
  const { createDisplay } = createTestEnvironment(
    [
      {
        mark: 'bar',
        transform: [{ type: 'bin', step: 5000 }],
        encoding: { y: 'count' },
      },
    ],
    WIDE_REGION,
  )
  const { display, view } = createDisplay()
  view.zoomTo(1)
  const key = display.settingsFetchInputs
  view.zoomTo(1000)
  expect(display.settingsFetchInputs).toEqual(key)
  expect(display.rpcProps().layers[0]!.transform![0]).toMatchObject({
    step: 5000,
  })
})

test('a point-only axis is inset by the room the point draws in', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'point', encoding: { y: 'score' } },
  ])
  const { display } = createDisplay()
  display.setRpcData(0, result([{ y: [3, 8] }]), REGION)
  const inset = pointInsetPx(display.pointSize)
  expect(inset).toBeGreaterThan(0)
  expect(display.valueScales[0]!.offset).toBe(YSCALEBAR_LABEL_OFFSET + inset)
  expect(display.renderState.valueInsetPx).toBe(inset)
  const [axis] = display.axes
  expect(axis!.ticks.yTop).toBe(YSCALEBAR_LABEL_OFFSET + inset)
  expect(axis!.ticks.yBottom).toBe(
    display.height - YSCALEBAR_LABEL_OFFSET - inset,
  )
})

test("a point mark's size is its own, the axis insets by the largest, and the menu writes them all", () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'point', encoding: { y: 'score' } },
    { mark: 'point', encoding: { y: 'other', size: 10 } },
    {
      mark: 'rule',
      encoding: { y: 'score', strokeWidth: 9 },
      maxBpPerPx: 0.001,
    },
  ])
  const { display } = createDisplay()
  display.setRpcData(
    0,
    result([{ y: [3, 8] }, { y: [1, 2] }, { y: [5, 6] }]),
    REGION,
  )
  expect(display.renderState.markSizes).toEqual([4, 10, 9])
  expect(display.renderState.valueInsetPx).toBe(pointInsetPx(10))
  expect(display.pointSize).toBe(4)
  display.setPointSize(6)
  expect(display.markSizes).toEqual([6, 6, 9])
  display.setPointSize()
  expect(display.markSizes).toEqual([4, 4, 9])
})

// The axis's end is the canvas's edge, which cut a line lying on it in half.
test.each(['step', 'linear'])(
  'a %s line lying on either end of the axis strokes at its whole width, where the axis says',
  interpolate => {
    const { createDisplay } = createTestEnvironment([
      {
        mark: { type: 'line', interpolate },
        encoding: { y: 'score', strokeWidth: 6 },
      },
    ])
    const { display } = createDisplay()
    display.setRpcData(0, result([{ y: [0, 100, 100] }]), REGION)
    const [axis] = display.axes
    expect(display.domain).toEqual([0, 100])
    expect(display.renderState.valueInsetPx).toBe(3)
    const { plotHeight } = display.plotBox
    const inks = [0, 1, 2].flatMap(
      i =>
        display.markList[0]!.ink?.(
          display.rpcDataMap.get(0)!,
          display.renderBlocks[0]!,
          display.renderState,
          i,
        ) ?? [],
    )
    expect(Math.min(...inks.map(r => r.top))).toBe(0)
    expect(Math.max(...inks.map(r => r.top + r.height))).toBeCloseTo(plotHeight)
    expect(axis!.ticks.yTop).toBe(YSCALEBAR_LABEL_OFFSET + 3)
  },
)

test('a bar sharing the axis keeps it on the plot box, where a bar top is drawn', () => {
  const { createDisplay } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
    { mark: 'point', encoding: { y: 'other' } },
  ])
  const { display } = createDisplay()
  display.setRpcData(0, result([{ y: [3, 8] }, { y: [12, 20] }]), REGION)
  expect(display.valueScales[0]!.offset).toBe(YSCALEBAR_LABEL_OFFSET)
  // the point reads the same box, so a point and a bar top at one value meet
  expect(display.renderState.valueInsetPx).toBe(0)
})

const FACET_MARKS = [
  { mark: 'rect', transform: [{ type: 'pileup' }], encoding: { row: 'row' } },
]

function facetedEnvironment(display: Record<string, unknown> = {}) {
  return createTestEnvironment(FACET_MARKS, REGION, 'BedAdapter', {
    facet: 'sample',
    ...display,
  })
}

// Two sections the worker stacked: 'a' on row 0, 'b' on rows 1 and 2.
function facetResult(rows: number[]) {
  return result(
    [{ y: rows.map(() => 0), row: rows }],
    [
      { key: 'a', firstRow: 0, rowCount: 1 },
      { key: 'b', firstRow: 1, rowCount: 2 },
    ],
  )
}

// A per-section pileup drawn zoomed in, a density drawn zoomed out: the worker
// packs both, but the sections are as deep as what this zoom draws.
test('a mark outside its zoom range leaves the sections as deep as the marks drawn', () => {
  const { createDisplay } = createTestEnvironment(
    [
      { mark: 'rect', maxBpPerPx: 0.01 },
      { mark: 'bar', encoding: { y: 'score' } },
    ],
    REGION,
    'BedAdapter',
    { facet: 'sample' },
  )
  const { display } = createDisplay()
  expect(display.markView.visible).toEqual([false, true])
  display.setRpcData(
    0,
    result(
      [
        { y: [0, 0, 0, 0, 0], row: [0, 1, 2, 3, 4] },
        { y: [3, 8], row: [0, 4] },
      ],
      [
        { key: 'a', firstRow: 0, rowCount: 4 },
        { key: 'b', firstRow: 4, rowCount: 1 },
      ],
    ),
    REGION,
  )
  expect(display.facetLayout.sections.map(s => s.rowCount)).toEqual([1, 1])
  expect(display.rowCount).toBe(2)
  expect(rowsOf(display, 0, 1)).toEqual([0, 1])
  expect(rowsOf(display, 0, 0)).toEqual([0, undefined, undefined, undefined, 1])
})

// The row each instance of a region's layer draws in, through the row table:
// undefined where the table hides it.
function rowsOf(display: LinearMarkDisplayModel, region = 0, layer = 0) {
  const { row, count } = display.rpcDataMap.get(region)!.layers[layer]!
  return Array.from({ length: count }, (_, i) =>
    rowSlot(row, i, display.rowTable),
  )
}

test('bars faceted by a field stand in a band each, the axis ruling every band', () => {
  const { createDisplay } = createTestEnvironment(
    [{ mark: 'bar', encoding: { y: 'score' } }],
    REGION,
    'BedAdapter',
    { facet: 'source' },
  )
  const { display } = createDisplay()
  expect(display.rpcProps().layers[0]!.lanes).toContain('row')
  expect(display.rpcProps().facet).toEqual({ field: 'source' })
  display.setRpcData(
    0,
    result(
      [{ y: [3, 8, 5], row: [0, 1, 2] }],
      [
        { key: 'a', firstRow: 0, rowCount: 1 },
        { key: 'b', firstRow: 1, rowCount: 1 },
        { key: 'c', firstRow: 2, rowCount: 1 },
      ],
    ),
    REGION,
  )
  expect(display.rowCount).toBe(3)
  const { plotHeight, yTop } = axisPlotBox(display.height)
  const rowHeight = Math.floor(plotHeight / 3)
  expect(display.renderState.rowHeight).toBe(rowHeight)
  const [axis] = display.valueScales
  expect(axis).toMatchObject({
    height: rowHeight,
    offset: 0,
    bandTops: [yTop, yTop + rowHeight, yTop + 2 * rowHeight],
  })
  // the one-row display keeps the plot box as its axis
  const single = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
  ]).createDisplay().display
  single.setRpcData(0, result([{ y: [3, 8] }]), REGION)
  expect(single.valueScales[0]).toMatchObject({
    height: single.height,
    offset: YSCALEBAR_LABEL_OFFSET,
  })
  expect(single.valueScales[0]!.bandTops).toBeUndefined()
})

test('the facet reaches the worker on the request, and the sections band the plot', () => {
  const { display } = facetedEnvironment().createDisplay()
  expect(display.facet?.field).toBe('sample')
  expect(display.rpcProps().facet).toEqual({ field: 'sample' })
  display.setRpcData(0, facetResult([0, 1, 2]), REGION)
  expect(display.facetLayout).toMatchObject({
    sections: [
      { key: 'a', label: 'sample: a', firstRow: 0, rowCount: 1 },
      { key: 'b', label: 'sample: b', firstRow: 1, rowCount: 2 },
    ],
    rowCount: 3,
  })
  expect(display.rowCount).toBe(3)
  expect(rowsOf(display)).toEqual([0, 1, 2])
})

test('a display transform runs before the facet splits the features', () => {
  const { display } = facetedEnvironment({
    facet: 'nm',
    transform: [
      { type: 'formula', expr: "jexl:getTag(feature,'NM')", as: 'nm' },
    ],
  }).createDisplay()
  expect(display.rpcProps()).toMatchObject({
    transform: [
      { type: 'formula', expr: "jexl:getTag(feature,'NM')", as: 'nm' },
    ],
    facet: { field: 'nm' },
  })
})

test('a facet domain orders the folded sections and stays off the worker request', () => {
  const { display } = facetedEnvironment({
    facet: { field: 'sample', sort: ['b'] },
  }).createDisplay()
  expect(display.rpcProps().facet).toEqual({ field: 'sample' })
  display.setRpcData(0, facetResult([0, 1, 2]), REGION)
  expect(display.facetLayout).toMatchObject({
    sections: [
      { key: 'b', label: 'sample: b', firstRow: 0, rowCount: 2 },
      { key: 'a', label: 'sample: a', firstRow: 2, rowCount: 1 },
    ],
    rowCount: 3,
  })
  expect(rowsOf(display)).toEqual([2, 0, 1])
})

test('a pinned facet domain orders the sections off the worker request, and the track menu offers the reset', () => {
  const { display } = facetedEnvironment().createDisplay()
  display.setRpcData(0, facetResult([0, 1, 2]), REGION)
  const labels = (items: MenuItem[]) =>
    items.map(r => ('label' in r ? r.label : undefined))
  expect(labels(display.trackMenuItems())).not.toContain('Sections')
  expect(labels(display.trackMenuItems())).not.toContain('Reset section order')
  const fetched = display.rpcProps()
  display.setFacetSort(['b', 'a'])
  expect(display.rpcProps()).toEqual(fetched)
  expect(display.facetLayout.sections.map(s => s.key)).toEqual(['b', 'a'])
  clickMenuItem(display.trackMenuItems(), 'Reset section order')
  expect(display.facet?.sort).toEqual([])
})

test('two regions fold into one row space, the deeper pack setting each band', () => {
  const { display } = facetedEnvironment().createDisplay()
  display.setRpcData(0, facetResult([0, 1, 2]), REGION)
  display.setRpcData(
    1,
    result(
      [{ y: [0, 0], row: [0, 1] }],
      [
        { key: 'a', firstRow: 0, rowCount: 2 },
        { key: 'b', firstRow: 2, rowCount: 1 },
      ],
    ),
    REGION,
  )
  expect(display.facetLayout.sections).toEqual([
    { key: 'a', label: 'sample: a', firstRow: 0, rowCount: 2 },
    { key: 'b', label: 'sample: b', firstRow: 2, rowCount: 2 },
  ])
  // Both regions are offset onto that one space, so region 0's 'b' rows move
  // down past the two rows region 1's 'a' needs.
  expect(rowsOf(display, 0)).toEqual([0, 2, 3])
  expect(rowsOf(display, 1)).toEqual([0, 1])
})

test('past the old cap every key keeps a band of its own, across regions', () => {
  const { display } = facetedEnvironment().createDisplay()
  const keys = Array.from({ length: MAX_GROUPS + 1 }, (_, i) => `v${i}`)
  const table = (of: string[]) =>
    of.map((key, i) => ({ key, firstRow: i, rowCount: 1 }))
  display.setRpcData(
    0,
    result([{ y: keys.map(() => 0), row: keys.map((_, i) => i) }], table(keys)),
    REGION,
  )
  const tail = keys.slice(MAX_GROUPS - 1)
  display.setRpcData(
    1,
    result([{ y: [0, 0], row: [0, 1] }], table(tail)),
    REGION,
  )
  const { sections } = display.facetLayout
  expect(sections).toHaveLength(MAX_GROUPS + 1)
  expect(sections.at(-1)).toMatchObject({
    key: `v${MAX_GROUPS}`,
    firstRow: MAX_GROUPS,
    rowCount: 1,
  })
  expect(rowsOf(display, 0).slice(-2)).toEqual([MAX_GROUPS - 1, MAX_GROUPS])
  expect(rowsOf(display, 1)).toEqual([MAX_GROUPS - 1, MAX_GROUPS])
})

test('hiding a section hides its instances through the table and lifts the ones below it', () => {
  const { display } = facetedEnvironment().createDisplay()
  display.setRpcData(0, facetResult([0, 1, 2]), REGION)
  const drawn = display.rpcDataMap.get(0)
  display.hideGroup('a')
  expect(display.facetLayout.sections.map(s => s.key)).toEqual(['b'])
  expect(display.rowCount).toBe(2)
  expect(display.rpcDataMap.get(0)).toBe(drawn)
  expect(rowsOf(display)).toEqual([undefined, 0, 1])
  display.showAllGroups()
  expect(rowsOf(display)).toEqual([0, 1, 2])
})

test('the Show submenu brings a hidden section back', () => {
  const { display } = facetedEnvironment().createDisplay()
  display.setRpcData(0, facetResult([0, 1, 2]), REGION)
  display.hideGroup('a')
  clickMenuItem(
    menuSubItems(display.trackMenuItems(), 'Show'),
    'Show 1 hidden group',
  )
  expect(rowsOf(display)).toEqual([0, 1, 2])
})

test('hiding every section leaves the skipped count against what the worker read', () => {
  const { display } = facetedEnvironment().createDisplay()
  const data = facetResult([0, 1, 2])
  display.setRpcData(
    0,
    { ...data, layers: [{ ...data.layers[0]!, skipped: 1 }] },
    REGION,
  )
  display.hideGroup('a')
  display.hideGroup('b')
  expect(display.skippedFeatures).toMatchObject({ skipped: 1, total: 4 })
  expect(display.notices).toEqual([])
})

test('a hidden section leaves the key and the axis the way it leaves the plot', () => {
  const { display } = createTestEnvironment(
    [
      {
        mark: 'bar',
        encoding: {
          y: 'score',
          color: { field: 'type', scale: { type: 'ordinal' } },
        },
      },
    ],
    REGION,
    'BedAdapter',
    { facet: 'sample' },
  ).createDisplay()
  const RED = 0xff0000ff
  const GREEN = 0xff00ff00
  const BLUE = 0xffff0000
  display.setRpcData(
    0,
    result(
      [
        {
          y: [3, 5, 90],
          row: [0, 0, 1],
          color: [RED, GREEN, BLUE],
          scale: {
            kind: 'categorical',
            field: 'type',
            domain: [],
            entries: [
              { value: 'exon', color: RED },
              { value: 'CDS', color: GREEN },
              { value: 'gene', color: BLUE },
            ],
          },
        },
      ],
      [
        { key: 'a', firstRow: 0, rowCount: 1 },
        { key: 'b', firstRow: 1, rowCount: 1 },
      ],
    ),
    REGION,
  )
  const keyed = () =>
    display.colorScales.flatMap(c =>
      c.kind === 'categorical' ? c.entries.map(e => e.value) : [],
    )
  expect(keyed()).toEqual(['CDS', 'exon', 'gene'])
  expect(display.domain![1]).toBeGreaterThanOrEqual(90)
  display.hideGroup('b')
  expect(keyed()).toEqual(['CDS', 'exon'])
  expect(display.domain![1]).toBeLessThan(90)
})

test("a threshold key keeps the no-value row another region paints after a hidden section took one region's", () => {
  const { display } = createTestEnvironment(
    [
      {
        mark: 'bar',
        encoding: {
          y: 'score',
          color: { field: 'pip', scale: { type: 'threshold', domain: [0.5] } },
        },
      },
    ],
    [REGION, { ...REGION, refName: 'ctgB' }],
    'BedAdapter',
    { facet: 'sample' },
  ).createDisplay()
  const LOW = cssColorToABGR(thresholdPalette(2)[0]!)
  const threshold = {
    kind: 'threshold' as const,
    field: 'pip',
    domain: [0.5],
    missing: true,
  }
  display.setRpcData(
    0,
    result(
      [
        {
          y: [3, 4],
          row: [0, 1],
          color: [NO_VALUE_ABGR, LOW],
          scale: threshold,
        },
      ],
      [
        { key: 'a', firstRow: 0, rowCount: 1 },
        { key: 'b', firstRow: 1, rowCount: 1 },
      ],
    ),
    REGION,
  )
  display.setRpcData(
    1,
    result(
      [{ y: [5], row: [0], color: [NO_VALUE_ABGR], scale: threshold }],
      [{ key: 'b', firstRow: 0, rowCount: 1 }],
    ),
    REGION,
  )
  const keyed = () =>
    display.colorScales.flatMap(c =>
      c.kind === 'categorical' ? c.entries.map(e => e.label) : [],
    )
  expect(keyed()).toContain('(no value)')
  display.hideGroup('a')
  expect(keyed()).toContain('(no value)')
})

test("a span ramp's key drops the no-value row with the section that painted it", () => {
  const { display } = createTestEnvironment(
    [
      {
        mark: 'rect',
        encoding: { color: { field: 'score', scale: { type: 'linear' } } },
      },
    ],
    REGION,
    'BedAdapter',
    { facet: 'sample' },
  ).createDisplay()
  display.setRpcData(
    0,
    result(
      [
        {
          y: [0, 0],
          row: [0, 1],
          color: [NO_VALUE_ABGR, 0xff0000ff],
          scale: { ...ramp([1, 1]), missing: true },
        },
      ],
      [
        { key: 'a', firstRow: 0, rowCount: 1 },
        { key: 'b', firstRow: 1, rowCount: 1 },
      ],
    ),
    REGION,
  )
  const keyed = () =>
    display.colorScales.flatMap(c =>
      c.kind === 'categorical' ? c.entries.map(e => e.label) : [],
    )
  expect(keyed()).toContain('(no value)')
  display.hideGroup('a')
  expect(keyed()).not.toContain('(no value)')
})

test("a key over the facet's field follows the sections' order", () => {
  const { display } = createTestEnvironment(
    [
      {
        mark: 'bar',
        encoding: {
          y: 'score',
          color: { field: 'sample', scale: { type: 'ordinal' } },
        },
      },
    ],
    REGION,
    'BedAdapter',
    { facet: { field: 'sample', sort: ['b'] } },
  ).createDisplay()
  display.setRpcData(
    0,
    result(
      [
        {
          y: [1, 2],
          row: [0, 1],
          color: [1, 2],
          scale: {
            kind: 'categorical',
            field: 'sample',
            domain: [],
            entries: [
              { value: 'a', color: 1 },
              { value: 'b', color: 2 },
            ],
          },
        },
      ],
      [
        { key: 'a', firstRow: 0, rowCount: 1 },
        { key: 'b', firstRow: 1, rowCount: 1 },
      ],
    ),
    REGION,
  )
  const keyed = () =>
    display.colorScales.flatMap(c =>
      c.kind === 'categorical' ? c.entries.map(e => e.value) : [],
    )
  expect(display.facetLayout.sections.map(s => s.key)).toEqual(['b', 'a'])
  expect(keyed()).toEqual(['b', 'a'])
  display.setFacetSort(['a', 'b'])
  expect(keyed()).toEqual(['a', 'b'])
})

test('moving the facet field drops what was hidden, the keys having meant that field', () => {
  const { display } = facetedEnvironment().createDisplay()
  const before = display.groupKeySpace
  display.hideGroup('a')
  expect(display.hiddenGroups.size).toBe(1)
  display.facetByField('type')
  expect(display.groupKeySpace).not.toBe(before)
  expect(display.hiddenGroups.size).toBe(0)
})

test('the chip row names each section at the top of the rows it labels, from where the plot starts', () => {
  const { display } = facetedEnvironment().createDisplay()
  display.setRpcData(0, facetResult([0, 1, 2]), REGION)
  display.setHeight(60 + 2 * YSCALEBAR_LABEL_OFFSET)
  const { yTop } = axisPlotBox(display.height)
  render(createElement(MarkFacetChips, { model: display }))
  const chips = screen.getAllByTestId('group-label-chip')
  expect(
    screen.getAllByTestId('group-label-text').map(e => e.textContent),
  ).toEqual(['sample: a', 'sample: b'])
  expect(chips.map(e => e.style.top)).toEqual(
    [1, 21].map(top => `${yTop + top}px`),
  )
})

test('nothing declared draws nothing, and the default rule is a bar of score', () => {
  const { createDisplay } = createTestEnvironment([])
  const { display } = createDisplay()
  expect(display.markTypes).toEqual([])
  expect(display.rpcProps().layers).toEqual([])
  display.conf.setSubschema(
    'marks',
    defaultPlot({ numeric: ['score'], categorical: ['name'] })!.marks,
  )
  expect(display.markTypes).toEqual(['bar'])
  expect(display.rpcProps().layers[0]!.encoding.y).toBe('score')
})

test('a color or shape naming a field other than score and no scale reads it categorically, a range beside it or not', () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'point',
      encoding: {
        y: 'score',
        color: { field: 'source' },
        shape: { field: 'type' },
      },
    },
    {
      mark: 'bar',
      encoding: {
        y: 'score',
        color: { field: 'svlen', scale: { range: ['white', 'red'] } },
      },
    },
  ])
  const { display } = createDisplay()
  expect(display.encodings[0]!.color).toMatchObject({
    field: 'source',
    scale: 'ordinal',
  })
  expect(display.encodings[0]!.shape).toMatchObject({
    field: 'type',
    scale: 'ordinal',
  })
  expect(display.encodings[1]!.color).toEqual({
    field: 'svlen',
    scale: 'ordinal',
  })
  expect(display.markColors[1]).toMatchObject({
    kind: 'categories',
    encoding: { field: 'svlen', range: ['white', 'red'] },
  })
})

// A bin writes a missing field's edges as NaN, so the aggregate's group
// behind it has no position and the encoder skips it: the notice has to
// name the field the bin read, not the `y` every group has.
test('a feature skipped for its position names the field the bin could not read', () => {
  const { createDisplay } = createTestEnvironment([
    {
      mark: 'bar',
      transform: [
        { type: 'bin', field: 'INFO.AF', step: 0.1 },
        { type: 'aggregate', ops: [{ op: 'count' }] },
      ],
      encoding: { y: 'count' },
    },
  ])
  const { display } = createDisplay()
  const features = [0.25, 0.35, undefined].map(
    (af, i) =>
      new SimpleFeature({
        uniqueId: `v${i}`,
        refName: 'ctgA',
        start: i * 10,
        end: i * 10 + 1,
        INFO: af === undefined ? {} : { AF: [af] },
      }),
  )
  const [request] = display.layerRequests
  display.setRpcData(
    0,
    {
      layers: [
        encodeFeatures(
          runTransforms(features, request!.transform!),
          request!.encoding,
          request!.lanes,
        ),
      ],
    },
    REGION,
  )
  expect(display.skippedFeatures).toEqual({
    skipped: 1,
    total: 3,
    fields: ['INFO.AF'],
  })
})

function scanEnvironment(answers: (() => Promise<unknown>)[]) {
  const scanned: unknown[] = []
  const { createDisplay } = createTestEnvironment(
    [{ mark: 'bar', encoding: { y: 'score' } }],
    WIDE_REGION,
    'BedAdapter',
    {},
    (_sessionId, method, args) => {
      if (method === 'MarkScanPlotFields') {
        scanned.push((args as { regions: unknown }).regions)
        return answers[scanned.length - 1]!()
      }
      return new Promise(() => {})
    },
  )
  return { ...createDisplay(), scanned }
}

const SCORED = () => Promise.resolve({ numeric: ['score'], categorical: [] })
const NOTHING = () => Promise.resolve({ numeric: [], categorical: [] })

test('a scan finding no default plot opens the form and leaves a corner notice', async () => {
  const { display, session } = createTestEnvironment(
    [],
    REGION,
    'BedAdapter',
    {},
    (_sessionId, method) =>
      method === 'MarkScanPlotFields' ? NOTHING() : new Promise(() => {}),
  ).createDisplay()
  expect(display.cornerNotices).toEqual([])
  await waitFor(() => {
    expect(session.queuedDialogs).toHaveLength(1)
  })
  expect(display.cornerNotices).toEqual([
    'No marks yet, so this track draws nothing: add one with Edit marks...',
  ])
})

test('a scan finding no numeric field answers only for the window it read', async () => {
  const { display, view, scanned } = scanEnvironment([NOTHING, SCORED])
  expect(await display.ensurePlotFields()).toEqual({
    numeric: [],
    categorical: [],
  })
  expect(display.plotScanLocus).toBe('8 windows across ctgA:1..7,002,500')
  await display.ensurePlotFields()
  expect(scanned).toHaveLength(1)
  view.setNewView(1, 1_000_000)
  expect((await display.ensurePlotFields()).numeric).toEqual(['score'])
  expect(scanned).toHaveLength(2)
  view.setNewView(1, 3_000_000)
  await display.ensurePlotFields()
  expect(scanned).toHaveLength(2)
})

test('a display declaring nothing over genome alignments draws each genome its identity, on an axis off 0', async () => {
  const { createDisplay } = createTestEnvironment(
    [],
    REGION,
    'BedAdapter',
    {},
    (_sessionId, method) =>
      method === 'MarkScanPlotFields'
        ? Promise.resolve({
            numeric: ['identity'],
            categorical: ['mate.assemblyName'],
            rows: 'mate.assemblyName',
            genomes: ['CFT073', 'Sakai'],
            mated: 'mate',
          })
        : new Promise(() => {}),
  )
  const { display } = createDisplay()
  await waitFor(() => {
    expect(display.markTypes).toEqual(['rule'])
  })
  expect(display.rpcProps().layers[0]!.encoding.y).toBe('identity')
  expect(display.rowsField).toBe('mate.assemblyName')
  expect(display.scaleZero).toBe(false)
})

test('a scan a newer one aborted answers with the newer one', async () => {
  let rejectFirst: (e: Error) => void = () => {}
  const { display, view, scanned } = scanEnvironment([
    () =>
      new Promise((_resolve, reject) => {
        rejectFirst = reject
      }),
    SCORED,
  ])
  const first = display.ensurePlotFields()
  view.setNewView(1, 1_000_000)
  const second = display.ensurePlotFields()
  expect(scanned).toHaveLength(2)
  expect((await second).numeric).toEqual(['score'])
  rejectFirst(new DOMException('aborted', 'AbortError'))
  expect((await first).numeric).toEqual(['score'])
  expect(display.plotFields?.numeric).toEqual(['score'])
  expect(display.plotFieldsError).toBeUndefined()
})

// jb2export destroys its session once the SVG is out, before a slow scan lands
test('a scan landing after the session is destroyed is dropped', async () => {
  let land: (fields: unknown) => void = () => {}
  const { createDisplay } = createTestEnvironment(
    [],
    WIDE_REGION,
    'BedAdapter',
    {},
    (_sessionId, method) =>
      method === 'MarkScanPlotFields'
        ? new Promise(resolve => {
            land = resolve
          })
        : new Promise(() => {}),
  )
  const { session } = createDisplay()
  const escaped: unknown[] = []
  const catchEscaped = (e: unknown) => escaped.push(e)
  process.on('unhandledRejection', catchEscaped)
  try {
    await Promise.resolve()
    destroy(session)
    land({ numeric: ['score'], categorical: [] })
    await new Promise(resolve => setTimeout(resolve, 0))
  } finally {
    process.off('unhandledRejection', catchEscaped)
  }
  expect(escaped).toEqual([])
})

test('a failed scan is tried again on the next ask', async () => {
  const { display, scanned } = scanEnvironment([
    () => Promise.reject(new Error('network')),
    SCORED,
  ])
  await expect(display.ensurePlotFields()).rejects.toThrow('network')
  expect(String(display.plotFieldsError)).toMatch('network')
  expect((await display.ensurePlotFields()).numeric).toEqual(['score'])
  expect(display.plotFieldsError).toBeUndefined()
  expect(scanned).toHaveLength(2)
})

const LINK = {
  mark: 'link',
  encoding: {
    x2: { refName: 'mate.refName', pos: 'mate.start' },
    strokeWidth: { field: 'score', scale: { type: 'log', range: [1, 8] } },
    color: { value: 'red' },
  },
  transform: [{ type: 'mate' }],
}

function linkLayer(
  x: number[],
  x2: number[],
  x2Ref: number[],
  x2RefNames: string[],
  size?: number[],
): Layer {
  const count = x.length
  return {
    count,
    skipped: 0,
    x: Uint32Array.from(x),
    x2: Uint32Array.from(x2),
    x2Ref: Uint32Array.from(x2Ref),
    x2RefNames,
    color: new Uint32Array(count),
    featureIndex: Uint32Array.from(x.map((_, i) => i)),
    yMin: Infinity,
    yMax: -Infinity,
    ...(size
      ? {
          size: Float32Array.from(size),
          sizeScale: {
            field: 'score',
            scale: 'log' as const,
            domain: [Math.min(...size), 100] as [number, number],
            pinned: [false, true] as [boolean, boolean],
            range: [1, 8] as [number, number],
            extent: [Math.min(...size), Math.max(...size)] as [number, number],
          },
        }
      : {}),
  }
}

test('a link mark sends its far foot as a locus, its stroke width as the size scale, and asks for the lanes both need', () => {
  const { display } = createTestEnvironment([LINK]).createDisplay()
  expect(display.hasLinkMark).toBe(true)
  expect(display.rpcProps().layers[0]).toMatchObject({
    encoding: {
      x2: { refName: 'mate.refName', pos: 'mate.start' },
      size: { field: 'score', scale: 'log', range: [1, 8] },
    },
    lanes: ['row', 'size', 'x2Ref'],
    transform: [{ type: 'mate' }],
  })
  expect(display.markList.map(m => m.pass.id)).toEqual(['link#0'])
  // unwritten, a link strokes at its own 2 px rather than a point's diameter
  expect(display.markSizes).toEqual([2])
  const plain = createTestEnvironment([
    { mark: 'link', encoding: { x2: 'mate.start', strokeWidth: 3 } },
  ]).createDisplay().display
  expect(plain.rpcProps().layers[0]).toMatchObject({
    encoding: { x2: 'mate.start' },
    lanes: ['row', 'x2Ref'],
  })
  expect(plain.markSizes).toEqual([3])
  expect(plain.markEntries[0]).toMatchObject({
    linkShape: 'dome',
    valued: false,
  })
})

test('each far foot resolves to the displayed region holding it, or to none', () => {
  const ctgB = { refName: 'ctgB', start: 0, end: 5000, assemblyName: 'volvox' }
  const { display } = createTestEnvironment(
    [LINK],
    [REGION, ctgB],
  ).createDisplay()
  display.setRpcData(
    0,
    {
      layers: [
        linkLayer(
          [100, 200, 300, 400],
          [5000, 4000, 9000, 42],
          [0, 1, 1, 2],
          ['ctgA', 'ctgB', 'ctgC'],
        ),
      ],
    },
    REGION,
  )
  const [layer] = display.rpcDataMap.get(0)!.layers
  expect([...layer!.x2Region!]).toEqual([0, 1, LINK_NO_REGION, LINK_NO_REGION])
  // a display with no link mark hands its payloads through untouched
  const bars = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
  ]).createDisplay().display
  bars.setRpcData(0, result([{ y: [1] }]), REGION)
  expect(bars.rpcDataMap.get(0)!.layers[0]!.x2Region).toBeUndefined()
})

test("a far foot on the block's own contig places through the block's own region", () => {
  const sub = {
    refName: 'ctgA',
    start: 1000,
    end: 2000,
    assemblyName: 'volvox',
  }
  const past = createTestEnvironment([LINK], [sub]).createDisplay().display
  past.setRpcData(
    0,
    { layers: [linkLayer([1500], [2500], [0], ['ctgA'])] },
    sub,
  )
  expect([...past.rpcDataMap.get(0)!.layers[0]!.x2Region!]).toEqual([0])

  const reversed = { ...REGION, reversed: true }
  const twice = createTestEnvironment(
    [LINK],
    [REGION, reversed],
  ).createDisplay().display
  twice.setRpcData(
    1,
    { layers: [linkLayer([100], [200], [0], ['ctgA'])] },
    reversed,
  )
  expect([...twice.rpcDataMap.get(1)!.layers[0]!.x2Region!]).toEqual([1])
})

test('the link regions place a bp where the view does, and are empty without a link mark', () => {
  const ctgB = { refName: 'ctgB', start: 0, end: 5000, assemblyName: 'volvox' }
  const { display, view } = createTestEnvironment(
    [LINK],
    [REGION, ctgB],
  ).createDisplay()
  view.scrollTo(300)
  const regions = display.linkRegions
  expect(regions).toHaveLength(2)
  for (const [i, { refName, coord }] of [
    [0, { refName: 'ctgA', coord: 4000 }],
    [1, { refName: 'ctgB', coord: 1234 }],
  ] as const) {
    const { anchorPx, anchorBp, signedPxPerBp } = regions[i]!
    const px = anchorPx + (coord - anchorBp) * signedPxPerBp
    const own = view.bpToPx({ refName, coord })!.offsetPx - view.offsetPx
    expect(Math.abs(px - own)).toBeLessThan(1)
    // the anchor is a bp of the region, near the view's left edge
    expect(anchorBp).toBeGreaterThanOrEqual(i === 0 ? REGION.start : ctgB.start)
  }
  const bars = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'score' } },
  ]).createDisplay().display
  expect(bars.linkRegions).toEqual([])
})

// A display over `regions` of links colored by class, every region holding the
// records that overlap it, with the classes its key lists and the ones a hover
// finds ink of.
function classedLinks(
  regions: (typeof REGION & { reversed?: boolean })[],
  links: { x: number; x2: number; ref?: string; ref2?: string; cls: string }[],
  extra: Record<string, unknown>[] = [],
) {
  const env = createTestEnvironment(
    [
      { ...LINK, encoding: { ...LINK.encoding, color: { field: 'cls' } } },
      ...extra,
    ],
    regions,
  ).createDisplay()
  const { display } = env
  display.setHeight(200)
  const colorOf = (cls: string) => cssColorToABGR(cls)
  const classes = [...new Set(links.map(l => l.cls))]
  regions.forEach((region, index) => {
    const mine = links.filter(({ x, x2, ref = 'ctgA', ref2 }) => {
      const far = ref2 === undefined ? x2 : x + 1
      return (
        ref === region.refName &&
        Math.min(x, far) < region.end &&
        Math.max(x, far) > region.start
      )
    })
    const refs = [...new Set(mine.map(l => l.ref2 ?? 'ctgA'))]
    const layer = {
      ...linkLayer(
        mine.map(l => l.x),
        mine.map(l => l.x2),
        mine.map(l => refs.indexOf(l.ref2 ?? 'ctgA')),
        refs,
      ),
      color: Uint32Array.from(mine, l => colorOf(l.cls)),
      scale: {
        kind: 'categorical' as const,
        field: 'cls',
        domain: [],
        entries: classes.map(value => ({ value, color: colorOf(value) })),
      },
    }
    const label = {
      ...layer,
      x2Ref: undefined,
      x2RefNames: undefined,
      text: mine.map(l => l.cls),
    }
    display.setRpcData(
      index,
      { layers: [layer, ...extra.map(() => label)] },
      region,
    )
  })
  const key = () =>
    display.legendSections.flatMap(s =>
      s.scale.kind === 'categorical' ? s.scale.entries.map(e => e.value) : [],
    )
  const hovered = () => {
    const found = new Set<string>()
    const { renderState, host } = display
    for (let px = 0; px < renderState.canvasWidth; px += 4) {
      for (let py = 0; py < renderState.canvasHeight; py += 4) {
        const hit = findMarkHit(
          px,
          py,
          display.renderBlocks,
          display.rpcDataMap,
          display.markList,
          renderState,
          host.displayedRegions,
          (a, b) => a === b,
        )
        const inkAt = hit && Math.hypot(hit.screenX - px, hit.screenY - py)
        if (hit && inkAt! < 1) {
          found.add(classes.find(c => colorOf(c) === hit.color)!)
        }
      }
    }
    return classes.filter(c => found.has(c))
  }
  return { ...env, key, hovered }
}

test('an arc over the screen keys with both feet off it, and a far pair by a leg on it', () => {
  const contig = (refName: string) => ({ ...REGION, refName })
  const { view, key, hovered } = classedLinks(
    [contig('ctgA'), contig('ctgB'), contig('ctgC')],
    [
      { x: 9500, x2: 500, ref2: 'ctgC', cls: 'red' },
      { x: 9000, x2: 9400, cls: 'green' },
      { x: 100, x2: 9900, ref2: 'ctgC', cls: 'blue' },
      { x: 9900, x2: 9950, ref: 'ctgB', ref2: 'ctgC', cls: 'orange' },
    ],
  )
  // ctgB alone on screen: red crosses it from both sides, and so does blue,
  // short of three screens; green stands off its left
  view.navTo({ refName: 'ctgB', start: 0, end: 10_000 })
  expect(key()).toEqual(['red', 'blue', 'orange'])
  expect(hovered()).toEqual(key())
  // the middle of ctgB: red is short of three screens still, blue is two legs
  view.navTo({ refName: 'ctgB', start: 3000, end: 7000 })
  expect(key()).toEqual(['red'])
  expect(hovered()).toEqual(key())
  view.navTo({ refName: 'ctgB', start: 4500, end: 5500 })
  expect(key()).toEqual([])
  expect(hovered()).toEqual([])
})

test('an arc over the screen from one region keys, and a far one there does not', () => {
  const { view, key, hovered } = classedLinks(
    [REGION],
    [
      { x: 4000, x2: 6000, cls: 'red' },
      { x: 100, x2: 9900, cls: 'blue' },
    ],
  )
  view.navTo({ refName: 'ctgA', start: 4500, end: 5500 })
  expect(key()).toEqual(['red'])
  expect(hovered()).toEqual(['red'])
})

test('a link keys by a leg drawn in the margin past the regions', () => {
  const { view, key, hovered } = classedLinks(
    [{ ...REGION, start: 4000 }],
    [
      { x: 3950, x2: 9500, cls: 'red' },
      { x: 4100, x2: 4200, cls: 'green' },
    ],
  )
  view.setNewView(1, -1000)
  expect(view.offsetPx).toBeLessThan(-50)
  expect(hovered()).toContain('red')
  expect(key()).toEqual(hovered())
})

test("a pan's frames rebuild no key over a link", () => {
  const { display, view } = classedLinks(
    [REGION],
    [{ x: 4000, x2: 6000, cls: 'red' }],
  )
  view.navTo({ refName: 'ctgA', start: 4500, end: 5500 })
  let keys = 0
  const stop = autorun(() => {
    void display.legendSections
    keys++
  })
  const before = display.renderState.linkRegions
  for (let k = 0; k < 5; k++) {
    view.horizontalScroll(3)
  }
  expect(display.renderState.linkRegions).not.toEqual(before)
  expect(keys).toBe(1)
  stop()
})

// Each label's region and px, and what a hover of the curve there answers.
function labelledCurves(display: LinearMarkDisplayModel) {
  const { renderState } = display
  const at = (region: number, bp: number) => {
    const { anchorPx, anchorBp, signedPxPerBp } =
      renderState.linkRegions[region]!
    return anchorPx + (bp - anchorBp) * signedPxPerBp
  }
  const labels = placeTextMarks(
    display.textMarkEntries,
    display.rpcDataMap,
    display.renderBlocks,
    renderState,
    { size: 11 },
    'black',
  ).map(l => [l.regionIndex, Math.round(l.x)])
  const hover = (x: number) => {
    const hits = Array.from({ length: renderState.canvasHeight }, (_, y) =>
      findMarkHit(
        x,
        y,
        display.renderBlocks,
        display.rpcDataMap,
        display.markList,
        renderState,
        display.host.displayedRegions,
        (a, b) => a === b,
      ),
    ).filter(h => h !== undefined)
    return [...new Set(hits.map(h => `${h.regionIndex} ${hitLocString(h)}`))]
  }
  return { at, labels, hover }
}

const COUNT = { mark: 'text', encoding: { text: 'cls' } }

test('a stretch shown twice, the second flipped, draws, hovers, keys and labels its links in both', () => {
  const { display, view, key } = classedLinks(
    [REGION, { ...REGION, reversed: true }],
    [{ x: 1000, x2: 4000, cls: 'red' }],
    [COUNT],
  )
  const { at, labels, hover } = labelledCurves(display)
  const mids = [at(0, 2500), at(1, 2500)]
  expect(labels).toEqual(mids.map((x, i) => [i, Math.round(x)]))
  expect(mids.map(hover)).toEqual([
    ['0 ctgA:1,001..4,000'],
    ['1 ctgA:1,001..4,000'],
  ])
  const { width } = view
  for (const offsetPx of [0, width]) {
    view.setNewView(REGION.end / width, offsetPx)
    expect(view.visibleBlocks).toHaveLength(1)
    expect(key()).toEqual(['red'])
  }
})

test("a region overlapping another draws, hovers and labels a link from the one foot it holds, whatever the record's order", () => {
  for (const [x, x2] of [
    [1000, 5000],
    [5000, 1000],
  ] as const) {
    const { display } = classedLinks(
      [
        { ...REGION, end: 6000 },
        { ...REGION, start: 4000 },
      ],
      [{ x, x2, cls: 'red' }],
      [COUNT],
    )
    const { at, labels, hover } = labelledCurves(display)
    const whole = (at(0, 1000) + at(0, 5000)) / 2
    const across = (at(0, 1000) + at(1, 5000)) / 2
    expect(labels).toEqual([
      [0, Math.round(whole)],
      [1, Math.round(across)],
    ])
    expect(hover(at(1, 4800))).toEqual(['1 ctgA:1,001..5,000'])
  }
})

test('a size scale unions its open end over the regions and keeps the pinned one', () => {
  const ctgB = { refName: 'ctgB', start: 0, end: 5000, assemblyName: 'volvox' }
  const { display } = createTestEnvironment(
    [LINK],
    [REGION, ctgB],
  ).createDisplay()
  display.setRpcData(
    0,
    { layers: [linkLayer([100], [200], [0], ['ctgA'], [10])] },
    REGION,
  )
  display.setRpcData(
    1,
    { layers: [linkLayer([100], [200], [0], ['ctgB'], [3])] },
    ctgB,
  )
  expect(display.sizeScales).toEqual([
    { domain: [3, 100], scale: 'log', range: [1, 8] },
  ])
  expect(display.renderState.sizeScales).toEqual(display.sizeScales)
})

test('a hidden section leaves the link stroke domain the way it leaves the key', () => {
  const { display } = createTestEnvironment([LINK], REGION, 'BedAdapter', {
    facet: 'sample',
  }).createDisplay()
  display.setRpcData(
    0,
    {
      layers: [
        {
          ...linkLayer([100, 300], [200, 400], [0, 0], ['ctgA'], [3, 50]),
          row: Uint32Array.from([0, 1]),
        },
      ],
      facet: [
        { key: 'a', firstRow: 0, rowCount: 1 },
        { key: 'b', firstRow: 1, rowCount: 1 },
      ],
    },
    REGION,
  )
  expect(display.sizeScales[0]!.domain).toEqual([3, 100])
  display.hideGroup('a')
  expect(display.sizeScales[0]!.domain).toEqual([50, 100])
})

test('a scan finding a mate writes the link and its step, with nothing declared', async () => {
  const { display } = createTestEnvironment(
    [],
    WIDE_REGION,
    'BedAdapter',
    {},
    (_sessionId, method) =>
      method === 'MarkScanPlotFields'
        ? Promise.resolve({
            numeric: ['score'],
            categorical: [],
            mated: 'mate',
          })
        : new Promise(() => {}),
  ).createDisplay()
  await waitFor(() => {
    expect(display.markTypes).toEqual(['link'])
  })
  expect(display.rpcProps().layers[0]!.transform).toEqual([{ type: 'mate' }])
  expect(display.rpcProps().layers[0]!.encoding.x2).toEqual({
    refName: 'mate.refName',
    pos: 'mate.start',
  })
})

test('the plot an agent reads carries its axis, and a draft reports before it lands', () => {
  const { display } = createTestEnvironment(
    [{ mark: 'bar', encoding: { y: 'score' } }],
    REGION,
    'BedAdapter',
    { encoding: { y: { scale: { type: 'log' }, axis: { title: 'Score' } } } },
  ).createDisplay()
  const plot = structuredClone(display.plot) as {
    marks: { mark: string; encoding: { y?: string } }[]
    encoding: { y: { scale: { type: string } } }
  }
  expect(plot.encoding).toEqual({
    y: { scale: { type: 'log' }, axis: { title: 'Score' } },
  })
  plot.marks[0]!.encoding = {}
  expect(display.plotProblems(plot)).toEqual([
    'mark 0 encoding.y: a bar stands at a value, and names no y field while no step before it writes one — a coverage, or an aggregate with one op — so it draws nothing',
  ])
  expect(display.conf.marks[0]!.encoding.y).toBe('score')
  plot.marks[0]!.encoding = { y: 'count' }
  plot.encoding.y.scale.type = 'linear'
  expect(display.plotProblems(plot)).toEqual([])
  display.applyPlot(plot)
  expect(display.conf.marks[0]!.encoding.y).toBe('count')
  expect(display.conf.encoding.y.scale.type).toBe('linear')
  expect(() => display.plotProblems({ marks: [{ mark: 'area' }] })).toThrow(
    'marks.0.mark is "area"',
  )
})

test('a mark every loaded feature skipped is a notice, as a mistyped field is', () => {
  const { display } = createTestEnvironment([
    { mark: 'bar', encoding: { y: 'scroe' } },
  ]).createDisplay()
  const empty = result([{ y: [] }])
  display.setRpcData(
    0,
    { ...empty, layers: [{ ...empty.layers[0]!, skipped: 7 }] },
    REGION,
  )
  expect(display.notices).toEqual([
    'every one of 7 features was skipped: scroe missing or not a number',
  ])
  display.setRpcData(0, result([{ y: [3] }]), REGION)
  expect(display.notices).toEqual([])
})

// The worker reads the color's field alone, so the names reach the key and
// the hover from the config, and renaming a row refetches nothing.
test('a color s labels name its key rows and its hover without crossing the wire', () => {
  const { display } = createTestEnvironment([
    {
      mark: 'point',
      encoding: {
        y: 'score',
        color: {
          field: 'svtype',
          scale: { domain: ['DEL', 'DUP'], names: ['Loss', 'Gain'] },
        },
      },
    },
  ]).createDisplay()
  expect(display.encodings[0]!.color).toEqual({
    field: 'svtype',
    scale: 'ordinal',
  })
  display.setRpcData(
    0,
    result([
      {
        y: [1, 2],
        color: [0xff0000ff, 0xffff0000],
        scale: {
          kind: 'categorical',
          field: 'svtype',
          domain: ['DEL', 'DUP'],
          entries: [
            { value: 'DEL', color: 0xff0000ff },
            { value: 'DUP', color: 0xffff0000 },
          ],
        },
      },
    ]),
    REGION,
  )
  const [key] = display.colorScales
  expect(key?.kind === 'categorical' && key.entries.map(e => e.label)).toEqual([
    'Loss',
    'Gain',
  ])
})

test('a color on score paints a ramp, as the feature display s does', () => {
  const { display } = createTestEnvironment([
    { mark: 'point', encoding: { y: 'score', color: { field: 'score' } } },
    { mark: 'point', encoding: { y: 'score', color: { field: 'svtype' } } },
  ]).createDisplay()
  expect(
    display.markColors.map(c =>
      c.kind === 'constant' || c.kind === 'identity' ? c.kind : c.encoding,
    ),
  ).toMatchObject([{ scale: 'linear' }, { scale: 'ordinal' }])
  expect(display.encodings[1]!.color).toEqual({
    field: 'svtype',
    scale: 'ordinal',
  })
})

test('a shape key draws its glyphs in the default blue where no color is written', () => {
  const { display } = createTestEnvironment([
    { mark: 'point', encoding: { y: 'score', shape: { field: 'svtype' } } },
    {
      mark: 'point',
      encoding: {
        y: 'score',
        color: { value: 'red' },
        shape: { field: 'svtype' },
      },
    },
  ]).createDisplay()
  const shapeScale = {
    kind: 'shape' as const,
    field: 'svtype',
    domain: [],
    entries: [{ value: 'DEL', shape: 'diamond' as const }],
  }
  display.setRpcData(
    0,
    result([
      { y: [1], shapeScale },
      { y: [1], shapeScale },
    ]),
    REGION,
  )
  expect(
    display.colorScales.map(
      key => key.kind === 'categorical' && key.entries[0]?.swatches?.[0]?.color,
    ),
  ).toEqual(['#0068d1', 'red'])
})

test('a mark s size and color default by its type, and a text mark knows whether its color is written', () => {
  const { display } = createTestEnvironment([
    { mark: 'point' },
    { mark: 'rule', encoding: { y: 'score' } },
    { mark: 'link' },
    { mark: 'text' },
    { mark: 'text', encoding: { color: { value: 'red' } } },
    { mark: 'text', encoding: { color: { field: 'type' } } },
  ]).createDisplay()
  expect(display.markSizes).toEqual([4, 4, 2, 0, 0, 0])
  expect(display.encodings.map(e => e.color)).toEqual([
    '#0068d1',
    '#0068d1',
    '#0068d1',
    '#0068d1',
    '#0068d1',
    { field: 'type', scale: 'ordinal' },
  ])
  expect(display.markColors[4]).toEqual({
    kind: 'constant',
    color: cssColorToABGR('red'),
  })
  expect(display.textMarkEntries.map(e => e.ownColor)).toEqual([
    false,
    false,
    false,
    false,
    true,
    true,
  ])
})

test('the Y axis row and Share axis with are offered only to marks that plot a value', () => {
  const rows = (marks: unknown[]) => {
    const { display } = createTestEnvironment(marks).createDisplay()
    return [
      display.hasValueAxis,
      display
        .trackMenuItems()
        .some(item => 'label' in item && item.label === 'Y axis...'),
    ]
  }
  expect(rows([{ mark: 'point', encoding: { y: 'score' } }])).toEqual([
    true,
    true,
  ])
  expect(rows([{ mark: 'rect' }])).toEqual([false, false])
  // a link stands at its y where it names one, else its arc's height is its span
  expect(rows([{ mark: 'link' }])).toEqual([false, false])
  expect(rows([{ mark: 'link', encoding: { y: 'score' } }])).toEqual([
    true,
    true,
  ])
})
