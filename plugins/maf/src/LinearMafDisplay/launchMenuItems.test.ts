import PluginManager from '@jbrowse/core/PluginManager'
import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'
import { getSession } from '@jbrowse/core/util'
import { waitFor } from '@testing-library/react'

import { testWireRegionData } from '../LinearMafGetAlignmentDataRpc/mafWire.fixture.ts'
import { emptyMafCoverage } from './components/coverage.fixture.ts'
import { mafLaunchMenuItems } from './launchMenuItems.ts'
import { createMafTestEnvironment, stageDetailRegion } from './testEnv.ts'

import type { MafLaunchModel } from './launchMenuItems.ts'
import type { MenuItem } from '@jbrowse/core/ui'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

// 1px = 1bp starting at bp 100, one region, three rows, an 80px window
const pluginManager = new PluginManager()

const WIDTH = 80

const VISIBLE_REGIONS = [
  { refName: 'chr1', start: 100, end: 140, assemblyName: 'hg38' },
  { refName: 'chr2', start: 500, end: 520, assemblyName: 'hg38' },
  { refName: 'chr1', start: 100, end: 120, assemblyName: 'hg38' },
]

const widgets: Record<string, unknown>[] = []
const session = {
  rpcManager: {},
  assemblyManager: { getCanonicalAssemblyName: () => undefined },
  configuration: {},
  widgets: new Map(),
  openWidget: (_type: string, _id: string, args: Record<string, unknown>) => {
    widgets.push(args)
    return args
  },
  notifyError: () => {},
}

function target(sampleLabel: string) {
  return {
    assemblyName: 'mm10',
    srcRefName: 'chr2',
    start: 1000,
    end: 1020,
    sampleLabel,
  }
}

function model(
  asked: [number, number, number, number][] = [],
  coarseTierActive = false,
) {
  return {
    id: 'display1',
    shownRows: [
      { name: 's0', label: 's0' },
      { name: 's1', label: 's1' },
      { name: 's2', label: 's2' },
    ],
    drawnRows: [{ name: 's0' }, { name: 's1' }, { name: 's2' }],
    adapterConfig: { type: 'MafTabixAdapter' },
    coarseTierActive,
    trackVisibleRegions: VISIBLE_REGIONS.map((r, displayedRegionIndex) => ({
      ...r,
      displayedRegionIndex,
    })),
    resolvedByteLimit: () => 1_000_000,
    rowsTopOffset: 0,
    effectiveRowHeight: 10,
    rowProportion: 1,
    rowHoverInfo: () => undefined,
    summaryHoverInfo: () => undefined,
    detailOnScreen: { get: () => undefined },
    referenceAssemblyName: 'hg38',
    view: {
      id: 'view1',
      width: WIDTH,
      bpPerPx: 1,
      tracks: [],
      pxToBp: (px: number) => ({
        index: 0,
        offset: px,
        start: 100,
        end: 200,
        refName: 'chr1',
        coord: 100 + px,
        coord0: 100 + px,
        assemblyName: 'hg38',
        reversed: false,
        oob: false,
        refIndex: 0,
      }),
    },
    rowNavigationTargets: (
      regionIndex: number,
      startBp: number,
      endBp: number,
      startRow: number,
      endRow: number,
    ) => {
      asked.push([startBp, endBp, startRow, endRow])
      return [1, 2]
        .filter(rowIndex => rowIndex >= startRow && rowIndex < endRow)
        .map(rowIndex => ({ ...target(`s${rowIndex}`), rowIndex }))
    },
  } as unknown as MafLaunchModel
}

function launchEntry(m: MafLaunchModel) {
  const [entry] = mafLaunchMenuItems({
    session: session as never,
    model: m,
    view: m.view as unknown as LinearGenomeViewModel,
    pluginManager,
  })
  expect(entry && 'label' in entry ? entry.label : undefined).toBe('Launch')
  return entry
}

function launchSubMenu(m: MafLaunchModel) {
  const entry = launchEntry(m)
  return entry && 'subMenu' in entry ? resolveSubMenu(entry) : []
}

function labels(items: MenuItem[]) {
  return items.map(i => ('label' in i ? i.label : undefined))
}

test('the drag menu’s three offers reach the track menu', () => {
  expect(labels(launchSubMenu(model()))).toEqual([
    'View subsequences (visible region)',
    'Open aligned genome at the matching region',
    'Linear synteny view, hg38 vs',
  ])
})

test('it asks about the leftmost region in the window and every row, not a selection', () => {
  const asked: [number, number, number, number][] = []
  launchSubMenu(model(asked))
  // One question for the whole row range, not one per row: the answer costs a
  // walk over the buffered region and there is no reason to take it three times
  expect(asked).toEqual([[100, 140, 0, 3]])
})

test('listing the track menu does not walk the region; opening the submenu does', () => {
  const asked: [number, number, number, number][] = []
  const entry = launchEntry(model(asked))
  expect(asked).toEqual([])
  if (!entry || !('subMenu' in entry)) {
    throw new Error('no Launch submenu')
  }
  resolveSubMenu(entry)
  expect(asked).toEqual([[100, 140, 0, 3]])
})

