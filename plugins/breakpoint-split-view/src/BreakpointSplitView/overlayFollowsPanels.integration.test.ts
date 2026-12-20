import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { BreakpointViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// Big enough that a screen is a slice of it, so a breakend can sit where no
// row is looking.
const CTG_LEN = 10_000_000

const assembly = {
  name: 'volvox',
  sequence: {
    type: 'ReferenceSequenceTrack',
    trackId: 'volvox_refseq',
    adapter: {
      type: 'FromConfigSequenceAdapter',
      features: [
        {
          refName: 'ctgA',
          uniqueId: 'volvox-ctgA',
          start: 0,
          end: CTG_LEN,
          seq: 'a'.repeat(1000),
        },
      ],
    },
  },
}

const trackConf = {
  trackId: 'calls',
  type: 'VariantTrack',
  name: 'calls',
  assemblyNames: ['volvox'],
  adapter: {
    type: 'FromConfigAdapter',
    features: [
      {
        uniqueId: 'far',
        refName: 'ctgA',
        start: 5_000_099,
        end: 5_000_100,
        type: 'breakend',
        REF: 'A',
        ALT: ['A[ctgA:100['],
      },
    ],
  },
}

// The overlay has no fetch of its own: its junctions are the records the
// panels' displays hold, so a pan that brings a breakend into a row draws its
// curve once that row's display has it, and the overlay asks no RPC for it.
test('panning a breakend into a row draws its junction', async () => {
  const session = createTestSession()
  session.addAssemblyConf(assembly)
  session.addTrackConf(trackConf)
  const view = (await session.launchView('BreakpointSplitView', {
    views: [
      { assembly: 'volvox', loc: 'ctgA:1-10000' },
      { assembly: 'volvox', loc: 'ctgA:1-10000' },
    ],
  })) as BreakpointViewModel
  view.setWidth(800)
  await when(() => view.initialized, { timeout: 20000 })
  for (const row of view.views) {
    await row.launchTrack('calls')
  }
  const display = view.views[0]!.tracks[0]!.displays[0] as {
    svgReady?: boolean
  }
  await when(() => !!display.svgReady, { timeout: 20000 })
  expect(view.variantJunctionsByTrack.get('calls')).toEqual([])

  await view.views[0]!.navToLocString('ctgA:4,995,001-5,005,000')
  await when(() => view.variantJunctionsByTrack.get('calls')!.length > 0, {
    timeout: 20000,
  })
  expect(
    view.variantJunctionsByTrack.get('calls')!.map(c => c.map(r => r.id)),
  ).toEqual([['far']])
}, 60000)
