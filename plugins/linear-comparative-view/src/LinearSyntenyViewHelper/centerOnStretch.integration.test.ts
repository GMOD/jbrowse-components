import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import {
  syntenyStretchFeature,
  syntenyWidgetFeature,
} from '../LinearSyntenyDisplay/syntenyWidgetFeature.ts'
import { syntenyFetchesLanded } from '../LinearSyntenyDisplay/testUtils.ts'
import { KIND_BASE_TILE } from '../LinearSyntenyRPC/syntenyKinds.ts'
import { centerItems } from '../SyntenyFeatureDetail/centerOnFeature.ts'

import type { LinearSyntenyViewModel } from '../LinearSyntenyView/model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// 4000 bp of matches, a 6000 bp deletion, then 6000 bp of matches
beforeEach(() => {
  fetchMock.mockResponse(
    'ctgA\t16000\t0\t10000\t+\tctgA\t16000\t0\t16000\t10000\t16000\t60\tcg:Z:4000M6000D6000M\n',
  )
})

const assembly = (name: string) => sequenceAssembly(name, { ctgA: 16000 })

async function setup() {
  const session = createTestSession() as any
  session.addAssemblyConf(assembly('volvox'))
  session.addAssemblyConf(assembly('volvox2'))
  const view = (await session.launchView('LinearSyntenyView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox2' }],
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => view.pendingLaunch === undefined)
  session.addSessionTrackConf({
    trackId: 'pafTrack',
    name: 'pafTrack',
    type: 'SyntenyTrack',
    assemblyNames: ['volvox', 'volvox2'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri: 'volvox.paf', locationType: 'UriLocation' },
      assemblyNames: ['volvox', 'volvox2'],
    },
  })
  const level = view.levels[0]!
  await level.launchTrack('pafTrack')
  await when(() => level.linearSyntenyDisplays.length > 0)
  await syntenyFetchesLanded(view)
  return { session, view, display: level.linearSyntenyDisplays[0]! }
}

function shownBp(view: LinearSyntenyViewModel) {
  return view.views.map(row => row.bpPerPx * row.width)
}

test('a clicked stretch of matches centers both rows on it, not on the alignment', async () => {
  const { session, view, display } = await setup()
  const tile = display.instanceData!.kinds.indexOf(KIND_BASE_TILE)
  const feature = display.getFeature(tile)!
  const stretch = display.getStretch(tile)!
  expect(stretch.map(({ start, end }) => [start, end])).toEqual([
    [0, 4000],
    [0, 4000],
  ])
  expect(display.getStretch(tile, 'gap')).toBeUndefined()

  const items = centerItems({
    session,
    view,
    level: display.level,
    feat: syntenyWidgetFeature(feature),
    stretch: syntenyStretchFeature(feature, stretch),
  })
  expect(items.map(item => item.label)).toEqual([
    'Center view on this stretch of matches',
    'Center view on the whole alignment',
  ])
  items[0]!.onClick()
  expect(Math.max(...shownBp(view))).toBeLessThan(6000)
  items[1]!.onClick()
  expect(Math.min(...shownBp(view))).toBeGreaterThanOrEqual(10_000)
}, 20000)

test('an alignment drawn as one block offers the one item', () => {
  const items = centerItems({
    session: {} as any,
    view: {} as any,
    level: 0,
    feat: { uniqueId: 'f1', refName: 'ctgA', start: 0, end: 1 },
    stretch: undefined,
  })
  expect(items.map(item => item.label)).toEqual(['Center view on this feature'])
})
