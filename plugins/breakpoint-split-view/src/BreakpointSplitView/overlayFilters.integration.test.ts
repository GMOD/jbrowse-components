import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { BreakpointViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// The overlay draws a connector only for a breakend the track itself keeps,
// so it fetches through the variant display's own record predicates. It used
// to send only the `jexl:` expressions, and a FILTER=PASS predicate that hid
// a LowQual breakend in the track still drew its connector. The site field
// must stay behind: this fetch reads no genotype, so it would hide every
// breakend.
const assembly = sequenceAssembly('volvox', { ctgA: 10_000 })

function breakend(uniqueId: string, start: number, FILTER: string) {
  return {
    uniqueId,
    refName: 'ctgA',
    start,
    end: start + 1,
    type: 'breakend',
    REF: 'A',
    ALT: ['A[ctgA:5000['],
    FILTER,
  }
}

const callsConf = {
  trackId: 'calls',
  type: 'VariantTrack',
  name: 'calls',
  assemblyNames: ['volvox'],
  adapter: {
    type: 'FromConfigAdapter',
    features: [breakend('pass', 99, 'PASS'), breakend('low', 299, 'LowQual')],
  },
  displays: [
    {
      type: 'LinearVariantDisplay',
      displayId: 'calls-LinearVariantDisplay',
      filter: [
        { field: 'FILTER', equal: 'PASS' },
        { field: 'minorAlleleFrequency', gte: 0.1 },
      ],
    },
  ],
}

test('the overlay fetches only the breakends the track keeps', async () => {
  const session = createTestSession()
  session.addAssemblyConf(assembly)
  session.addTrackConf(callsConf)
  const view = (await session.launchView('BreakpointSplitView', {
    views: [
      { assembly: 'volvox', loc: 'ctgA:1-1000' },
      { assembly: 'volvox', loc: 'ctgA:4500-5500' },
    ],
  })) as BreakpointViewModel
  view.setWidth(800)
  await when(() => view.initialized, { timeout: 20000 })
  for (const row of view.views) {
    await row.launchTrack('calls')
  }
  await when(
    () => view.overlaySvgReady && 'calls' in view.matchedTrackFeatures,
    { timeout: 20000 },
  )
  expect(view.overlayFetchKey.filters).toEqual([
    [
      [{ field: 'FILTER', equal: 'PASS' }],
      [{ field: 'FILTER', equal: 'PASS' }],
    ],
  ])
  const ids = view.matchedTrackFeatures.calls!.flat().map(f => f.id())
  expect(ids).toEqual(['pass'])
}, 60000)
