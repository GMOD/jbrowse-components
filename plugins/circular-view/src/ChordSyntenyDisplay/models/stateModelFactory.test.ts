import { UNIVERSAL_FIELD_PRESETS } from '@jbrowse/core/util/colorScale'
import { colord } from '@jbrowse/core/util/colord'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { applySnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'
import { autorun, when } from 'mobx'

import type {
  ChordSyntenyDisplaySelf,
  CircularViewModel,
} from '../../CircularView/model.ts'
import type { Slice } from '../../CircularView/slices.ts'
import type { RibbonShape } from '../../chords/shapes.ts'
import type { ChordSyntenyDisplayModel } from './stateModelFactory.ts'

function chordDisplay(view: CircularViewModel) {
  return view.tracks[0]!.displays[0]! as ChordSyntenyDisplayModel
}

function ribbonFor(display: ChordSyntenyDisplayModel, featureId: string) {
  return display.shapeFor(featureId) as RibbonShape
}

function sliceFor(
  display: ChordSyntenyDisplayModel,
  assemblyName: string | undefined,
  refName: string,
) {
  const axis = display.axisSlice(display.placeEnd(assemblyName, refName))
  return axis && display.view.staticSlices[axis.index]
}

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

function addAssemblyConf(
  session: ReturnType<typeof createTestSession>,
  name: string,
) {
  session.addAssemblyConf(sequenceAssembly(name, { ctgA: 16000, ctgB: 16000 }))
}

function addTrackConf(
  session: ReturnType<typeof createTestSession>,
  assemblyNames: string[],
) {
  const [query, target] = assemblyNames as [string, string]
  session.addSessionTrackConf({
    trackId: 'aln',
    type: 'SyntenyTrack',
    name: 'my alignments',
    assemblyNames,
    adapter: {
      type: 'FromConfigAdapter',
      features: [
        {
          uniqueId: 'aln1',
          assemblyName: query,
          refName: 'ctgA',
          start: 100,
          end: 200,
          strand: -1,
          mate: {
            assemblyName: target,
            refName: 'ctgB',
            start: 1000,
            end: 1100,
          },
        },
      ],
    },
  })
}

function assemblyOf(slice: Slice | undefined) {
  const region = slice?.region
  if (!region) {
    return undefined
  }
  return region.elided ? region.regions[0]!.assemblyName : region.assemblyName
}

async function setup(assemblyNames: string[]) {
  const session = createTestSession()
  for (const name of new Set(assemblyNames)) {
    addAssemblyConf(session, name)
  }
  addTrackConf(session, assemblyNames)
  const view = (await session.launchView('CircularView', {
    assembly: [...new Set(assemblyNames)],
    tracks: ['aln'],
  })) as CircularViewModel
  view.setWidth(800)
  for (const name of new Set(assemblyNames)) {
    await session.assemblyManager.waitForAssembly(name)
  }
  await when(() => view.tracks.length > 0)
  const display = chordDisplay(view)
  await when(() => display.ready)
  return { session, view, display }
}

test('the view reads a ribbon display through the interface it declares', async () => {
  const { view, display } = await setup(['volvox', 'volvox'])
  const asTheViewReadsIt: ChordSyntenyDisplaySelf = display
  expect(view.chordSyntenyDisplays).toEqual([asTheViewReadsIt])
}, 20000)

test('a filter naming a field no alignment has is in the view warnings, where every ribbon goes', async () => {
  const { view, display } = await setup(['volvox', 'volvox2'])
  view.setFilter([{ field: 'length', gte: 50 }])
  expect(display.ribbonPicks).toHaveLength(1)
  expect(view.trackWarnings).toEqual([])

  view.setFilter([{ field: 'noSuchField', gte: 0.5 }])
  expect(display.ribbonPicks).toHaveLength(0)
  expect(view.trackWarnings).toEqual([
    {
      name: 'my alignments',
      warnings: [
        expect.objectContaining({
          message:
            'The view\'s filter tests "noSuchField", which no alignment in this track carries',
        }),
      ],
    },
  ])
}, 20000)

test('a self-alignment places both ends on the one assembly', async () => {
  const { display } = await setup(['volvox', 'volvox'])
  expect(display.type).toBe('ChordSyntenyDisplay')
  expect(display.features).toHaveLength(1)
  const feature = display.features![0]!
  expect(assemblyOf(sliceFor(display, 'volvox', 'ctgA'))).toBe('volvox')
  expect(
    assemblyOf(
      sliceFor(
        display,
        feature.get('assemblyName') as string | undefined,
        'ctgB',
      ),
    ),
  ).toBe('volvox')
}, 20000)

// The reason the index is keyed by assembly as well as refName: each of these
// assemblies has a ctgA and a ctgB, so a refName-keyed table would answer
// whichever slice it wrote last and draw both ends on one genome. Compared by
// what the slice IS rather than by identity — `staticSlices` is an unobserved
// computed, so it hands back fresh Slice objects on every read.
test('two assemblies keep their own contigs of the same name', async () => {
  const { view, display } = await setup(['volvox', 'volvox2'])
  expect(view.assemblyNames).toEqual(['volvox', 'volvox2'])
  expect(assemblyOf(sliceFor(display, 'volvox', 'ctgA'))).toBe('volvox')
  expect(assemblyOf(sliceFor(display, 'volvox2', 'ctgA'))).toBe('volvox2')
}, 20000)

// a track may name an assembly by its alias, and its features then carry the
// alias too; the circle names it canonically
test('a track spelling an assembly by its alias places and reorders by the canonical one', async () => {
  const session = createTestSession()
  addAssemblyConf(session, 'volvox')
  addAssemblyConf(session, 'volvox2')
  session.assemblyManager
    .get('volvox2')!
    .configuration.setSlot('aliases', ['v2'])
  addTrackConf(session, ['volvox', 'v2'])
  const view = (await session.launchView('CircularView', {
    assembly: ['volvox', 'volvox2'],
    tracks: ['aln'],
  })) as CircularViewModel
  view.setWidth(800)
  await when(() => view.tracks.length > 0)
  const display = chordDisplay(view)
  await when(() => display.ready)
  expect(display.trackAssemblyNames).toEqual(['volvox', 'volvox2'])
  expect(assemblyOf(sliceFor(display, 'v2', 'ctgB'))).toBe('volvox2')
  expect(display.alignmentsBetween('volvox', 'volvox2')).toEqual([
    expect.objectContaining({ refRefName: 'ctgA', queryRefName: 'ctgB' }),
  ])
}, 20000)

test('reload() rewakes the fetch after an error', async () => {
  const { display } = await setup(['volvox', 'volvox'])

  display.setError(new Error('adapter fell over'))
  expect(display.displayPhase).toBe('error')
  display.reload()
  expect(display.displayPhase).not.toBe('error')

  // the fetch key is unchanged, so only the reload gets past it
  await when(() => display.features === undefined)
  await when(() => display.ready)
  expect(display.features).toHaveLength(1)
}, 20000)

// query paints the first genome's end and target the second, each in its
// chromosome's ideogram color, so a ribbon matches the arc it leaves; every
// mode paints at the view's alpha
// a ribbon paints its color opaque and every ribbon draws at one opacity, so
// an opacity drag repaints none of them
test("the view's color paints each ribbon, at the view's alpha", async () => {
  const { session, view, display } = await setup(['volvox', 'volvox2'])
  const feature = display.features![0]!
  const ideogram = (assembly: string, refName: string) =>
    colord(
      session.assemblyManager.get(assembly)!.getRefNameColor(refName)!,
    ).toHex()

  view.setColorField('query')
  expect(ribbonFor(display, feature.id()).fill).toBe(ideogram('volvox', 'ctgA'))
  view.setColorField('target')
  expect(ribbonFor(display, feature.id()).fill).toBe(
    ideogram('volvox2', 'ctgB'),
  )
  expect(display.shapeAlpha).toBe(0.45)
  view.setColorField('strand')
  view.setOpacity(0.5)
  expect(ribbonFor(display, feature.id()).fill).toBe(
    colord(UNIVERSAL_FIELD_PRESETS.strand.scale.range[1]).toHex(),
  )
  expect(display.shapeAlpha).toBe(0.5)
}, 20000)

// a hidden row would still take the pointer through its transparent fill
test('a ribbon its color paints transparent is not drawn', async () => {
  const { view, display } = await setup(['volvox', 'volvox2'])
  expect(display.ribbonLanes.count).toBe(1)
  applySnapshot(view.encoding.color, { value: 'rgba(0,0,0,0)' })
  expect(display.ribbonLanes.count).toBe(0)
}, 20000)

test("a ribbon shorter than the view's minimum length is not drawn", async () => {
  const { view, display } = await setup(['volvox', 'volvox2'])
  expect(display.ribbonLanes.count).toBe(1)
  view.setLowerBound('length', 101)
  expect(display.ribbonLanes.count).toBe(0)
}, 20000)

// each end resolves against its own assembly's slices, which is what a
// two-assembly circle needs: both genomes here have a ctgA and a ctgB
test('an alignment across two assemblies is one ribbon', async () => {
  const { view, display } = await setup(['volvox', 'volvox2'])
  const lanes = display.ribbonLanes
  expect(lanes.count).toBe(1)
  const atGaps = (gaps: number | undefined) =>
    view.chordAxis.slices.find(slice => slice.gaps === gaps)!
  const own = atGaps(lanes.xGaps[0])
  const mate = atGaps(lanes.yGaps[0])
  expect(view.elidedRegions[own.index]).toMatchObject({
    assemblyName: 'volvox',
    refName: 'ctgA',
  })
  expect(view.elidedRegions[mate.index]).toMatchObject({
    assemblyName: 'volvox2',
    refName: 'ctgB',
  })
}, 20000)

// the ideogram of the genome the ribbons land on says where each stretch came
// from: a ribbon from volvox ctgA paints volvox2 ctgB in ctgA's color
test("the second genome's ideogram is painted by the first genome's chromosomes", async () => {
  const { session, view } = await setup(['volvox', 'volvox2'])
  expect(view.paintedAssemblyName).toBe('volvox2')
  const slice = view.staticSlices.find(
    s =>
      !s.region.elided &&
      s.region.assemblyName === 'volvox2' &&
      s.region.refName === 'ctgB',
  )!
  const runs = view.ideogramPaint.get(slice.key)!
  expect(runs).toHaveLength(1)
  expect(runs[0]!.color).toBe(
    session.assemblyManager.get('volvox')!.getRefNameColor('ctgA'),
  )
  expect(runs[0]!.start).toBeLessThanOrEqual(1000)
  expect(runs[0]!.end).toBeGreaterThanOrEqual(1100)
  expect(view.ideogramPaint.size).toBe(1)
}, 20000)

test('a genome aligned to itself keeps its own colors', async () => {
  const { view } = await setup(['volvox', 'volvox'])
  expect(view.paintedAssemblyName).toBeUndefined()
  expect(view.ideogramPaint.size).toBe(0)
}, 20000)

test('an end whose region is off the circle draws no ribbon', async () => {
  const { view, display } = await setup(['volvox', 'volvox2'])
  view.setDisplayedRegions(
    view.displayedRegions.filter(r => r.assemblyName === 'volvox'),
  )
  expect(display.ribbonLanes.count).toBe(0)
}, 20000)

// the polar stage is uniforms, so what the canvas uploads is untouched by
// either; observed, since an unobserved getter is a fresh object per read
test('a rotation or a zoom leaves the uploaded cell as it was', async () => {
  const { view, display } = await setup(['volvox', 'volvox2'])
  const cells: unknown[] = []
  const dispose = autorun(() => {
    cells.push(display.chordCell)
  })
  view.rotate(0.7)
  view.zoomToPoint(view.bpPerPx * 0.8, 10, 10)
  dispose()
  expect(cells).toHaveLength(1)
  expect(cells[0]).toBeDefined()
}, 20000)

test('a two-genome fetch asks for the first genome only', async () => {
  const { session, display } = await setup(['volvox', 'volvox2'])
  const call = jest.spyOn(session.rpcManager, 'call')
  display.reload()
  await when(() => display.features === undefined)
  await when(() => display.ready)
  const asked = call.mock.calls
    .filter(([, name]) => name === 'CoreGetFeatures')
    .flatMap(
      ([, , args]) => (args as { regions: { assemblyName: string }[] }).regions,
    )
  expect(asked.length).toBeGreaterThan(0)
  expect(new Set(asked.map(r => r.assemblyName))).toEqual(new Set(['volvox']))
  expect(display.ribbonLanes.count).toBe(1)
}, 20000)

// the hit test measures the unrotated figure, so the pointer turns instead
test('a ribbon is hit where it is drawn, before and after a rotation', async () => {
  const { view, display } = await setup(['volvox', 'volvox2'])
  const { a1, a2 } = ribbonFor(
    display,
    display.ribbonLanes.features[0]!.id(),
  ).angles
  const onFigure = (a1 + a2) / 2
  const r = display.radiusPx - 1
  for (const turn of [0, 0.7]) {
    view.rotate(turn)
    const screen = onFigure + view.offsetRadians
    const hit = display.hitAt(r * Math.cos(screen), r * Math.sin(screen))
    expect(hit?.id()).toBe(display.ribbonLanes.features[0]!.id())
    expect(
      display.hitAt(
        r * Math.cos(screen + Math.PI),
        r * Math.sin(screen + Math.PI),
      ),
    ).toBeUndefined()
  }
}, 20000)
