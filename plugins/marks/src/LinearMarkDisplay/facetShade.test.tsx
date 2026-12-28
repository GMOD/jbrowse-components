import { createJBrowseTheme } from '@jbrowse/core/ui'
import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'
import { ThemeProvider } from '@mui/material'
import { render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'

import MarkFacetShadeLayer from './components/MarkFacetShadeLayer.tsx'
import { renderSvg } from './renderSvg.tsx'
import {
  REGION,
  createTestEnvironment,
  features,
  workerResult,
} from './testEnv.ts'

import type { MenuItem } from '@jbrowse/core/ui'
import type React from 'react'

jest.mock('@jbrowse/core/svg/svgReady', () => ({
  ...jest.requireActual('@jbrowse/core/svg/svgReady'),
  awaitSvgReady: () => Promise.resolve(),
}))

const GROUPS = [
  { match: '^(mom|dad)$', group: 'parents' },
  { match: '^s', group: 'children' },
]

const FEATURES = [
  { source: 'mom', start: 0, end: 400 },
  { source: 's2', start: 100, end: 300 },
]

function loaded(config: Record<string, unknown>, list = FEATURES) {
  const { display } = createTestEnvironment({
    marks: [{ mark: 'rect' }],
    ...config,
  }).createDisplay()
  display.setRpcData(0, workerResult(display, features(list)), REGION)
  return display
}

// the facet on a row attribute, which bands the rows
const banded = (facet: Record<string, unknown> = { shade: true }) =>
  loaded({
    rows: { field: 'source', groups: GROUPS },
    facet: { field: 'group', ...facet },
  })

// the facet on a feature field, which splits the features into sections
const split = (facet: Record<string, unknown> = { shade: true }) =>
  loaded({ facet: { field: 'source', ...facet } })

function labels(items: MenuItem[]): string[] {
  return items.flatMap(item => [
    ...('label' in item ? [String(item.label)] : []),
    ...('subMenu' in item ? labels(resolveSubMenu(item)) : []),
  ])
}

async function svg(display: ReturnType<typeof loaded>) {
  return renderToString(
    <ThemeProvider theme={createJBrowseTheme()}>
      <svg>{(await renderSvg(display, {})) as React.ReactElement}</svg>
    </ThemeProvider>,
  )
}

const shadesOnScreen = (display: ReturnType<typeof loaded>) =>
  [
    ...render(
      <MarkFacetShadeLayer model={display} />,
    ).container.querySelectorAll('rect'),
  ].map(r => [Number(r.getAttribute('y')), Number(r.getAttribute('height'))])

const TOGGLE = 'Shade every other group'

test.each([
  ['a band of rows', banded],
  ['a section', split],
])('tints every other group, %s, once asked', (_, make) => {
  const display = make({})
  expect(display.facetBands).toHaveLength(2)
  expect(shadesOnScreen(display)).toEqual([])
  expect(labels(display.trackMenuItems())).toContain(TOGGLE)
  display.setShowFacetShade(true)
  const half = Math.floor(display.effectiveRowHeight)
  expect(shadesOnScreen(display)).toEqual([[0, half]])
})

test('an unfaceted plot and a lone group have no edge to show', () => {
  const rows = loaded({ rows: 'source' })
  rows.setShowFacetShade(true)
  const lone = loaded({
    rows: { field: 'source', groups: [{ match: '.', group: 'all' }] },
    facet: { field: 'group', shade: true },
  })
  expect(lone.facetBands).toHaveLength(1)
  for (const display of [rows, lone]) {
    expect(shadesOnScreen(display)).toEqual([])
    expect(labels(display.trackMenuItems())).not.toContain(TOGGLE)
  }
})

test('a section packed several rows deep is tinted for all of them', () => {
  const display = loaded(
    {
      facet: {
        field: 'source',
        shade: true,
        transform: [{ type: 'pileup' }],
      },
    },
    [
      { source: 'a', start: 0, end: 400 },
      { source: 'a', start: 100, end: 300 },
      { source: 'a', start: 200, end: 250 },
      { source: 'b', start: 0, end: 400 },
      { source: 'c', start: 0, end: 400 },
    ],
  )
  const row = display.effectiveRowHeight
  expect(display.facetBands.map(b => [b.start, b.end])).toEqual([
    [0, 3],
    [3, 4],
    [4, 5],
  ])
  expect(shadesOnScreen(display).map(([y]) => y)).toEqual([
    0,
    Math.floor(4 * row),
  ])
  // the tint alternates over what is left once a section is hidden
  display.hideGroup('b')
  expect(display.facetBands.map(b => b.key)).toEqual(['a', 'c'])
  expect(shadesOnScreen(display)).toEqual([
    [0, Math.floor(3 * display.effectiveRowHeight)],
  ])
})

test('scrolled rows carry the tint with them, cut at the plot, on screen and in the export', async () => {
  const display = loaded(
    {
      height: 90,
      rows: {
        field: 'source',
        step: 40,
        groups: [
          { match: '^a', group: 'A' },
          { match: '^b', group: 'B' },
        ],
      },
      facet: { field: 'group', shade: true },
    },
    ['a1', 'a2', 'a3', 'b1'].map(source => ({ source, start: 0, end: 400 })),
  )
  const { plotHeight } = display.plotBox
  const exported = async () =>
    [...(await svg(display)).matchAll(/<rect[^>]*facet_shade[^>]*>/g)].map(
      ([rect]) =>
        ['y', 'height'].map(k =>
          Number(new RegExp(` ${k}="([^"]*)"`).exec(rect)![1]),
        ),
    )
  expect(shadesOnScreen(display)).toEqual([[0, plotHeight]])
  expect(await exported()).toEqual([[0, plotHeight]])
  display.setScrollTop(60)
  expect(shadesOnScreen(display)).toEqual([[0, 60]])
  expect(await exported()).toEqual([[0, 60]])
})

test('a facet on another field stays shaded', () => {
  const display = split()
  display.facetByField('type')
  expect(display.showFacetShade).toBe(true)
})

test('the SVG export carries the tint ahead of the marks', async () => {
  const out = await svg(split())
  expect(out).toContain('facet_shade')
  expect(out.indexOf('facet_shade')).toBeLessThan(out.indexOf('svgcanvas-clip'))
  expect(await svg(split({}))).not.toContain('facet_shade')
})
