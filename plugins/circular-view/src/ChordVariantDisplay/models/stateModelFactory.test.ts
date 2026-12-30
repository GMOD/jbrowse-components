import { setConf } from '@jbrowse/core/configuration'
import { getEnv } from '@jbrowse/core/util'
import { MISCONFIGURED_COLOR } from '@jbrowse/core/util/color'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { navToLoc } from '@jbrowse/sv-core'
import { createTestSession } from '@jbrowse/web/testUtils'
import { autorun, when } from 'mobx'

import type { CircularViewModel } from '../../CircularView/model.ts'
import type { ChordVariantDisplayModel } from './stateModelFactory.ts'
import type { MenuItem } from '@jbrowse/core/ui'
import type { ColorScale } from '@jbrowse/core/ui/colorScale'

function chordDisplay(view: CircularViewModel) {
  return view.tracks[0]!.displays[0]! as ChordVariantDisplayModel
}

function regionFor(
  display: ChordVariantDisplayModel,
  assemblyName: string | undefined,
  refName: string,
) {
  const axis = display.axisSlice(display.placeEnd(assemblyName, refName))
  const region = axis && display.view.staticSlices[axis.index]?.region
  return region && !region.elided ? region : undefined
}

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// the default chord color under the default 0.32 opacity, as a byte
const DEFAULT_SWATCH = `rgba(255,133,0,${82 / 255})`

function addConf(
  session: ReturnType<typeof createTestSession>,
  assemblies = ['volvox'],
  extraFeatures: Record<string, unknown>[] = [],
) {
  for (const name of assemblies) {
    session.addAssemblyConf(sequenceAssembly(name, { ctgA: 16000, ctgB: 8000 }))
  }
  session.addSessionTrackConf({
    trackId: 'sv',
    type: 'VariantTrack',
    name: 'my svs',
    assemblyNames: ['volvox'],
    adapter: {
      type: 'FromConfigAdapter',
      features: [
        {
          uniqueId: 'sv1',
          refName: 'ctgA',
          start: 100,
          end: 200,
          svType: 'DEL',
          mate: { refName: 'ctgB', start: 1000, end: 1100 },
        },
        ...extraFeatures,
      ],
    },
  })
}

async function setup(
  assemblies = ['volvox'],
  extraFeatures: Record<string, unknown>[] = [],
) {
  const session = createTestSession()
  addConf(session, assemblies, extraFeatures)
  const view = (await session.launchView('CircularView', {
    assembly: assemblies,
    tracks: ['sv'],
  })) as CircularViewModel
  view.setWidth(800)
  for (const name of assemblies) {
    await session.assemblyManager.waitForAssembly(name)
  }
  await when(() => view.tracks.length > 0)
  const display = chordDisplay(view)
  await when(() => display.ready)
  return { session, view, display }
}

test('a ready display places both ends of its chords', async () => {
  const { display } = await setup()
  expect(display.features).toHaveLength(1)
  expect(regionFor(display, undefined, 'ctgA')?.refName).toBe('ctgA')
  expect(regionFor(display, undefined, 'ctgB')?.refName).toBe('ctgB')
}, 20000)

test('a constant color keys as one row, a field as the values it paints', async () => {
  const { display } = await setup(undefined, [
    {
      uniqueId: 'sv2',
      refName: 'ctgA',
      start: 5000,
      end: 5100,
      svType: 'INV',
      mate: { refName: 'ctgB', start: 6000, end: 6100 },
    },
  ])
  expect(display.legendColor).toBe(DEFAULT_SWATCH)
  expect(display.colorScales).toEqual([])

  // A callback that answers no color for a feature greys that chord. Nothing
  // guards this read, and the map is typed `Map<Feature, string>` — holding
  // `undefined` gave its three readers three answers: magenta packed for the
  // canvas, a dropped `stroke` attribute in the SVG, and a throw out of the
  // hover's darken().
  setConf(
    display,
    ['encoding', 'color', 'value'],
    "jexl:colorString(get(feature,'nope'))",
  )
  expect(new Set(display.chordStrokes.values())).toEqual(
    new Set([MISCONFIGURED_COLOR]),
  )

  setConf(display, ['encoding', 'color'], 'svType')
  setConf(display, ['encoding', 'opacity'], 0.45)
  const feature = display.chordLanes.features[0]!
  expect(display.chordStrokes.get(feature)).toBe('#e41a1c')
  expect(display.shapeAlpha).toBe(0.45)
  expect(display.legendColor).toBeUndefined()
  const [scale]: ColorScale[] = display.colorScales
  expect(scale?.title).toBe('SV type')
  expect(
    scale?.kind === 'categorical' && scale.entries.map(e => [e.label, e.color]),
  ).toEqual([
    ['Deletion', `rgba(228,26,28,${115 / 255})`],
    ['Inversion', `rgba(255,127,0,${115 / 255})`],
  ])

  setConf(display, ['encoding', 'color'], {
    field: 'svType',
    scale: { domain: ['DEL'], range: ['#aa0000'], unknown: '#cccccc' },
  })
  const [listed]: ColorScale[] = display.colorScales
  expect(
    listed?.kind === 'categorical' && listed.entries.map(e => e.label),
  ).toEqual(['Deletion', 'Other'])
})

