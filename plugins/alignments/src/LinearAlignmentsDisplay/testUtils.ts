import { namesToBlock } from '@jbrowse/alignments-core'
import { SAM_FLAG_MATE_REVERSE, SAM_FLAG_PAIRED } from '@jbrowse/cigar-utils'
import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import DisplayType from '@jbrowse/core/pluggableElementTypes/DisplayType'
import TrackType from '@jbrowse/core/pluggableElementTypes/TrackType'
import {
  createBaseTrackConfig,
  createBaseTrackModel,
} from '@jbrowse/core/pluggableElementTypes/models'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'
import { resolvePalette } from '@jbrowse/core/ui/palette'
import { types } from '@jbrowse/mobx-state-tree'
import { linearGenomeViewStateModelFactory as LinearGenomeViewModelFactory } from '@jbrowse/plugin-linear-genome-view'
import { observable } from 'mobx'

import { baseWorkerPileupData } from '../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { arcStrokeScale } from '../features/arcs/arcLineWidth.ts'
import { OPAQUE_MISMATCHES } from '../features/mismatch/qualityOpacity.ts'
import { nextRefsToTable } from '../shared/readNextRefs.ts'
import { readCategoryColorsOf } from './colorUtils.ts'
import configSchemaFactory from './configSchema.ts'
import stateModelFactory from './model.ts'

import type {
  AlignmentGroup,
  GroupedAlignmentsResult,
  WorkerPileupData,
} from '../RenderAlignmentDataRPC/types.ts'
import type {
  ColorPalette,
  PaletteColors,
  RGBColor,
} from '../shaders/colors.ts'
import type { ReadColorCategory } from './colorUtils.ts'
import type { LinearAlignmentsDisplayModel } from './model.ts'
import type {
  CoverageBandSettings,
  RenderState,
} from './renderers/rendererTypes.ts'
import type { MenuDivider, MenuItem, MenuSubHeader } from '@jbrowse/core/ui'
import type { SimpleFeatureSerialized } from '@jbrowse/core/util'
import type { IAnyModelType, Instance } from '@jbrowse/mobx-state-tree'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

// A full ColorPalette with every channel zeroed, for tests that only assert on
// a few roles. Pass `overrides` to set the colors a case actually checks; the
// explicit literal (no cast) keeps it type-safe as ColorPalette gains fields.
export function makeTestPalette({
  readCategoryColors,
  ...overrides
}: Partial<PaletteColors> & {
  readCategoryColors?: Partial<Record<ReadColorCategory, RGBColor>>
} = {}): ColorPalette {
  const z: RGBColor = [0, 0, 0]
  const colors: PaletteColors = {
    colorFwdStrand: z,
    colorRevStrand: z,
    colorPairLR: z,
    colorPairRL: z,
    colorPairRR: z,
    colorPairLL: z,
    colorBaseA: z,
    colorBaseC: z,
    colorBaseG: z,
    colorBaseT: z,
    colorBaseN: z,
    colorInsertion: z,
    colorDeletion: z,
    colorSkip: z,
    colorSoftclip: z,
    colorHardclip: z,
    colorInsertionIndicator: z,
    colorSoftclipIndicator: z,
    colorHardclipIndicator: z,
    colorCoverage: z,
    colorModificationFwd: z,
    colorModificationRev: z,
    colorMutedSnpBase: z,
    colorLongInsert: z,
    colorShortInsert: z,
    colorSupplementary: z,
    colorSecondary: z,
    colorSplitInversion: z,
    colorSplitInversionLL: z,
    colorSplitInversionRR: z,
    colorUnmappedMate: z,
    colorInterchrom: z,
    colorOverlap: z,
    colorMateOverlap: z,
    colorOverlapTint: z,
    colorThroughHidden: z,
    ...overrides,
  }
  return {
    ...colors,
    readCategoryColors: readCategoryColorsOf(colors, readCategoryColors),
  }
}

// Everything off in the coverage band, for a fixture to spread its own
// fields over.
export const TEST_COVERAGE: CoverageBandSettings = {
  height: 0,
  domainMin: 0,
  domainMax: undefined,
  scaleType: 0,
  symlogConstant: 1,
  minAlleleFraction: 0,
  showAlleles: true,
  showInterbase: false,
}

/** `RenderState` overrides, whose `coverage` merges over `TEST_COVERAGE`. */
export type TestRenderStateOverrides = Omit<
  Partial<RenderState>,
  'coverage'
