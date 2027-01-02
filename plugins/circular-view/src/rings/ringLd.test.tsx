import { Suspense } from 'react'

import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { render, waitFor } from '@testing-library/react'
import { when } from 'mobx'

import type { CircularViewModel } from '../CircularView/model.ts'
import type { RingDisplay } from './ringHost.ts'
import type { DisplayModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { ComponentType } from 'react'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// its pointer layer draws guides on a linear view, set on mount and cleared on
// each hover and on unmount, and the ring's host takes none
test('an LD ring mounts and unmounts', async () => {
  // the file it names does not exist
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: 10_000 }))
  session.addSessionTrackConf({
    type: 'LDTrack',
    trackId: 'ld',
    name: 'ld',
    assemblyNames: ['volvox'],
    adapter: { type: 'PlinkLDAdapter', uri: 'missing.ld' },
  })
  const view = (await session.launchView('CircularView', {
    assembly: 'volvox',
    tracks: ['ld'],
  })) as CircularViewModel
  view.setWidth(800)
  await session.assemblyManager.waitForAssembly('volvox')
  await when(() => view.tracks.length > 0)
  const display = view.tracks[0]!.displays[0] as unknown as DisplayModel &
    RingDisplay
  const Strip = display.RenderingComponent as ComponentType<{
    model: RingDisplay
  }>
  const { findByTestId, unmount } = render(
    <Suspense fallback={null}>
      <Strip model={display} />
    </Suspense>,
  )
  await findByTestId('ld-display')
  await waitFor(() => {
    expect(display.error).toBeDefined()
  })
  expect(() => {
    unmount()
  }).not.toThrow()
}, 30000)
