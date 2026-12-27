import { sequenceAssembly } from '@jbrowse/display-test-utils'
// The target axis is in the fetch key whether or not the bidirectional fetch
// queries it: the worker emits geometry for the LOWER row's window too, so a
// pan of that row past its buffer stales the held ribbons exactly as a pan of
// the upper one does. `targetWindowRegions` is the one snapped window the key
// and the RPC both read, and this is the test that keeps the obvious cleanup —
// leaving the lower row out of the key when the setting is off — from landing
// quietly.
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import { emptyOffscreenMates } from '../LinearSyntenyRPC/collectOffscreenMates.ts'
import { syntenyFetchesLanded } from './testUtils.ts'

import type { LinearSyntenyViewModel } from '../LinearSyntenyView/model.ts'
import type { LinearSyntenyDisplayModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// volvox.paf has no fixture: served as an empty file, a valid PAF with no rows
beforeEach(() => {
  fetchMock.mockResponse('')
})

const assembly = (name: string) => sequenceAssembly(name, { ctgA: 16000 })

async function openSynteny() {
  const session = createTestSession()
  session.addAssemblyConf(assembly('volvox'))
  session.addAssemblyConf(assembly('volvox2'))
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'vol_synteny',
    name: 'vol synteny',
    assemblyNames: ['volvox', 'volvox2'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri: 'volvox.paf', locationType: 'UriLocation' },
      queryAssembly: 'volvox',
      targetAssembly: 'volvox2',
    },
  })
  const view = (await session.launchView('LinearSyntenyView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox2' }],
    tracks: ['vol_synteny'],
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(
    () => view.views.length > 0 && view.views.every(v => v.initialized),
  )
  await when(() => view.levels[0]?.tracks.length === 1, { timeout: 5000 })
  await syntenyFetchesLanded(view)
  return {
    view,
    display: view.levels[0]!.tracks[0]!
      .displays[0]! as LinearSyntenyDisplayModel,
  }
}

test('a pan of the lower row past its buffer moves the key with the bidirectional fetch off', async () => {
  const { view, display } = await openSynteny()
  view.setOffscreenDrawn(false)
  const lower = view.views[1]!
  lower.navTo({ refName: 'ctgA', start: 8200, end: 9000 })
  const before = display.fetchRegionsKey
  expect(before).toBeDefined()

  // inside the 2000 bp snapped buffer: the same window, the same key
  lower.horizontalScroll(100)
  lower.settleCoarseBlocks()
  expect(display.fetchRegionsKey).toBe(before)

  lower.horizontalScroll(5000)
  lower.settleCoarseBlocks()
  expect(display.fetchRegionsKey).not.toBe(before)
}, 20000)

// The worker merges sheared match tiles against the band's height, so its
// power-of-two bucket is in the key: a resize within one keeps the held
// geometry and a resize past one refetches. The merge holds for either curve,
// so a change of curve keeps it too.
test('the band height bucket is in the key, and the curve is not', async () => {
  const { view, display } = await openSynteny()
  view.levels[0]!.setHeight(70)
  const before = display.viewSignature
  view.levels[0]!.setHeight(120)
  expect(display.viewSignature).toBe(before)
  view.levels[0]!.setHeight(140)
  expect(display.viewSignature).not.toBe(before)
  view.levels[0]!.setHeight(120)
  view.setInterpolate('bump')
  expect(display.viewSignature).toBe(before)
}, 20000)

// The corners the worker emitted are relative to the region layout it was
// given, so after a rewrite of a row's region list the held geometry draws at
// loci that no longer exist. A pan keeps it; a region change hides it until
// the rows show its layout again. The feature lanes name loci in bp and stay,
// because the follow walks them to place the other row from exactly such a
// rewrite. The off-screen mate marks go with the geometry: they are placed in
// the same cumBp layout, and a mark left behind draws and answers clicks at
// the wrong locus until the refetch lands.
test('a rewritten region list hides the held geometry and the mate marks until the layout is back, and keeps the features', async () => {
  const { view, display } = await openSynteny()
  const d = display as unknown as {
    geometryCurrent: boolean
    mateMarks: { offscreenMates: { starts: unknown } } | undefined
    featureData: { featureIds: string[] }
    regionSignature: string
    setRpcData: (a: unknown, b: unknown, regionSignature: string) => void
  }
  const marks = {
    ...emptyOffscreenMates(),
    mateRefNameDict: ['ctgB'],
    counts: new Uint32Array([1]),
    starts: new Float64Array([100]),
    ends: new Float64Array([200]),
    mateRefNameIds: new Uint32Array([0]),
    lengths: new Float32Array([100]),
    mateStarts: new Float64Array([0]),
    mateEnds: new Float64Array([100]),
  }
  const payload = {
    attributeRanges: [],
    featureIds: ['f1'],
    starts: new Float64Array(0),
    ends: new Float64Array(0),
    offscreenMates: marks,
    targetOffscreenMates: marks,
  }
  d.setRpcData(payload, { instanceCount: 0 }, d.regionSignature)
  expect(d.geometryCurrent).toBe(true)
  view.views[0]!.horizontalScroll(100)
  expect(d.geometryCurrent).toBe(true)
  expect(d.mateMarks?.offscreenMates.starts).toHaveLength(1)
  view.views[0]!.horizontallyFlip()
  expect(d.geometryCurrent).toBe(false)
  expect(d.mateMarks).toBeUndefined()
  expect(d.featureData.featureIds).toEqual(['f1'])

  // flipped back inside the debounce: the fetch finds its key current and
  // runs nothing, so the held layout has to be the one that draws
  view.views[0]!.horizontallyFlip()
  expect(d.geometryCurrent).toBe(true)
  expect(d.mateMarks?.offscreenMates.starts).toHaveLength(1)

  // a fetch that left under another layout lands hidden
  d.setRpcData(payload, { instanceCount: 0 }, 'another layout')
  expect(d.geometryCurrent).toBe(false)
})

test('reversing two rows whose regions share names and lengths moves the key', async () => {
  const { view, display } = await openSynteny()
  const before = display.viewSignature
  view.reverseRows()
  expect(view.views.map(v => v.assemblyNames[0])).toEqual(['volvox2', 'volvox'])
  expect(display.viewSignature).not.toBe(before)
}, 20000)

test('whole chromosomes are asked for to the base at every zoom, so a zoom that shows them all keeps the window', async () => {
  const { view, display } = await openSynteny()
  const upper = view.views[0]!
  const chromosomes = [
    248956422, 242193529, 198295559, 190214555, 181538259,
  ].map((end, i) => ({
    refName: `chr${i + 1}`,
    assemblyName: 'volvox',
    start: 0,
    end,
  }))
  upper.setDisplayedRegions(
    chromosomes.map((r, i) => ({ ...r, reversed: i % 2 === 1 })),
  )
  for (const bpPerPx of [1_300_000, 1_050_000, 700_000, 333_333]) {
    upper.setNewView(bpPerPx, 0)
    expect(upper.coarseBpPerPx).toBe(bpPerPx)
    expect(display.fetchRegions).toEqual(chromosomes)
  }
}, 20000)