> & {
  coverage?: Partial<CoverageBandSettings>
}

/**
 * A full `RenderState` with everything off and one full-height section, for
 * tests that drive a real renderer and care about a handful of fields.
 *
 * An explicit literal rather than a cast, for `makeTestPalette`'s reason: a
 * `as unknown as RenderState` fixture silently stops covering a field the type
 * gains, and the renderers read this straight through to `drawSection`, where
 * an array the fixture forgot is dereferenced unconditionally.
 *
 * "Everything off" includes each mark's own `enabled(state)` flag, so a mark
 * driven over these defaults paints nothing and answers no hit: pair a
 * "draws nothing" assertion with a positive case on the same state.
 */
export function makeTestRenderState(
  overrides: TestRenderStateOverrides = {},
): RenderState {
  return {
    canvasWidth: 200,
    canvasHeight: 100,
    scrollTop: 0,
    featureHeight: 10,
    featureSpacing: 1,
    showMismatches: false,
    fadeLowFrequency: false,
    qualityOpacity: OPAQUE_MISMATCHES,
    showSoftClips: false,
    basesField: undefined,
    colors: makeTestPalette(),
    unit: 'read',
    drawsConnectors: false,
    collapseSections: false,
    readConnectionsStrokeScale: arcStrokeScale(1),
    linkRegions: [],
    pileupTopOffset: 0,
    coverageTopOffset: 0,
    sections: [
      {
        pileupTopOffset: 0,
        coverageTopOffset: 0,
        pileupClipTop: 0,
        pileupClipHeight: 100,
        connectorClipHeight: 0,
      },
    ],
    ...overrides,
    coverage: { ...TEST_COVERAGE, ...overrides.coverage },
  }
}

// The shape a fetch returns for a region with no reads. Tests that only care
// about a few fields spread this and override them, so seeding `setRpcData`
// exercises the real layout getters instead of throwing on a missing array.
//
// `baseWorkerPileupData` rather than a second empty literal of its own: adding a
// required field to the worker's payload should break in one place, and that
// place is next to the type.
export function makeEmptyPileupData(): WorkerPileupData {
  return baseWorkerPileupData(0)
}

// What the RPC answers for a region that holds no reads, and what the harnesses
// below hand back by default. `setRpcData` stores whatever the fetch resolved,
// so a mock resolving `undefined` puts a non-payload in `rpcDataMap` and every
// reader walking it throws.
export function makeEmptyAlignmentsResult(
  bytes?: number,
): GroupedAlignmentsResult {
  return {
    groups: [{ key: '', label: '', data: makeEmptyPileupData() }],
    bytes,
  }
}

/**
 * The half of a display test's setup that says nothing about the test.
 *
 * Registering the two pluggable types, building the LGV model against them,
 * creating the track config, and the session skeleton every one of these needs
 * (`view`, `configuration`, `getTrackById`, `setView`) were written out
 * longhand in ten files. They were not *quite* copies: the same
 * `addDisplayType` is an arrow in seven and a block in two, one comment is
 * reworded three ways, and the drift was invisible because nothing here has
 * any meaning to disagree about.
 *
 * What is deliberately NOT here is the rest of the session stub — the
 * `rpcManager`, the `assemblyManager` and its assembly's extent, the theme, the
 * notify hooks. That is where a display test says what world it is in, and the
 * ten files genuinely disagree: assemblies from 50kb to 10Mb, an rpcManager
 * that answers and one that would throw if called, a session that can host a
 * widget and one that cannot. Folding those into options here would turn ten
 * honest stubs into one fixture with eight flags, which is the same complexity
 * spent worse. So callers compose onto `baseSession`:
 *
 * ```
 * const { pluginManager, LinearGenomeModel, baseSession, mount } = bootAlignmentsDisplay()
 * const Session = baseSession.volatile(() => ({ rpcManager: { call: jest.fn() } }))
 * const { session, view, display } = mount(Session)
 * ```
 *
 * `mount` leaves the view UNMEASURED, because "no width, no displayed regions"
 * is a state some of these tests are specifically about (a slot read before
 * init). Measuring it is `applyView`, or the caller's own `setWidth` /
 * `setDisplayedRegions`, which is also where the region extent gets stated.
 */
