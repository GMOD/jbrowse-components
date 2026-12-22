import '@testing-library/jest-dom'

import { createJBrowseTheme } from '@jbrowse/core/ui'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import LinearGenomeViewContainer from './LinearGenomeViewContainer.tsx'

import type { LinearGenomeViewModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

async function renderRow({ hideHeader = true, scalebarOnly = false }) {
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: 10_000 }))
  const stack = (await session.launchView('BreakpointSplitView', {
    views: [
      { assembly: 'volvox', loc: 'ctgA:1-5000' },
      { assembly: 'volvox', loc: 'ctgA:5001-10000' },
    ],
  })) as unknown as {
    setWidth: (width: number) => void
    views: LinearGenomeViewModel[]
  }
  stack.setWidth(800)
  await waitFor(() => {
    expect(stack.views[0]?.hasDisplayedRegions).toBe(true)
  })
  const row = stack.views[0]!
  row.setHideHeader(hideHeader)
  row.setScalebarOnly(scalebarOnly)
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <LinearGenomeViewContainer model={row} />
    </ThemeProvider>,
  )
  return row
}

test('a row showing its header keeps its menu, which hides the header again', async () => {
  const row = await renderRow({ hideHeader: false })
  expect(screen.queryByTestId('lgv-mini-controls')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Row menu' }))
  expect(screen.getByText('Export row image...')).toBeInTheDocument()
  fireEvent.click(screen.getByText('Show'))
  fireEvent.click(await screen.findByText('Show header'))

  expect(row.hideHeader).toBe(true)
  expect(await screen.findByTestId('lgv-mini-controls')).toBeInTheDocument()
  expect(
    screen.getAllByRole('button', { name: 'Row menu', hidden: true }),
  ).toHaveLength(1)
})

// A ruler-only row is shorter than its own floating controls. Hung from the
// row's top they overran its bottom, and on the last row of a synteny stack the
// view's frame cut them in half; risen from the ruler's bottom edge they overlap
// the chrome above instead, which every nested row has.
test("a collapsed row's controls end at the ruler's bottom edge", async () => {
  const row = await renderRow({ scalebarOnly: true })
  const { style } = screen.getByTestId('lgv-mini-controls')
  expect(style.top).toBe(`${row.scalebarHeight}px`)
  expect(style.transform).toBe('translateY(-100%)')
})

test("an expanded row's controls keep to its top", async () => {
  await renderRow({})
  expect(screen.getByTestId('lgv-mini-controls').style.top).toBe('')
})
