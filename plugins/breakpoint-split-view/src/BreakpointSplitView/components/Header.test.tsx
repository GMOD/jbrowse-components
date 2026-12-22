import { createJBrowseTheme } from '@jbrowse/core/ui'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen } from '@testing-library/react'
import { when } from 'mobx'

import Header from './Header.tsx'

import type { BreakpointViewModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

test("the header's first control opens a row's track selector", async () => {
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: 16000 }))
  const view = (await session.launchView('BreakpointSplitView', {
    views: [
      { assembly: 'volvox', loc: 'ctgA:1-100' },
      { assembly: 'volvox', loc: 'ctgA:200-300' },
    ],
  })) as unknown as BreakpointViewModel
  view.setWidth(800)
  await when(
    () => view.views.length > 0 && view.views.every(v => v.hasDisplayedRegions),
  )
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <Header model={view} />
    </ThemeProvider>,
  )

  expect(screen.getAllByRole('button')[0]!.getAttribute('aria-label')).toBe(
    'Open track selectors',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Open track selectors' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'volvox (row 2)' }))
  expect(view.views.map(v => v.isTrackSelectorOpen)).toEqual([false, true])
})
