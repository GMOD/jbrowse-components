// A whole-genome band leaves out the alignments too short to see: what it
// paints, counts and carries on, and that the reader's own settings win.
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { reaction, when } from 'mobx'

import { getFeatureAtIndex } from './model.ts'

import type { LinearSyntenyViewModel } from '../LinearSyntenyView/model.ts'
import type { LinearSyntenyDisplayModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const GENOME = 100_000_000
const SHORT = 150

function row(start: number, length: number, name: string) {
  const end = start + length
  return `ctgA\t${GENOME}\t${start}\t${end}\t+\tctgB\t${GENOME}\t${start}\t${end}\t${length}\t${length}\t60\tid:Z:${name}`
}

const PAF = [
  row(0, 50_000_000, 'armP'),
  row(55_000_000, 40_000_000, 'armQ'),
  ...Array.from({ length: SHORT }, (_, i) => row(i * 500_000, 300, `s${i}`)),
].join('\n')

beforeEach(() => {
  fetchMock.mockResponse(() => Promise.resolve(PAF))
})

async function open(settings: Record<string, unknown> = {}) {
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: GENOME }))
  session.addAssemblyConf(sequenceAssembly('volvox2', { ctgB: GENOME }))
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'vol_synteny',
    name: 'vol synteny',
    assemblyNames: ['volvox', 'volvox2'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri: 'rows.paf', locationType: 'UriLocation' },
      queryAssembly: 'volvox',
      targetAssembly: 'volvox2',
    },
  })
  const view = (await session.launchView('LinearSyntenyView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox2' }],
    tracks: ['vol_synteny'],
    ...settings,
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => view.levels[0]?.tracks.length === 1, { timeout: 5000 })
  const display = view.levels[0]!.tracks[0]!
    .displays[0]! as LinearSyntenyDisplayModel
  await when(() => display.numFeats === SHORT + 2, { timeout: 10000 })
  return { view, display }
}

// alignments with any ink, by what the color pass wrote
function inked({ instanceData, computedColors }: LinearSyntenyDisplayModel) {
  const drawn = new Set<number>()
  computedColors!.forEach((color, i) => {
    if (color >>> 24 > 0) {
      drawn.add(instanceData!.instanceFeatureIdx[i]!)
    }
  })
  return drawn.size
}

test('the short alignments go unpainted and are counted', async () => {
  const { view, display } = await open()
  expect(view.shortAlignments).toEqual({ hidden: SHORT, total: SHORT + 2 })
  expect(inked(display)).toBe(2)
  // what is left is no tangle, so nothing fades it
  expect(view.fadeThinAlignments).toBe(false)
}, 30000)

test('showing all paints them again', async () => {
  const { view, display } = await open()
  view.setDeclutter(false)
  expect(view.shortAlignments.hidden).toBe(0)
  expect(inked(display)).toBe(SHORT + 2)
  expect(view.fadeThinAlignments).toBe(true)
}, 30000)

test('a filter that admits only short alignments still draws them', async () => {
  const { view, display } = await open({
    filter: [{ field: 'length', lte: 10_000 }],
  })
  expect(view.shortAlignments.hidden).toBe(0)
  expect(inked(display)).toBe(SHORT)
}, 30000)

test('zooming in and back out draws the same picture', async () => {
  const { view, display } = await open()
  const before = [inked(display), view.fadeThinAlignments]
  const zooms = view.views.map(v => v.bpPerPx)
  for (const v of view.views) {
    v.zoomTo(100)
  }
  expect(display.shortFloor.hidden).toBe(0)
  view.views.forEach((v, i) => {
    v.zoomTo(zooms[i]!)
  })
  await when(() => display.dataCurrent, { timeout: 10000 })
  expect([inked(display), view.fadeThinAlignments]).toEqual(before)
}, 30000)

test('the follow still places rows by every alignment', async () => {
  const { display } = await open()
  expect(display.drawnRows).toBeUndefined()
}, 30000)

test('hiding the long alignments by hand leaves the short ones drawn', async () => {
  const { view, display } = await open()
  const { starts, ends } = display.featureData!
  const long = [...starts.keys()].filter(i => ends[i]! - starts[i]! > 1000)
  for (const key of long.map(i => getFeatureAtIndex(display.featureData!, i))) {
    display.hideFeature(key)
  }
  expect(view.shortAlignments).toEqual({ hidden: 0, total: SHORT })
  expect(inked(display)).toBe(SHORT)
}, 30000)

test('a zoom with no floor recolors nothing', async () => {
  const { view, display } = await open({ render: { declutter: false } })
  let runs = 0
  const stop = reaction(
    () => display.drawnExtras,
    () => {
      runs++
    },
  )
  for (const v of view.views) {
    v.zoomTo(v.bpPerPx / 4)
  }
  stop()
  expect(runs).toBe(0)
}, 30000)
