import { CIGAR_D, CIGAR_I, CIGAR_M } from '@jbrowse/cigar-utils'
import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { BaseAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import AdapterType from '@jbrowse/core/pluggableElementTypes/AdapterType'
import DisplayType from '@jbrowse/core/pluggableElementTypes/DisplayType'
import TrackType from '@jbrowse/core/pluggableElementTypes/TrackType'
import {
  createBaseTrackConfig,
  createBaseTrackModel,
} from '@jbrowse/core/pluggableElementTypes/models'
import { SimpleFeature } from '@jbrowse/core/util'
import TimeTraveller from '@jbrowse/core/util/TimeTraveller'
import {
  displayTestSessionModel,
  testAssembly,
} from '@jbrowse/display-test-utils'
import { getSnapshot, types } from '@jbrowse/mobx-state-tree'
import { linearGenomeViewStateModelFactory as LinearGenomeViewModelFactory } from '@jbrowse/plugin-linear-genome-view'
import { observable, when } from 'mobx'

import { NO_OPS } from './alignmentOps.ts'
import { configSchemaFactory } from './configSchema.ts'
import { laneGenesOf, laneGenesWireOf } from './laneGenesWire.ts'
import { stateModelFactory } from './model.ts'

import type { PickCanvasLike } from '../LinearSyntenyDisplay/syntenyPickEngine.ts'
import type { LaneRowsSetting } from './copyLane.ts'
import type { HeldLane, LaneFetchSpec } from './laneFetch.ts'
import type { MultiWaySyntenyDisplayModel } from './model.ts'
import type { AssemblyDescription } from '@jbrowse/core/PluginManager'
import type { ConfigurationSchemaDefinition } from '@jbrowse/core/configuration'
import type {
  Alias,
  BaseRefNameAliasAdapter,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import type { RpcArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { AnimationMode, Feature } from '@jbrowse/core/util'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'
import type { TestAssembly } from '@jbrowse/display-test-utils'
import type { Instance } from '@jbrowse/mobx-state-tree'

export function heldSpecs(
  held: ReadonlyMap<string, HeldLane>,
): LaneFetchSpec[] {
  return [...held].map(([lane, { key }]) => ({
    lane,
    key,
    assemblyName: lane.split(/[|\0]/)[0]!,
  }))
}

// read it synchronously: no fetch starts until afterAttach's dynamic import lands
export function createDisplay() {
  return createDisplayWithSession().display
}

function loaded(assemblyName: string) {
  return testAssembly({
    regions: [{ assemblyName, refName: 'ctgA', start: 0, end: 50_000 }],
  })
}

const HELD_ASSEMBLIES = new Set(['volvox', 'volvox_random', 'volvox_ins'])

export interface GeneTrackSpec {
  trackId: string
  assemblyNames: string[]
  adapter?: Record<string, unknown>
  displays?: Record<string, unknown>[]
  displayDefaults?: Record<string, unknown>
  /** held as the plain config.json entry a session's `tracks` holds */
  frozen?: boolean
}

function laneGenesFrom(
  rows: Feature[],
  args: RpcArgs<'MultiWayGetLaneGenes'>,
  jexl: JexlInstance,
) {
  return laneGenesOf(
    structuredClone(laneGenesWireOf(rows, args, jexl)),
    args.settings,
  )
}

export type RpcCall = (
  functionName: string,
  args: Record<string, unknown>,
) => Promise<unknown>

export function createDisplayWithSession({
  syntenyAdapter = { type: 'MCScanBlocksAdapter' },
  trackAssemblyNames = ['volvox', 'volvox_random'],
  geneTracks = [{ trackId: 'volvox_genes', assemblyNames: ['volvox'] }],
  connectionGeneTracks = [],
  addedGeneTracks = [],
  rpc = async () => [],
  assemblyAliases = {},
  assemblyOf = () => testAssembly(),
  animationMode = 'enabled',
  describeAssemblies,
  copies = 1,
  laneField = 'assembly',
  measured = true,
}: {
  /** whether the view has its width, which a page sets after it first renders */
  measured?: boolean
  copies?: number
  /** the track's configured `rows.field`; genome lanes unless a test asks, as most read one genome's lane */
  laneField?: LaneRowsSetting
  syntenyAdapter?: Record<string, unknown>
  trackAssemblyNames?: string[]
  geneTracks?: GeneTrackSpec[]
  connectionGeneTracks?: GeneTrackSpec[]
  /** gene tracks a reader added, which a session lists ahead of its config's */
  addedGeneTracks?: GeneTrackSpec[]
  rpc?: RpcCall
  assemblyAliases?: Record<string, string>
  assemblyOf?: (assemblyName: string) => TestAssembly
  animationMode?: AnimationMode
  describeAssemblies?: (
    assemblyNames: string[],
  ) =>
    | Record<string, AssemblyDescription>
    | Promise<Record<string, AssemblyDescription>>
} = {}) {
  const pluginManager = new PluginManager()
  if (describeAssemblies) {
    pluginManager.addToExtensionPoint(
      'Core-describeAssemblies',
      async (described, { assemblyNames }) => ({
        ...described,
        ...(await describeAssemblies(assemblyNames)),
      }),
    )
  }
  const configSchema = configSchemaFactory()

  // config-only: an unregistered adapter type reads back as an empty config
  const adapterSlots: Record<
    string,
    { slots: ConfigurationSchemaDefinition; capabilities?: string[] }
  > = {
    MCScanBlocksAdapter: {
      slots: {
        attributeColumns: { type: 'stringArray', defaultValue: [] },
        genomeColumns: { type: 'frozen', defaultValue: [] },
      },
    },
    Gff3TabixAdapter: { slots: {} },
    PAFAdapter: {
      slots: {
        pafLocation: {
          type: 'fileLocation',
          defaultValue: {
            uri: '/path/to/file.paf',
            locationType: 'UriLocation',
          },
        },
        assemblyNames: { type: 'stringArray', defaultValue: [] },
      },
    },
    PIFAdapter: {
      slots: {
        coarseBpPerPxThreshold: { type: 'number', defaultValue: 10000 },
      },
    },
    GbzBaseSyntenyAdapter: {
      slots: {},
      capabilities: ['headerLanes', 'lanePairsOnAnchor'],
    },
    BatchingGraphAdapter: {
      slots: {},
      capabilities: ['headerLanes', 'lanePairsOnAnchor', 'lanePairBatches'],
    },
    // stands in for GCContentAdapter, which computes from the reference
    TestSequenceScoreAdapter: {
      slots: {},
      capabilities: ['readsReference', 'computesFromReference'],
    },
    // what the Edit plot example names
    GCContentAdapter: {
      slots: {},
      capabilities: ['readsReference', 'computesFromReference'],
    },
    // stands in for BamAdapter, which reads the reference beside its own file
    TestReferenceReadingAdapter: {
      slots: {},
      capabilities: ['readsReference'],
    },
  }
  for (const [name, { slots, capabilities }] of Object.entries(adapterSlots)) {
    pluginManager.addAdapterType(
      () =>
        new AdapterType({
          name,
          configSchema: ConfigurationSchema(name, slots, {
            explicitlyTyped: true,
          }),
          adapterCapabilities: capabilities,
          getAdapterClass: () => {
            throw new Error(`${name} is config-only in tests`)
          },
        }),
    )
  }

  pluginManager.addAdapterType(
    () =>
      new AdapterType({
        name: 'TestRefNameAliasAdapter',
        configSchema: ConfigurationSchema(
          'TestRefNameAliasAdapter',
          { rows: { type: 'frozen', defaultValue: [] } },
          { explicitlyTyped: true, closed: true },
        ),
        getAdapterClass: async () =>
          class extends BaseAdapter implements BaseRefNameAliasAdapter {
            async getRefNameAliases() {
              return this.getConf('rows') as Alias[]
            }
          },
      }),
  )

  // inside the callback: createBaseTrackConfig reads the adapter union as it runs
  for (const name of ['SyntenyTrack', 'FeatureTrack']) {
    pluginManager.addTrackType(() => {
      const trackConfigSchema = ConfigurationSchema(
        name,
        {},
        {
          baseConfiguration: createBaseTrackConfig(pluginManager),
          explicitIdentifier: 'trackId',
        },
      )
      return new TrackType({
        name,
        configSchema: trackConfigSchema,
        stateModel: createBaseTrackModel(
          pluginManager,
          name,
          trackConfigSchema,
        ),
      })
    })
  }

  pluginManager.addDisplayType(
    () =>
      new DisplayType({
        name: 'MultiWaySyntenyDisplay',
        configSchema,
        stateModel: stateModelFactory(configSchema),
        trackType: 'SyntenyTrack',
        viewType: 'LinearGenomeView',
        ReactComponent: () => null,
      }),
  )
  // the gene glyph slots a lane reads off its gene track's feature display
  const basicDisplaySchema = ConfigurationSchema(
    'LinearBasicDisplay',
    {
      transcriptTypes: { type: 'stringArray', defaultValue: ['mRNA'] },
      canonicalTranscriptField: { type: 'string', defaultValue: 'tag' },
      canonicalTranscriptTags: { type: 'stringArray', defaultValue: [] },
    },
    { explicitIdentifier: 'displayId', explicitlyTyped: true },
  )
  pluginManager.addDisplayType(
    () =>
      new DisplayType({
        name: 'LinearBasicDisplay',
        configSchema: basicDisplaySchema,
        stateModel: types.model('LinearBasicDisplay', {}),
        trackType: 'FeatureTrack',
        viewType: 'LinearGenomeView',
        retiredTypes: [{ type: 'LinearFeatureDisplay' }],
        ReactComponent: () => null,
      }),
  )
  pluginManager.createPluggableElements()
  pluginManager.configure()

  const temporaryAssemblies = observable.array<{
    name: string
    displayName?: unknown
  }>([], {
    deep: false,
  })

  const trackSchema = pluginManager.pluggableConfigSchemaType('track')
  const syntenyTrack = trackSchema.create(
    {
      type: 'SyntenyTrack',
      trackId: 'multiway_track',
      assemblyNames: trackAssemblyNames,
      adapter: syntenyAdapter,
      displays: [
        {
          type: 'MultiWaySyntenyDisplay',
          displayId: 'multiway_track-MultiWaySyntenyDisplay',
          rows: { field: laneField },
        },
      ],
    },
    { pluginManager },
  )
  const configured = getSnapshot(syntenyTrack)
  const geneTrackConf = ({ frozen, ...spec }: GeneTrackSpec) => {
    const entry = {
      type: 'FeatureTrack',
      adapter: { type: 'Gff3TabixAdapter' },
      ...spec,
    }
    return frozen ? entry : trackSchema.create(entry, { pluginManager })
  }
  const addedTracks = addedGeneTracks.map(geneTrackConf)
  const sessionTracks = [
    ...addedTracks,
    syntenyTrack,
    ...geneTracks.map(geneTrackConf),
  ]
  const connectionInstances = connectionGeneTracks.length
    ? [{ tracks: connectionGeneTracks.map(geneTrackConf) }]
    : []

  const LinearGenomeModel = LinearGenomeViewModelFactory(pluginManager)
  const Session = types.compose(
    'MultiWaySyntenyTestSession',
    displayTestSessionModel({
      viewModel: LinearGenomeModel,
      rpcManager: {
        call: (
          _sessionId: string,
          functionName: string,
          args: Record<string, unknown>,
        ) =>
          rpc(functionName, args).then(answer =>
            functionName === 'MultiWayGetFeatures' && Array.isArray(answer)
              ? { features: answer, ops: NO_OPS }
              : functionName === 'MultiWayGetLaneGenes'
                ? laneGenesFrom(
                    answer as Feature[],
                    args as RpcArgs<'MultiWayGetLaneGenes'>,
                    pluginManager.jexl,
                  )
                : answer,
          ),
      },
      assemblyManager: {
        get: assemblyOf,
        // without this a lane fetch fails on a TypeError its own error handling swallows
        waitForAssembly: (name: string) => Promise.resolve(loaded(name)),
        requireAssembly: (name: string) => Promise.resolve(loaded(name)),
        getCanonicalAssemblyName: (name: string) => assemblyAliases[name],
        getDisplayName: (name: string) => {
          const temporary = temporaryAssemblies.find(a => a.name === name)
          return temporary
            ? String(temporary.displayName ?? name)
            : assemblyOf(name).displayName || name
        },
        // any other name is a multi-genome file's sample the session does not hold
        has: (name: string) =>
          HELD_ASSEMBLIES.has(name) ||
          temporaryAssemblies.some(a => a.name === name),
        // always-true would read every re-anchor locstring as ambiguous
        isValidRefName: (refName: string) => refName === 'ctgA',
      },
      getTrackById: (id: string) =>
        id === 'multiway_track' ? syntenyTrack : undefined,
      baseTrackConfig: (id: string) =>
        id === 'multiway_track' ? configured : undefined,
    }),
    types
      .model({})
      .volatile(() => ({
        tracks: sessionTracks,
        sessionTracks: addedTracks,
        connectionInstances,
        animationMode,
        views: [] as { id: string }[],
        addedViews: [] as { type: string; init: Record<string, unknown> }[],
        temporaryAssemblies,
        history: undefined as Instance<typeof TimeTraveller> | undefined,
      }))
      .actions(self => ({
        recordHistory() {
          self.history = TimeTraveller.create({}, { targetStore: self })
          self.history.initialize()
          return self.history
        },
        addView(type: string, init: Record<string, unknown>) {
          self.addedViews.push({ type, init })
        },
        addTemporaryAssembly(conf: Record<string, unknown>) {
          self.temporaryAssemblies.push({ ...conf, name: String(conf.name) })
        },
        removeTemporaryAssembly(name: string) {
          const conf = self.temporaryAssemblies.find(a => a.name === name)
          if (conf) {
            self.temporaryAssemblies.remove(conf)
          }
        },
      })),
  )

  const session = Session.create({ configuration: {} }, { pluginManager })
  const view = session.setView(
    LinearGenomeModel.create({
      type: 'LinearGenomeView',
      tracks: Array.from({ length: copies }, () => ({
        type: 'SyntenyTrack',
        configuration: 'multiway_track',
        displays: [{ type: 'MultiWaySyntenyDisplay' }],
      })),
    }),
  )
  if (measured) {
    view.setWidth(800)
  }
  view.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
  ])
  const displays = view.tracks.map(
    track => track.displays[0]! as MultiWaySyntenyDisplayModel,
  )
  return { display: displays[0]!, displays, session }
}

const laneOn = (refName: string, pivotLaneBp: number) => ({
  refName,
  flipped: false,
  rung: 1,
  pivotAnchor: { refName: 'ctgA', coord: 200 },
  pivotLaneBp,
  pivotInHoleBp: 0,
  fitMin: pivotLaneBp - 100,
  fitMax: pivotLaneBp + 100,
  alsoOn: [],
  alsoOnMore: 0,
  alsoAt: [],
  pinned: false,
  orientationPinned: false,
})

/**
 * Two mate lanes under the anchor whose pair holds 5 kb of repeated sequence
 * without a ribbon, so the key row carries the repeat notice
 */
export async function repeatNoticeDisplay() {
  const withoutRibbon = new SimpleFeature({
    uniqueId: 'without',
    refName: 'ctgB',
    start: 100,
    end: 100,
    type: 'withoutRibbon',
    repeatBpWithoutRibbon: 5000,
    mateRepeatBpWithoutRibbon: 0,
    mate: {
      assemblyName: 'volvox_ins',
      refName: 'ctgC',
      start: 1100,
      end: 1100,
    },
  })
  const { display } = createDisplayWithSession({
    rpc: async (_name, args) => {
      const opts: unknown = args.opts
      return typeof opts === 'object' &&
        opts !== null &&
        'targetAssemblyName' in opts &&
        opts.targetAssemblyName === 'volvox_ins'
        ? { features: [withoutRibbon], ops: NO_OPS }
        : []
    },
  })
  // the harness's empty fetch would wipe features set before it lands
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures(
    [
      { assemblyName: 'volvox_random', refName: 'ctgB', start: 100 },
      { assemblyName: 'volvox_ins', refName: 'ctgC', start: 1100 },
    ].map(
      ({ assemblyName, refName, start }) =>
        new SimpleFeature({
          uniqueId: `${assemblyName}-record`,
          refName: 'ctgA',
          start: 100,
          end: 300,
          strand: 1,
          mate: { assemblyName, refName, start, end: start + 200 },
        }),
    ),
  )
  display.setLaneFrames(
    new Map([
      ['volvox_random', laneOn('ctgB', 200)],
      ['volvox_ins', laneOn('ctgC', 1200)],
    ]),
  )
  const specs = display.laneLinksFetchSpecs
  display.setLaneLinks(
    new Map(
      specs.map(({ lane, key }) => [
        lane,
        { key, ops: NO_OPS, links: [withoutRibbon] },
      ]),
    ),
    specs,
    display.anchorAssemblyName,
  )
  return display
}

/** one volvox_random record on ctgA:100-650, with a 50 bp deletion and a 60 bp insertion */
export function indelRecords() {
  const op = (length: number, code: number) => (length << 4) | code
  return {
    features: [
      new SimpleFeature({
        uniqueId: 'walk',
        refName: 'ctgA',
        start: 100,
        end: 650,
        strand: 1,
        mate: {
          assemblyName: 'volvox_random',
          refName: 'ctgB',
          start: 100,
          end: 660,
        },
      }),
    ],
    ops: new Map([
      [
        'walk',
        Uint32Array.of(
          op(100, CIGAR_M),
          op(50, CIGAR_D),
          op(200, CIGAR_M),
          op(60, CIGAR_I),
          op(200, CIGAR_M),
        ),
      ],
    ]),
  }
}

/** a canvas that only answers whether a point lies in the polygon last drawn */
export function polygonPickCtx(): PickCanvasLike {
  let pts: [number, number][] = []
  const inside = (x: number, y: number) => {
    let hit = false
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i]!
      const [xj, yj] = pts[j]!
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        hit = !hit
      }
    }
    return hit
  }
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    beginPath() {
      pts = []
    },
    closePath() {},
    moveTo(x: number, y: number) {
      pts.push([x, y])
    },
    lineTo(x: number, y: number) {
      pts.push([x, y])
    },
    bezierCurveTo(
      _a: number,
      _b: number,
      _c: number,
      _d: number,
      x: number,
      y: number,
    ) {
      pts.push([x, y])
    },
    fill() {},
    stroke() {},
    isPointInPath: inside,
  }
}
