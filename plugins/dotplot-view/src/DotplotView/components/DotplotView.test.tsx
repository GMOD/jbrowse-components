import { createJBrowseTheme } from '@jbrowse/core/ui'
import { getSession } from '@jbrowse/core/util'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { render, screen } from '@testing-library/react'
import { when } from 'mobx'

import DotplotView from './DotplotView.tsx'

import type { DotplotViewModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

async function setup({ displayName }: { displayName?: string } = {}) {
  const session = createTestSession() as any
  session.addAssemblyConf({
    ...sequenceAssembly('volvox', { ctgA: 1000 }),
    displayName,
  })
  const view = (await session.launchView('DotplotView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox' }],
  })) as DotplotViewModel
  view.setWidth(800)
  await when(() => view.initialized)
  return view
}

test('the legend follows the plot overlay, so it wins their shared z-index', async () => {
  const view = await setup()
  view.setColorField('strand')
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DotplotView model={view} />
    </ThemeProvider>,
  )
  const legend = await screen.findByTestId('floating-legend')
  const canvas = screen.getByTestId('dotplot_webgl_canvas')
  expect(
    canvas.compareDocumentPosition(legend) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

test('each axis title names its assembly by its displayName', async () => {
  const view = await setup({ displayName: 'Volvox mosaic' })
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DotplotView model={view} />
    </ThemeProvider>,
  )
  expect(await screen.findAllByText(/^Volvox mosaic \(/)).toHaveLength(2)
  expect(screen.queryByText(/^volvox \(/)).toBeNull()
})

test('a highlight draws its band and its chip on each axis of the plot', async () => {
  const view = await setup()
  getSession(view).addHighlight({
    refName: 'ctgA',
    start: 100,
    end: 200,
    assemblyName: 'volvox',
    color: '#ff00ff',
  })
  const { container } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DotplotView model={view} />
    </ThemeProvider>,
  )
  expect(await screen.findAllByTestId('highlight-chip')).toHaveLength(2)
  expect(container.querySelectorAll('[fill="#ff00ff"]')).toHaveLength(2)
})
