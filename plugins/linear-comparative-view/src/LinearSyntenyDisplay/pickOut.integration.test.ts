// A chromosome picked out: its ribbons keep their color and draw last, over the
// grey ones, in the geometry every backend, the pick and an export read.
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { LinearSyntenyViewModel } from '../LinearSyntenyView/model.ts'
import type { LinearSyntenyDisplayModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const LEN = 1_000_000
const row = (q: string, t: string, start: number) =>
  `${q}\t${LEN}\t${start}\t${start + 200_000}\t+\t${t}\t${LEN}\t${start}\t${start + 200_000}\t200000\t200000\t60\tcg:Z:90000M20000I90000M20000D`

const PAF = [
  row('ctgA', 'ctgX', 0),
  row('ctgB', 'ctgX', 300_000),
  row('ctgA', 'ctgY', 600_000),
  row('ctgB', 'ctgY', 0),
].join('\n')

async function open() {
  fetchMock.mockResponse(() => Promise.resolve(PAF))
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('one', { ctgA: LEN, ctgB: LEN }))
  session.addAssemblyConf(sequenceAssembly('two', { ctgX: LEN, ctgY: LEN }))
  session.addAssemblyConf(sequenceAssembly('three', { ctgA: LEN }))
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'pair',
    name: 'pair',
    assemblyNames: ['one', 'two'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri: 'rows.paf', locationType: 'UriLocation' },
      queryAssembly: 'one',
      targetAssembly: 'two',
    },
  })
  const view = (await session.launchView('LinearSyntenyView', {
    views: [{ assembly: 'one' }, { assembly: 'two' }],
    tracks: ['pair'],
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => view.levels[0]?.tracks.length === 1, { timeout: 5000 })
  const display = view.levels[0]!.tracks[0]!
    .displays[0]! as LinearSyntenyDisplayModel
  await when(() => display.numFeats === 4, { timeout: 10000 })
  return { view, display }
}

// each ribbon's contig and color in paint order, one per run of its instances:
// its match blocks come in one pass over the ribbons and its ticks in another
function painted(display: LinearSyntenyDisplayModel, side: 'query' | 'target') {
  const { featureData: f, instanceData, computedColors } = display
  const runs: { name: string; feature: number; color: number }[] = []
  instanceData!.instanceFeatureIdx.forEach((feature, i) => {
    if (runs.at(-1)?.feature !== feature) {
      runs.push({
        feature,
        name:
          side === 'query'
            ? f!.refNameDict[f!.refNameIds[feature]!]!
            : f!.mateRefNameDict[f!.mateRefNameIds[feature]!]!,
        color: computedColors![i]!,
      })
    }
  })
  return runs
}

test.each([
  ['query', 'ctgA', 'ctgB'],
  ['target', 'ctgX', 'ctgY'],
] as const)(
  'a %s contig picked out draws in color over the grey rest',
  async (side, pick, other) => {
    const { view, display } = await open()
    view.setColorField(side)
    const own = painted(display, side).find(r => r.name === pick)!.color
    view.togglePickedOut(side, pick)
    const runs = painted(display, side)
    const from = runs.findIndex(r => r.name === pick)
    expect(new Set(runs.slice(0, from).map(r => r.name))).toEqual(
      new Set([other]),
    )
    expect(new Set(runs.slice(from).map(r => r.name))).toEqual(new Set([pick]))
    expect(runs[0]!.color).toBe(0xffe0e0e0)
    expect(runs[from]!.color).toBe(own)
    view.clearPickedOut()
    expect(display.instanceData).toBe(display.fetchedInstances)
  },
  20000,
)

test('a pick reorders the instances, so a hover on one of them ends', async () => {
  const { view, display } = await open()
  display.setHoveredInstanceIdx(0)
  expect(display.hoveredInstanceIdx).toBe(0)
  view.togglePickedOut('query', 'ctgA')
  expect(display.hoveredInstanceIdx).toBe(-1)
}, 20000)

test('each row of a pair adds its own field to the menu on a name', async () => {
  const { view } = await open()
  const labels = (i: number, name: string) =>
    view.views[i]!.refNameMenuItems(name).map(m => 'label' in m && m.label)
  expect(labels(0, 'ctgA')).toEqual(['Pick out ctgA'])
  view.togglePickedOut('query', 'ctgA')
  expect(labels(0, 'ctgA')).toEqual(['Color all chromosomes'])
  expect(labels(0, 'ctgB')).toEqual(['Pick out ctgB too'])
  expect(labels(1, 'ctgX')).toEqual(['Pick out ctgX'])
}, 20000)

const inColor = (
  display: LinearSyntenyDisplayModel,
  side: 'query' | 'target',
) => [
  ...new Set(
    painted(display, side)
      .filter(r => r.color !== 0 && r.color !== 0xffe0e0e0)
      .map(r => r.name),
  ),
]

test('reversing the rows keeps the pick on its genome', async () => {
  const { view } = await open()
  view.togglePickedOut('query', 'ctgA')
  view.reverseRows()
  expect(view.colorField).toBe('target')
  expect(view.pickedOut).toEqual(['ctgA'])
  const display = view.levels[0]!.tracks[0]!
    .displays[0]! as LinearSyntenyDisplayModel
  await when(() => display.geometryCurrent && !!display.instanceData, {
    timeout: 10000,
  })
  await when(() => display.computedColors !== undefined, { timeout: 10000 })
  expect(
    view.pickedOutChips.every(c => c.color !== undefined) &&
      view.pickableGenomes().map(g => [g.field, g.refNames]),
  ).toEqual([
    ['query', ['ctgX', 'ctgY']],
    ['target', ['ctgA', 'ctgB']],
  ])
}, 20000)

test('a pick set aside under another mode does not come back on the wrong row', async () => {
  const { view } = await open()
  view.togglePickedOut('query', 'ctgA')
  view.setColorField('strand')
  view.reverseRows()
  view.setColorField('query')
  expect(view.pickedOut).toEqual([])
}, 20000)

test('a third genome leaves the pick only on the one both levels share', async () => {
  const { view } = await open()
  const append = async () => {
    void view.appendRow({ assembly: 'three' })
    await when(() => view.views[2]!.initialized, { timeout: 10000 })
    expect(view.anchorAssemblyName).toBe('two')
  }
  view.togglePickedOut('target', 'ctgX')
  await append()
  expect(view.colorField).toBe('reference')
  expect(view.pickedOut).toEqual(['ctgX'])
  expect(view.pickableGenomes().map(g => g.field)).toEqual(['reference'])
  view.removeRow(2)
  expect(view.colorField).toBe('target')
  expect(view.pickedOut).toEqual(['ctgX'])

  view.clearPickedOut()
  view.togglePickedOut('query', 'ctgA')
  await append()
  expect(view.pickedOut).toEqual([])
}, 20000)

test('a genome on two rows of a stack is offered once', async () => {
  const { view } = await open()
  void view.appendRow({ assembly: 'one' })
  await when(() => view.views[2]!.initialized, { timeout: 10000 })
  expect(view.pickableGenomes()).toMatchObject([
    { field: 'reference', refNames: ['ctgA', 'ctgB'] },
  ])
}, 20000)

// `two` borders two levels and is the anchor. The last level draws neither row
// of it, and its upper genome has a ctgX too.
test('a level without the picked genome is all rest', async () => {
  const session = createTestSession()
  fetchMock.mockResponse(() => Promise.resolve(PAF.replaceAll('ctgA', 'ctgX')))
  for (const name of ['one', 'two', 'three', 'four']) {
    session.addAssemblyConf(
      sequenceAssembly(name, { ctgX: LEN, ctgB: LEN, ctgY: LEN }),
    )
  }
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'last',
    name: 'last',
    assemblyNames: ['three', 'four'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri: 'last.paf', locationType: 'UriLocation' },
      queryAssembly: 'three',
      targetAssembly: 'four',
    },
  })
  const view = (await session.launchView('LinearSyntenyView', {
    views: ['one', 'two', 'three', 'four'].map(assembly => ({ assembly })),
    tracks: [[], [], ['last']],
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => view.levels[2]?.tracks.length === 1, { timeout: 5000 })
  const display = view.levels[2]!.tracks[0]!
    .displays[0]! as LinearSyntenyDisplayModel
  await when(() => display.numFeats === 4, { timeout: 10000 })
  expect(view.anchorAssemblyName).toBe('two')
  view.setColorField('reference')
  expect(inColor(display, 'query')).toHaveLength(2)
  view.togglePickedOut('reference', 'ctgX')
  expect(inColor(display, 'query')).toEqual([])
  expect(display.pickIn(display.featureData!)).toBeUndefined()
}, 20000)

test('an opacity reset during a pick is no setting', async () => {
  const { view } = await open()
  view.setOpacity(view.defaultOpacity)
  view.togglePickedOut('query', 'ctgA')
  expect(view.opacityLevel).toBe(0.5)
  view.setOpacity(view.defaultOpacity)
  view.setOpacityField('identity')
  view.setOpacityField(undefined)
  view.clearPickedOut()
  expect(view.opacityLevel).toBe(0.25)
}, 20000)

test('returning to the import form drops the picks', async () => {
  const { view } = await open()
  view.togglePickedOut('query', 'ctgA')
  view.clearView()
  expect(view.pickedOut).toEqual([])

  view.togglePickedOut('query', 'ctgA')
  view.setColorField('strand')
  view.clearView()
  view.setColorField('query')
  expect(view.pickedOut).toEqual([])
}, 20000)
