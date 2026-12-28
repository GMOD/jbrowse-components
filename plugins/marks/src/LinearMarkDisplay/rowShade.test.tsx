import { createJBrowseTheme } from '@jbrowse/core/ui'
import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'
import { ThemeProvider } from '@mui/material'
import { render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'

import MarkRowShadeLayer from './components/MarkRowShadeLayer.tsx'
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

function loaded(config: Record<string, unknown>) {
  const { display } = createTestEnvironment({
    marks: [{ mark: 'rect' }],
    ...config,
  }).createDisplay()
  display.setRpcData(
    0,
    workerResult(
      display,
      features([
        { source: 'mom', start: 0, end: 400 },
        { source: 's2', start: 100, end: 300 },
      ]),
    ),
    REGION,
  )
  return display
}

const banded = (axis: Record<string, unknown> = { shade: true }) =>
  loaded({
    rows: { field: 'source', groups: GROUPS, axis },
    facet: 'group',
  })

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
  render(<MarkRowShadeLayer model={display} />).container.querySelectorAll(
    'rect',
  ).length

test('shade is off unless asked for', () => {
  const display = banded({})
  expect(display.showRowShade).toBe(false)
  expect(shadesOnScreen(display)).toBe(0)
  display.setShowRowShade(true)
  expect(shadesOnScreen(display)).toBe(1)
})

test('rows that are not banded take no tint and offer no toggle', async () => {
  const display = loaded({ rows: { field: 'source', axis: { shade: true } } })
  expect(shadesOnScreen(display)).toBe(0)
  expect(await svg(display)).not.toContain('row_band_shade')
  expect(labels(display.trackMenuItems())).not.toContain(
    'Shade every other group',
  )
  expect(labels(banded().trackMenuItems())).toContain('Shade every other group')
})

test('the SVG export carries the tint ahead of the marks', async () => {
  const out = await svg(banded())
  expect(out).toContain('row_band_shade')
  expect(out.indexOf('row_band_shade')).toBeLessThan(
    out.indexOf('svgcanvas-clip'),
  )
})
