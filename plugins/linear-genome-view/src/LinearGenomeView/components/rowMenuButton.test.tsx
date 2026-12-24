import '@testing-library/jest-dom'

import { createJBrowseTheme } from '@jbrowse/core/ui'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import LinearGenomeViewContainer from './LinearGenomeViewContainer.tsx'

import type { LinearGenomeViewModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

async function renderRow({ showHeader = false, scalebarOnly = false }) {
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
  row.setShowHeader(showHeader)
  row.setScalebarOnly(scalebarOnly)
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <LinearGenomeViewContainer model={row} />
    </ThemeProvider>,
  )
  return row
}

test('a row showing its header keeps its menu, which hides the header again', async () => {
  const row = await renderRow({ showHeader: true })
  expect(screen.queryByTestId('lgv-mini-controls')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Row menu' }))
  expect(screen.getByText('Export row image...')).toBeInTheDocument()
  fireEvent.click(screen.getByText('Show'))
  fireEvent.click(await screen.findByText('Show header'))

  expect(row.showHeader).toBe(false)
  expect(await screen.findByTestId('lgv-mini-controls')).toBeInTheDocument()
  expect(
    screen.getAllByRole('button', { name: 'Row menu', hidden: true }),
  ).toHaveLength(1)
})

// Taller, they cover the first track's features below the ruler, or run past the
// end of a ruler-only row
test.each([true, false])(
  "a row's controls are as tall as its ruler, ruler only: %s",
  async scalebarOnly => {
    const row = await renderRow({ scalebarOnly })
    const controls = screen.getByTestId('lgv-mini-controls')
    expect(controls.firstElementChild).toHaveStyle({
      height: `${row.scalebarHeight}px`,
    })
  },
)