test('the subsequence entry opens the widget over every region in the window', () => {
  widgets.length = 0
  const items = launchSubMenu(model())
  const [subsequences] = items
  if (!subsequences || !('onClick' in subsequences)) {
    throw new Error('no subsequence entry')
  }
  subsequences.onClick()
  expect(widgets[0]!.regions).toEqual(VISIBLE_REGIONS)
  expect(widgets[0]!.samples).toHaveLength(3)
  // The display's own budget travels with it: the widget has no display to ask
  // and its read is the same file over the same span as the detail tier's.
  expect(widgets[0]!.byteLimit).toBe(1_000_000)
})

function subsequenceEntryOver(
  regions: { refName: string; start: number; end: number }[],
  assemblyNames: string[],
) {
  const { display, view } = createMafTestEnvironment({
    extraAssemblyNames: ['other'],
  }).createDisplay({
    regions: regions.map((r, i) => ({ ...r, assemblyName: assemblyNames[i]! })),
  })
  display.setSamples({
    samples: [{ name: 's0', label: 's0' }],
    treeNewick: undefined,
    samplesCanonical: true,
  })
  view.zoomTo(0.1)
  const [entry] = mafLaunchMenuItems({
    session: session as never,
    model: display,
    view,
    pluginManager,
  })
  if (!entry || !('subMenu' in entry)) {
    throw new Error('no Launch submenu')
  }
  const [item] = resolveSubMenu(entry)
  if (!item || !('onClick' in item)) {
    throw new Error('no subsequence entry')
  }
  return item
}

function regionsOpened(item: { onClick: () => void }) {
  widgets.length = 0
  item.onClick()
  return widgets[0]?.regions
}

const TWO = [
  { refName: 'ctgA', start: 10, end: 20 },
  { refName: 'ctgA', start: 30, end: 40 },
]

test('the subsequence entry leaves out a genome the track does not describe', () => {
  expect(regionsOpened(subsequenceEntryOver(TWO, ['other', 'volvox']))).toEqual(
    [{ refName: 'ctgA', start: 30, end: 40, assemblyName: 'volvox' }],
  )
  expect(subsequenceEntryOver(TWO, ['other', 'other'])).toMatchObject({
    disabled: true,
    disabledHelpText: "no region in view is on this track's genome",
  })
})

// An insertion on the seam of two regions borders both, so two reads list it
// twice; one read over the pair lists it once.
test('regions that abut are read as one', () => {
  expect(
    regionsOpened(
      subsequenceEntryOver(
        [
          { refName: 'ctgA', start: 10, end: 14 },
          { refName: 'ctgA', start: 14, end: 18 },
          { refName: 'ctgB', start: 18, end: 22 },
        ],
        ['volvox', 'volvox', 'volvox'],
      ),
    ),
  ).toEqual([
    { refName: 'ctgA', start: 10, end: 18, assemblyName: 'volvox' },
    { refName: 'ctgB', start: 18, end: 22, assemblyName: 'volvox' },
  ])
})

// The widget reads per-base sequence, which is precisely what the summary tier
// exists not to download — the display's detail fetch has already refused it
// there. Offered anyway, it asked the worker for the whole span unmeasured.
test('the subsequence entry is off past the summary floor, and says why', () => {
  const [subsequences] = launchSubMenu(model([], true))
  expect(subsequences).toMatchObject({
    disabled: true,
    disabledHelpText: 'zoom in past the summary tier',
  })
})

test('and is offered below it', () => {
  const [subsequences] = launchSubMenu(model())
  expect(subsequences).toMatchObject({ disabled: false })
})

// `other` is at the left edge of the view, and the track is on `volvox`.
test('the synteny view opens the track’s genome where the view shows another first', async () => {
  const { display, view } = createMafTestEnvironment({
    extraAssemblyNames: ['other'],
  }).createDisplay({
    regions: [
      { refName: 'ctgA', start: 0, end: 100, assemblyName: 'other' },
      { refName: 'ctgA', start: 100, end: 2100, assemblyName: 'volvox' },
    ],
  })
  display.setSamples({
    samples: ['volvox', 'other'].map(name => ({ name, label: name })),
    treeNewick: undefined,
    samplesCanonical: true,
  })
  stageDetailRegion(
    display,
    1,
    testWireRegionData(
      [
        {
          startBp: 100,
          refSeq: 'AAAA',
          rows: [
            { sampleId: 'volvox', seq: 'AAAA', srcRefName: 'ctgA' },
            { sampleId: 'other', seq: 'AAAA', srcRefName: 'chr7' },
          ],
        },
      ],
      { coverage: emptyMafCoverage(100), refSampleId: 'volvox' },
    ),
  )
  const launchView = jest.fn().mockResolvedValue(undefined)
  view.zoomTo(1)
  view.scrollTo(0)
  const [entry] = mafLaunchMenuItems({
    session: {
      ...session,
      tracks: [],
      assemblyManager: getSession(display).assemblyManager,
      launchView,
    } as never,
    model: display,
    view,
    pluginManager,
  })
  const launch = resolveSubMenu(entry as never).find(
    i => 'label' in i && i.label === 'Linear synteny view, volvox vs',
  )
  const [target] = resolveSubMenu(launch as never)
  if (!target || !('onClick' in target)) {
    throw new Error('no synteny entry')
  }
  target.onClick()
  await waitFor(() => {
    expect(launchView).toHaveBeenCalled()
  })
  const [, init] = launchView.mock.calls[0]!
  expect(init.views).toMatchObject([
    { assembly: 'volvox' },
    { assembly: 'other' },
  ])
  expect(init.tracks[0][0].assemblyNames).toEqual(['volvox', 'other'])
})