test('the key leaves out a value whose chords are all specks, until a zoom opens one', async () => {
  const { view, display } = await setup(undefined, [
    {
      uniqueId: 'sv2',
      refName: 'ctgA',
      start: 5000,
      end: 5100,
      svType: 'INV',
      mate: { refName: 'ctgB', start: 6000, end: 6100 },
    },
    {
      uniqueId: 'speck',
      refName: 'ctgA',
      start: 3000,
      end: 3002,
      svType: 'INS',
    },
  ])
  setConf(display, ['encoding', 'color'], 'svType')
  const labels = () => {
    const [scale] = display.colorScales
    return scale?.kind === 'categorical'
      ? scale.entries.map(e => e.label)
      : undefined
  }
  expect(display.chordLanes.count).toBe(3)
  expect(display.shapes.map(s => s.feature.id())).toEqual(['sv1', 'sv2'])
  expect(labels()).toEqual(['Deletion', 'Inversion'])

  const keys: string[][] = []
  const disposers = [
    autorun(() => keys.push(display.chordColorKeys)),
    autorun(() => void display.colorScales),
  ]
  view.setBpPerPx(view.minBpPerPx)
  expect(display.shapes).toHaveLength(3)
  expect(labels()).toEqual(['Deletion', 'Insertion', 'Inversion'])
  expect(keys).toEqual([['DEL', 'INS', 'INV']])
  for (const dispose of disposers) {
    dispose()
  }
}, 20000)

test('clicking a chord selects the record and opens its details', async () => {
  const { session, display } = await setup()
  display.clickFeature(display.features![0]!)
  expect(session.selection).toBe(display.features![0])
  expect(session.widgets.get('variantFeature')?.type).toBe(
    'VariantFeatureWidget',
  )
}, 20000)

// the circle cannot navigate to a locus, so the details panel's link opens one
test("the details panel's zoom link opens the locus in a linear view", async () => {
  const { session, view, display } = await setup()
  display.clickFeature(display.features![0]!)
  navToLoc('ctgA:101-200', session.widgets.get('variantFeature'))
  const linear = session.views.find(v => v.id === `${view.id}-linear`)
  expect(linear?.type).toBe('LinearGenomeView')
}, 20000)

test('an onChordClick callback runs in place of the details', async () => {
  const { session, display } = await setup()
  const clicked: unknown[] = []
  getEnv(session).pluginManager.jexl.addFunction(
    'recordChordClick',
    (feature: unknown) => {
      clicked.push(feature)
    },
  )
  setConf(display, 'onChordClick', 'jexl:recordChordClick(feature)')
  display.clickFeature(display.features![0]!)
  expect(clicked).toHaveLength(1)
  expect(session.widgets.has('variantFeature')).toBe(false)
}, 20000)

// A VCF names one genome, and both genomes on the circle carry a ctgA: the
// chords are fetched over, and placed on, the track's own genome's arcs
test('a one-genome variant track on a two-genome circle keeps to its genome', async () => {
  const { display } = await setup(['volvox', 'volvox2'])
  expect(display.trackAssemblyNames).toEqual(['volvox'])
  expect(display.features).toHaveLength(1)
  expect(regionFor(display, undefined, 'ctgB')?.assemblyName).toBe('volvox')
}, 20000)

