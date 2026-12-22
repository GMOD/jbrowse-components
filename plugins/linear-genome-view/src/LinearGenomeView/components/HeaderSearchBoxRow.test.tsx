import { createJBrowseTheme } from '@jbrowse/core/ui'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { render, waitFor } from '@testing-library/react'

import HeaderSearchBoxRow from './HeaderSearchBoxRow.tsx'

import type { LinearGenomeViewModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

test('each row reads name, box, width, and a repeated name is numbered', async () => {
  const session = createTestSession()
  session.addAssemblyConf({
    ...sequenceAssembly('volvox', { ctgA: 10_000 }),
    displayName: 'Volvox carteri',
  })
  for (const end of [4000, 8000]) {
    session.addView('LinearGenomeView', {
      displayedRegions: [
        { assemblyName: 'volvox', refName: 'ctgA', start: 0, end },
      ],
    })
  }
  const views = session.views as unknown as LinearGenomeViewModel[]
  for (const view of views) {
    view.setWidth(800)
  }
  await waitFor(() => {
    expect(views.every(v => v.initialized)).toBe(true)
  })
  for (const view of views) {
    view.showAllRegions()
  }
  const { container } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HeaderSearchBoxRow views={views} sideBySide />
    </ThemeProvider>,
  )
  const parts = [...container.querySelectorAll('p, input')].map(el =>
    el instanceof HTMLInputElement ? '[box]' : el.textContent,
  )
  expect(parts).toEqual([
    'Volvox carteri (row 1)',
    '[box]',
    '4Kbp',
    'Volvox carteri (row 2)',
    '[box]',
    '8Kbp',
  ])
})
