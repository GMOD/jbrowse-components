import { SimpleFeature } from '@jbrowse/core/util'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'

import { launchLinearReadVsRef } from './launchLinearReadVsRef.ts'

import type { LinearSyntenyViewModel } from '../LinearSyntenyView/model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

test('a track on two genomes launches against the one it is shown on', async () => {
  const session = createTestSession()
  for (const name of ['other', 'first', 'shown']) {
    session.addAssemblyConf(sequenceAssembly(name, { ctgA: 1000 }))
  }
  session.addTrackConf({
    type: 'AlignmentsTrack',
    trackId: 'reads',
    name: 'reads',
    assemblyNames: ['first', 'shown'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const view = session.addView('LinearGenomeView', {
    displayedRegions: ['other', 'shown'].map(assemblyName => ({
      assemblyName,
      refName: 'ctgA',
      start: 0,
      end: 1000,
    })),
  }) as any
  view.setWidth(800)
  await view.launchTrack('reads')

  await launchLinearReadVsRef({
    primaryFeature: new SimpleFeature({
      uniqueId: 'r1',
      name: 'read1',
      refName: 'ctgA',
      start: 100,
      end: 110,
      strand: 1,
      flags: 0,
      CIGAR: '10M',
      seq: 'ACGTACGTAC',
    }),
    windowSize: 0,
    track: view.tracks[0],
  })

  const launched = session.views.at(-1) as unknown as LinearSyntenyViewModel
  expect(launched.type).toBe('LinearSyntenyView')
  expect(launched.views[0]!.assemblyNames).toEqual(['shown'])
}, 30000)