// `ready` is this display's whole freshness answer, so the old features must
// not outlive a region change into the new layout
test('a region change blanks the features until the refetch lands', async () => {
  const { view, display } = await setup()

  view.setDisplayedRegions([{ ...view.displayedRegions[0]!, end: 9000 }])

  await when(() => display.features === undefined)
  expect(display.displayPhase).toBe('loading')

  await when(() => display.ready)
  expect(display.displayPhase).toBe('ready')
}, 20000)

// After a fetch error every other input of the fetch autorun is unchanged, so
// `reload()`'s pure signal is the only thing that can rewake it. Fails if the
// `reloadCounter` read is deleted from the autorun body, or moved under a gate.
test('reload() rewakes the fetch after an error', async () => {
  const { display } = await setup()

  display.setError(new Error('adapter fell over'))
  expect(display.displayPhase).toBe('error')
  display.reload()
  expect(display.displayPhase).not.toBe('error')

  // the fetch key is unchanged, so only the reload gets past it
  await when(() => display.features === undefined)
  await when(() => display.ready)
  expect(display.features).toHaveLength(1)
}, 20000)

// A caller that writes one record per translocation leaves the mate's contig
// with no record of its own, so the file never names it and the adapter's name
// table has no entry for it
test('a mate on a contig the file holds no record on still finds its slice', async () => {
  const session = createTestSession()
  session.addAssemblyConf({
    ...sequenceAssembly('volvox', { ctgA: 16000, ctgB: 8000 }),
    refNameAliases: {
      adapter: {
        type: 'FromConfigAdapter',
        features: [
          { refName: 'ctgA', uniqueId: 'alias1', aliases: ['A'] },
          { refName: 'ctgB', uniqueId: 'alias2', aliases: ['B'] },
        ],
      },
    },
  })
  session.addSessionTrackConf({
    trackId: 'sv',
    type: 'VariantTrack',
    assemblyNames: ['volvox'],
    adapter: {
      type: 'FromConfigAdapter',
      features: [
        {
          uniqueId: 'tra1',
          refName: 'A',
          start: 100,
          end: 101,
          mate: { refName: 'B', start: 1000, end: 1001 },
        },
      ],
    },
  })
  const view = (await session.launchView('CircularView', {
    assembly: 'volvox',
    tracks: ['sv'],
  })) as CircularViewModel
  view.setWidth(800)
  await when(() => view.tracks.length > 0)
  const display = chordDisplay(view)
  await when(() => display.ready)
  expect(display.features).toHaveLength(1)
  expect(regionFor(display, undefined, 'A')?.refName).toBe('ctgA')
  expect(regionFor(display, undefined, 'B')?.refName).toBe('ctgB')
}, 20000)

// an elided slice stands for every contig in its run, so two records that
// land on different contigs of one run are two chords, not a breakend pair
test('chords into one elided run keep their own lanes', async () => {
  const session = createTestSession()
  const contig = (refName: string, end: number) => ({
    refName,
    uniqueId: refName,
    start: 0,
    end,
    seq: 'a'.repeat(end),
  })
  session.addAssemblyConf({
    name: 'volvox',
    sequence: {
      trackId: 'volvox_refseq',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          contig('big', 1_000_000),
          contig('u1', 10),
          contig('u2', 10),
        ],
      },
    },
  })
  const tra = (uniqueId: string, mate: string) => ({
    uniqueId,
    refName: 'big',
    start: 100,
    end: 101,
    mate: { refName: mate, start: 5, end: 6 },
  })
  session.addSessionTrackConf({
    trackId: 'sv',
    type: 'VariantTrack',
    assemblyNames: ['volvox'],
    adapter: {
      type: 'FromConfigAdapter',
      features: [tra('to-u1', 'u1'), tra('to-u2', 'u2')],
    },
  })
  const view = (await session.launchView('CircularView', {
    assembly: 'volvox',
    tracks: ['sv'],
  })) as CircularViewModel
  view.setWidth(800)
  await when(() => view.tracks.length > 0)
  const display = chordDisplay(view)
  await when(() => display.ready)
  expect(view.elidedRegions.some(r => r.elided)).toBe(true)
  expect(display.chordLanes.count).toBe(2)
  expect(display.laneIndexById.get('to-u2')).not.toBe(
    display.laneIndexById.get('to-u1'),
  )
}, 20000)

function subMenuOf(item: MenuItem | undefined): MenuItem[] {
  return item && 'subMenu' in item && Array.isArray(item.subMenu)
    ? item.subMenu
    : []
}