export function bootAlignmentsDisplay({
  trackConfig: trackConfigExtra = {},
  register,
}: {
  // merged into the track's config snapshot — an `adapter`, or a `displays`
  // list whose entries a view-level display then references by id
  trackConfig?: Record<string, unknown>
  // anything else this test's plugin manager needs, registered before
  // `createPluggableElements` closes it
  register?: (pluginManager: PluginManager) => void
} = {}) {
  const pluginManager = new PluginManager()
  register?.(pluginManager)
  const configSchema = configSchemaFactory(pluginManager)

  pluginManager.addTrackType(() => {
    const trackConfigSchema = ConfigurationSchema(
      'AlignmentsTrack',
      {},
      {
        baseConfiguration: createBaseTrackConfig(pluginManager),
        explicitIdentifier: 'trackId',
      },
    )
    return new TrackType({
      name: 'AlignmentsTrack',
      configSchema: trackConfigSchema,
      stateModel: createBaseTrackModel(
        pluginManager,
        'AlignmentsTrack',
        trackConfigSchema,
      ),
    })
  })

  pluginManager.addDisplayType(
    () =>
      new DisplayType({
        name: 'LinearAlignmentsDisplay',
        configSchema,
        stateModel: stateModelFactory(configSchema),
        trackType: 'AlignmentsTrack',
        viewType: 'LinearGenomeView',
        // these harnesses exercise the model; nothing mounts this
        ReactComponent: () => null,
      }),
  )

  pluginManager.createPluggableElements()
  pluginManager.configure()

  const LinearGenomeModel = LinearGenomeViewModelFactory(pluginManager)
  const trackConfig = pluginManager.pluggableConfigSchemaType('track').create(
    {
      type: 'AlignmentsTrack',
      trackId: 'test_track',
      assemblyNames: ['volvox'],
      ...trackConfigExtra,
    },
    { pluginManager },
  )

  const baseSession = types
    .model({
      name: 'testSession',
      view: types.maybe(LinearGenomeModel),
      configuration: types.map(types.frozen()),
    })
    .volatile(() => ({
      // the user's preference overrides; unset reads as the stock default
      preferencesOverrides: observable.map<string, unknown>(),
    }))
    .views(self => ({
      getTrackById(id: string) {
        return id === 'test_track' ? trackConfig : undefined
      },
      getPreference(key: string) {
        return self.preferencesOverrides.get(key)
      },
    }))
    .actions(self => ({
      setView(view: Instance<typeof LinearGenomeModel>) {
        self.view = view
        return view
      },
      setPreferenceOverride(key: string, value: unknown) {
        self.preferencesOverrides.set(key, value)
      },
    }))

  // Generic over the composed model, so a caller's own volatiles and actions
  // stay typed on the session it gets back; intersected with the base's
  // instance because that is what supplies `setView` here.
  function mount<T extends IAnyModelType>(
    Session: T,
    displaySnapshot: Record<string, unknown> = {},
  ) {
    const session = Session.create(
      { configuration: {} },
      {
        pluginManager,
      },
    ) as Instance<T> & Instance<typeof baseSession>
    const view = session.setView(
      LinearGenomeModel.create({
        type: 'LinearGenomeView',
        tracks: [
          {
            type: 'AlignmentsTrack',
            configuration: 'test_track',
            displays: [{ type: 'LinearAlignmentsDisplay', ...displaySnapshot }],
          },
        ],
      }),
    )
    // `displays` is typed as the registry's loose display union, so every method
    // read off it comes back untyped — which is why cases used to cast the
    // result of `contextMenuItems()`/`trackMenuItems()` item by item. The model
    // itself declares `MenuItem[]`; naming the type once here is what lets a
    // case read it.
    return {
      session,
      view,
      display: view.tracks[0]!.displays[0]! as LinearAlignmentsDisplayModel,
    }
  }

  return { pluginManager, LinearGenomeModel, trackConfig, baseSession, mount }
}

/**
 * A display over a 10Mb assembly whose `rpcManager.call` is a spy: the world
 * the two fetch-behaviour suites need, which they had written out identically
 * to the byte (`zoomInvalidation`, `derivedRegionTooLarge` — the first one's
 * comment already said "same shape as" the second).
 *
 * Hands back a `createDisplay` rather than a display, because those suites
 * build several independent ones against one registration, and the spy so a
 * case can read what the display asked for.
 *
 * `register` and `trackConfig` reach `bootAlignmentsDisplay`'s, so a menu
 * contribution can be installed against the same world — a track-menu item that
 * reads the view's blocks needs the measured view this builds, not a bare model
 * — and a case about the adapter can state one.
 */
