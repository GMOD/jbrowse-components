// A hidden alignment is saved as what the record states, so a session reloaded
// over a file whose rows were re-sorted still hides the same block. The PAF
// adapter's feature id is the row index, and the id-keyed version this
// replaced hid whichever block moved into the saved row, and lost the block
// once reversed rows fetched it from the other assembly under another id.
import { getEnv } from '@jbrowse/core/util'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import { getFeatureAtIndex } from './model.ts'

import type { LinearSyntenyViewModel } from '../LinearSyntenyView/model.ts'
import type { LinearSyntenyDisplayModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const kept =
  'ctgA\t16000\t1000\t2000\t+\tctgB\t16000\t3000\t4000\t1000\t1000\t60'
const hidden =
  'ctgA\t16000\t5000\t6000\t-\tctgB\t16000\t8000\t9000\t1000\t1000\t60'

beforeEach(() => {
  fetchMock.mockResponse(req =>
    Promise.resolve(
      req.url.endsWith('swapped.paf')
        ? `${hidden}\n${kept}\n`
        : `${kept}\n${hidden}\n`,
    ),
  )
})

const assembly = (name: string, refName: string) => ({
  name,
  sequence: {
    type: 'ReferenceSequenceTrack',
    trackId: `${name}_refseq`,
    adapter: {
      type: 'FromConfigSequenceAdapter',
      features: [
        {
          refName,
          uniqueId: `${name}-${refName}`,
          start: 0,
          end: 16000,
          seq: 'a'.repeat(16000),
        },
      ],
    },
  },
})

function sessionOver(uri: string) {
  const session = createTestSession()
  session.addAssemblyConf(assembly('volvox', 'ctgA'))
  session.addAssemblyConf(assembly('volvox2', 'ctgB'))
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'vol_synteny',
    name: 'vol synteny',
    assemblyNames: ['volvox', 'volvox2'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri, locationType: 'UriLocation' },
      queryAssembly: 'volvox',
      targetAssembly: 'volvox2',
    },
  })
  return session
}

async function loadedDisplay(view: LinearSyntenyViewModel) {
  view.setWidth(800)
  await when(() => view.levels[0]?.tracks.length === 1, { timeout: 5000 })
  const display = view.levels[0]!.tracks[0]!
    .displays[0]! as LinearSyntenyDisplayModel
  await when(() => display.numFeats === 2, { timeout: 10000 })
  return display
}

function indexAtStart(display: LinearSyntenyDisplayModel, start: number) {
  return [...display.featureData!.starts].indexOf(start)
}

async function openOver(uri: string) {
  const view = (await sessionOver(uri).launchView('LinearSyntenyView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox2' }],
    tracks: ['vol_synteny'],
  })) as LinearSyntenyViewModel
  return { view, display: await loadedDisplay(view) }
}

test('hiding the same record twice holds one key', async () => {
  const { view, display } = await openOver('rows.paf')
  const idx = indexAtStart(display, 5000)
  display.hideFeature(getFeatureAtIndex(display.featureData!, idx))
  display.hideFeature(getFeatureAtIndex(display.featureData!, idx))
  expect(display.hiddenFeatureKeys).toHaveLength(1)
  expect(view.hiddenFeatureCount).toBe(1)
}, 30000)

test('a reloaded session hides the same block after the rows are reversed', async () => {
  const { view, display } = await openOver('rows.paf')
  const feature = getFeatureAtIndex(
    display.featureData!,
    indexAtStart(display, 5000),
  )
  display.hideFeature(feature)
  view.reverseRows()

  const saved = getSnapshot(view)
  const after = sessionOver('rows.paf')
  await getEnv(after).pluginManager.preloadSessionTypes({ views: [saved] })
  const reloaded = await loadedDisplay(
    after.addView('LinearSyntenyView', saved),
  )
  const moved = indexAtStart(reloaded, 8000)
  expect(getFeatureAtIndex(reloaded.featureData!, moved).refName).toBe('ctgB')
  expect(reloaded.featureData!.featureIds[moved]).not.toBe(feature.id)
  expect([...reloaded.hiddenFeatureIdx]).toEqual([moved])
}, 30000)

test('a reloaded session hides the same block after the rows are re-sorted', async () => {
  const { view, display } = await openOver('rows.paf')
  const idx = indexAtStart(display, 5000)
  const feature = getFeatureAtIndex(display.featureData!, idx)
  display.hideFeature(feature)
  expect([...display.hiddenFeatureIdx]).toEqual([idx])

  const saved = getSnapshot(view)
  const after = sessionOver('swapped.paf')
  await getEnv(after).pluginManager.preloadSessionTypes({ views: [saved] })
  const reloaded = await loadedDisplay(
    after.addView('LinearSyntenyView', saved),
  )
  const moved = indexAtStart(reloaded, 5000)
  expect(reloaded.featureData!.featureIds[moved]).not.toBe(feature.id)
  expect([...reloaded.hiddenFeatureIdx]).toEqual([moved])
}, 30000)
