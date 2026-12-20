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
    INFO: { SVTYPE: 'BND' },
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

async function overlayOf(trackConf: Record<string, unknown>) {
  const session = createTestSession()
  session.addAssemblyConf(assembly)
  session.addTrackConf(trackConf)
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
  return {
    filters: view.overlayFetchKey.filters,
    ids: view.matchedTrackFeatures.calls!.flat().map(f => f.id()),
  }
}

const passOnly = [
  [[{ field: 'FILTER', equal: 'PASS' }], [{ field: 'FILTER', equal: 'PASS' }]],
]

test('the overlay fetches only the breakends the track keeps', async () => {
  const { filters, ids } = await overlayOf(callsConf)
  expect(filters).toEqual(passOnly)
  expect(ids).toEqual(['pass'])
}, 60000)

// A variant track may lead with a mark display, whose field predicates the
// overlay used to drop, sending only its `jexl:` expressions.
test('the overlay keeps to the field predicates of a mark display', async () => {
  const { filters, ids } = await overlayOf({
    ...callsConf,
    displays: [
      {
        type: 'LinearMarkDisplay',
        displayId: 'calls-LinearMarkDisplay',
        filter: [{ field: 'FILTER', equal: 'PASS' }],
      },
    ],
  })
  expect(filters).toEqual(passOnly)
  expect(ids).toEqual(['pass'])
}, 60000)

// The mark worker reads a dotted field as a path into the record, and so must
// the overlay, or a filter the track passes on every breakend hides them all.
test('the overlay reads a dotted field as the mark display does', async () => {
  const { ids } = await overlayOf({
    ...callsConf,
    displays: [
      {
        type: 'LinearMarkDisplay',
        displayId: 'calls-LinearMarkDisplay',
        filter: [{ field: 'INFO.SVTYPE', equal: 'BND' }],
      },
    ],
  })
  expect(ids.toSorted()).toEqual(['low', 'pass'])
}, 60000)