export function createRpcTestEnvironment({
  register,
  trackConfig,
}: {
  register?: (pluginManager: PluginManager) => void
  trackConfig?: Record<string, unknown>
} = {}) {
  const { baseSession, mount } = bootAlignmentsDisplay({
    register,
    trackConfig,
  })
  const mockRpcCall = jest.fn(() =>
    Promise.resolve(makeEmptyAlignmentsResult()),
  )
  const asm = {
    initialized: true,
    regions: [
      { refName: 'ctgA', start: 0, end: 10_000_000, assemblyName: 'volvox' },
    ],
    getCanonicalRefName: (refName: string) => refName,
    getCanonicalRefName2: (refName: string) => refName,
    getGeneticCodeId: () => undefined,
    configuration: { sequence: undefined },
  }
  const Session = baseSession
    .volatile(() => ({
      rpcManager: { call: mockRpcCall },
      theme: createJBrowseTheme(),
      palette: resolvePalette(),
      assemblyManager: {
        get: (name: string) => (name === 'volvox' ? asm : undefined),
        waitForAssembly: () => Promise.resolve(asm),
        isValidRefName: () => true,
      },
    }))
    .volatile(() => ({
      // what `queueDialog` was handed, so a case can assert on the props a
      // menu item opens its dialog with rather than only that it opened one
      queuedDialogs: [] as Record<string, unknown>[],
    }))
    .actions(self => ({
      notify() {},
      notifyError() {},
      queueDialog(
        cb: (close: () => void) => [unknown, Record<string, unknown>],
      ) {
        self.queuedDialogs.push(cb(() => {})[1])
      },
    }))

  function createDisplay() {
    const { session, view, display } = mount(Session)
    view.setWidth(800)
    view.setDisplayedRegions([
      { assemblyName: 'volvox', start: 0, end: 10_000_000, refName: 'ctgA' },
    ])
    return { session, view, display, mockRpcCall }
  }

  return { createDisplay, mockRpcCall }
}

/**
 * A display built from its config alone, in a view that is never measured, over
 * a session whose `rpcManager` has no `call`: for the cases about what a config
 * resolves to, where a fetch reaching the RPC would be a failure to hear about
 * rather than a world to answer.
 */
export function createConfiguredDisplay(config: Record<string, unknown> = {}) {
  const { baseSession, mount } = bootAlignmentsDisplay({
    trackConfig: {
      displays: [
        {
          type: 'LinearAlignmentsDisplay',
          displayId: TEST_DISPLAY_ID,
          ...config,
        },
      ],
    },
  })
  return mount(
    baseSession.volatile(() => ({ rpcManager: {} })),
    { configuration: TEST_DISPLAY_ID },
  )
}

/**
 * Boots a real LinearAlignmentsDisplay inside a measured LinearGenomeView, with
 * a session that can host a widget and hold a selection.
 *
 * For the cases that have to run through the model's own chain — `arcsByGroup`
 * → `sections` → `renderSections`, or the mouse handlers, which reach for
 * `getContainingView` and the view's `visibleRegions` — rather than by calling
 * a pure function with a hand-built argument. Both halves have their own tests
 * (`sectionLayout.test.ts`, `hitTest.test.ts`); this is for the wiring between
 * them, which is where the drift lives.
 *
 * The case states its world as data: `config` is the display's config as a
 * config.json writes it, `regions` the displayed regions (ctgA's first 10 kb
 * unless said), each with the `groups` its fetch answered, each group's `data`
 * laid over an empty fetch, and `view` the scale and scroll. The view is left
 * at the default zoom unless `view` is given: a case that projects bp to
 * screen has to say what scale it means.
 */