const labelOf = (item: MenuItem) => ('label' in item ? item.label : undefined)

function colorByRows(display: { trackMenuItems: () => MenuItem[] }) {
  return subMenuOf(
    display.trackMenuItems().find(i => labelOf(i) === 'Color by'),
  )
}

function clickRow(rows: MenuItem[], label: string) {
  const found = rows.find(r => labelOf(r) === label)
  if (!found || !('onClick' in found)) {
    throw new Error(`no ${label} row`)
  }
  found.onClick()
}

const ticked = (rows: MenuItem[]) =>
  rows.filter(r => 'checked' in r && r.checked).map(labelOf)

test('the track menu picks the chord color through Color by', async () => {
  const { session, display } = await setup()
  expect(ticked(colorByRows(display))).toEqual(['Default'])

  clickRow(colorByRows(display), 'SV type')
  expect(display.writtenColor).toEqual({ field: 'svType' })
  expect(ticked(colorByRows(display))).toEqual(['SV type'])

  clickRow(colorByRows(display), 'Solid color...')
  expect(session.DialogProps?.label).toBe('Chord color')
  ;(session.DialogProps?.onChange as (c: string) => void)('#123456')
  expect(display.writtenColor).toEqual({ value: '#123456' })
  expect(display.legendColor).toBe(`rgba(18,52,86,${82 / 255})`)
  expect(ticked(colorByRows(display))).toEqual(['Solid color...'])

  clickRow(colorByRows(display), 'Default')
  expect(display.writtenColor).toEqual({})
  expect(display.parkedColor).toEqual({ field: 'svType' })
  expect(display.legendColor).toBe(DEFAULT_SWATCH)
  expect(ticked(colorByRows(display))).toEqual(['Default'])
}, 20000)

test('a jexl chord color ticks Default, as the kit counts an expression', async () => {
  const { display } = await setup()
  setConf(display, ['encoding', 'color'], {
    value: "jexl:get(feature,'refName') == 'ctgA' ? 'red' : 'blue'",
  })
  expect(ticked(colorByRows(display))).toEqual(['Default'])
}, 20000)

test("the view's Tracks menu carries the display's Color by and Edit plot", async () => {
  const { view } = await setup()
  const [trackItem] = subMenuOf(view.tracksMenuItem())
  const rows = subMenuOf(trackItem)
  expect(rows.map(labelOf)).toEqual(
    expect.arrayContaining(['Color by', 'Advanced']),
  )
  expect(
    subMenuOf(rows.find(i => labelOf(i) === 'Advanced')).map(labelOf),
  ).toEqual(['Edit plot...'])
}, 20000)

const IN_MEMORY_ADAPTER = {
  type: 'FromConfigAdapter',
  features: [
    {
      uniqueId: 'sv1',
      refName: 'ctgA',
      start: 100,
      end: 200,
      svType: 'DEL',
      mate: { refName: 'ctgB', start: 1000, end: 1100 },
    },
  ],
}

function readsIndexedFile(args: object) {
  return (
    'adapterConfig' in args &&
    typeof args.adapterConfig === 'object' &&
    args.adapterConfig !== null &&
    'type' in args.adapterConfig &&
    args.adapterConfig.type === 'VcfTabixAdapter'
  )
}

function regionCount(args: object) {
  return 'regions' in args && Array.isArray(args.regions)
    ? args.regions.length
    : 0
}

