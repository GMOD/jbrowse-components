import { Suspense, createRef } from 'react'

import {
  sequenceAssembly,
  suppressTeardownNoise,
} from '@jbrowse/display-test-utils'
import { isAlive } from '@jbrowse/mobx-state-tree'
import { render, waitFor } from '@testing-library/react'

import JBrowse from './JBrowse.tsx'

import type { ViewModel } from '../createModel.ts'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

const assemblies = [sequenceAssembly('volvox', { ctgA: 'cattgttgcg' })]

suppressTeardownNoise()

// the ref arrives a frame after mount, and now a frame after the engine's view
// and display state models resolve as well — `<JBrowse>` renders nothing until
// then
test('<JBrowse /> maps the views prop into session.views', async () => {
  // read as the ref attaches: the view spends its launch soon after, which a
  // waitFor poll can miss
  const opened: { type: string; launch: unknown }[] = []
  render(
    <Suspense fallback={<div>Loading...</div>}>
      <JBrowse
        ref={model => {
          for (const view of model?.session.views ?? []) {
            opened.push({
              type: view.type,
              launch: (view as LinearGenomeViewModel).pendingLaunch,
            })
          }
        }}
        assemblies={assemblies}
        tracks={[]}
        views={[
          {
            type: 'LinearGenomeView',
            assembly: 'volvox',
            loc: 'ctgA:1-10',
          },
        ]}
      />
    </Suspense>,
  )

  await waitFor(() => {
    expect(opened).toHaveLength(1)
  })
  // the settings must actually reach the view model, not be dropped
  expect(opened).toMatchObject([
    {
      type: 'LinearGenomeView',
      launch: { assembly: 'volvox', loc: 'ctgA:1-10' },
    },
  ])
})

test('<JBrowse /> honors sessionName without any views', async () => {
  const ref = createRef<ViewModel | undefined>()
  render(
    <Suspense fallback={<div>Loading...</div>}>
      <JBrowse
        ref={ref}
        assemblies={assemblies}
        tracks={[]}
        sessionName="my session"
      />
    </Suspense>,
  )

  await waitFor(() => {
    expect(ref.current).toBeDefined()
  })
  expect(ref.current!.session.name).toBe('my session')
})

test('swapping <JBrowse /> by key destroys the engine it replaces', async () => {
  const built: ViewModel[] = []
  const ref = (model: ViewModel | undefined | null) => {
    if (model) {
      built.push(model)
    }
  }
  const view = (key: string) => (
    <JBrowse key={key} ref={ref} assemblies={assemblies} tracks={[]} />
  )
  const { rerender } = render(view('first'), { reactStrictMode: true })
  await waitFor(() => {
    expect(built.length).toBeGreaterThan(0)
  })
  const first = built.at(-1)!
  expect(isAlive(first)).toBe(true)

  rerender(view('second'))
  await waitFor(() => {
    expect(built.at(-1)).not.toBe(first)
  })
  expect(isAlive(first)).toBe(false)
  expect(isAlive(built.at(-1)!)).toBe(true)
})