export function createTestAlignmentsDisplay({
  config,
  regions = [{}],
  view: viewState,
}: {
  config?: Record<string, unknown>
  regions?: TestRegion[]
  view?: { bpPerPx: number; offsetPx: number }
} = {}) {
  const { baseSession, mount } = bootAlignmentsDisplay(
    config
      ? {
          trackConfig: {
            displays: [
              {
                type: 'LinearAlignmentsDisplay',
                displayId: TEST_DISPLAY_ID,
                ...config,
              },
            ],
          },
        }
      : {},
  )

  // `arcsByGroup` normalizes SA/RNEXT refNames through the assembly, so the mock
  // has to answer `initialized` + `getCanonicalRefName2`.
  const asm = {
    initialized: true,
    regions: [
      { refName: 'ctgA', start: 0, end: 50_000, assemblyName: 'volvox' },
    ],
    getCanonicalRefName: (refName: string) => refName,
    getCanonicalRefName2: (refName: string) => refName,
  }
  // Every widget `openFeatureWidget` opened, in order — what a click that lands
  // on a coverage bin / interbase bar / read produces, and the only externally
  // visible trace of one. `widgets` has to be present for
  // `isSessionModelWithWidgets` to answer at all, and without it the whole
  // open is a silent no-op that a test can't tell from a suppressed click.
  const openedWidgets: {
    type: string
    featureData: SimpleFeatureSerialized
  }[] = []
  const Session = baseSession
    .volatile(() => ({
      rpcManager: { call: () => Promise.resolve(makeEmptyAlignmentsResult()) },
      // `themed` derives from the session's palette, so without it the harness
      // boots a display that throws the moment a test reads any getter
      // resolving a color — the cross-region arc geometry being the first.
      palette: resolvePalette(),
      assemblyManager: {
        get: (name: string) => (name === 'volvox' ? asm : undefined),
        isValidRefName: () => true,
      },
      widgets: new Map<string, unknown>(),
      selection: undefined as unknown,
      selectionTrackId: undefined as string | undefined,
    }))
    .actions(self => ({
      setSelection(thing: unknown, trackId?: string) {
        self.selection = thing
        self.selectionTrackId = trackId
      },
      clearSelection() {
        self.selection = undefined
        self.selectionTrackId = undefined
      },
      openWidget(
        type: string,
        id: string,
        initialState: { featureData: SimpleFeatureSerialized },
      ) {
        openedWidgets.push({ type, featureData: initialState.featureData })
        return { type, id }
      },
    }))

  const { session, view, display } = mount(
    Session,
    config ? { configuration: TEST_DISPLAY_ID } : {},
  )
  view.setWidth(800)
  view.setDisplayedRegions(
    regions.map(({ groups, ...region }) => ({
      assemblyName: 'volvox',
      refName: 'ctgA',
      start: 0,
      end: 10_000,
      ...region,
    })),
  )
  if (viewState) {
    view.setNewView(viewState.bpPerPx, viewState.offsetPx)
  }
  regions.forEach(({ groups }, i) => {
    if (groups) {
      display.setRpcData(
        i,
        {
          groups: groups.map(({ data, ...g }) => ({
            key: '',
            label: '',
            ...g,
            data: { ...makeEmptyPileupData(), ...data },
          })),
        },
        view.displayedRegions[i],
      )
    }
  })
  return { session, view, display, openedWidgets }
}

/** The config of a display drawing one-read connections as linked arcs. */
export const LINKED_READS = {
  readConnections: { show: true, mark: { type: 'link' } },
}

/** A displayed region of the test assembly, ctgA:0-10,000 unless said, and what its fetch answered. */
export interface TestRegion {
  refName?: string
  start?: number
  end?: number
  reversed?: boolean
  groups?: (Partial<Omit<AlignmentGroup, 'data'>> & {
    data: Partial<WorkerPileupData>
  })[]
}

const TEST_DISPLAY_ID = 'test_track-LinearAlignmentsDisplay'

/**
 * A built menu row, minus the two kinds that carry no state and are never what
 * a lookup by label means. Everything left derives from `BaseMenuItem`, so
 * `label`, `disabled` and `disabledHelpText` are all readable without narrowing.
 */
export type BuiltMenuItem = Exclude<MenuItem, MenuDivider | MenuSubHeader>

/**
 * Find a row by label, at any depth.
 *
 * Typed against the real `MenuItem` union rather than a hand-rolled shim of it:
 * three suites here had grown their own `MenuNode`, which only type-checked
 * because the harness handed out an untyped display. `label` is a `ReactNode`
 * on the union (a row may render an element), so this matches the string rows,
 * which is what every caller means by a label.
 */
export function findMenuItem(
  items: MenuItem[],
  label: string,
): BuiltMenuItem | undefined {
  for (const item of items) {
    if (item.type === 'divider' || item.type === 'subHeader') {
      continue
    }
    if (item.label === label) {
      return item
    }
    const found =
      'subMenu' in item ? findMenuItem(resolveSubMenu(item), label) : undefined
    if (found) {
      return found
    }
  }
  return undefined
}

export function hasMenuItem(items: MenuItem[], label: string) {
  return findMenuItem(items, label) !== undefined
}

