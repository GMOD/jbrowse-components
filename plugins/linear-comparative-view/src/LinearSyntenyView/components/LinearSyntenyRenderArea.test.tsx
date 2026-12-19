import { Suspense } from 'react'

import { createJBrowseTheme } from '@jbrowse/core/ui'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen } from '@testing-library/react'
import { when } from 'mobx'

import LinearSyntenyRenderArea from './LinearSyntenyRenderArea.tsx'

import type { LinearSyntenyViewModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

test('an empty band opens the track selector for its own row pair', async () => {
  fetchMock.mockResponse('')
  const session = createTestSession()
  const assemblies = ['volvox', 'volvox2', 'volvox3']
  for (const name of assemblies) {
    session.addAssemblyConf(sequenceAssembly(name, { ctgA: 16000 }))
  }
  const view = (await session.launchView('LinearSyntenyView', {
    views: assemblies.map(assembly => ({ assembly })),
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => !view.initPending && !!view.levels[1]?.connectedRows)

  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <Suspense fallback={null}>
        <LinearSyntenyRenderArea model={view} />
      </Suspense>
    </ThemeProvider>,
  )

  const buttons = await screen.findAllByRole('button', {
    name: 'Open synteny tracks',
  })
  expect(buttons).toHaveLength(2)
  fireEvent.click(buttons[1]!)
  expect(session.visibleWidget).toMatchObject({
    type: 'HierarchicalTrackSelectorWidget',
    trackContainerId: view.levels[1]!.id,
  })
}, 20000)