// An indexed VCF track whose index puts the whole fetch at `bytes`; the
// estimate is answered here, and every read of the file goes to the in-memory
// track's rows instead
async function launchUnmeasured(
  bytes: number | undefined | ((regions: number) => number),
) {
  const session = createTestSession()
  addConf(session)
  session.addSessionTrackConf({
    trackId: 'svgz',
    type: 'VariantTrack',
    name: 'indexed svs',
    assemblyNames: ['volvox'],
    adapter: { type: 'VcfTabixAdapter', uri: 'sv.vcf.gz' },
  })
  const { rpcManager } = session
  const call = rpcManager.call.bind(rpcManager)
  const asked: { method: string; args: unknown }[] = []
  jest
    .spyOn(rpcManager, 'call')
    .mockImplementation((sessionId, method, args) => {
      asked.push({ method, args })
      return method === 'CoreGetRegionByteEstimate'
        ? Promise.resolve(
            typeof bytes === 'function' ? bytes(regionCount(args)) : bytes,
          )
        : call(
            sessionId,
            method,
            readsIndexedFile(args)
              ? { ...args, adapterConfig: IN_MEMORY_ADAPTER }
              : args,
          )
    })
  const { pluginManager } = getEnv(session)
  await pluginManager.getViewType('CircularView').loadStateModel()
  await pluginManager.getDisplayType('ChordVariantDisplay').loadStateModel()
  const view = session.addView('CircularView', {
    displayedRegions: [
      { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 16000 },
      { assemblyName: 'volvox', refName: 'ctgB', start: 0, end: 8000 },
    ],
  }) as CircularViewModel
  view.showTrack('svgz')
  await session.assemblyManager.waitForAssembly('volvox')
  const methods = () => asked.map(a => a.method)
  return { view, display: chordDisplay(view), asked, methods }
}

async function launchWithEstimate(bytes: number | undefined) {
  const launched = await launchUnmeasured(bytes)
  const { view, display } = launched
  view.setWidth(800)
  await when(() => display.ready || display.regionTooLarge)
  return launched
}

// VcfTabixAdapter's fetchSizeLimit is 5 MB. Fails if the estimate is skipped,
// taken after the features, or over the largest region alone.
test('a file the index puts over the byte limit gates and fetches no features', async () => {
  const { view, display, asked, methods } = await launchWithEstimate(6_000_000)
  expect(display.displayPhase).toBe('tooLarge')
  expect(display.features).toBeUndefined()
  expect(methods()).not.toContain('CoreGetFeatures')
  expect(
    asked.find(a => a.method === 'CoreGetRegionByteEstimate')?.args,
  ).toMatchObject({ scope: 'wholeRequest', regions: view.displayedRegions })
  expect(display.regionTooLargeReason).toBe('Requested too much data (6.0 MB)')
  expect(display.tooLargeRelease).toBe(
    'Show fewer chromosomes to see chords, draw this track as a ring (Tracks → indexed svs → Display types)',
  )
  const [trackItem] = subMenuOf(view.tracksMenuItem())
  const displayTypes = subMenuOf(trackItem).find(
    i => labelOf(i) === 'Display types',
  )
  expect(subMenuOf(displayTypes).map(labelOf)).toContain('Variant display')

  display.forceLoad()
  await when(() => display.ready)
  expect(display.displayPhase).toBe('ready')
  expect(display.features).toHaveLength(1)
}, 20000)

test('a circle not yet measured fetches nothing, then measures before fetching', async () => {
  const { view, display, methods } = await launchUnmeasured(6_000_000)
  expect(display.trackRegions.length).toBeGreaterThan(0)
  await new Promise(resolve => setTimeout(resolve, 1000))
  expect(methods()).toEqual([])

  view.setWidth(800)
  await when(() => display.regionTooLarge)
  expect(methods()).toEqual(['CoreGetRegionByteEstimate'])
}, 20000)

test('a file under the byte limit fetches and draws', async () => {
  const { display, methods } = await launchWithEstimate(4_000_000)
  expect(display.displayPhase).toBe('ready')
  expect(display.features).toHaveLength(1)
  expect(methods()).toEqual(
    expect.arrayContaining(['CoreGetRegionByteEstimate', 'CoreGetFeatures']),
  )
}, 20000)

// the SV inspector's rows are in memory, so its chord display sets forceLoad
test('a display set to force load is never measured', async () => {
  const { session, display } = await setup()
  setConf(display, 'forceLoad', true)
  const call = jest.spyOn(session.rpcManager, 'call')
  display.reload()
  await when(() => display.features === undefined)
  await when(() => display.ready)
  expect(display.resolvedByteLimit()).toBeUndefined()
  expect(call.mock.calls.map(([, method]) => method)).not.toContain(
    'CoreGetRegionByteEstimate',
  )
}, 20000)

const DEBOUNCE_SETTLE_MS = 1000

function settle() {
  return new Promise(resolve => {
    setTimeout(resolve, DEBOUNCE_SETTLE_MS)
  })
}

