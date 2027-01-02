import { SAM_FLAG_SUPPLEMENTARY } from '@jbrowse/cigar-utils'
import { SimpleFeature } from '@jbrowse/core/util'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'

import { fetchPrimaryAlignment } from './fetchPrimaryAlignment.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// both genomes on screen, the track's own second: the view's first assembly is
// no more the answer than the track's first
test('the primary is looked up on the genome the track is shown on', async () => {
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
  const primary = new SimpleFeature({
    uniqueId: 'p',
    name: 'read1',
    refName: 'ctgA',
    start: 500,
    end: 600,
    flags: 0,
  })
  const call = jest
    .spyOn(session.rpcManager, 'call')
    .mockResolvedValue([primary] as never)

  await fetchPrimaryAlignment(
    view.tracks[0],
    new SimpleFeature({
      uniqueId: 's',
      name: 'read1',
      refName: 'ctgA',
      start: 100,
      end: 200,
      flags: SAM_FLAG_SUPPLEMENTARY,
      tags: { SA: 'ctgA,501,+,100M,60,0;' },
    }),
  )
  expect(call).toHaveBeenCalledWith(
    expect.anything(),
    'CoreGetFeatures',
    expect.objectContaining({
      regions: [
        { assemblyName: 'shown', refName: 'ctgA', start: 500, end: 501 },
      ],
    }),
  )
}, 30000)
