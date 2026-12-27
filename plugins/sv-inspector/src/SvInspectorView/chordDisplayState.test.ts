import { SimpleFeature } from '@jbrowse/core/util'
import { applySnapshot, getSnapshot, onPatch } from '@jbrowse/mobx-state-tree'
import { when } from 'mobx'

import { openInspector } from './testUtils.ts'

import type { DisplayModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { Feature } from '@jbrowse/core/util'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

type ChordDisplay = DisplayModel & {
  highlightedFeatureIds: string[] | undefined
  visibleFeatureIds: string[] | undefined
  drawnLanes: { features: readonly Feature[] }
  setFeatures: (features: Feature[] | undefined) => void
}

function chordDisplay(track: { displays: DisplayModel[] }) {
  return track.displays[0]! as ChordDisplay
}

function bnd(uniqueId: string, start: number, alt: string, event?: string) {
  return {
    feature: { uniqueId, refName: 'ctgA', start, end: start + 1, ALT: [alt] },
    cellData: { 'INFO.SVTYPE': 'BND', 'INFO.EVENT': event },
  }
}

const rows = [
  bnd('a', 100, 'C]ctgB:900]', 'cluster_1'),
  bnd('b', 5000, 'C]ctgB:70]', 'cluster_1'),
  bnd('c', 9000, 'C]ctgB:20]'),
]

async function inspectorWithRows() {
  const { session, view } = await openInspector()
  await session.assemblyManager.waitForAssembly('volvox')
  view.spreadsheetView.displaySpreadsheet({
    assemblyName: 'volvox',
    columns: [{ name: 'INFO.SVTYPE' }, { name: 'INFO.EVENT' }],
    rowSet: { rows },
  })
  return { session, view }
}

test('selecting a record of an event names the chords of that event', async () => {
  const { session, view } = await inspectorWithRows()
  expect(view.highlightedChordIds).toBeUndefined()

  session.setSelection(new SimpleFeature(rows[1]!.feature), 'another-track')
  expect(view.highlightedChordIds).toBeUndefined()

  view.spreadsheetView.spreadsheet!.setSelectedFeature(rows[1]!.feature)
  expect(view.highlightedChordIds).toEqual(['a', 'b'])

  await when(() => view.circularView.tracks.length > 0)
  const display = chordDisplay(view.circularView.tracks[0]!)
  expect(display.highlightedFeatureIds).toEqual(['a', 'b'])

  view.spreadsheetView.spreadsheet!.setSelectedFeature(rows[2]!.feature)
  expect(view.highlightedChordIds).toBeUndefined()
  expect(display.highlightedFeatureIds).toBeUndefined()
})

test('another file opens with no row selected', async () => {
  const { view } = await inspectorWithRows()
  const { spreadsheetView } = view
  const show = (uri: string) => {
    spreadsheetView.displaySpreadsheet(
      { assemblyName: 'volvox', columns: [], rowSet: { rows: [...rows] } },
      { uri, locationType: 'UriLocation' },
    )
  }
  show('a.vcf')
  spreadsheetView.spreadsheet!.setSelectedFeature(rows[1]!.feature)
  expect(spreadsheetView.spreadsheet!.selectedRowId).toBe(1)
  show('b.vcf')
  expect(spreadsheetView.spreadsheet!.selectedRowId).toBeUndefined()

  spreadsheetView.spreadsheet!.setSelectedFeature(rows[1]!.feature)
  spreadsheetView.returnToImportForm()
  show('b.vcf')
  expect(spreadsheetView.spreadsheet!.selectedRowId).toBeUndefined()
})

// the chord track's config is in no session, and a linear view asked for it
// opened on an error
test("a linear view opened from the circle leaves the inspector's own track out", async () => {
  const { view } = await inspectorWithRows()
  await when(() => view.circularView.tracks.length > 0)
  expect(view.circularView.linearTracksFor('volvox')).toEqual([])
})

test("a linear view opened from the circle holds the tracks a row's does", async () => {
  const { view } = await inspectorWithRows()
  view.spreadsheetView.setDrilldownTracks(['tumor', 'normal'])
  expect(view.circularView.linearTracksFor('volvox')).toEqual([
    { trackId: 'tumor' },
    { trackId: 'normal' },
  ])
})

test('a search that matches nothing leaves a narrowed circle as it was', async () => {
  const { view } = await inspectorWithRows()
  const { circularView } = view
  const drawn = () => circularView.displayedRegions.map(r => r.refName)
  view.setOnlyDisplayRelevantRegionsInCircularView(true)
  expect(drawn()).toEqual(['ctgA', 'ctgB'])

  view.spreadsheetView.displaySpreadsheet({
    assemblyName: 'volvox',
    columns: [{ name: 'ID' }],
    rowSet: { rows: [bnd('near', 100, 'C]ctgA:900]')] },
  })
  expect(drawn()).toEqual(['ctgA'])
  view.spreadsheetView.spreadsheet!.setFilterText('nothing has this')
  expect(drawn()).toEqual(['ctgA'])

  // another file, none of whose records is on what the last one narrowed to
  view.spreadsheetView.displaySpreadsheet({
    assemblyName: 'volvox',
    columns: [{ name: 'other' }],
    rowSet: { rows: [] },
  })
  expect(drawn()).toEqual(['ctgA', 'ctgB'])

  view.setOnlyDisplayRelevantRegionsInCircularView(false)
  expect(drawn()).toEqual(['ctgA', 'ctgB'])
})

test('a filter narrows what the chord display draws, on the same track', async () => {
  const { view } = await inspectorWithRows()
  await when(() => view.circularView.tracks.length > 0)
  const track = view.circularView.tracks[0]!
  const display = chordDisplay(track)
  expect(track.configuration.adapter.features).toHaveLength(3)
  expect(display.visibleFeatureIds).toBeUndefined()

  view.spreadsheetView.spreadsheet!.setSvEventFilter('cluster_1')

  expect(view.circularView.tracks[0]).toBe(track)
  expect(track.configuration.adapter.features).toHaveLength(3)
  expect(display.visibleFeatureIds).toEqual(['a', 'b'])
  display.setFeatures(rows.map(r => new SimpleFeature(r.feature)))
  expect(display.drawnLanes.features.map(f => f.id())).toEqual(['a', 'b'])

  view.spreadsheetView.spreadsheet!.setSvEventFilter(undefined)
  expect(display.visibleFeatureIds).toBeUndefined()
})

test('the circle offers Show legend only for colors the inspector does not key', async () => {
  const { session, view } = await inspectorWithRows()
  await when(() => view.circularView.tracks.length > 0)
  const { circularView } = view
  const display = view.chordDisplay as unknown as ChordDisplay & {
    colorByField: (field: string) => void
  }
  const labels = () =>
    view.circularViewMenuItems().map(item => 'label' in item && item.label)
  const sv = (
    uniqueId: string,
    start: number,
    svType: string,
    caller: string,
  ) =>
    new SimpleFeature({
      uniqueId,
      refName: 'ctgA',
      start,
      end: start + 4000,
      svType,
      caller,
    })

  display.setFeatures([
    sv('d1', 100, 'DEL', 'manta'),
    sv('i1', 5000, 'INV', 'delly'),
  ])
  expect(view.chordsColorBySvType).toBe(true)
  expect(circularView.legendSpec.sections).toHaveLength(1)
  expect(labels()).not.toContain('Show legend')

  display.colorByField('caller')
  expect(view.chordsColorBySvType).toBe(false)
  expect(circularView.legendSpec.sections).toHaveLength(1)
  expect(labels()).toContain('Show legend')

  // one value paints one color, which makes no key
  display.setFeatures([sv('d1', 100, 'DEL', 'manta')])
  expect(labels()).not.toContain('Show legend')

  // a second track's color is in the circle's key alone
  display.colorByField('svType')
  session.addSessionTrackConf({
    type: 'VariantTrack',
    trackId: 'normal',
    name: 'normal',
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  await circularView.launchTrack('normal')
  expect(view.chordsColorBySvType).toBe(true)
  expect(labels()).toContain('Show legend')
})

describe('the legend', () => {
  const del = {
    feature: {
      uniqueId: 'd',
      refName: 'ctgA',
      start: 5,
      end: 7,
      ALT: ['<DEL>'],
    },
    cellData: { 'INFO.SVTYPE': 'DEL' },
  }

  async function inspectorWithClasses() {
    const { session, view } = await openInspector()
    await session.assemblyManager.waitForAssembly('volvox')
    view.spreadsheetView.displaySpreadsheet({
      assemblyName: 'volvox',
      columns: [{ name: 'INFO.SVTYPE' }, { name: 'INFO.EVENT' }],
      rowSet: { rows: [...rows, del] },
    })
    await when(() => view.chordDisplay !== undefined)
    return view
  }

  const summary = (view: Awaited<ReturnType<typeof inspectorWithClasses>>) =>
    view.svTypeLegend.map(({ type, count, swatch }) => [type, count, swatch])

  test('a class the filter leaves out stays listed, without a count', async () => {
    const view = await inspectorWithClasses()
    const sheet = view.spreadsheetView.spreadsheet!
    expect(summary(view).map(([type, count]) => [type, count])).toEqual([
      ['DEL', 1],
      ['BND', 3],
    ])

    sheet.toggleSvType('BND')
    expect(summary(view).map(([type, count]) => [type, count])).toEqual([
      ['DEL', undefined],
      ['BND', 3],
    ])

    sheet.toggleSvType('BND')
    expect(summary(view).map(([, count]) => count)).toEqual([1, 3])
  })

  test('a shown class no chord paints gets a hollow swatch', async () => {
    const view = await inspectorWithClasses()
    // nothing is marked while the chords have yet to draw
    expect(view.drawnSvTypes).toBeUndefined()
    expect(summary(view).map(([, , swatch]) => swatch)).toEqual([
      'filled',
      'filled',
    ])

    chordDisplay(view.circularView.tracks[0]!).setFeatures(
      view.allFeatures.map(f => new SimpleFeature(f)),
    )
    expect(summary(view).map(([, , swatch]) => swatch)).toEqual([
      'hollow',
      'filled',
    ])

    // filtered out, DEL is dimmed instead of marked
    view.spreadsheetView.spreadsheet!.toggleSvType('BND')
    expect(summary(view).map(([, , swatch]) => swatch)).toEqual([
      'filled',
      'filled',
    ])
  })
})

test('Return to import form is offered once a sheet shows', async () => {
  const { session, view } = await openInspector()
  expect(view.menuItems()).toEqual([])

  await session.assemblyManager.waitForAssembly('volvox')
  view.spreadsheetView.displaySpreadsheet({
    assemblyName: 'volvox',
    columns: [{ name: 'INFO.SVTYPE' }],
    rowSet: { rows },
  })
  expect(view.menuItems().map(item => 'label' in item && item.label)).toEqual([
    'Return to import form',
  ])
})

test('a sheet replaced before the chord track opens draws the newer rows', async () => {
  const { session, view } = await openInspector()
  await session.assemblyManager.waitForAssembly('volvox')
  const sheet = (count: number) => ({
    assemblyName: 'volvox',
    columns: [{ name: 'INFO.SVTYPE' }, { name: 'INFO.EVENT' }],
    rowSet: { rows: rows.slice(0, count) },
  })
  view.spreadsheetView.displaySpreadsheet(sheet(1))
  view.spreadsheetView.displaySpreadsheet(sheet(3))

  await when(() => view.circularView.tracks.length > 0)
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(view.circularView.tracks).toHaveLength(1)
  expect(
    view.circularView.tracks[0]!.configuration.adapter.features,
  ).toHaveLength(3)
})

test('the snapshot drops the generated chord track but keeps a second one', async () => {
  const { session, view } = await inspectorWithRows()
  session.addSessionTrackConf({
    type: 'VariantTrack',
    trackId: 'normal',
    name: 'normal',
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  await when(() => view.circularView.tracks.length > 0)
  await view.circularView.launchTrack('normal')
  expect(view.circularView.tracks).toHaveLength(2)

  const snap = getSnapshot(view) as {
    circularView: { tracks?: { configuration: unknown }[] }
  }
  expect(snap.circularView.tracks?.map(t => t.configuration)).toEqual([
    'normal',
  ])
})

test('undo and redo keep the chords on the circle, and add no change of their own', async () => {
  const { session, view } = await inspectorWithRows()
  // a file a reload can fetch again, whose rows the snapshot leaves out
  view.spreadsheetView.importWizard.setCachedFileLocation({
    uri: 'calls.vcf',
    locationType: 'UriLocation',
  })
  await when(() => view.circularView.tracks.length > 0)
  const before = getSnapshot(session)
  view.spreadsheetView.spreadsheet!.setFilterText('ctgB')
  const after = getSnapshot(session)

  for (const snap of [before, after]) {
    applySnapshot(session, snap)
    const patches: string[] = []
    const dispose = onPatch(session, ({ path }) => patches.push(path))
    await new Promise(resolve => setTimeout(resolve, 50))
    dispose()
    expect(view.circularView.tracks).toHaveLength(1)
    expect(view.spreadsheetView.spreadsheet!.rows).toHaveLength(3)
    expect(patches).toEqual([])
  }
})