test('going back to the drawn regions after a failed fetch draws them again', async () => {
  const reported = jest.spyOn(console, 'error').mockImplementation(() => {})
  const { session, view, display } = await setup()
  const both = [...view.displayedRegions]
  const elsewhere = { ...both[0]!, end: 9000 }
  const { rpcManager } = session
  const call = rpcManager.call.bind(rpcManager)
  let down = true
  const fetches = jest
    .spyOn(rpcManager, 'call')
    .mockImplementation((sessionId, method, args) =>
      down
        ? Promise.reject(new Error('HTTP 503'))
        : call(sessionId, method, args),
    )

  view.setDisplayedRegions([elsewhere])
  await when(() => display.displayPhase === 'error')
  await settle()
  expect(fetches).toHaveBeenCalledTimes(1)

  down = false
  view.setDisplayedRegions(both)
  await when(() => display.ready, { timeout: 5000 })
  expect(display.displayPhase).toBe('ready')
  expect(display.features).toHaveLength(1)
  reported.mockRestore()
}, 20000)

test('going back to the drawn regions after a refused fetch draws them again', async () => {
  const { view, display, methods } = await launchUnmeasured(regions =>
    regions === 1 ? 1_000_000_000 : 4_000_000,
  )
  const estimates = () =>
    methods().filter(m => m === 'CoreGetRegionByteEstimate').length
  view.setWidth(800)
  await when(() => display.ready)
  const both = [...view.displayedRegions]
  expect(estimates()).toBe(1)

  view.setDisplayedRegions([{ ...both[0]!, end: 9000 }])
  await when(() => display.regionTooLarge)
  await settle()
  expect(display.displayPhase).toBe('tooLarge')
  expect(estimates()).toBe(2)

  view.setDisplayedRegions(both)
  await when(() => display.ready, { timeout: 5000 })
  expect(display.displayPhase).toBe('ready')
  expect(display.features).toHaveLength(1)
  expect(estimates()).toBe(3)
}, 20000)

test('hiding a chromosome after a failed refetch fetches, since nothing is held', async () => {
  const reported = jest.spyOn(console, 'error').mockImplementation(() => {})
  const { session, view, display } = await setup()
  const both = [...view.displayedRegions]
  const { rpcManager } = session
  const call = rpcManager.call.bind(rpcManager)
  let down = true
  jest
    .spyOn(rpcManager, 'call')
    .mockImplementation((sessionId, method, args) =>
      down
        ? Promise.reject(new Error('HTTP 503'))
        : call(sessionId, method, args),
    )
  view.setDisplayedRegions([{ ...both[0]!, end: 9000 }])
  await when(() => display.displayPhase === 'error')
  view.setDisplayedRegions(both)
  await settle()
  expect(display.displayPhase).toBe('error')

  down = false
  view.setDisplayedRegions([both[0]!])
  await when(() => display.ready, { timeout: 5000 })
  expect(display.features).toHaveLength(1)
  reported.mockRestore()
}, 20000)

test('hiding chromosomes and showing them again draws the features already held', async () => {
  const { session, view, display } = await setup()
  const both = [...view.displayedRegions]
  const fetches = jest.spyOn(session.rpcManager, 'call')

  view.setDisplayedRegions([both[0]!])
  await settle()
  expect(display.displayPhase).toBe('ready')
  // its other end is on the hidden one
  expect(display.drawnCount).toBe(0)

  view.setDisplayedRegions(both)
  await settle()
  expect(display.drawnCount).toBe(1)
  expect(fetches).not.toHaveBeenCalled()

  view.setDisplayedRegions([{ ...both[0]!, end: 9000 }])
  await when(() => display.features === undefined)
  await when(() => display.ready)
  expect(fetches).toHaveBeenCalled()
}, 20000)

// Manta and DRAGEN place the two halves apart by the homology at the junction
test('a breakend pair whose halves disagree by a few bases draws one chord', async () => {
  const half = (
    name: string,
    refName: string,
    start: number,
    alt: string,
    mateId: string,
  ) => ({
    uniqueId: name,
    name,
    refName,
    start,
    end: start + 1,
    ALT: [alt],
    INFO: { MATEID: [mateId] },
  })
  const { display } = await setup(undefined, [
    half('b1', 'ctgA', 5000, 'G]ctgB:6004]', 'b0'),
    half('b0', 'ctgB', 6000, 'G]ctgA:5004]', 'b1'),
  ])
  expect(display.chordLanes.features.map(f => f.id())).toEqual(['sv1', 'b1'])
}, 20000)
