import { Profiler } from 'react'

import { createJBrowseTheme } from '@jbrowse/core/ui'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { act, render, screen } from '@testing-library/react'
import { when } from 'mobx'

import ConnectionKey from './components/ConnectionKey.tsx'

import type { BreakpointViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

test('the key lists a call while an end of its connector is on screen, and a pan that keeps it renders nothing', async () => {
  const session = createTestSession()
  session.addAssemblyConf(
    sequenceAssembly('volvox', { ctgA: 100_000, ctgB: 100_000 }),
  )
  session.addSessionTrackConf({
    trackId: 'calls',
    type: 'VariantTrack',
    name: 'calls',
    assemblyNames: ['volvox'],
    adapter: {
      type: 'FromConfigAdapter',
      features: [
        {
          uniqueId: 'call',
          refName: 'ctgA',
          start: 4_999,
          end: 5_000,
          type: 'breakend',
          REF: 'A',
          ALT: ['A[ctgB:5000['],
        },
      ],
    },
  })
  const view = (await session.launchView('BreakpointSplitView', {
    views: [
      { assembly: 'volvox', loc: 'ctgA:1-10000', tracks: ['calls'] },
      { assembly: 'volvox', loc: 'ctgB:1-10000', tracks: ['calls'] },
    ],
  })) as unknown as BreakpointViewModel
  view.setWidth(800)
  await when(() => !!view.variantJunctionsByTrack.get('calls')?.length, {
    timeout: 20000,
  })
  let renders = 0
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <Profiler
        id="key"
        onRender={() => {
          renders += 1
        }}
      >
        <ConnectionKey model={view} />
      </Profiler>
    </ThemeProvider>,
  )
  expect(screen.getByText('Variant call')).toBeTruthy()

  const [top, bottom] = view.views
  renders = 0
  for (let i = 0; i < 5; i++) {
    act(() => {
      top!.horizontalScroll(10)
    })
  }
  expect(renders).toBe(0)

  act(() => {
    top!.horizontalScroll(500)
  })
  expect(screen.getByText('Variant call')).toBeTruthy()
  act(() => {
    bottom!.horizontalScroll(500)
  })
  expect(view.variantJunctionsByTrack.get('calls')).toHaveLength(1)
  expect(screen.queryByText('Variant call')).toBeNull()
}, 60000)