/** The rows nested under `label`, or [] where it isn't a submenu. */
export function menuSubItems(items: MenuItem[], label: string): MenuItem[] {
  const found = findMenuItem(items, label)
  return found && 'subMenu' in found ? resolveSubMenu(found) : []
}

/**
 * Click the row labelled `label`, failing loudly when there isn't one or it
 * isn't clickable — a `?.onClick?.()` that silently found nothing passes the
 * assertion after it for the wrong reason.
 */
export function clickMenuItem(items: MenuItem[], label: string) {
  const found = findMenuItem(items, label)
  if (!found || !('onClick' in found)) {
    throw new Error(`no clickable menu item labeled ${label}`)
  }
  found.onClick()
}

/**
 * Put the view at a scale, and settle what a real one settles asynchronously.
 *
 * `coverageStats` — hence `coverageDomain`, hence every drawn and hit-tested bar
 * height in the coverage band — is computed over `settledDynamicBlocks`, which
 * reads the coarse blocks and those are fed by a 500ms-throttled autorun. A test
 * that left them describing the previous viewport would hit-test the band as if
 * it had no interbase bars in it at all, which looks like the marks being absent
 * rather than the view not having caught up.
 *
 * The settle is `setNewView`'s own now (`settleCoarseBlocks`), so this is a name
 * for why a test wants one rather than a step it has to take.
 */
export function applyView(
  view: LinearGenomeViewModel,
  bpPerPx: number,
  offsetPx: number,
) {
  view.setNewView(bpPerPx, offsetPx)
}

/**
 * One read spanning 1000..1100. `mateBp` makes it a same-chromosome pair, which
 * is what `computeArcsFromPileupData` turns into an arc; without it the lane has
 * reads but no arc — the 'Not split' lane of a split-read grouping.
 */
export function oneReadWithMate(
  mateBp?: number,
  // Identity of the record. TWO LANES NEVER HOLD THE SAME ONE — a read id names
  // one record in one lane (`ReadIdIndexMap`) — so a fixture stacking two lanes
  // has to give each its own. The arc pass buckets every lane's reads under one
  // QNAME before chaining, so two lanes sharing this read the same identity are
  // read as one molecule's two segments and one of them is deduped away.
  identity = { key: 'r0', name: 'readA' },
): WorkerPileupData {
  return {
    ...makeEmptyPileupData(),
    readKeys: [identity.key],
    ...namesToBlock([identity.name]),
    readPositions: new Uint32Array([1000, 1100]),
    readFlags: new Uint16Array([mateBp === undefined ? 0 : SAM_FLAG_PAIRED]),
    readMapqs: new Uint8Array([60]),
    readStrands: new Int8Array([1]),
    readInsertSizes: new Float32Array([500]),
    readPairOrientations: new Uint8Array([1]),
    ...nextRefsToTable(mateBp === undefined ? [''] : ['ctgA']),
    readNextPositions:
      mateBp === undefined ? undefined : new Uint32Array([mateBp]),
  }
}

/**
 * The same read with its mate on ANOTHER contig — the interchromosomal
 * connection, which is the only family the band draws breakend feet for, and
 * which `oneReadWithMate` cannot express because it names `ctgA`.
 *
 * `strand` and `mateReverse` are the two inputs those feet are derived from. A
 * foot points along the ARM its junction keeps, and this family's endpoints are
 * the fragment's OUTER edges, so the direction is each read's own reading
 * direction negated (`pairOuterDir`, features/arcs/arcChains.ts): a case that
 * wants outward feet asks for a forward read with a reverse mate — the FR,
 * deletion-type signature — and one that wants parallel feet asks for two
 * forward.
 */
export function oneReadWithInterchromMate({
  mateRefName,
  mateBp,
  strand = 1,
  mateReverse = false,
}: {
  mateRefName: string
  mateBp: number
  strand?: number
  mateReverse?: boolean
}): WorkerPileupData {
  return {
    ...oneReadWithMate(mateBp),
    readStrands: new Int8Array([strand]),
    readFlags: new Uint16Array([
      SAM_FLAG_PAIRED | (mateReverse ? SAM_FLAG_MATE_REVERSE : 0),
    ]),
    // TLEN 0, which is what SAM writes across references and what the
    // interchromosomal branch of `resolveArcs` is built around
    readInsertSizes: new Float32Array([0]),
    ...nextRefsToTable([mateRefName]),
  }
}
