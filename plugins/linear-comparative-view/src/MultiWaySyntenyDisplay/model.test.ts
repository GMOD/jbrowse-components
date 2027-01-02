import { parseCigar2 } from '@jbrowse/cigar-utils'
import { getConf, setConf } from '@jbrowse/core/configuration'
import { DEAL_COLOR_DIFFERENCE, colorDifference } from '@jbrowse/core/ui/colors'
import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'
import {
  SimpleFeature,
  getContainingTrack,
  getSession,
} from '@jbrowse/core/util'
import {
  NO_VALUE_LABEL,
  categoricalField,
} from '@jbrowse/core/util/categoricalField'
import { NO_CATEGORY_COLOR } from '@jbrowse/core/util/color'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { rampLutOf, stopsFromRampLut } from '@jbrowse/core/util/colorRamp'
import { takeSnackbarAction, testAssembly } from '@jbrowse/display-test-utils'
import { addMiddleware, getSnapshot } from '@jbrowse/mobx-state-tree'
import { FEATURE_NAME_FIELD } from '@jbrowse/plugin-features'
import {
  categoricalColor,
  declaredLanesOf,
  resolveCategoricalMode,
} from '@jbrowse/synteny-core'
import { autorun, observable, runInAction, when } from 'mobx'

import { KIND_BASE } from '../LinearSyntenyRPC/syntenyKinds.ts'
import { NO_OPS } from './alignmentOps.ts'
import { laneGenome } from './copyLane.ts'
import { featureWidgetOf } from './featureWidget.ts'
import { LaneGene } from './geneGlyph.ts'
import { decideLaneFrames, frameFromDecision } from './laneDecision.ts'
import {
  landLaneFetch,
  laneFetchAwaits,
  specsCoverMate,
  staleLaneSpecs,
} from './laneFetch.ts'
import { labelBoxTop } from './laneHeader.ts'
import { laneResetLabel } from './laneSelection.ts'
import { MIN_LANE_PITCH, MORE_LANES_NOTICE_PX } from './laneStack.ts'
import * as laneStage from './laneStage.ts'
import { laneHeaderMenuItems, lanesMenuItem } from './menus.ts'
import {
  SEQUENCE_BAR_PX,
  boxesKey,
  drawsSequenceBar,
  glyphsKey,
} from './multiwayGeometry.ts'
import { createDisplay, createDisplayWithSession } from './testEnv.ts'

import type { HeldLaneGenes, LaneFetchSpec } from './laneFetch.ts'
import type { MultiWaySyntenyDisplayModel } from './model.ts'
import type { Feature } from '@jbrowse/core/util'

const geneKeyOf = (display: MultiWaySyntenyDisplayModel) => {
  const scale = display.colorScales.find(s => s.id === 'genes')
  return scale?.kind === 'categorical' ? scale.entries : []
}

const namedGene = (
  uniqueId: string,
  name: string,
  start: number,
  end: number,
) =>
  new LaneGene(
    new SimpleFeature({
      uniqueId,
      name,
      refName: 'ctgA',
      start,
      end,
      type: 'gene',
    }),
  )

test('a ribbon color the validator refuses is a corner notice', () => {
  const display = createDisplay()
  expect(display.notices).toEqual([])
  setConf(display, ['ribbons', 'encoding', 'color'], {
    field: 'identity',
    scale: { domainMin: 1, domainMax: 0.5 },
  })
  expect(display.notices).toEqual([
    expect.stringMatching(/^ribbons\.encoding\.color\.scale\.domainMax: /),
  ])
})

test("the anchor lane writes the window's length as the view's header does", () => {
  const display = createDisplay()
  display.lgv.showRegions([
    { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 50_000 },
  ])
  expect(display.lgv.effectiveTotalBpDisplayStr).toBe('50Kbp')
  expect(display.laneHeaderRows.find(row => row.isAnchor)!.scale).toBe('50Kbp')
})

test('the text slot picks what a gene label prints, name-else-ID unset', () => {
  const display = createDisplay()
  const gene = new SimpleFeature({
    uniqueId: 'u1',
    refName: 'ctgA',
    start: 0,
    end: 10,
    id: 'gene-1',
    gene_name: 'ABC1',
  })
  expect(display.geneTextOf(gene)).toBe('gene-1')
  setConf(display, ['labels', 'name', 'field'], 'gene_name')
  expect(display.geneTextOf(gene)).toBe('ABC1')
  setConf(
    display,
    ['labels', 'name', 'field'],
    "jexl:get(feature,'gene_name') + '*'",
  )
  expect(display.geneTextOf(gene)).toBe('ABC1*')
  setConf(display, ['labels', 'name', 'field'], 'product')
  expect(display.geneTextOf(gene)).toBeUndefined()
})

test('a gene name field that does not compile draws no name, and the corner says so', () => {
  const display = createDisplay()
  setConf(display, ['labels', 'name', 'field'], "jexl:get(feature,'gene_name'")
  const gene = new SimpleFeature({
    uniqueId: 'u1',
    refName: 'ctgA',
    start: 0,
    end: 10,
    id: 'gene-1',
  })
  expect(display.geneTextOf(gene)).toBeUndefined()
  expect(() => display.laneGeneLabels('sans-serif')).not.toThrow()
  expect(display.notices).toEqual([expect.stringMatching(/^labels\.name: /)])
})

test.each([true, false])(
  'a lane fetch ranks isoforms by its gene track’s display settings (frozen: %s)',
  frozen => {
    const { display } = createDisplayWithSession({
      geneTracks: [
        {
          trackId: 'volvox_genes',
          assemblyNames: ['volvox'],
          frozen,
          displays: [
            {
              type: 'LinearFeatureDisplay',
              displayId: 'volvox_genes-LinearBasicDisplay',
              canonicalTranscriptTags: ['Ensembl'],
            },
          ],
          displayDefaults: { transcriptTypes: ['lnc_RNA'] },
        },
      ],
    })
    expect(display.laneGenesFetchSpecs[0]!.settings).toEqual({
      transcriptTypes: ['lnc_RNA'],
      canonicalTranscriptField: 'tag',
      canonicalTranscriptTags: ['Ensembl'],
      containerTypes: ['proteoform_orf'],
    })
  },
)

test('the lane fetch is part of loading only until it first lands', () => {
  const display = createDisplay()
  // the harness mounts no canvas; the paint half of loading is the mixin's
  display.markCanvasDrawn()
  const [anchor] = display.laneGenesFetchSpecs
  expect(anchor).toBeDefined()
  expect(display.displayPhase).toBe('loading')

  display.setLaneGenes(
    new Map([[anchor!.lane, { key: anchor!.key, genes: [] }]]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
  expect(display.displayPhase).toBe('ready')

  // the pan's refetch
  display.setLaneGenes(
    new Map([[anchor!.lane, { key: 'a-later-window', genes: [] }]]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
  expect(display.displayPhase).toBe('ready')
})

test('a spec list covers a mate lane when one of its specs is a mate lane', () => {
  const spec = (lane: string) => ({ lane, key: lane, assemblyName: lane })
  // an anchor without a gene track has no spec of its own
  expect(specsCoverMate([spec('peach')], 'grape')).toBe(true)
  expect(specsCoverMate([spec('grape')], 'grape')).toBe(false)
  expect(specsCoverMate([spec('grape'), spec('peach')], 'grape')).toBe(true)
  expect(specsCoverMate([], 'grape')).toBe(false)
})

test('the first landing that counts is the one covering a mate lane', () => {
  const display = createDisplay()
  const anchor = display.anchorAssemblyName
  const own = { lane: anchor, key: 'k', assemblyName: anchor }
  const mate = { lane: 'peach', key: 'k', assemblyName: 'peach' }
  display.setLaneGenes(new Map(), [own], anchor)
  expect(display.laneGenes.landedFor).toBeUndefined()
  display.setLaneGenes(new Map(), [own, mate], anchor)
  expect(display.laneGenes.landedFor).toBe(anchor)
  display.setLaneGenes(new Map(), [own], anchor)
  expect(display.laneGenes.landedFor).toBe(anchor)
})

test('a mate lane is awaited until a landing has answered every lane', () => {
  const display = createDisplay()
  const anchor = display.anchorAssemblyName
  const mate = { lane: 'peach', key: 'k', assemblyName: 'peach' }
  const moved = { ...mate, key: 'moved' }
  const awaits = (spec: LaneFetchSpec) =>
    laneFetchAwaits(display.laneGenes, [spec], anchor, false)
  const answers = ({ lane, key }: LaneFetchSpec) =>
    new Map([[lane, { key, genes: [] }]])
  display.setLaneGenes(answers(mate), [moved], anchor)
  expect(awaits(moved)).toBe(true)
  expect(awaits(mate)).toBe(false)
  display.setLaneGenes(answers(moved), [moved], anchor)
  expect(awaits(mate)).toBe(false)
})

test('a run landing after a re-anchor covers the anchor it was asked under', () => {
  const display = createDisplay()
  const specs = [{ lane: 'cacao', key: 'k', assemblyName: 'cacao' }]
  display.setLaneGenes(
    new Map([['cacao', { key: 'k', genes: [] }]]),
    specs,
    'grape',
  )
  expect(display.laneGenes.landedFor).toBe('grape')
  expect(laneFetchAwaits(display.laneGenes, specs, 'peach', false)).toBe(true)
  expect(laneFetchAwaits(display.laneGenes, specs, 'grape', false)).toBe(false)
})

test('a commit keeps only the lanes its specs still name', () => {
  const state = landLaneFetch(
    { held: new Map([['gone', { key: 'old' }]]), landed: true },
    new Map([['peach', { key: 'k' }]]),
    [{ lane: 'peach', key: 'k', assemblyName: 'peach' }],
    'grape',
  )
  expect([...state.held.keys()]).toEqual(['peach'])
})

test('a lane run landing after a re-anchor leaves the new anchor uncovered', async () => {
  const pair = (i: number, mate: string, anchor: string) =>
    new SimpleFeature({
      uniqueId: `${anchor}-g${i}`,
      name: `g${i}`,
      refName: 'ctgA',
      start: 100 + 150 * i,
      end: 160 + 150 * i,
      strand: 1,
      assemblyName: anchor,
      mate: {
        assemblyName: mate,
        refName: 'ctgA',
        start: 100 + 150 * i,
        end: 160 + 150 * i,
        name: `g${i}`,
      },
    })
  let phase = 'first'
  const held: ((features: unknown[]) => void)[] = []
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random'],
    geneTracks: [
      { trackId: 'volvox_genes', assemblyNames: ['volvox'] },
      { trackId: 'random_genes', assemblyNames: ['volvox_random'] },
    ],
    rpc: async (name, args) => {
      if (name === 'MultiWayGetFeatures') {
        return phase === 'first'
          ? [0, 1, 2, 3].map(i => pair(i, 'volvox_random', 'volvox'))
          : []
      }
      if (name !== 'MultiWayGetLaneGenes') {
        return []
      }
      const [region] = args.regions as { assemblyName: string }[]
      if (region!.assemblyName === 'volvox_random' && phase === 'first') {
        return new Promise(resolve => {
          held.push(resolve)
        })
      }
      return []
    },
  })
  await until(() => held.length > 0)
  phase = 'second'
  display.lgv.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox_random' },
  ])
  for (const resolve of held) {
    resolve([])
  }
  await when(() => display.laneGenes.landedFor !== undefined, {
    timeout: 5000,
  })
  expect(display.laneGenes.landedFor).toBe('volvox')

  display.setFeatures(
    [0, 1, 2, 3].map(i => pair(i, 'volvox', 'volvox_random')),
    'volvox_random',
  )
  await when(() => display.rowFrames.get('volvox') !== undefined, {
    timeout: 5000,
  })
  expect(display.awaitingDependentData).toBe(true)
})

// A current run's lane that rejects with "aborted" in its message (a dropped
// connection) is a failure: held as an empty success it was never refetched
// and showed no Retry.
test('a lane whose fetch rejects as aborted while current shows its failure', async () => {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random'],
    geneTracks: [{ trackId: 'volvox_genes', assemblyNames: ['volvox'] }],
    rpc: async name => {
      if (name === 'MultiWayGetFeatures') {
        return [
          new SimpleFeature({
            uniqueId: 'pair',
            refName: 'ctgA',
            start: 100,
            end: 700,
            strand: 1,
            assemblyName: 'volvox',
            mate: {
              assemblyName: 'volvox_random',
              refName: 'ctgA',
              start: 100,
              end: 700,
            },
          }),
        ]
      }
      if (name === 'MultiWayGetLaneGenes') {
        throw new Error('Connection aborted')
      }
      return []
    },
  })
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  await until(() => display.laneGenes.held.has('volvox'))
  expect(display.laneGenes.held.get('volvox')!.error).toBeInstanceOf(Error)
  expect(display.laneFetchErrors.size).toBeGreaterThan(0)
  consoleError.mockRestore()
})

test("a lane drops the genes its gene track's filter drops", async () => {
  const gene = (name: string, biotype: string, start: number) =>
    new SimpleFeature({
      uniqueId: name,
      name,
      type: 'gene',
      gene_biotype: biotype,
      refName: 'ctgA',
      start,
      end: start + 60,
      strand: 1,
    })
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random'],
    geneTracks: [
      {
        trackId: 'volvox_genes',
        assemblyNames: ['volvox'],
        frozen: true,
        displays: [
          {
            type: 'LinearBasicDisplay',
            filter: ["jexl:get(feature,'gene_biotype')=='protein_coding'"],
          },
        ],
      },
    ],
    rpc: async name =>
      name === 'MultiWayGetFeatures'
        ? [
            new SimpleFeature({
              uniqueId: 'pair',
              refName: 'ctgA',
              start: 100,
              end: 700,
              strand: 1,
              assemblyName: 'volvox',
              mate: {
                assemblyName: 'volvox_random',
                refName: 'ctgA',
                start: 100,
                end: 700,
              },
            }),
          ]
        : name === 'MultiWayGetLaneGenes'
          ? [gene('GSTM1', 'protein_coding', 100), gene('lnc', 'lncRNA', 300)]
          : [],
  })
  await until(() => display.laneGenes.held.get('volvox') !== undefined)
  expect(
    display.laneGenes.held.get('volvox')?.genes.map(g => g.feature.get('name')),
  ).toEqual(['GSTM1'])
})

test('a re-anchor waits for its lane links again', () => {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random', 'volvox_ins'],
    geneTracks: [],
  })
  const onto = (anchor: string, mates: [string, string]) => {
    display.lgv.setDisplayedRegions([
      { refName: 'ctgA', start: 0, end: 1000, assemblyName: anchor },
    ])
    display.setFeatures(
      mates.map(
        mate =>
          new SimpleFeature({
            uniqueId: `${anchor}-${mate}`,
            refName: 'ctgA',
            start: 100,
            end: 300,
            strand: 1,
            mate: { assemblyName: mate, refName: 'ctgB', start: 100, end: 300 },
          }),
      ),
      anchor,
    )
    display.setLaneFrames(
      new Map(mates.map(mate => [mate, decisionOn('ctgB', 200)])),
    )
    expect(display.laneLinksFetchSpecs).toHaveLength(1)
  }
  const land = () => {
    const [spec] = display.laneLinksFetchSpecs
    display.setLaneLinks(
      new Map([[spec!.lane, { key: spec!.key, links: [], ops: NO_OPS }]]),
      display.laneLinksFetchSpecs,
      display.anchorAssemblyName,
    )
  }

  onto('volvox', ['volvox_random', 'volvox_ins'])
  expect(display.awaitingDependentData).toBe(true)
  land()
  expect(display.awaitingDependentData).toBe(false)

  onto('volvox_random', ['volvox', 'volvox_ins'])
  expect(display.awaitingDependentData).toBe(true)
  land()
  expect(display.awaitingDependentData).toBe(false)
})

function displayAwaitingOneLaneLink() {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random', 'volvox_ins'],
    geneTracks: [],
  })
  display.lgv.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
  ])
  const mates = ['volvox_random', 'volvox_ins']
  display.setFeatures(
    mates.map(
      mate =>
        new SimpleFeature({
          uniqueId: mate,
          refName: 'ctgA',
          start: 100,
          end: 300,
          strand: 1,
          mate: { assemblyName: mate, refName: 'ctgB', start: 100, end: 300 },
        }),
    ),
    'volvox',
  )
  display.setLaneFrames(
    new Map(mates.map(mate => [mate, decisionOn('ctgB', 200)])),
  )
  const [spec] = display.laneLinksFetchSpecs
  const hold = (error?: Error) => {
    display.setLaneLinks(
      new Map([
        [spec!.lane, { key: spec!.key, links: [], ops: NO_OPS, error }],
      ]),
      display.laneLinksFetchSpecs,
      display.anchorAssemblyName,
    )
  }
  return { display, hold }
}

test('lane genes wait until every near-screen lane pair holds its ribbons', () => {
  const { display, hold } = displayAwaitingOneLaneLink()
  expect(display.laneLinksLanded).toBe(false)
  hold()
  expect(display.laneLinksLanded).toBe(true)
})

test('a filter field is not called unread before the lane pairs that may carry it land', () => {
  const { display, hold } = displayAwaitingOneLaneLink()
  setConf(display, ['ribbons', 'filter'], [{ field: 'noSuchField', gte: 0.5 }])
  expect(display.liveNotices).toEqual([])
  hold()
  expect(display.liveNotices).toHaveLength(1)
})

test('a lane pair whose ribbons failed lets lane genes go ahead', () => {
  const { display, hold } = displayAwaitingOneLaneLink()
  hold(new Error('ribbons failed'))
  expect(display.laneLinksLanded).toBe(true)
})

function framedMatesDisplay(
  geneTracks = ['volvox', ...MATES].map(assemblyName => ({
    trackId: `${assemblyName}_genes`,
    assemblyNames: [assemblyName],
  })),
) {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', ...MATES],
    geneTracks,
  })
  display.lgv.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
  ])
  display.setFeatures(
    MATES.map(mate => mateRecord(mate, mate)),
    'volvox',
  )
  display.setLaneFrames(
    new Map(MATES.map(mate => [mate, decisionOn('ctgB', 200)])),
  )
  const land = (answer: (key: string) => HeldLaneGenes = emptyGenes) => {
    display.setLaneGenes(
      new Map(
        display.laneGenesFetchSpecs.map(spec => [spec.lane, answer(spec.key)]),
      ),
      display.laneGenesFetchSpecs,
      display.anchorAssemblyName,
      display.laneGenesWindowSpecs,
    )
  }
  return { display, land }
}

const MATES = ['volvox_random', 'volvox_ins']
const emptyGenes = (key: string) => ({ key, genes: [] })

test('a lane scrolled away and back shows the genes it held for the same window', () => {
  const mates = MATES
  const { display, land } = framedMatesDisplay()
  display.setHeight(20)
  const asked = () => display.laneGenesFetchSpecs.map(spec => spec.lane)
  display.setScrollTop(1e9)
  expect(asked()).toContain('volvox_ins')
  land()
  const held = display.laneGenes.held.get('volvox_ins')

  display.setScrollTop(0)
  expect(asked()).not.toContain('volvox_ins')
  land()
  expect(display.laneGenes.held.get('volvox_ins')).toBe(held)

  display.setScrollTop(1e9)
  expect(
    display.laneGenesFetchSpecs.every(
      spec => display.laneGenes.held.get(spec.lane)?.key === spec.key,
    ),
  ).toBe(true)
  expect(display.laneGenes.held.get('volvox_ins')).toBe(held)

  display.setScrollTop(0)
  display.setLaneFrames(
    new Map(mates.map(mate => [mate, decisionOn('ctgA', 200)])),
  )
  land()
  expect(display.laneGenes.held.has('volvox_ins')).toBe(false)
})

test('a gene landing keeps a lane off the list only under its own lane spec', () => {
  const display = createDisplay()
  const kept = {
    lane: 'volvox_random',
    key: 'k',
    assemblyName: 'volvox_random',
  }
  display.setLaneGenes(
    new Map(MATES.map(lane => [lane, emptyGenes('k')])),
    [],
    'volvox',
    [kept],
  )
  expect([...display.laneGenes.held.keys()]).toEqual(['volvox_random'])
})

test.each([
  ['empty', emptyGenes],
  [
    'failed',
    (key: string) => ({ ...emptyGenes(key), error: new Error('503') }),
  ],
])(
  'a near lane keys its sequence only once its gene answer lands, %s',
  (_kind, answer) => {
    const { display, land } = framedMatesDisplay()
    const keyed = () => display.laneSequenceScales.map(scale => scale.id)
    expect(display.laneStack.lanes.filter(drawsSequenceBar)).toHaveLength(2)
    expect(keyed()).toEqual([])
    land(answer)
    expect(keyed()).toEqual(['lane-sequence'])
  },
)

test('lane links are asked for only between lanes the session holds', () => {
  const display = createDisplay()
  const nameless = (id: string, mateAssembly: string) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand: 1,
      mate: {
        assemblyName: mateAssembly,
        refName: 'ctgB',
        start: 100,
        end: 300,
      },
    })
  display.setFeatures([
    nameless('f1', 'volvox_random'),
    nameless('f2', 'sample#1#undeclared'),
    nameless('f3', 'volvox_random'),
  ])
  expect(display.laneFetchKinds.lanePairs).toBe(true)
  expect(display.rowAssemblies).toEqual([
    'volvox_random',
    'sample#1#undeclared',
  ])
  const decision = {
    refName: 'ctgB',
    flipped: false,
    rung: 1,
    pivotAnchor: { refName: 'ctgA', coord: 200 },
    pivotLaneBp: 200,
    pivotInHoleBp: 0,
    fitMin: 100,
    fitMax: 300,
    alsoOn: [],
    alsoOnMore: 0,
    alsoAt: [],
    pinned: false,
    orientationPinned: false,
  }
  display.setLaneFrames(
    new Map([
      ['volvox_random', decision],
      ['sample#1#undeclared', decision],
    ]),
  )
  expect([...display.rowFrames.values()].every(Boolean)).toBe(true)
  expect(display.laneLinksFetchSpecs).toEqual([])
  expect(display.pairLinks.has('volvox_random|sample#1#undeclared')).toBe(false)

  expect(display.unheldGutters).toEqual([])
  display.beginDescribingLanes(['sample#1#undeclared'])
  expect(display.unheldGutters).toEqual([])
  display.endDescribingLanes(['sample#1#undeclared'], {})
  expect(display.unheldGutters).toEqual([
    { y: expect.any(Number), labels: ['sample#1#undeclared'] },
  ])

  display.setFeatures([
    nameless('f1', 'volvox_random'),
    nameless('f2', 'volvox_ins'),
  ])
  display.setLaneFrames(
    new Map([
      ['volvox_random', decision],
      ['volvox_ins', decision],
    ]),
  )
  expect(
    display.laneLinksFetchSpecs.map(s => [s.assemblyName, s.lowerAssembly]),
  ).toEqual([['volvox_random', 'volvox_ins']])
})

test('the track menu ends with the stacked-synteny launcher under Launch', () => {
  const display = createDisplay()
  const items = display.trackMenuItems()
  expect(items.map(i => ('label' in i ? i.label : undefined))).toEqual([
    'Color by',
    'Opacity',
    'Show',
    'Lanes',
    'Advanced',
    'Launch',
  ])
  const launch = items.at(-1)
  const subMenu = launch && 'subMenu' in launch ? resolveSubMenu(launch) : []
  expect(subMenu.map(i => ('label' in i ? i.label : undefined))).toEqual([
    'Linear synteny view (visible region)...',
  ])
})

test('the key names the anchor lane genes a name-hashed color slot draws', () => {
  const display = createDisplay()
  setConf(display, ['encoding', 'color'], {
    value: "jexl:randomColor(get(feature,'name'))",
  })
  display.setLaneGenes(
    new Map([
      [
        'volvox',
        {
          key: display.laneGenesFetchSpecs[0]!.key,
          genes: [
            namedGene('g1', 'atpA', 100, 300),
            namedGene('g2', 'atpB', 400, 600),
          ],
        },
      ],
    ]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
  const entries = geneKeyOf(display)
  expect(entries.map(i => i.label)).toEqual(['atpA', 'atpB'])
  expect(new Set(entries.map(i => i.color)).size).toBe(2)
  expect(display.colorScales.map(s => s.id)).toEqual(['genes'])
  expect(display.hasLegendKey).toBe(true)
})

test('gene colors, as primate_orthologs paints by cluster, key in the floating legend whole, and the key row holds only the marks every lane draws', () => {
  const display = createDisplay()
  setConf(display, ['encoding', 'color'], {
    value: "jexl:randomColor(get(feature,'name'))",
  })
  display.setLaneGenes(
    new Map([
      [
        'volvox',
        {
          key: display.laneGenesFetchSpecs[0]!.key,
          genes: Array.from({ length: 30 }, (_, i) =>
            namedGene(`g${i}`, `gene${i}`, 100 + i * 20, 110 + i * 20),
          ),
        },
      ],
    ]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
  drawOneRibbon(display, 1)
  const genes = display.colorScales.find(scale => scale.id === 'genes')
  const geneLabels =
    genes?.kind === 'categorical' ? genes.entries.map(e => e.label) : []
  expect(geneLabels.length).toBeGreaterThan(0)
  expect(display.keyRowScales.map(scale => scale.id)).not.toContain('genes')
  const floating = display.legendSpec.sections.find(s => s.id === 'genes')
  expect(floating?.items.map(item => item.label)).toEqual(geneLabels)
  expect(display.legendSpec.sections.map(s => s.id)).toEqual(['genes'])
})

test('a flat color slot has nothing to key', () => {
  const display = createDisplay()
  setConf(display, ['ribbons', 'encoding', 'color'], { value: 'grey' })
  display.setLaneGenes(
    new Map([
      [
        'volvox',
        {
          key: display.laneGenesFetchSpecs[0]!.key,
          genes: [
            namedGene('g1', 'atpA', 100, 300),
            namedGene('g2', 'atpB', 400, 600),
          ],
        },
      ],
    ]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
  expect(geneKeyOf(display)).toEqual([])
  expect(display.hasLegendKey).toBe(false)
})

function anchorGenes(display: MultiWaySyntenyDisplayModel, genes: LaneGene[]) {
  display.setLaneGenes(
    new Map([['volvox', { key: display.laneGenesFetchSpecs[0]!.key, genes }]]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
}

function anchorGeneFills(display: MultiWaySyntenyDisplayModel) {
  const cell = display.laneGlyphCells.get('glyphs:0')
  return cell?.kind === 'glyphs'
    ? cell.data.hits.map(h => [h.feature.id(), h.fill?.css])
    : []
}

test('a color string paints through the channel, and unset is goldenrod', () => {
  const display = createDisplay()
  anchorGenes(display, [namedGene('g1', 'atpA', 100, 300)])
  expect(anchorGeneFills(display)).toEqual([['g1', 'goldenrod']])

  setConf(display, ['encoding', 'color'], {
    value: "jexl:feature.name == 'atpA' ? 'red' : 'blue'",
  })
  expect(display.geneColorField).toBeUndefined()
  expect(anchorGeneFills(display)).toEqual([['g1', 'red']])
})

test('cluster paints a gene by the group it carries', () => {
  const display = createDisplay()
  display.setFeatures([mateRecord('own1', 'volvox_random', 'gene1')])
  anchorGenes(display, [
    namedGene('g1', 'atpA', 120, 280),
    namedGene('g2', 'atpB', 500, 600),
  ])
  display.colorByField('cluster')
  expect(display.geneColorField).toBe('cluster')
  const field = categoricalField('cluster')
  expect(anchorGeneFills(display)).toEqual([
    ['g1', field.color('gene1')],
    ['g2', NO_CATEGORY_COLOR],
  ])
  expect(geneKeyOf(display).map(e => e.label)).toEqual([
    'gene1',
    NO_VALUE_LABEL,
  ])
})

test('a group takes one color whether the genes land before or after the boxes are painted', () => {
  const names = Array.from({ length: 14 }, (_, i) => `grp${i}`)
  const records = names.map(
    (name, i) =>
      new SimpleFeature({
        uniqueId: `r${i}`,
        name,
        refName: 'ctgA',
        start: 100 + i * 50,
        end: 140 + i * 50,
        strand: 1,
        mate: {
          assemblyName: 'volvox_random',
          refName: 'ctgA',
          start: 100 + i * 50,
          end: 140 + i * 50,
        },
      }),
  )
  // longest last, since a lane paints its longest gene first
  const genes = names.map((name, i) =>
    namedGene(`g${i}`, name, 100 + i * 50, 110 + i * 50 + i),
  )
  const fillsWith = (boxesFirst: boolean) => {
    const display = createDisplay()
    display.colorByField('cluster')
    display.setFeatures(records)
    if (boxesFirst) {
      expect(display.laneGlyphCells.size).toBeGreaterThan(0)
    }
    anchorGenes(display, genes)
    return new Map(anchorGeneFills(display) as [string, string][])
  }
  const boxesFirst = fillsWith(true)
  expect(boxesFirst.size).toBe(names.length)
  expect(boxesFirst).toEqual(fillsWith(false))
})

test('Default parks the field, and the field keeps its order', () => {
  const display = createDisplay()
  setConf(display, ['encoding', 'color'], {
    value: 'red',
    field: 'name',
    scale: { domain: ['atpA'] },
  })
  display.colorByField(undefined)
  expect(display.geneColorField).toBeUndefined()
  expect(display.geneColorSettings.color).toMatchObject({
    value: 'red',
    field: '',
  })
  expect(display.parkedColor).toMatchObject({
    field: 'name',
    scale: { domain: ['atpA'] },
  })
  display.colorByField('name')
  expect(display.geneColorSettings.color).toMatchObject({
    value: 'red',
    field: 'name',
    scale: { domain: ['atpA'] },
  })
  display.colorByField('strand')
  expect(display.geneColorSettings.color).toMatchObject({
    value: 'red',
    field: 'strand',
    scale: { domain: [] },
  })
})

test('Solid color... paints the kept constant and opens the picker; Default drops it', () => {
  const { display, session } = createDisplayWithSession()
  setConf(display, ['encoding', 'color'], { value: 'red', field: 'name' })
  expect(display.geneSolidColor).toBe('red')
  display.pickSolidColor()
  expect(display.geneColorField).toBeUndefined()
  expect(display.geneColorSettings.color).toMatchObject({
    value: 'red',
    field: '',
  })
  expect(session.queuedDialogs).toHaveLength(1)
  display.setColorValue('teal')
  expect(display.geneSolidColor).toBe('teal')
  display.pickDefaultColor()
  expect(display.geneSolidColor).toBeUndefined()
  expect(display.geneColorField).toBeUndefined()
  expect(display.parkedColor).toMatchObject({ field: 'name' })
})

test('Solid color... over a painting field paints the pick', () => {
  const { display } = createDisplayWithSession()
  setConf(display, ['encoding', 'color'], { field: 'strand' })
  display.pickSolidColor()
  display.setColorValue('teal')
  expect(display.geneColorField).toBeUndefined()
  expect(display.geneColorSettings.color).toMatchObject({
    value: 'teal',
    field: '',
  })
})

test('a jexl gene color is no constant', () => {
  const display = createDisplay()
  setConf(display, ['encoding', 'color', 'value'], "jexl:'red'")
  expect(display.geneSolidColor).toBeUndefined()
})

test('Name colors and keys a gene that carries only an ID by its ID', () => {
  const display = createDisplay()
  anchorGenes(display, [
    namedGene('g1', 'GSTT2', 100, 300),
    new LaneGene(
      new SimpleFeature({
        uniqueId: 'g2',
        id: 'GSTT2B',
        refName: 'ctgA',
        start: 400,
        end: 600,
        type: 'gene',
      }),
    ),
  ])
  display.colorByField(FEATURE_NAME_FIELD)
  const fills = anchorGeneFills(display).map(([, css]) => css)
  expect(new Set(fills).size).toBe(2)
  expect(geneKeyOf(display).map(e => e.label)).toEqual(['GSTT2', 'GSTT2B'])
  expect(display.colorScales.find(s => s.id === 'genes')?.title).toBe(
    'Gene name',
  )
})

test('a color field only the transcripts carry paints and keys their genes by it', () => {
  const display = createDisplay()
  const aggregated = (id: string, start: number, biotype: string, score = 0) =>
    new LaneGene(
      new SimpleFeature({
        uniqueId: id,
        refName: 'ctgA',
        start,
        end: start + 200,
        type: 'gene',
        name: id,
        subfeatures: [
          {
            uniqueId: `${id}-t`,
            refName: 'ctgA',
            start,
            end: start + 200,
            type: 'mRNA',
            name: `${id}-201`,
            transcriptType: biotype,
            level: score,
            subfeatures: [
              {
                uniqueId: `${id}-c`,
                refName: 'ctgA',
                start,
                end: start + 200,
                type: 'CDS',
              },
            ],
          },
        ],
      }),
    )
  anchorGenes(display, [
    aggregated('g1', 100, 'protein_coding', 0),
    aggregated('g2', 400, 'lncRNA', 10),
  ])
  display.colorByField('transcriptType')
  expect(new Set(anchorGeneFills(display).map(([, css]) => css)).size).toBe(2)
  expect(geneKeyOf(display).map(e => e.label)).toEqual([
    'lncRNA',
    'protein_coding',
  ])

  // the gene's own value wins, so one name colors its orthologs alike
  display.colorByField(FEATURE_NAME_FIELD)
  expect(geneKeyOf(display).map(e => e.label)).toEqual(['g1', 'g2'])

  setConf(display, ['encoding', 'color'], {
    field: 'level',
    scale: { type: 'linear', range: ['black', 'white'] },
  })
  expect(
    anchorGeneFills(display).map(([, css]) => cssColorToABGR(css!)),
  ).toEqual(['black', 'white'].map(cssColorToABGR))
})

test('the genes on screen, colored by name, take colors that read apart', () => {
  const display = createDisplay()
  const names = [
    'CABIN1',
    'DDT',
    'DDTL',
    'GSTT1',
    'GSTT2',
    'GSTT2B',
    'GSTT3P',
    'GSTT4',
    'LOC100652871',
    'LOC105372959',
  ]
  display.colorByField(FEATURE_NAME_FIELD)
  anchorGenes(
    display,
    Array.from({ length: 60 }, (_, i) =>
      namedGene(`seen${i}`, `SEEN${i}`, i * 10, i * 10 + 5),
    ),
  )
  expect(anchorGeneFills(display)).toHaveLength(60)
  anchorGenes(
    display,
    names.map((name, i) => namedGene(`g${i}`, name, i * 100, i * 100 + 50)),
  )
  const fills = anchorGeneFills(display).map(([, css]) => css!)
  expect(fills).toHaveLength(names.length)
  for (const [i, a] of fills.entries()) {
    for (const b of fills.slice(i + 1)) {
      expect(colorDifference(a, b)).toBeGreaterThanOrEqual(
        DEAL_COLOR_DIFFERENCE,
      )
    }
  }
})

test('named boxes landing before their genes take colors that read apart', () => {
  const display = createDisplay()
  const names = ['DDT', 'GSTT1', 'GSTT2', 'GSTT2B', 'GSTT3P', 'GSTT4']
  display.colorByField(FEATURE_NAME_FIELD)
  anchorGenes(
    display,
    Array.from({ length: 60 }, (_, i) =>
      namedGene(`seen${i}`, `SEEN${i}`, i * 10, i * 10 + 5),
    ),
  )
  expect(anchorGeneFills(display)).toHaveLength(60)
  anchorGenes(display, [])
  const records = names.map((name, i) =>
    mateRecord(`r${i}`, 'volvox_random', name),
  )
  display.setFeatures(records)
  const boxFills = records
    .map(feature => ({ feature }))
    .map(record => display.boxColors.fill(record, undefined).css)
  for (const [i, a] of boxFills.entries()) {
    for (const b of boxFills.slice(i + 1)) {
      expect(colorDifference(a, b)).toBeGreaterThanOrEqual(
        DEAL_COLOR_DIFFERENCE,
      )
    }
  }
  anchorGenes(
    display,
    names.map((name, i) => namedGene(`g${i}`, name, i * 100, i * 100 + 50)),
  )
  expect(anchorGeneFills(display).map(([, css]) => css)).toEqual(boxFills)
})

test('gene names the hash puts on one color each take their own', () => {
  const display = createDisplay()
  anchorGenes(display, [
    namedGene('g1', 'protein_coding', 100, 300),
    namedGene('g2', 'snRNA', 400, 600),
    namedGene('g3', 'TEC', 700, 900),
  ])
  display.colorByField('name')
  const fills = anchorGeneFills(display).map(([, css]) => css)
  expect(fills).toHaveLength(3)
  expect(new Set(fills).size).toBe(3)
})

test('a ribbon color pick keeps the ramp the config declares', () => {
  const display = createDisplay()
  setConf(display, ['ribbons', 'encoding', 'color'], {
    field: 'identity',
    scale: {
      scheme: 'magma',
      reverse: true,
      domainMin: 90,
      domainMax: 100,
      domainMid: 95,
    },
  })
  const ramp = {
    scheme: 'magma',
    reverse: true,
    domainMin: 90,
    domainMax: 100,
    domainMid: 95,
  }
  display.setRibbonColorField('identity')
  expect(display.ribbonPaint).toMatchObject(ramp)
  display.setRibbonColorValue('red')
  display.setRibbonColorField('identity')
  expect(display.ribbonPaint).toMatchObject(ramp)
})

function drawOneRibbon(
  display: ReturnType<typeof createDisplay>,
  strand: number,
) {
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'one',
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 300,
      },
    }),
  ])
  display.setLaneFrames(new Map([['volvox_random', decisionOn('ctgB', 200)]]))
}

test('the ribbon key lists only the orientations a ribbon draws, and nothing where none is drawn', () => {
  const display = createDisplay()
  const ribbonLabels = () =>
    display.colorScales
      .filter(scale => scale.id === 'ribbons')
      .flatMap(scale =>
        scale.kind === 'categorical' ? scale.entries.map(e => e.label) : [],
      )
  expect(ribbonLabels()).toEqual([])
  drawOneRibbon(display, 1)
  expect(ribbonLabels()).toEqual(['Same direction'])
  drawOneRibbon(display, -1)
  expect(ribbonLabels()).toEqual(['Inverted'])
})

test('the ribbon key gains a color drawn past the screen once a pan to it settles, and not before', async () => {
  const [upper, lower] = ['volvox_random', 'volvox_ins'] as const
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', upper, lower],
    geneTracks: [],
  })
  const { lgv } = display
  lgv.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 50_000, assemblyName: 'volvox' },
  ])
  lgv.zoomTo(1)
  lgv.scrollTo(10_000)
  lgv.settleCoarseBlocks()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  const record = (
    uniqueId: string,
    [from, to]: [string, string],
    [start, end, strand]: [number, number, number],
  ) => {
    const refNameOf = (name: string) => (name === 'volvox' ? 'ctgA' : 'ctgB')
    return new SimpleFeature({
      uniqueId,
      assemblyName: from,
      refName: refNameOf(from),
      start,
      end,
      strand,
      mate: { assemblyName: to, refName: refNameOf(to), start, end },
    })
  }
  display.setFeatures(
    [upper, lower].map(lane =>
      record(lane, ['volvox', lane], [10_100, 11_500, 1]),
    ),
  )
  await when(() => display.laneLinksFetchSpecs.length > 0, { timeout: 5000 })
  const [spec] = display.laneLinksFetchSpecs
  display.setLaneLinks(
    new Map([
      [
        spec!.lane,
        {
          key: spec!.key,
          ops: NO_OPS,
          links: [
            record('same', [upper, lower], [10_100, 10_700, 1]),
            record('inverted', [upper, lower], [11_200, 11_500, -1]),
          ],
        },
      ],
    ]),
    display.laneLinksFetchSpecs,
    display.anchorAssemblyName,
  )
  const labels = () =>
    display.keyRowScales
      .filter(scale => scale.id === 'ribbons')
      .flatMap(scale =>
        scale.kind === 'categorical' ? scale.entries.map(e => e.label) : [],
      )
  const same = 'Same direction'
  const linkCount = () => {
    const cell = display.ribbonGeometry.cells.get('ribbons:1')
    return cell?.kind === 'ribbons' ? cell.data.instanceCount : 0
  }
  expect(linkCount()).toBe(2)
  expect(labels()).toEqual([same])

  lgv.horizontalScroll(600)
  expect(labels()).toEqual([same])
  lgv.settleCoarseBlocks()
  await when(() => display.viewMap.offset === 0, { timeout: 5000 })
  expect(linkCount()).toBe(2)
  expect(labels()).toEqual([same, 'Inverted'])
})

test('genes and ribbons painted by one field in the same colors key once, under the field', () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: {
      type: 'MCScanBlocksAdapter',
      attributeColumns: ['pangene'],
    },
    rpc: () => new Promise(() => {}),
  })
  const color = {
    field: 'pangene',
    scale: { domain: ['core', 'dispensable'], range: ['#b8c4d0', '#e6550d'] },
  }
  setConf(display, ['encoding', 'color'], color)
  setConf(display, ['ribbons', 'encoding', 'color'], color)
  display.setLaneGenes(
    new Map([
      [
        'volvox',
        {
          key: display.laneGenesFetchSpecs[0]!.key,
          genes: ['core', 'dispensable'].map(
            (pangene, i) =>
              new LaneGene(
                new SimpleFeature({
                  uniqueId: `g${i}`,
                  name: `gene${i}`,
                  refName: 'ctgA',
                  start: 100 + i * 200,
                  end: 200 + i * 200,
                  type: 'gene',
                  pangene,
                }),
              ),
          ),
        },
      ],
    ]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'one',
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand: 1,
      pangene: 'core',
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 300,
      },
    }),
  ])
  display.setLaneFrames(new Map([['volvox_random', decisionOn('ctgB', 200)]]))
  expect(display.ribbonInk.colors.size).toBeGreaterThan(0)
  expect(display.colorScales.map(s => s.id)).not.toContain('ribbons')
  const genes = display.colorScales.find(s => s.id === 'genes')
  expect(genes?.title).toBe('pangene')
  expect(
    genes?.kind === 'categorical' ? genes.entries.map(e => e.value) : [],
  ).toEqual(['core', 'dispensable'])
})

test('genes painted by strand keep their own key beside the orientation ribbons, which stay in the key row', () => {
  const display = createDisplay()
  setConf(display, ['encoding', 'color'], {
    field: 'strand',
    scale: { domain: ['1', '-1'], range: ['#d62728', '#1f77b4'] },
  })
  display.setLaneGenes(
    new Map([
      [
        'volvox',
        {
          key: display.laneGenesFetchSpecs[0]!.key,
          genes: [1, -1].map(
            (strand, i) =>
              new LaneGene(
                new SimpleFeature({
                  uniqueId: `g${i}`,
                  name: `gene${i}`,
                  refName: 'ctgA',
                  start: 100 + i * 300,
                  end: 300 + i * 300,
                  strand,
                  type: 'gene',
                }),
              ),
          ),
        },
      ],
    ]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
  drawOneRibbon(display, 1)
  expect(display.colorScales.map(s => s.id)).toEqual(
    expect.arrayContaining(['genes', 'ribbons']),
  )
  expect(display.keyRowScales.map(s => s.id)).toContain('ribbons')
})

test('a graph source keys its ribbons by the graph nodes they share, not by orientation', () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type: 'BatchingGraphAdapter' },
    rpc: () => new Promise(() => {}),
  })
  const ribbonLabels = () =>
    display.colorScales
      .filter(scale => scale.id === 'ribbons')
      .flatMap(scale =>
        scale.kind === 'categorical' ? scale.entries.map(e => e.label) : [],
      )
  drawOneRibbon(display, 1)
  expect(ribbonLabels()).toEqual(['Same graph node as lane above'])
  drawOneRibbon(display, -1)
  expect(ribbonLabels()).toEqual(['Same graph node, inverted'])
})

test('a window no lane places says so only on records fetched for it, with no lane placed however many are hidden, and not after a failed fetch', () => {
  const display = createDisplay()
  const note = () => display.noLanesNote?.text
  const commit = (features: Feature[]) => {
    display.commitFetchResult(() => {
      display.setFeatures(features)
    }, display.currentFetchKey!)
  }
  expect(note()).toBeUndefined()
  commit([])
  expect(note()).toBe('No genome has sequence placed in this window')

  display.lgv.zoomTo(display.lgv.bpPerPx / 2)
  expect(display.currentFetchKey).not.toEqual(display.loadedFetchKey)
  expect(note()).toBeUndefined()

  commit([])
  expect(note()).toBe('No genome has sequence placed in this window')
  display.setError(new Error('the walk file could not be read'))
  expect(note()).toBeUndefined()
  display.setError(undefined)

  drawOneRibbon(display, 1)
  commit(display.features)
  expect(note()).toBeUndefined()
  display.hideLane('volvox_random')
  expect(display.rowAssemblies).toEqual([])
  expect(note()).toBeUndefined()
})

test('a source declaring its lanes says no lane is placed over the lanes its track names, and nothing once a choice narrows the fetch', () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
    rpc: () => new Promise(() => {}),
  })
  const commitNothing = () => {
    display.commitFetchResult(() => {
      display.setFeatures([])
    }, display.currentFetchKey!)
  }
  expect(display.laneSelection).toEqual(['volvox_random'])
  commitNothing()
  expect(display.noLanesNote?.text).toBe(
    "None of this track's 1 genome has sequence placed in this window",
  )

  display.setSelectedLanes(['volvox_random'])
  commitNothing()
  expect(display.noLanesNote).toBeUndefined()
})

test("a source declaring its lanes counts the track's lanes in the no-lane line, since the file may hold others placed here", () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
    trackAssemblyNames: ['volvox', 'HG00097.1', 'HG00099.1'],
    rpc: () => new Promise(() => {}),
  })
  display.commitFetchResult(() => {
    display.setFeatures([])
  }, display.currentFetchKey!)
  expect(display.noLanesNote?.text).toBe(
    "None of this track's 2 genomes has sequence placed in this window",
  )
})

test('the strand ribbon mode adds its own section', () => {
  const display = createDisplay()
  setConf(display, ['encoding', 'color'], {
    value: "jexl:randomColor(get(feature,'name'))",
  })
  display.setLaneGenes(
    new Map([
      [
        'volvox',
        {
          key: display.laneGenesFetchSpecs[0]!.key,
          genes: [
            namedGene('g1', 'atpA', 100, 300),
            namedGene('g2', 'atpB', 400, 600),
          ],
        },
      ],
    ]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
  drawOneRibbon(display, 1)
  expect(display.colorScales.map(s => s.id)).toEqual([
    'genes',
    'ribbons',
    'lane-sequence',
  ])

  display.setRibbonColorValue('grey')
  expect(display.colorScales.map(s => s.id)).toEqual(['genes', 'lane-sequence'])
})

test('ribbons color by strand until the setting names a field or a color', () => {
  const display = createDisplay()
  expect(display.ribbonColorField).toBe('strand')

  display.setRibbonColorField('mapq')
  display.setRibbonColorField(undefined)
  expect(display.ribbonColorField).toBe('strand')

  setConf(display, ['ribbons', 'encoding', 'color'], { value: 'red' })
  expect(display.ribbonColorField).toBeUndefined()
  expect(display.ribbonColor).toBe('red')
})

test('a ribbons.filter field no ribbon carries is in the notices', () => {
  const display = createDisplay()
  setConf(display, ['ribbons', 'filter'], [{ field: 'noSuchField', gte: 0.5 }])
  expect(display.notices).toEqual([])
  drawOneRibbon(display, 1)
  expect(display.notices).toEqual([
    'The filter tests "noSuchField", which no loaded ribbon carries, so it hides every ribbon. Check the field name, or remove the entry.',
  ])
  setConf(
    display,
    ['ribbons', 'filter'],
    [
      { field: 'length', gte: 100 },
      { field: 'strand', equal: 1 },
    ],
  )
  expect(display.notices).toEqual([])
})

test('Hide unlabelled rows belongs to the field it was ticked under', () => {
  const display = createDisplay()
  display.setRibbonColorField('group')
  display.setHideUnlabelled(true)
  display.setRibbonColorField('group')
  expect(display.hideUnlabelled).toBe(true)
  display.setRibbonColorField('family')
  expect(display.hideUnlabelled).toBe(false)
  expect(display.ribbonFilter).toEqual([])
})

test('Hide unlabelled rows is a ribbons.filter entry, and a color pick leaves the rest of the list', () => {
  const display = createDisplay()
  setConf(display, ['ribbons', 'filter'], [{ field: 'identity', gte: 0.9 }])
  display.setRibbonColorField('group')
  display.setHideUnlabelled(true)
  expect(display.ribbonFilter).toEqual([
    { field: 'identity', gte: 0.9 },
    { field: 'group', valid: true },
  ])
  display.setRibbonColorValue('red')
  expect(display.ribbonFilter).toEqual([{ field: 'identity', gte: 0.9 }])
})

test('the drawing toggles write the slots the display reads back', () => {
  const display = createDisplay()
  expect(display.interpolate).toBe('linear')
  expect(display.showLaneTicks).toBe(true)

  display.setInterpolate('bump')
  display.setShowLaneTicks(false)
  expect(display.interpolate).toBe('bump')
  expect(display.showLaneTicks).toBe(false)
})

describe('the anchor lane pair stays ordered', () => {
  function withGroup() {
    const display = createDisplay()
    display.setFeatures([
      new SimpleFeature({
        uniqueId: 'f1',
        name: 'gene1',
        refName: 'ctgA',
        start: 100,
        end: 300,
        strand: 1,
        mate: {
          assemblyName: 'volvox_random',
          refName: 'ctgB',
          start: 100,
          end: 300,
        },
      }),
    ])
    return display
  }

  function spanOf(display: ReturnType<typeof withGroup>) {
    const view = display.lgv
    const group = display.groups[0]!
    const { refName, start, end } = group.anchor
    const px = (coord: number) =>
      view.bpToPx({ refName, coord })!.offsetPx - view.offsetPx
    return {
      span: laneStage
        .anchorSpansOn(display.anchorStage, display.visibleGroups)
        .get(group.key)!,
      atStart: px(start),
      atEnd: px(end),
    }
  }

  test('forward, the anchor start is the left end', () => {
    const { span, atStart, atEnd } = spanOf(withGroup())
    expect(span).toEqual([atStart, atEnd])
    expect(span[0]).toBeLessThan(span[1])
  })

  test('reversed, the anchor start is the RIGHT end', () => {
    const display = withGroup()
    display.lgv.setDisplayedRegions([
      {
        refName: 'ctgA',
        start: 0,
        end: 1000,
        assemblyName: 'volvox',
        reversed: true,
      },
    ])
    const { span, atStart, atEnd } = spanOf(display)
    expect(span).toEqual([atStart, atEnd])
    expect(span[0]).toBeGreaterThan(span[1])
  })
})

test('re-anchoring offers an undo that puts the view back where it was', async () => {
  const { display, session } = createDisplayWithSession()
  const view = display.lgv
  const windowOf = () => ({
    regions: view.displayedRegions.map(r => ({ ...r })),
    start: view.windowStartBp,
    width: view.windowWidthBp,
  })
  const before = windowOf()
  display.reanchor('volvox', 'ctgA:1-100')
  for (let i = 0; i < 50 && !session.notifications.length; i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  expect(session.notifications.at(-1)?.message).toBe('Re-anchored on volvox')
  expect(windowOf()).not.toEqual(before)
  takeSnackbarAction(session, 'Undo')
  expect(windowOf()).toEqual(before)
})

test('re-anchoring on a lane drawn [rev] reverses the view', async () => {
  const { display, session } = createDisplayWithSession()
  display.reanchor('volvox_random', 'ctgA:1..100[rev]')
  for (let i = 0; i < 50 && !session.notifications.length; i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  expect(display.lgv.displayedRegionsOrientation).toBe('reversed')
})

test('re-anchoring under a lane selection keeps the outgoing anchor drawn', async () => {
  const { display, session } = createDisplayWithSession()
  display.setSelectedLanes(['volvox_random'])
  display.reanchor('volvox_random', 'ctgA:1-100')
  for (let i = 0; i < 50 && !session.notifications.length; i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  expect(session.notifications.at(-1)?.message).toBe(
    'Re-anchored on volvox_random',
  )
  expect(display.laneChoice).toEqual(['volvox_random', 'volvox'])
})

test('with every lane drawn, re-anchoring writes no selection', async () => {
  const { display, session } = createDisplayWithSession()
  display.reanchor('volvox_random', 'ctgA:1-100')
  for (let i = 0; i < 50 && !session.notifications.length; i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  expect(session.notifications).toHaveLength(1)
  expect(display.laneChoice).toEqual([])
})

test('re-anchoring unhides the outgoing anchor', async () => {
  const { display, session } = createDisplayWithSession()
  display.hideLane('volvox')
  display.reanchor('volvox_random', 'ctgA:1-100')
  for (let i = 0; i < 50 && !session.notifications.length; i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  expect(session.notifications.at(-1)?.message).toBe(
    'Re-anchored on volvox_random',
  )
  expect(display.hiddenLanes).toEqual([])
})

test('a ribbon click holds its key until a click on empty canvas', () => {
  const display = createDisplay()
  const feature = new SimpleFeature({
    uniqueId: 'f1',
    refName: 'ctgA',
    start: 100,
    end: 300,
  })
  display.setHoverTarget({
    label: 'link',
    feature,
    linkId: 'f1',
    trackId: 'multiway_track',
  })
  display.selectHovered()
  expect(display.clickedTarget).toEqual({ groupKey: undefined, linkId: 'f1' })

  display.setHoverTarget(undefined)
  expect(display.clickedTarget?.linkId).toBe('f1')

  display.selectHovered()
  expect(display.clickedTarget).toBeUndefined()

  // the click's own widget resizes the view, and that refetches
  display.setHoverTarget({
    label: 'g',
    feature,
    groupKey: 'g1',
    trackId: 'multiway_track',
  })
  display.selectHovered()
  display.setFeatures([])
  expect(display.clickedTarget).toEqual({ groupKey: 'g1', linkId: undefined })
})

describe('the lane stack scrolls once lanes would crush', () => {
  const MATES = 20
  function stageManyMates(display: ReturnType<typeof createDisplay>) {
    display.setFeatures(
      Array.from(
        { length: MATES },
        (_, i) =>
          new SimpleFeature({
            uniqueId: `m${i}`,
            name: 'gene1',
            refName: 'ctgA',
            start: 100,
            end: 300,
            strand: 1,
            mate: {
              assemblyName: `mate${i}`,
              refName: 'ctgB',
              start: 100,
              end: 300,
            },
          }),
      ),
    )
    display.setSelectedLanes(
      Array.from({ length: MATES }, (_, i) => `mate${i}`),
    )
  }

  test('scrollableHeight is 0 until the floor engages, then the shortfall', () => {
    const display = createDisplay()
    expect(display.scrollableHeight).toBe(0)
    stageManyMates(display)
    const pitch = MIN_LANE_PITCH + display.geneLabelPx
    const content = display.keyBandPx + (MATES + 1) * pitch
    expect(display.scrollContentHeight).toBe(content)
    expect(display.scrollableHeight).toBe(content - display.height)
  })

  test('setScrollTop clamps into the scrollable range', () => {
    const display = createDisplay()
    stageManyMates(display)
    display.setScrollTop(1e6)
    expect(display.scrollTop).toBe(display.scrollableHeight)
    display.setScrollTop(-5)
    expect(display.scrollTop).toBe(0)
  })

  test('the key takes fixed lines above the anchor lane that no lane header enters, whatever the lanes draw', () => {
    const display = createDisplay()
    stageManyMates(display)
    const { keyRows, keyBandPx } = display
    expect(keyRows).toBeGreaterThan(0)
    for (const row of display.laneHeaderRows) {
      expect(labelBoxTop(row.y)).toBeGreaterThanOrEqual(keyBandPx)
    }
    display.setLaneFrames(new Map([['mate0', decisionOn('ctgB', 200)]]))
    expect(display.keyBandPx).toBe(keyBandPx)
    display.setShowLegend(false)
    expect(display.keyBandPx).toBe(0)
  })

  test('the render state carries the scroll and hitTest undoes it', () => {
    const display = createDisplay()
    stageManyMates(display)
    display.setLaneFrames(
      new Map([
        [
          'mate0',
          {
            refName: 'ctgB',
            flipped: false,
            rung: 1,
            pivotAnchor: { refName: 'ctgA', coord: 200 },
            pivotLaneBp: 200,
            pivotInHoleBp: 0,
            fitMin: 100,
            fitMax: 300,
            alsoOn: [],
            alsoOnMore: 0,
            alsoAt: [],
            pinned: false,
            orientationPinned: false,
          },
        ],
      ]),
    )
    const { lanes, glyphHeight } = display.laneStack
    const lane = lanes.find(l => l.assemblyName === 'mate0')!
    const [x1, x2] = lane.placements.get('gene1')!.spans[0]!
    const x = (x1 + x2) / 2
    const yContent = lane.glyphTop + glyphHeight / 2
    expect(display.hitTest(x, yContent)?.groupKey).toBe('gene1')

    display.setScrollTop(100)
    expect(display.renderState.scrollTopPx).toBe(100)
    expect(display.hitTest(x, yContent - 100)?.groupKey).toBe('gene1')
    expect(display.hitTest(x, yContent)).toBeUndefined()
  })

  test('a right-click on a lane glyph offers its place on the lane genome', () => {
    const display = createDisplay()
    stageManyMates(display)
    display.setLaneFrames(
      new Map([
        [
          'mate0',
          {
            refName: 'ctgB',
            flipped: false,
            rung: 1,
            pivotAnchor: { refName: 'ctgA', coord: 200 },
            pivotLaneBp: 200,
            pivotInHoleBp: 0,
            fitMin: 100,
            fitMax: 300,
            alsoOn: [],
            alsoOnMore: 0,
            alsoAt: [],
            pinned: false,
            orientationPinned: false,
          },
        ],
      ]),
    )
    const { lanes, glyphHeight } = display.laneStack
    const lane = lanes.find(l => l.assemblyName === 'mate0')!
    const [x1, x2] = lane.placements.get('gene1')!.spans[0]!
    const target = display.hitTest(
      (x1 + x2) / 2,
      lane.glyphTop + glyphHeight / 2,
    )
    expect(target?.loci).toEqual([
      expect.objectContaining({ assemblyName: 'mate0', refName: 'ctgB' }),
    ])

    display.openContextMenu({ clientX: 0, clientY: 0, target: target! })
    const labels = () =>
      display
        .contextMenuItems()
        .map(item => ('label' in item ? item.label : ''))
    expect(labels()).toEqual(['Open feature details'])
    const held = jest
      .spyOn(getSession(display).assemblyManager, 'has')
      .mockReturnValue(true)
    expect(labels()).toEqual([
      'Open feature details',
      expect.stringMatching(/^Open .* at gene1$/),
      expect.stringMatching(/^Re-anchor on .* at gene1$/),
    ])
    held.mockRestore()

    const [anchor] = lanes
    const [a1, a2] = anchor!.placements.get('gene1')!.spans[0]!
    const ribbon = display.hitTest(
      (a1 + a2 + x1 + x2) / 4,
      (anchor!.glyphTop + glyphHeight + lane.layerTop) / 2,
    )
    expect(ribbon?.loci?.map(l => l.assemblyName)).toEqual([
      anchor!.assemblyName,
      'mate0',
    ])
    expect(ribbon?.label.split('\n').slice(0, 2)).toEqual([
      expect.stringContaining(anchor!.label),
      expect.stringContaining(lane.label),
    ])
  })
})

test('a selection lights the chrome and leaves the lane glyph cells alone', () => {
  const { display, session } = createDisplayWithSession()
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'own1',
      name: 'gene1',
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand: 1,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 300,
      },
    }),
  ])
  // keep the computed hot: outside a reaction each read re-evaluates it
  const stop = autorun(() => display.laneGlyphCells)
  const before = display.laneGlyphCells
  session.setSelection(display.features[0]!, 'some-other-track')
  expect(display.selectionInk).toEqual([])
  expect(display.laneGlyphCells).toBe(before)

  session.setSelection(
    display.features[0]!,
    display.parentTrack.configuration.trackId,
  )
  expect(display.selectionInk).not.toEqual([])
  expect(display.laneGlyphCells).toBe(before)

  const [box] = display.laneStack.lanes.flatMap((_lane, row) => {
    const cell = display.laneGlyphCells.get(boxesKey(row))
    return cell?.kind === 'glyphs' ? cell.data.hits : []
  })
  expect(
    display.hitTest(
      (box!.x1 + box!.x2) / 2 + display.viewMap.offset,
      (box!.y1 + box!.y2) / 2 - display.scrollTop,
    )?.trackId,
  ).toBe(display.parentTrack.configuration.trackId)
  stop()
})

test('an anchor record with a mate opens the synteny feature panel, and a lane gene or lane-pair record the default one', () => {
  const gene = { uniqueId: 'g', refName: 'ctgA', start: 100, end: 300 }
  const mate = { assemblyName: 'volvox_random', ...gene, refName: 'ctgB' }
  const isAnchor = (assemblyName: string) => assemblyName === 'volvox'
  const widgetOf = (data: object) =>
    featureWidgetOf(new SimpleFeature({ ...gene, ...data }), isAnchor)?.type
  expect(widgetOf({ mate })).toBe('SyntenyFeatureWidget')
  expect(widgetOf({ mate, assemblyName: 'volvox' })).toBe(
    'SyntenyFeatureWidget',
  )
  expect(widgetOf({ mate, assemblyName: 'volvox_ins' })).toBeUndefined()
  expect(widgetOf({})).toBeUndefined()
})

test('the Opacity slider writes the ribbons constant, and under a fade its most opaque end', () => {
  const display = createDisplay()
  expect(display.opacityLevel).toBe(display.defaultOpacity)
  display.setOpacity(0.6)
  expect(display.ribbonOpacity).toMatchObject({ value: 0.6 })
  expect(display.opacityLevel).toBe(0.6)

  setConf(display, ['ribbons', 'encoding', 'opacity'], {
    field: 'identity',
    scale: { range: ['0.2', '0.4'] },
  })
  display.setOpacity(0.8)
  expect(display.opacityLevel).toBeCloseTo(0.8)
  expect(display.ribbonOpacity).toMatchObject({ field: 'identity' })
})

test('two lanes whose gene tracks share an id select, ink and name their own gene', async () => {
  const geneOf = (name: string) =>
    new SimpleFeature({
      uniqueId: 'ctgA-0',
      name,
      type: 'gene',
      refName: 'ctgA',
      start: 300,
      end: 500,
      strand: 1,
    })
  const { display, session } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random'],
    geneTracks: [
      { trackId: 'volvox_genes', assemblyNames: ['volvox'] },
      { trackId: 'random_genes', assemblyNames: ['volvox_random'] },
    ],
    rpc: async (name, args) => {
      const [region] = (args.regions ?? []) as { assemblyName: string }[]
      return name === 'MultiWayGetFeatures'
        ? [
            new SimpleFeature({
              uniqueId: 'pair',
              refName: 'ctgA',
              start: 100,
              end: 700,
              strand: 1,
              assemblyName: 'volvox',
              mate: {
                assemblyName: 'volvox_random',
                refName: 'ctgA',
                start: 100,
                end: 700,
              },
            }),
          ]
        : name === 'MultiWayGetLaneGenes'
          ? [geneOf(region!.assemblyName === 'volvox' ? 'A' : 'B')]
          : []
    },
  })
  await until(
    () =>
      display.laneGenes.held.get('volvox')?.genes.length === 1 &&
      display.laneGenes.held.get('volvox_random')?.genes.length === 1,
  )
  const { lanes } = display.laneStack
  expect(lanes.map(l => l.assemblyName)).toEqual(['volvox', 'volvox_random'])

  const labels = display.laneGeneLabels('sans-serif')
  expect(labels.filter(l => l.row === 0).map(l => l.text)).toEqual(['A'])
  expect(labels.filter(l => l.row === 1).map(l => l.text)).toEqual(['B'])

  const cell = display.laneGlyphCells.get(glyphsKey(1))
  const [hit] = cell?.kind === 'glyphs' ? cell.data.hits : []
  display.setHoverTarget(
    display.hitTest(
      (hit!.x1 + hit!.x2) / 2 + display.viewMap.offset,
      (hit!.y1 + hit!.y2) / 2 - display.scrollTop,
    ),
  )
  display.selectHovered()
  await until(() => session.selectionTrackId === 'random_genes')
  expect(display.selectedGlyphHits.map(hits => hits.length)).toEqual([0, 1])
  expect(display.selectionInk).toHaveLength(1)

  session.setSelection(hit!.feature, display.parentTrack.configuration.trackId)
  expect(display.selectionInk).toEqual([])

  session.setSelection(geneOf('A'), 'volvox_genes')
  expect(display.selectedGlyphHits.map(hits => hits.length)).toEqual([1, 0])
})

test('a lane-genes commit leaves the stack and the ribbons where they were', () => {
  const display = createDisplay()
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'own1',
      name: 'gene1',
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand: 1,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 300,
      },
    }),
  ])
  // keep the computeds hot: outside a reaction each read re-evaluates them
  const stop = autorun(() => [
    display.laneStack,
    display.ribbonGeometry,
    display.tickGeometry,
    display.laneGlyphCells,
  ])
  const stack = display.laneStack
  const ribbons = display.ribbonGeometry
  const ticks = display.tickGeometry
  const glyphs = display.laneGlyphCells

  const gene = new SimpleFeature({
    uniqueId: 'g',
    refName: 'ctgA',
    start: 120,
    end: 280,
    type: 'gene',
  })
  display.setLaneGenes(
    new Map([
      [
        'volvox',
        {
          key: display.laneGenesFetchSpecs[0]!.key,
          genes: [new LaneGene(gene)],
        },
      ],
    ]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
  expect(display.laneStack).toBe(stack)
  expect(display.ribbonGeometry).toBe(ribbons)
  expect(display.tickGeometry).toBe(ticks)
  expect(display.laneGlyphCells).not.toBe(glyphs)
  expect(display.laneGeneAdapters.has('volvox')).toBe(true)
  stop()
})

const decisionOn = (refName: string, pivotLaneBp: number) => ({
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

const mateRecord = (id: string, mateAssembly: string, name?: string) =>
  new SimpleFeature({
    uniqueId: id,
    name,
    refName: 'ctgA',
    start: 100,
    end: 300,
    strand: 1,
    mate: { assemblyName: mateAssembly, refName: 'ctgB', start: 100, end: 300 },
  })

const menuLabels = (display: ReturnType<typeof createDisplay>) =>
  display.trackMenuItems().map(i => ('label' in i ? i.label : undefined))

// polled, not `when`: a recorded RPC call is not an observable
async function until(condition: () => boolean) {
  for (let i = 0; i < 400 && !condition(); i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  expect(condition()).toBe(true)
}

describe('the level-of-detail tier', () => {
  test('rides the fetch key and offers its menu on a tiered adapter', () => {
    const { display } = createDisplayWithSession({
      syntenyAdapter: { type: 'PIFAdapter' },
    })
    expect(display.hasLodCapableAdapter).toBe(true)
    expect(display.lodTier).toBe('fine')
    const before = display.currentFetchKey
    expect(before?.view).toMatch(/\|fine$/)

    display.setResolution('coarse')
    expect(display.lodTier).toBe('coarse')
    expect(display.currentFetchKey).not.toEqual(before)
    expect(display.currentFetchKey?.view).toMatch(/\|coarse$/)
    expect(menuLabels(display)).toContain('Level of detail')
  })

  test('a file with no coarse tier resolves fine under a pinned coarse', () => {
    const { display } = createDisplayWithSession({
      syntenyAdapter: { type: 'PIFAdapter' },
    })
    display.setResolution('coarse')
    display.setAdapterHeader({
      adapterConfig: display.adapterConfig,
      value: { hasCoarseTier: false },
    })
    expect(display.lodTier).toBe('fine')
  })

  test('a gene table has no tiers: no menu item, and a mode change moves nothing', () => {
    const display = createDisplay()
    expect(display.hasLodCapableAdapter).toBe(false)
    expect(menuLabels(display)).not.toContain('Level of detail')
    const before = display.currentFetchKey
    display.setResolution('coarse')
    expect(display.lodTier).toBe('fine')
    expect(display.currentFetchKey).toEqual(before)
  })

  test('the ortholog fetch and the link fetch pass the tier, and the header is read once', async () => {
    const calls: { name: string; args: Record<string, unknown> }[] = []
    const { display } = createDisplayWithSession({
      syntenyAdapter: { type: 'PIFAdapter' },
      rpc: async (name, args) => {
        calls.push({ name, args })
        return name === 'CoreGetInfo'
          ? { hasCoarseTier: true, coarseGap: 10000 }
          : []
      },
    })
    display.setResolution('coarse')
    // the anchor's own gene fetch carries no opts at all
    const opts = (call: { args: Record<string, unknown> }) =>
      (call.args.opts ?? {}) as {
        lodTier?: string
        targetAssemblyName?: string
      }
    await until(() => calls.some(c => c.name === 'MultiWayGetFeatures'))
    expect(
      opts(calls.find(c => c.name === 'MultiWayGetFeatures')!).lodTier,
    ).toBe('coarse')
    await when(() => display.lodTierInfo !== undefined, { timeout: 5000 })
    expect(calls.filter(c => c.name === 'CoreGetInfo')).toHaveLength(1)

    // the per-pair link fetch, once the anchor fetch has framed two lanes
    await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
    display.setFeatures([
      mateRecord('r1', 'volvox_random'),
      mateRecord('r2', 'volvox_ins'),
    ])
    display.setLaneFrames(
      new Map([
        ['volvox_random', decisionOn('ctgB', 200)],
        ['volvox_ins', decisionOn('ctgB', 200)],
      ]),
    )
    expect(display.laneLinksFetchSpecs.map(s => s.lodTier)).toEqual(['coarse'])
    const linkCall = () =>
      calls.find(
        c =>
          c.name === 'MultiWayGetFeatures' &&
          opts(c).targetAssemblyName === 'volvox_ins',
      )
    await until(() => linkCall() !== undefined)
    expect(opts(linkCall()!).lodTier).toBe('coarse')
  })

  test('the ortholog fetch asks for the merged blocks', async () => {
    const calls: { name: string; args: Record<string, unknown> }[] = []
    const { display } = createDisplayWithSession({
      syntenyAdapter: { type: 'PIFAdapter' },
      rpc: async (name, args) => {
        calls.push({ name, args })
        return name === 'CoreGetInfo' ? { hasCoarseTier: false } : []
      },
    })
    const blocks = display.lgv.staticBlocks.contentBlocks
    expect(blocks.map(b => [b.start, b.end])).toEqual([
      [0, 800],
      [800, 1000],
    ])
    await until(() => calls.some(c => c.name === 'MultiWayGetFeatures'))
    const { args } = calls.find(c => c.name === 'MultiWayGetFeatures')!
    expect(args.opts).toEqual({
      mateShape: 'grouped',
      lodTier: 'fine',
      readsLanesAgainstAnchor: true,
    })
    expect(args.regions).toEqual([
      { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
    ])
  })
})

test('one lane’s window change refetches that lane alone', async () => {
  const calls: Record<string, unknown>[] = []
  const { display } = createDisplayWithSession({
    geneTracks: [
      { trackId: 'volvox_genes', assemblyNames: ['volvox'] },
      { trackId: 'volvox_random_genes', assemblyNames: ['volvox_random'] },
    ],
    rpc: async (name, args) => {
      if (name === 'MultiWayGetLaneGenes') {
        calls.push(args)
      }
      return []
    },
  })
  const geneCalls = () =>
    calls.filter(
      args =>
        (args.adapterConfig as { type: string }).type === 'Gff3TabixAdapter',
    )
  const laneOf = (args: Record<string, unknown>) =>
    (args.regions as { assemblyName: string }[])[0]!.assemblyName

  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures([mateRecord('f1', 'volvox_random', 'gene1')])
  display.setLaneFrames(new Map([['volvox_random', decisionOn('ctgB', 200)]]))
  expect(display.laneGenesFetchSpecs.map(s => s.lane)).toEqual([
    'volvox',
    'volvox_random',
  ])
  await when(() => display.laneGenes.held.has('volvox_random'), {
    timeout: 5000,
  })
  expect(display.dataSuperseded).toBe(false)
  const anchorGenes = display.laneGenes.held.get('volvox')
  const mateGenes = display.laneGenes.held.get('volvox_random')
  const issued = geneCalls().length

  display.setLaneFrames(
    new Map([['volvox_random', decisionOn('ctgB', 100200)]]),
  )
  expect(display.dataSuperseded).toBe(true)
  await when(() => !display.dataSuperseded, { timeout: 5000 })
  const since = geneCalls().slice(issued)
  expect(since.map(laneOf)).toEqual(['volvox_random'])
  expect(display.laneGenes.held.get('volvox')).toBe(anchorGenes)
  expect(display.laneGenes.held.get('volvox_random')).not.toBe(mateGenes)
  expect(display.laneGenes.held.get('volvox_random')!.key).toBe(
    display.laneGenesFetchSpecs[1]!.key,
  )
})

test('a settle rebuilds the lane cells against the same fills', () => {
  const display = createDisplay()
  display.setFeatures([mateRecord('own1', 'volvox_random', 'gene1')])
  const gene = new SimpleFeature({
    uniqueId: 'g',
    refName: 'ctgA',
    start: 120,
    end: 280,
    type: 'gene',
  })
  display.setLaneGenes(
    new Map([
      [
        'volvox',
        {
          key: display.laneGenesFetchSpecs[0]!.key,
          genes: [new LaneGene(gene)],
        },
      ],
    ]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
  const stop = autorun(() => [
    display.laneGeneColors,
    display.boxColors,
    display.laneGlyphCells,
  ])
  const genes = display.laneGeneColors.get('volvox')
  const boxes = display.boxColors
  const cells = display.laneGlyphCells

  display.lgv.scrollTo(display.lgv.offsetPx + 37)
  display.setLaneFrames(new Map([['volvox_random', decisionOn('ctgB', 200)]]))
  expect(display.laneGlyphCells).not.toBe(cells)
  expect(display.laneGeneColors.get('volvox')).toBe(genes)
  expect(display.boxColors).toBe(boxes)

  // a lane's fills key on its gene commit, the boxes' on the ortholog commit
  display.setLaneGenes(
    new Map([
      ['volvox', { key: display.laneGenesFetchSpecs[0]!.key, genes: [] }],
    ]),
    display.laneGenesFetchSpecs,
    display.anchorAssemblyName,
  )
  expect(display.laneGeneColors.get('volvox')).not.toBe(genes)
  display.setFeatures([mateRecord('own2', 'volvox_random', 'gene2')])
  expect(display.boxColors).not.toBe(boxes)
  stop()
})

test('a lane annotated through a connection has an annotation', () => {
  const { display } = createDisplayWithSession({
    connectionGeneTracks: [
      { trackId: 'volvox_random_genes', assemblyNames: ['volvox_random'] },
    ],
  })
  display.setFeatures([mateRecord('f1', 'volvox_random', 'gene1')])
  expect([...display.laneGeneAdapters.keys()]).toEqual([
    'volvox',
    'volvox_random',
  ])
  expect(display.laneGeneAdapters.get('volvox_random')).toMatchObject({
    type: 'Gff3TabixAdapter',
  })
})

test('a lane draws the gene track the display names for its genome', () => {
  const { display, session } = createDisplayWithSession({
    geneTracks: [
      { trackId: 'volvox_genes', assemblyNames: ['volvox'] },
      { trackId: 'volvox_refseq', assemblyNames: ['volvox'] },
      { trackId: 'volvox_random_ccds', assemblyNames: ['volvox_random'] },
      { trackId: 'volvox_random_refseq', assemblyNames: ['volvox_random'] },
    ],
  })
  display.setFeatures([mateRecord('f1', 'volvox_random', 'gene1')])
  const anchorKey = () =>
    display.laneGenesFetchSpecs.find(spec => spec.lane === 'volvox')?.key
  const trackIdOf = (lane: string) => {
    const track = display.laneGeneTracks.get(lane)
    return track?.trackId
  }
  expect(trackIdOf('volvox_random')).toBe('volvox_random_ccds')

  setConf(display, 'laneGeneTracks', ['volvox_random_refseq'])
  expect(trackIdOf('volvox_random')).toBe('volvox_random_refseq')
  expect(trackIdOf('volvox')).toBe('volvox_genes')

  // genes held under one track are stale once the lane names another
  const held = anchorKey()
  setConf(display, 'laneGeneTracks', ['volvox_random_refseq', 'volvox_refseq'])
  expect(trackIdOf('volvox')).toBe('volvox_refseq')
  expect(anchorKey()).not.toBe(held)

  display.openInNewView('volvox_random', 'ctgA:1-100')
  expect(session.addedViews.map(view => view.init.tracks)).toEqual([
    ['multiway_track', 'volvox_random_refseq'],
  ])
})

test('a gene track a reader adds, or a strip draws, leaves the genes drawn as they were', () => {
  // as most hubs' genes are, which a GFF3 outranks
  const bigBed = { adapter: { type: 'BigBedAdapter' }, frozen: true }
  const { display } = createDisplayWithSession({
    geneTracks: [
      { trackId: 'volvox-liftoff', assemblyNames: ['volvox'], ...bigBed },
      { trackId: 'volvox-refseq', assemblyNames: ['volvox'], ...bigBed },
    ],
    addedGeneTracks: [
      { trackId: 'volvox-predicted', assemblyNames: ['volvox'] },
      { trackId: 'random-predicted', assemblyNames: ['volvox_random'] },
    ],
  })
  display.setFeatures([mateRecord('f1', 'volvox_random', 'gene1')])
  const trackIdOf = (lane: string) => display.laneGeneTracks.get(lane)?.trackId
  expect(trackIdOf('volvox')).toBe('volvox-liftoff')
  // the one track of a genome the config has none for
  expect(trackIdOf('volvox_random')).toBe('random-predicted')
  setConf(display, 'laneTracks', [{ tracks: ['{assembly}-liftoff'] }])
  expect(trackIdOf('volvox')).toBe('volvox-liftoff')
  setConf(display, 'laneGeneTracks', ['volvox-refseq'])
  expect(trackIdOf('volvox')).toBe('volvox-refseq')
})

test('an `{assembly}` entry names each lane its own gene track, and a plain id outranks it', () => {
  const { display } = createDisplayWithSession({
    geneTracks: [
      { trackId: 'volvox-genes', assemblyNames: ['volvox'] },
      { trackId: 'volvox-refseq', assemblyNames: ['volvox'] },
      { trackId: 'volvox_random-genes', assemblyNames: ['volvox_random'] },
      { trackId: 'volvox_random-refseq', assemblyNames: ['volvox_random'] },
    ],
  })
  display.setFeatures([mateRecord('f1', 'volvox_random', 'gene1')])
  const trackIdOf = (lane: string) => display.laneGeneTracks.get(lane)?.trackId

  setConf(display, 'laneGeneTracks', ['{assembly}-refseq'])
  expect(trackIdOf('volvox')).toBe('volvox-refseq')
  expect(trackIdOf('volvox_random')).toBe('volvox_random-refseq')

  setConf(display, 'laneGeneTracks', ['{assembly}-refseq', 'volvox-genes'])
  expect(trackIdOf('volvox')).toBe('volvox-genes')
  expect(trackIdOf('volvox_random')).toBe('volvox_random-refseq')
})

test('an `{assembly}` entry fills in every name the session knows a lane by, and an earlier entry wins', () => {
  const { display } = createDisplayWithSession({
    geneTracks: [
      { trackId: 'volvox-ensGene', assemblyNames: ['volvox'] },
      { trackId: 'volvox_random_ccds', assemblyNames: ['volvox_random'] },
      { trackId: 'vr-ensGene', assemblyNames: ['volvox_random'] },
      { trackId: 'volvox-refGene', assemblyNames: ['volvox'] },
    ],
    assemblyAliases: { 'sample#1#vr': 'volvox_random' },
    assemblyOf: name =>
      testAssembly(
        name === 'volvox_random' ? { allAliases: ['volvox_random', 'vr'] } : {},
      ),
  })
  display.setFeatures([
    mateRecord('f1', 'volvox_random', 'gene1'),
    mateRecord('f2', 'sample#1#vr', 'gene2'),
  ])
  setConf(display, 'laneGeneTracks', [
    '{assembly}-refGene',
    '{assembly}-ensGene',
  ])
  expect(
    Object.fromEntries(
      [...display.laneGeneTracks].map(([lane, track]) => [lane, track.trackId]),
    ),
  ).toEqual({
    volvox: 'volvox-refGene',
    volvox_random: 'vr-ensGene',
    'sample#1#vr': 'vr-ensGene',
  })

  setConf(display, 'laneGeneTracks', ['volvox-refGene', 'volvox-ensGene'])
  expect(display.laneGeneTracks.get('volvox')?.trackId).toBe('volvox-refGene')
})

test('a lane selection reaches the adapter under every name the session knows the genome by', () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
    assemblyOf: name =>
      testAssembly(
        name === 'volvox_random'
          ? { allAliases: ['volvox_random', 'vr', 'volvox#2'] }
          : {},
      ),
  })
  expect(display.fetchLaneSelection).toEqual([
    'volvox_random',
    'vr',
    'volvox#2',
  ])
})

test('two mates spelling one assembly two ways both draw from its one gene track', () => {
  const { display } = createDisplayWithSession({
    geneTracks: [
      { trackId: 'volvox_genes', assemblyNames: ['volvox'] },
      { trackId: 'volvox_random_genes', assemblyNames: ['volvox_random'] },
    ],
    assemblyAliases: { 'sample#1#vr': 'volvox_random' },
  })
  display.setFeatures([
    mateRecord('f1', 'volvox_random', 'gene1'),
    mateRecord('f2', 'sample#1#vr', 'gene2'),
  ])
  expect([...display.laneGeneAdapters.keys()]).toEqual([
    'volvox',
    'volvox_random',
    'sample#1#vr',
  ])
})

describe('the gutter between two mate lanes', () => {
  const ribbonsBetweenMates = (display: ReturnType<typeof createDisplay>) => {
    const { cells } = display.ribbonGeometry
    const cell = cells.get('ribbons:1')!
    if (cell.kind !== 'ribbons') {
      throw new Error('ribbons:1 is not a ribbon cell')
    }
    return cell.data
  }
  const starRecords = () => [
    new SimpleFeature({
      uniqueId: 'r1',
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand: 1,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 300,
      },
    }),
    new SimpleFeature({
      uniqueId: 'r2',
      refName: 'ctgA',
      start: 200,
      end: 400,
      strand: -1,
      mate: {
        assemblyName: 'volvox_ins',
        refName: 'ctgC',
        start: 1100,
        end: 1300,
      },
    }),
  ]
  const frames = new Map([
    ['volvox_random', decisionOn('ctgB', 200)],
    ['volvox_ins', decisionOn('ctgC', 1200)],
  ])
  const pair = 'volvox_random|volvox_ins'

  test('draws nothing for a pair the source answers with no records', () => {
    const display = createDisplay()
    display.setFeatures(starRecords())
    display.setLaneFrames(frames)
    expect(display.rowsVsAnchor).toBe(false)
    expect(display.laneLinksFetchSpecs.map(s => s.lane)).toEqual([pair])
    const [, upper, lower] = display.laneStack.lanes
    expect(display.loadingGutterYs).toEqual([
      (upper!.glyphTop + display.laneStack.glyphHeight + lower!.layerTop) / 2,
    ])
    display.setLaneLinks(
      new Map([
        [
          pair,
          {
            key: display.laneLinksFetchSpecs[0]!.key,
            links: [],
            ops: NO_OPS,
          },
        ],
      ]),
      display.laneLinksFetchSpecs,
      display.anchorAssemblyName,
    )
    expect(display.pairLinks.has(pair)).toBe(false)
    expect(ribbonsBetweenMates(display).instanceCount).toBe(0)
    expect(
      staleLaneSpecs(display.laneLinksFetchSpecs, display.laneLinks),
    ).toEqual([])
    expect(display.loadingGutterYs).toEqual([])
  })

  test('reads the lower lane against the anchor once the header names one and no lane pairs', () => {
    const display = createDisplay()
    display.setFeatures(starRecords())
    display.setLaneFrames(frames)
    display.setAdapterHeader({
      adapterConfig: display.adapterConfig,
      value: { anchorAssemblyName: 'volvox' },
    })
    expect(display.rowsVsAnchor).toBe(true)
    expect(display.laneLinksFetchSpecs).toEqual([])
    expect(display.pairLinks.size).toBe(0)

    const data = ribbonsBetweenMates(display)
    expect(data.instanceCount).toBe(1)
    const [anchor, , lower] = display.laneStack.lanes
    const top = anchor!.spanOf('ctgA', 200, 400)!
    const bottom = lower!.spanOf('ctgC', 1100, 1300)!
    const ends = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)]
    expect(ends(data.bp1[0]!, data.bp2[0]!)).toEqual(ends(...top))
    expect(ends(data.bp3[0]!, data.bp4[0]!)).toEqual(ends(...bottom))
    expect(display.laneHeaderRows.map(row => row.against)).toEqual([
      undefined,
      'volvox',
      'volvox',
    ])
  })

  test.each([
    [undefined, false],
    [false, false],
    [true, true],
  ])(
    'a source answering lane pairs on the anchor whose header sets lanesReadAgainstAnchor %s reads each lane against the anchor: %s',
    (lanesReadAgainstAnchor, againstAnchor) => {
      const { display } = createDisplayWithSession({
        syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
        trackAssemblyNames: ['volvox', 'volvox_random', 'volvox_ins'],
        geneTracks: [],
        rpc: () => new Promise(() => {}),
      })
      display.setFeatures(starRecords())
      display.setLaneFrames(frames)
      display.setAdapterHeader({
        adapterConfig: display.adapterConfig,
        value: {
          anchorAssemblyName: 'volvox',
          ...(lanesReadAgainstAnchor === undefined
            ? {}
            : { lanesReadAgainstAnchor }),
        },
      })
      expect(display.adapterPairsOnAnchor).toBe(true)
      expect(display.rowsVsAnchor).toBe(againstAnchor)
      expect(display.laneFetchKinds.lanePairs).toBe(!againstAnchor)
      expect(display.laneLinksFetchSpecs.length > 0).toBe(!againstAnchor)
      expect(display.laneHeaderRows.map(row => row.against)).toEqual(
        againstAnchor
          ? [undefined, 'volvox', 'volvox']
          : [undefined, undefined, undefined],
      )
    },
  )

  test('a pair the file answers keeps its own records', () => {
    const display = createDisplay()
    display.setFeatures(starRecords())
    display.setLaneFrames(frames)
    const direct = new SimpleFeature({
      uniqueId: 'direct',
      refName: 'ctgB',
      start: 150,
      end: 250,
      strand: 1,
      mate: {
        assemblyName: 'volvox_ins',
        refName: 'ctgC',
        start: 1150,
        end: 1250,
      },
    })
    display.setLaneLinks(
      new Map([[pair, { key: 'k', links: [direct], ops: NO_OPS }]]),
      display.laneLinksFetchSpecs,
      display.anchorAssemblyName,
    )
    expect(display.pairLinks.get(pair)!.links).toEqual([direct])
  })

  const readOnAnchor = async (
    answer: SimpleFeature[],
    ops: ReadonlyMap<string, Uint32Array> = NO_OPS,
  ) => {
    const calls: { name: string; args: Record<string, unknown> }[] = []
    const opts = (call: { args: Record<string, unknown> }) =>
      (call.args.opts ?? {}) as Record<string, unknown>
    const { display } = createDisplayWithSession({
      syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
      trackAssemblyNames: ['volvox', 'volvox_random', 'volvox_ins'],
      geneTracks: [],
      rpc: async (name, args) => {
        calls.push({ name, args })
        return name === 'CoreGetInfo'
          ? { hasCoarseTier: false, anchorAssemblyName: 'volvox', lanes: [] }
          : opts({ args }).queryAssemblyName === undefined
            ? []
            : { features: answer, ops }
      },
    })
    await when(
      () => display.starAnchor !== undefined && display.anchorRecordsLoaded,
      { timeout: 5000 },
    )
    display.setFeatures(starRecords())
    display.setLaneFrames(frames)
    const pairCall = () =>
      calls.find(
        c =>
          c.name === 'MultiWayGetFeatures' &&
          opts(c).queryAssemblyName !== undefined,
      )
    return { display, pairCall, opts }
  }

  test('an adapter reading lane pairs on its anchor is asked for each pair in the anchor window', async () => {
    const { display, pairCall, opts } = await readOnAnchor([])
    const [spec] = display.laneLinksFetchSpecs
    expect(spec).toMatchObject({
      lane: pair,
      onAnchor: true,
      assemblyName: 'volvox_random',
      lowerAssembly: 'volvox_ins',
      regions: [
        { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
      ],
    })
    await until(() => pairCall() !== undefined)
    expect(pairCall()!.args.regions).toEqual(spec!.regions)
    expect(opts(pairCall()!)).toMatchObject({
      queryAssemblyName: 'volvox_random',
      targetAssemblyName: 'volvox_ins',
    })
  })

  test('an anchor-window pair draws the ops of the records the adapter answers', async () => {
    const direct = new SimpleFeature({
      uniqueId: 'direct',
      refName: 'ctgB',
      start: 150,
      end: 250,
      strand: 1,
      mate: {
        assemblyName: 'volvox_ins',
        refName: 'ctgC',
        start: 1150,
        end: 1230,
      },
    })
    const { display } = await readOnAnchor(
      [direct],
      new Map([['direct', Uint32Array.from(parseCigar2('40=20D40='))]]),
    )
    expect(display.rowsVsAnchor).toBe(false)
    expect(display.pairLinks.has(pair)).toBe(false)
    await until(() => display.laneLinks.held.has(pair))
    expect(display.pairLinks.get(pair)!.links).toEqual([direct])
    expect(display.laneHeaderRows.every(row => row.against === undefined)).toBe(
      true,
    )
    expect([...ribbonsBetweenMates(display).kinds]).toEqual([
      KIND_BASE,
      KIND_BASE,
    ])
  })

  test('an anchor-window pair the adapter answers with nothing draws nothing', async () => {
    const { display } = await readOnAnchor([])
    await until(() => display.laneLinks.held.has(pair))
    expect(display.laneLinks.held.get(pair)!.links).toEqual([])
    expect(display.pairLinks.has(pair)).toBe(false)
    expect(ribbonsBetweenMates(display).instanceCount).toBe(0)
  })
})

describe('lane pairs on a graph source', () => {
  const lanes = Array.from({ length: 60 }, (_, i) => `sample${i}#1`)
  const graphDisplay = async (
    adapterType: string,
    answer: (opts: Record<string, unknown>) => unknown = () => [],
  ) => {
    const calls: Record<string, unknown>[] = []
    const { display } = createDisplayWithSession({
      syntenyAdapter: { type: adapterType },
      trackAssemblyNames: ['volvox'],
      geneTracks: [],
      rpc: async (name, args) => {
        const opts = (args.opts ?? {}) as Record<string, unknown>
        if (name === 'MultiWayGetFeatures') {
          calls.push(opts)
        }
        return name === 'CoreGetInfo'
          ? { hasCoarseTier: false, anchorAssemblyName: 'volvox', lanes: [] }
          : opts.queryAssemblyName === undefined && opts.lanePairs === undefined
            ? []
            : answer(opts)
      },
    })
    display.setSelectedLanes(lanes)
    await when(
      () => display.starAnchor !== undefined && display.anchorRecordsLoaded,
      { timeout: 5000 },
    )
    display.setFeatures(
      lanes.map(
        (lane, i) =>
          new SimpleFeature({
            uniqueId: `r${i}`,
            refName: 'ctgA',
            start: 100,
            end: 300,
            strand: 1,
            mate: { assemblyName: lane, refName: 'ctgB', start: 100, end: 300 },
          }),
      ),
    )
    display.setLaneFrames(
      new Map(lanes.map(lane => [lane, decisionOn('ctgB', 200)])),
    )
    return { display, calls }
  }

  test('only pairs within a screen of the scrolled window are asked for', async () => {
    const { display } = await graphDisplay('GbzBaseSyntenyAdapter')
    const pairs = () => display.laneLinksFetchSpecs.map(s => s.lane)
    const first = `${lanes[0]}|${lanes[1]}`
    const last = `${lanes[58]}|${lanes[59]}`
    expect(display.rowAssemblies).toHaveLength(60)
    expect(pairs()).toContain(first)
    expect(pairs()).not.toContain(last)
    expect(pairs().length).toBeLessThan(59)

    display.setScrollTop(1e9)
    expect(pairs()).toContain(last)
    expect(pairs()).not.toContain(first)
  })

  test('lane genes are asked for on the lanes of the near-screen pairs', async () => {
    const { display } = await graphDisplay('GbzBaseSyntenyAdapter')
    const nearMates = () =>
      [...display.nearScreenLanes]
        .filter(lane => lane !== display.anchorAssemblyName)
        .sort()
    const pairLanes = () =>
      [
        ...new Set(
          display.laneLinksFetchSpecs.flatMap(spec => [
            spec.assemblyName,
            spec.lowerAssembly,
          ]),
        ),
      ].sort()
    expect(nearMates()).toEqual(pairLanes())
    expect(nearMates()).toContain(lanes[0])
    expect(nearMates()).not.toContain(lanes[59])

    display.setScrollTop(1e9)
    expect(nearMates()).toEqual(pairLanes())
    expect(nearMates()).toContain(lanes[59])
    expect(nearMates()).not.toContain(lanes[0])
  })

  test('a pair scrolled out of range keeps what it fetched for the same window', async () => {
    const { display } = await graphDisplay('GbzBaseSyntenyAdapter')
    const [spec] = display.laneLinksFetchSpecs
    display.setLaneLinks(
      new Map([[spec!.lane, { key: spec!.key, links: [], ops: NO_OPS }]]),
      display.laneLinksFetchSpecs,
      display.anchorAssemblyName,
    )
    display.setScrollTop(1e9)
    display.setLaneLinks(new Map(), display.laneLinksFetchSpecs, 'volvox')
    expect(display.laneLinks.held.has(spec!.lane)).toBe(true)

    display.setLaneLinks(
      new Map(),
      display.laneLinksFetchSpecs.map(s => ({ ...s, key: 'panned' })),
      'volvox',
    )
    expect(display.laneLinks.held.has(spec!.lane)).toBe(false)
  })

  test('a batching adapter answers every pair in one call, each record on its own pair', async () => {
    const link = (upper: string, lower: string) =>
      new SimpleFeature({
        uniqueId: `${upper}|${lower}`,
        refName: 'ctgB',
        start: 150,
        end: 250,
        strand: 1,
        mate: { assemblyName: lower, refName: 'ctgB', start: 150, end: 250 },
        assemblyName: upper,
      })
    const { display, calls } = await graphDisplay(
      'BatchingGraphAdapter',
      opts => ({
        features: (
          opts.lanePairs as {
            queryAssemblyName: string
            targetAssemblyName: string
          }[]
        ).map(p => link(p.queryAssemblyName, p.targetAssemblyName)),
        ops: NO_OPS,
      }),
    )
    const specs = display.laneLinksFetchSpecs
    expect(specs.length).toBeGreaterThan(1)
    await until(() => specs.every(s => display.laneLinks.held.has(s.lane)))
    const pairCalls = calls.filter(
      c => c.lanePairs !== undefined || c.queryAssemblyName !== undefined,
    )
    expect(pairCalls).toHaveLength(1)
    expect(pairCalls[0]!.lanePairs).toHaveLength(specs.length)
    for (const spec of specs) {
      expect(
        display.laneLinks.held.get(spec.lane)!.links.map(l => l.id()),
      ).toEqual([spec.lane])
    }
  })
})

describe('two lanes sharing an insertion the anchor lacks', () => {
  const carrier = (id: string, assemblyName: string, refName: string) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand: 1,
      mate: { assemblyName, refName, start: 100, end: 1300 },
    })
  const insertionOps = Uint32Array.from(parseCigar2('100=1000I100='))
  const setUp = () => {
    const display = createDisplay()
    display.setFeatures(
      [
        carrier('r1', 'volvox_random', 'ctgB'),
        carrier('r2', 'volvox_ins', 'ctgC'),
      ],
      undefined,
      undefined,
      new Map([
        ['r1', insertionOps],
        ['r2', insertionOps],
      ]),
    )
    display.setLaneFrames(
      new Map([
        ['volvox_random', decisionOn('ctgB', 700)],
        ['volvox_ins', decisionOn('ctgC', 700)],
      ]),
    )
    return display
  }
  test('the lanes draw no mark for it but their own sequence, and their pair link crosses it in one color', () => {
    const display = setUp()
    const glyphs = display.laneCells.cells.get(glyphsKey(1))
    expect(
      glyphs?.kind === 'glyphs' && [...new Set(glyphs.data.rectHeights)],
    ).toEqual([SEQUENCE_BAR_PX])
    expect(display.colorScales.map(scale => scale.id)).not.toContain(
      'offAnchor',
    )
    display.setLaneLinks(
      new Map([
        [
          'volvox_random|volvox_ins',
          {
            key: 'k',
            links: [
              new SimpleFeature({
                uniqueId: 'pair',
                refName: 'ctgB',
                start: 100,
                end: 1300,
                strand: 1,
                mate: {
                  assemblyName: 'volvox_ins',
                  refName: 'ctgC',
                  start: 100,
                  end: 1300,
                },
              }),
            ],
            ops: new Map([['pair', Uint32Array.from(parseCigar2('1200='))]]),
          },
        ],
      ]),
      display.laneLinksFetchSpecs,
      display.anchorAssemblyName,
    )
    const cell = display.ribbonGeometry.cells.get('ribbons:1')
    expect(cell?.kind === 'ribbons' && new Set(cell.data.colors).size).toBe(1)
  })
})

test('an adapter declaring its lanes has its header read once, and the universe lists them before any is placed', async () => {
  const calls: { name: string; args: Record<string, unknown> }[] = []
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
    rpc: async (name, args) => {
      calls.push({ name, args })
      return name === 'CoreGetInfo'
        ? {
            hasCoarseTier: false,
            anchorAssemblyName: 'volvox',
            lanes: [
              { name: 'HG1#1', label: 'HG1#1', group: 'HG1' },
              { name: 'HG1#2', group: 'HG1' },
              { name: 'volvox', group: 'volvox' },
              { name: 'HG1#1', group: 'again' },
              { notALane: true },
            ],
          }
        : []
    },
  })
  await when(() => display.adapterHeader !== undefined, { timeout: 5000 })
  expect(calls.filter(c => c.name === 'CoreGetInfo')).toHaveLength(1)
  expect(display.starAnchor).toBe('volvox')
  expect(display.laneUniverse.map(({ placed: _, ...lane }) => lane)).toEqual([
    { name: 'HG1#1', label: 'HG1#1', group: 'HG1', drawn: false },
    { name: 'HG1#2', label: undefined, group: 'HG1', drawn: false },
    { name: 'volvox_random', drawn: true },
  ])
  expect(display.laneUniverse.slice(0, 2).map(lane => lane.placed)).toEqual([
    undefined,
    undefined,
  ])
  expect(display.rowAssemblies).toEqual([])

  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures(
    [mateRecord('r1', 'HG1#2'), mateRecord('r2', 'sample#1#undeclared')],
    'volvox',
    display.fetchLaneSelection,
  )
  // the fetch asked only for the track's lane, so the window says nothing of HG1#1
  expect(display.laneUniverse.map(l => [l.name, l.placed])).toEqual([
    ['HG1#1', undefined],
    ['HG1#2', true],
    ['volvox_random', false],
    ['sample#1#undeclared', true],
  ])
  // the track names volvox_random, so that is the lane the stack opens on
  expect(display.rowAssemblies).toEqual([])
  display.setSelectedLanes(['HG1#2', 'sample#1#undeclared'])
  expect(display.rowAssemblies).toEqual(['HG1#2', 'sample#1#undeclared'])
})

test('an adapter that neither tiers nor declares lanes offers the genomes its track names', async () => {
  const { display } = createDisplayWithSession({
    rpc: async () => [],
  })
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  expect(display.declaredLanes).toEqual([])
  expect(display.laneUniverse).toEqual([
    { name: 'volvox_random', placed: false, drawn: true },
  ])
})

test('hiding a lane leaves every other lane drawn, including ones placed later', () => {
  const display = createDisplay()
  display.setFeatures([
    mateRecord('r1', 'sample#1#a'),
    mateRecord('r2', 'sample#1#b'),
  ])
  display.hideLane('sample#1#a')
  expect(display.hiddenLanes).toEqual(['sample#1#a'])
  expect(
    display.laneUniverse.map(lane => [lane.name, lane.drawn]),
  ).toContainEqual(['sample#1#a', false])
  expect(display.rowAssemblies).toEqual(['sample#1#b'])
  display.setFeatures([
    mateRecord('r1', 'sample#1#a'),
    mateRecord('r2', 'sample#1#b'),
    mateRecord('r3', 'sample#1#c'),
  ])
  expect(display.rowAssemblies).toEqual(['sample#1#b', 'sample#1#c'])
  display.showLane('sample#1#a')
  expect(display.laneChoice).toEqual([])
  expect(display.hiddenLanes).toEqual([])
})

test('hiding a lane on a graph track refetches nothing', () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
    trackAssemblyNames: ['volvox', 'HG00097.1', 'HG00099.1'],
  })
  display.setFeatures([
    mateRecord('r1', 'HG00097.1'),
    mateRecord('r2', 'HG00099.1'),
  ])
  const key = display.settingsFetchInputs
  display.hideLane('HG00097.1')
  expect(display.rowAssemblies).toEqual(['HG00099.1'])
  expect(display.settingsFetchInputs).toEqual(key)
})

test('hiding a lane under a picker choice keeps the choice and refetches nothing', () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
    trackAssemblyNames: ['volvox', 'HG00097.1'],
  })
  display.setAdapterHeader({
    adapterConfig: display.adapterConfig,
    value: { lanes: [{ name: 'HG00097.1' }, { name: 'HG00099.1' }] },
  })
  display.setFeatures([
    mateRecord('r1', 'HG00097.1'),
    mateRecord('r2', 'HG00099.1'),
  ])
  display.chooseLanes(['HG00097.1', 'HG00099.1'])
  const key = display.settingsFetchInputs
  display.hideLane('HG00097.1')
  expect(display.laneChoice).toEqual(['HG00097.1', 'HG00099.1'])
  expect(display.hiddenLanes).toEqual(['HG00097.1'])
  expect(display.rowAssemblies).toEqual(['HG00099.1'])
  expect(display.settingsFetchInputs).toEqual(key)
  display.showLane('HG00097.1')
  expect(display.laneChoice).toEqual(['HG00097.1', 'HG00099.1'])
  expect(display.hiddenLanes).toEqual([])
  expect(display.rowAssemblies).toEqual(['HG00097.1', 'HG00099.1'])
})

describe('the picker submit', () => {
  const lanes = () => [
    mateRecord('r1', 'volvox_random'),
    mateRecord('r2', 'sample#1#a'),
  ]

  test('every lane ticked writes no choice, so later lanes are not shut out', () => {
    const display = createDisplay()
    display.setFeatures(lanes())
    display.hideLane('sample#1#a')
    display.chooseLanes(['volvox_random', 'sample#1#a'])
    expect(display.laneChoice).toEqual([])
    display.chooseLanes(['sample#1#a'])
    expect(display.laneChoice).toEqual(['sample#1#a'])
  })

  test("over a track naming its lanes, every lane is written out and the track's own are no choice", () => {
    const { display } = createDisplayWithSession({
      syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
      trackAssemblyNames: ['volvox', 'HG00097.1'],
    })
    display.setAdapterHeader({
      adapterConfig: display.adapterConfig,
      value: { lanes: [{ name: 'HG00097.1' }, { name: 'HG00099.1' }] },
    })
    display.chooseLanes(['HG00097.1', 'HG00099.1'])
    expect(display.laneChoice).toEqual(['HG00097.1', 'HG00099.1'])
    display.chooseLanes(['HG00097.1'])
    expect(display.laneChoice).toEqual([])
  })

  test('a chosen lane this window does not place is offered ticked, and unticking it drops it', () => {
    const display = createDisplay()
    display.setFeatures(lanes())
    display.setSelectedLanes(['volvox_random', 'far#1#away'])
    const offered = display.laneUniverse.find(l => l.name === 'far#1#away')
    expect(offered).toMatchObject({ placed: false, drawn: true })
    display.chooseLanes(['sample#1#a', 'far#1#away'])
    expect(display.laneChoice).toEqual(['sample#1#a', 'far#1#away'])
    display.chooseLanes(['sample#1#a'])
    expect(display.laneChoice).toEqual(['sample#1#a'])
  })
})

test('a mate lane can become the anchor only on a source that aligns lanes to each other', () => {
  const plain = createDisplay()
  expect(plain.canReanchor).toBe(true)
  plain.setAdapterHeader({
    adapterConfig: plain.adapterConfig,
    value: { anchorAssemblyName: 'volvox' },
  })
  expect(plain.canReanchor).toBe(false)

  const graph = createDisplay()
  graph.setAdapterHeader({
    adapterConfig: graph.adapterConfig,
    value: { lanes: [{ name: 'HG1#1' }, { name: 'HG1#2' }] },
  })
  expect(graph.canReanchor).toBe(false)
  graph.setAdapterHeader({
    adapterConfig: graph.adapterConfig,
    value: { lanes: [{ name: 'HG1#1' }, { name: 'volvox' }] },
  })
  expect(graph.canReanchor).toBe(true)
})

test('rows.labels names a lane in place of its assembly, by any spelling', () => {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random', 'volvox_ins'],
    geneTracks: [],
    assemblyAliases: { vr: 'volvox_random' },
  })
  display.setFeatures(
    ['volvox_random', 'volvox_ins'].map(
      (assemblyName, i) =>
        new SimpleFeature({
          uniqueId: `f${i}`,
          name: `gene${i}`,
          refName: 'ctgA',
          start: 100,
          end: 300,
          strand: 1,
          mate: { assemblyName, refName: 'ctgB', start: 100, end: 300 },
        }),
    ),
  )
  const unlabelled = display.laneLabel('volvox_ins')
  setConf(display, ['rows', 'labels'], { vr: 'Random strain' })
  expect(
    Object.fromEntries(
      display.laneStack.lanes.map(lane => [lane.assemblyName, lane.label]),
    ),
  ).toMatchObject({ volvox_random: 'Random strain', volvox_ins: unlabelled })
})

test('a pan over the records held works out no lane gap again', () => {
  const { display } = createDisplayWithSession({ geneTracks: [] })
  const view = display.lgv
  view.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 50_000, assemblyName: 'volvox' },
  ])
  view.zoomTo(10)
  view.scrollTo(0)
  view.settleCoarseBlocks()
  display.setFeatures([mateRecord('r1', 'volvox_random')])
  const worked = new Set<unknown>()
  const windows = new Set<number>()
  const dispose = autorun(() => {
    windows.add(display.lgv.settledDynamicBlocks[0]!.start)
    worked.add(display.laneIndels)
  })
  for (const px of [100, 200]) {
    view.scrollTo(px)
    view.settleCoarseBlocks()
  }
  dispose()
  expect(windows.size).toBe(3)
  expect(worked.size).toBe(1)
})

describe('one lane per copy', () => {
  // each anchor gene pairs with one gene on each of two contigs of one genome
  const setup = () => {
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', 'volvox_random'],
      geneTracks: [],
      assemblyAliases: { vr: 'volvox_random' },
    })
    display.setFeatures(
      ['ctgB', 'ctgC'].flatMap(refName =>
        [100, 400, 700].map(
          start =>
            new SimpleFeature({
              uniqueId: `${refName}-${start}`,
              name: `gene${start}`,
              refName: 'ctgA',
              start,
              end: start + 100,
              strand: 1,
              mate: {
                assemblyName: 'volvox_random',
                refName,
                start,
                end: start + 100,
              },
            }),
        ),
      ),
    )
    display.setLaneField('refName')
    return display
  }

  test('draws a lane per contig, each read against the anchor', () => {
    const display = setup()
    expect(display.rowAssemblies).toEqual([
      '{volvox_random}ctgB',
      '{volvox_random}ctgC',
    ])
    expect(display.rowsVsAnchor).toBe(true)
    expect(display.laneFetchKinds.laneRows).toBe(false)
    expect(display.laneLabel('{volvox_random}ctgC')).toBe('volvox_random ctgC')
    expect(display.lanesToDescribe).toEqual([])
  })

  test('the anchor stacks where rows.sort names it, under any spelling', () => {
    const display = setup()
    display.setDomain(['{vr}ctgC', 'volvox', '{volvox_random}ctgB'])
    expect(display.anchorRow).toBe(1)
    expect(
      display.laneStack.lanes.map(l => [l.assemblyName, l.isAnchor]),
    ).toEqual([
      ['{volvox_random}ctgC', false],
      ['volvox', true],
      ['{volvox_random}ctgB', false],
    ])
  })

  test('switching back draws one lane for the genome', () => {
    const display = setup()
    display.setLaneField('assembly')
    expect(display.rowAssemblies).toEqual(['volvox_random'])
    expect(display.rowsVsAnchor).toBe(false)
  })

  test('switching back with copy lanes kept draws their genome lane', () => {
    const display = setup()
    setConf(display, ['rows', 'kept'], kept2)
    expect(display.rowAssemblies).toEqual(kept2)
    display.setLaneField('assembly')
    expect(display.rowAssemblies).toEqual(['volvox_random'])
    expect(display.unalignedChosenLanes).toEqual([])
  })

  // a gene pair per start on each named contig
  const pairsOn = (contigs: [string, string, number][], step = 100) =>
    contigs.flatMap(([assemblyName, refName, count]) =>
      Array.from(
        { length: count },
        (_, i) =>
          new SimpleFeature({
            uniqueId: `${assemblyName}-${refName}-${i}`,
            name: `gene${i}`,
            refName: 'ctgA',
            start: 100 + i * step,
            end: 100 + i * step + step / 2,
            strand: 1,
            mate: {
              assemblyName,
              refName,
              start: 100 + i * step,
              end: 100 + i * step + step / 2,
            },
          }),
      ),
    )
  const clickLabel = (items: readonly unknown[], label: string) => {
    const item = items.find(
      (i): i is { label: string; onClick: () => void } =>
        typeof i === 'object' &&
        i !== null &&
        'label' in i &&
        i.label === label &&
        'onClick' in i,
    )
    item?.onClick()
    return item !== undefined
  }
  const kept2 = ['{volvox_random}ctgB', '{volvox_random}ctgC']

  test('auto draws copy lanes where the track names one genome besides the anchor, or none', () => {
    const autoField = (trackAssemblyNames: string[]) =>
      createDisplayWithSession({
        trackAssemblyNames,
        geneTracks: [],
        laneField: 'auto',
      }).display.laneField
    expect(autoField(['volvox', 'volvox_random'])).toBe('refName')
    expect(autoField(['volvox'])).toBe('refName')
    expect(autoField(['volvox', 'volvox_random', 'volvox_ins'])).toBe(
      'assembly',
    )
  })

  test('auto draws genome lanes over a graph whose track names its reference alone, before its header lands and after', () => {
    const { display } = createDisplayWithSession({
      syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
      trackAssemblyNames: ['volvox'],
      geneTracks: [],
      laneField: 'auto',
    })
    const land = (lanes: string[]) => {
      display.setAdapterHeader({
        adapterConfig: display.adapterConfig,
        value: { lanes: lanes.map(name => ({ name })) },
      })
    }
    display.setFeatures(
      ['h1', 'h2'].map((name, i) => mateRecord(`r${i}`, name)),
    )
    expect(display.rowAssemblies).toEqual(['h1', 'h2'])
    land(['h1', 'h2'])
    expect(display.rowAssemblies).toEqual(['h1', 'h2'])
    expect(display.rowsVsAnchor).toBe(false)
    expect(display.laneFetchKinds.lanePairs).toBe(true)
    land(['volvox', 'h1'])
    expect(display.laneField).toBe('refName')
  })

  test('auto draws the copies of the one mate a track lists, whatever its source declares and before it says', () => {
    const { display } = createDisplayWithSession({
      syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
      trackAssemblyNames: ['volvox', 'h1'],
      geneTracks: [],
      laneField: 'auto',
    })
    expect(display.laneField).toBe('refName')
    display.setAdapterHeader({
      adapterConfig: display.adapterConfig,
      value: { lanes: ['h1', 'h2', 'h3'].map(name => ({ name })) },
    })
    expect(display.laneField).toBe('refName')
  })

  test('a lane field the reader wrote wins over auto', () => {
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', 'volvox_random'],
      geneTracks: [],
      laneField: 'auto',
    })
    display.setLaneField('assembly')
    expect(display.laneField).toBe('assembly')
  })

  describe('a sort written under one lane field', () => {
    const stage = (tree?: string) => {
      const { display } = createDisplayWithSession({
        trackAssemblyNames: ['volvox', 'a', 'b'],
        geneTracks: [],
        laneField: 'refName',
      })
      setConf(display, ['rows', 'tree'], tree)
      display.setFeatures(
        pairsOn([
          ['a', 'c1', 5],
          ['a', 'c2', 4],
          ['b', 'c1', 3],
        ]),
      )
      return display
    }
    const move = (display: MultiWaySyntenyDisplayModel, lane: string) => {
      const row = display.laneStack.lanes.find(l => l.assemblyName === lane)!
      clickLabel(laneHeaderMenuItems(display, row), 'Move up')
    }

    test('copy lanes reordered leave the genome lanes free to move', () => {
      const display = stage()
      move(display, '{a}c2')
      expect(display.laneOrder).toEqual(['volvox', '{a}c2', '{a}c1', '{b}c1'])
      display.setLaneField('assembly')
      expect(display.laneOrder).toEqual(['volvox', 'a', 'b'])
      move(display, 'b')
      expect(display.laneOrder).toEqual(['volvox', 'b', 'a'])
    })

    test('a copy moved leaves the genomes a config sorts in their order where the next window places other copies', () => {
      const display = stage()
      setConf(display, ['rows', 'sort'], ['b', 'a'])
      move(display, '{a}c2')
      expect(display.laneOrder).toEqual(['volvox', '{b}c1', '{a}c2', '{a}c1'])
      display.setFeatures(
        pairsOn([
          ['a', 'c7', 5],
          ['b', 'c7', 3],
        ]),
      )
      expect(display.laneOrder).toEqual(['volvox', '{b}c7', '{a}c7'])
    })

    test('genome lanes reordered leave the copy lanes free to move, and the tree they still follow drawn', () => {
      const display = stage('(volvox,(a,b));')
      display.setLaneField('assembly')
      move(display, 'b')
      display.setLaneField('refName')
      expect(display.laneOrder).toEqual(['volvox', '{b}c1', '{a}c1', '{a}c2'])
      move(display, '{a}c2')
      expect(display.laneOrder).toEqual(['volvox', '{b}c1', '{a}c2', '{a}c1'])
      expect(display.laneTreeHolds).toBe(true)
      move(display, '{a}c2')
      expect(display.laneOrder).toEqual(['volvox', '{a}c2', '{b}c1', '{a}c1'])
    })
  })

  test.each([
    ['auto', ['volvox', 'h1', 'h2'], true, 'piece'],
    ['auto', ['volvox', 'h1', 'h2'], false, 'assembly'],
    ['auto', ['volvox', 'h1'], false, 'assembly'],
    ['piece', ['volvox', 'h1'], false, 'piece'],
    ['refName', ['volvox', 'h1', 'h2'], false, 'assembly'],
  ] as const)(
    'turned on and off over a track set to %s naming %j, haplotype lanes %s, gives %s lanes',
    (laneField, trackAssemblyNames, haplotypeLanes, off) => {
      const { display } = createDisplayWithSession({
        trackAssemblyNames: [...trackAssemblyNames],
        geneTracks: [],
        laneField,
      })
      display.setAdapterHeader({
        adapterConfig: display.adapterConfig,
        value: { haplotypeLanes },
      })
      const toggle = () => {
        clickLabel(lanesMenuItem(display).subMenu, 'One lane per copy')
      }
      if (display.laneField !== 'refName') {
        toggle()
      }
      expect(display.laneField).toBe('refName')
      toggle()
      expect(display.laneField).toBe(off)
    },
  )

  test("the tutorial's steps stack the older copy above the anchor and the ortholog below", () => {
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', 'volvox_random'],
      geneTracks: [],
      laneField: 'auto',
    })
    // ctgB the ortholog, ctgC an older copy keeping fewer genes, ctgD a third
    display.setFeatures(
      pairsOn([
        ['volvox_random', 'ctgB', 8],
        ['volvox_random', 'ctgC', 3],
        ['volvox_random', 'ctgD', 2],
      ]),
    )
    expect(display.rowAssemblies).toEqual([
      '{volvox_random}ctgB',
      '{volvox_random}ctgC',
      '{volvox_random}ctgD',
    ])
    // Choose lanes, unticking ctgD
    display.chooseLanes(
      display.laneUniverse
        .filter(l => l.drawn && l.name !== '{volvox_random}ctgD')
        .map(l => l.name),
    )
    expect(display.laneOrder).toEqual([
      'volvox',
      '{volvox_random}ctgB',
      '{volvox_random}ctgC',
    ])
    const moveUpOlder = () => {
      const lane = display.laneStack.lanes.find(
        l => l.assemblyName === '{volvox_random}ctgC',
      )!
      return clickLabel(laneHeaderMenuItems(display, lane), 'Move up')
    }
    expect(moveUpOlder()).toBe(true)
    expect(moveUpOlder()).toBe(true)
    expect(display.laneOrder).toEqual([
      '{volvox_random}ctgC',
      'volvox',
      '{volvox_random}ctgB',
    ])
    expect(getConf(display, ['rows', 'sort'])).toEqual([
      '{volvox_random}ctgC',
      'volvox',
      '{volvox_random}ctgB',
    ])
  })

  test('with genome lanes the anchor stacks first whatever rows.sort says, and offers no move', () => {
    const display = setup()
    display.setLaneField('assembly')
    display.setDomain(['volvox_random', 'volvox'])
    expect(display.anchorRow).toBe(0)
    expect(display.laneOrder).toEqual(['volvox', 'volvox_random'])
    const anchorLane = display.laneStack.lanes.find(l => l.isAnchor)!
    expect(
      laneHeaderMenuItems(display, anchorLane).flatMap(i =>
        'label' in i ? [i.label] : [],
      ),
    ).not.toContain('Move down')
  })

  test('with genome lanes a star keeps its lane-above alignment and its vs badge names the anchor assembly', () => {
    const decide = jest.spyOn(laneStage, 'decideLanesOn')
    const display = setup()
    display.setLaneField('assembly')
    setConf(display, ['rows', 'labels'], { volvox: 'Volvox' })
    display.setAdapterHeader({
      adapterConfig: display.adapterConfig,
      value: { anchorAssemblyName: 'volvox' },
    })
    expect(display.rowsVsAnchor).toBe(true)
    expect(display.againstAnchor).toBe('volvox')
    display.settledLaneDecisions({ previous: new Map(), frozen: new Map() })
    expect(decide.mock.calls.at(-1)?.[1].vsAnchor).toBe(false)
    display.setLaneField('refName')
    expect(display.againstAnchor).toBe('Volvox')
    display.settledLaneDecisions({ previous: new Map(), frozen: new Map() })
    expect(decide.mock.calls.at(-1)?.[1].vsAnchor).toBe(true)
    decide.mockRestore()
  })

  test('a copy lane under the floor is offered unticked, and choosing it draws it', () => {
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', 'volvox_random'],
      geneTracks: [],
    })
    // every pair inside the 1 kb window, where the floor weighs them
    display.setFeatures(
      pairsOn(
        [
          ['volvox_random', 'ctgB', 20],
          ['volvox_random', 'ctgC', 1],
        ],
        40,
      ),
    )
    display.setLaneField('refName')
    expect(display.rowAssemblies).toEqual(['{volvox_random}ctgB'])
    expect(display.laneUniverse.map(l => [l.name, l.placed, l.drawn])).toEqual([
      ['{volvox_random}ctgB', true, true],
      ['{volvox_random}ctgC', true, false],
    ])
    display.chooseLanes(display.laneUniverse.map(l => l.name))
    expect(display.rowAssemblies).toEqual([
      '{volvox_random}ctgB',
      '{volvox_random}ctgC',
    ])
  })

  test('Show every lane counts the copy lanes the reset draws, not its genome or those under the floor', () => {
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', 'volvox_random'],
      geneTracks: [],
    })
    display.setFeatures(
      pairsOn(
        [
          ['volvox_random', 'ctgB', 20],
          ['volvox_random', 'ctgC', 1],
        ],
        40,
      ),
    )
    display.setLaneField('refName')
    display.chooseLanes(['{volvox_random}ctgB'])
    expect(laneResetLabel(display)).toBe('Show every lane (1)')
    display.setSelectedLanes(undefined)
    expect(display.rowAssemblies).toHaveLength(1)
  })

  test('a copy whose pairs all sit past the viewport draws no lane', () => {
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', 'volvox_random'],
      geneTracks: [],
      laneField: 'refName',
    })
    display.lgv.setDisplayedRegions([
      { refName: 'ctgA', start: 0, end: 50_000, assemblyName: 'volvox' },
    ])
    display.lgv.zoomTo(1)
    display.lgv.scrollTo(0)
    const offscreen = pairsOn([['volvox_random', 'ctgD', 5]]).map(
      f =>
        new SimpleFeature({
          ...f.toJSON(),
          name: `far-${f.get('name')}`,
          start: f.get('start') + 20_000,
          end: f.get('end') + 20_000,
        }),
    )
    display.setFeatures([
      ...pairsOn([['volvox_random', 'ctgB', 6]]),
      ...offscreen,
    ])
    expect(display.rowAssemblies).toEqual(['{volvox_random}ctgB'])
  })

  test("the anchor's own genome draws a lane per other contig, never the anchor's", () => {
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox'],
      geneTracks: [],
    })
    display.setFeatures(
      pairsOn([
        ['volvox', 'ctgA', 5],
        ['volvox', 'ctgB', 4],
      ]),
    )
    expect(display.rowAssemblies).toEqual([])
    display.setLaneField('refName')
    expect(display.rowAssemblies).toEqual(['{volvox}ctgB'])
    expect(display.laneUniverse.map(l => l.name)).toEqual(['{volvox}ctgB'])
  })

  test('a copy lane rows.sort spells by alias finds its data once its genome loads', () => {
    const loaded = observable.box(false)
    const aliased = testAssembly({
      aliases: { chr9: 'NC_081813.1', chr11: 'NC_081815.1' },
    })
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', 'volvox_random'],
      geneTracks: [],
      assemblyAliases: { grape: 'volvox_random' },
      assemblyOf: name =>
        name === 'volvox_random'
          ? {
              ...aliased,
              get initialized() {
                return loaded.get()
              },
              getCanonicalRefName2: (refName: string) =>
                loaded.get() ? aliased.getCanonicalRefName2(refName) : refName,
            }
          : testAssembly(),
    })
    display.setFeatures(
      pairsOn([
        ['volvox_random', 'NC_081815.1', 8],
        ['volvox_random', 'NC_081813.1', 3],
      ]),
    )
    display.setLaneField('refName')
    display.setDomain(['{grape}chr9', 'volvox', '{grape}chr11'])
    const orders: string[][] = []
    const dispose = autorun(() => {
      orders.push(display.laneOrder)
    })
    runInAction(() => {
      loaded.set(true)
    })
    dispose()
    expect(orders[0]).toEqual([
      'volvox',
      '{volvox_random}NC_081815.1',
      '{volvox_random}NC_081813.1',
    ])
    expect(orders.at(-1)).toEqual([
      '{volvox_random}NC_081813.1',
      'volvox',
      '{volvox_random}NC_081815.1',
    ])
  })
})

test('Move up reorders a lane the order names by another spelling', () => {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random', 'volvox_ins'],
    geneTracks: [],
    assemblyAliases: { vr: 'volvox_random' },
  })
  display.setFeatures(
    ['volvox_random', 'volvox_ins'].map(
      (assemblyName, i) =>
        new SimpleFeature({
          uniqueId: `f${i}`,
          name: `gene${i}`,
          refName: 'ctgA',
          start: 100,
          end: 300,
          strand: 1,
          mate: { assemblyName, refName: 'ctgB', start: 100, end: 300 },
        }),
    ),
  )
  display.setDomain(['vr'])
  expect(display.rowAssemblies).toEqual(['volvox_random', 'volvox_ins'])
  const lane = display.laneStack.lanes.find(
    l => l.assemblyName === 'volvox_ins',
  )!
  const [moveUp] = laneHeaderMenuItems(display, lane)
  expect(moveUp && 'label' in moveUp && moveUp.label).toBe('Move up')
  if (moveUp && 'onClick' in moveUp) {
    moveUp.onClick()
  }
  expect(display.rowAssemblies).toEqual(['volvox_ins', 'volvox_random'])
})

test('a lane selection narrows the stack and survives a refetch', () => {
  const display = createDisplay()
  const window = () => [
    mateRecord('r1', 'volvox_random'),
    mateRecord('r2', 'sample#1#a'),
    mateRecord('r3', 'sample#1#b'),
  ]
  display.setFeatures(window())
  expect(display.rowAssemblies).toEqual([
    'volvox_random',
    'sample#1#a',
    'sample#1#b',
  ])
  expect(display.laneSelection).toBeUndefined()

  display.setSelectedLanes(['sample#1#a', 'volvox_random'])
  expect(display.rowAssemblies).toEqual(['volvox_random', 'sample#1#a'])
  display.setFeatures(window())
  expect(display.rowAssemblies).toEqual(['volvox_random', 'sample#1#a'])
  expect(display.laneChoice).toEqual(['sample#1#a', 'volvox_random'])
  display.setDomain(['sample#1#a'])
  expect(display.rowAssemblies).toEqual(['sample#1#a', 'volvox_random'])
  display.hideLane('volvox_random')
  expect(display.rowAssemblies).toEqual(['sample#1#a'])
  expect(display.laneChoice).toEqual(['sample#1#a', 'volvox_random'])
  expect(display.hiddenLanes).toEqual(['volvox_random'])

  display.setSelectedLanes(undefined)
  expect(display.laneSelection).toBeUndefined()
  expect(display.laneChoice).toEqual([])
})

test('a graph track opens on its own assemblies beside the anchor', () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
    trackAssemblyNames: ['volvox', 'HG00097.1', 'HG00099.1'],
  })
  expect(display.laneSelection).toEqual(['HG00097.1', 'HG00099.1'])
  expect(display.rpcProps()).toEqual({
    haplotypes: ['HG00097.1', 'HG00099.1'],
  })
  display.setSelectedLanes(['HG00097.1'])
  expect(laneResetLabel(display)).toBe("Show the track's lanes (2)")
})

test('the header read and the fetch name the lanes a lane-declaring source reads', async () => {
  const calls: { name: string; args: Record<string, unknown> }[] = []
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
    trackAssemblyNames: ['volvox', 'HG00097.1', 'HG00099.1'],
    rpc: async (name, args) => {
      calls.push({ name, args })
      return name === 'CoreGetInfo' ? { hasCoarseTier: false } : []
    },
  })
  await until(() => calls.some(c => c.name === 'MultiWayGetFeatures'))
  await until(() => calls.some(c => c.name === 'CoreGetInfo'))
  const lanes = ['HG00097.1', 'HG00099.1']
  expect(calls.find(c => c.name === 'CoreGetInfo')!.args.haplotypes).toEqual(
    lanes,
  )
  const fetch = calls.find(c => c.name === 'MultiWayGetFeatures')!.args
  expect(fetch.haplotypes).toEqual(lanes)
  expect(fetch.opts).not.toHaveProperty('haplotypes')
  expect(display.fetchLaneSelection).toEqual(lanes)
})

test('a lane selection reaches the fetch only where the adapter can cut on it', () => {
  // MCScanBlocksAdapter declares no lane universe
  const plain = createDisplay()
  plain.setSelectedLanes(['sample#1#a'])
  expect(plain.laneSelection).toEqual(['sample#1#a'])
  expect(plain.fetchLaneSelection).toBeUndefined()
  expect(plain.rpcProps()).toEqual({ haplotypes: undefined })

  // the graph adapter declares its lanes in its header
  const { display: graph } = createDisplayWithSession({
    syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
    trackAssemblyNames: ['volvox'],
  })
  const everyLane = graph.settingsFetchInputs
  expect(graph.fetchLaneSelection).toBeUndefined()

  graph.setSelectedLanes(['HG00097.1', 'HG00099.1'])
  expect(graph.fetchLaneSelection).toEqual(['HG00097.1', 'HG00099.1'])
  expect(graph.rpcProps()).toEqual({
    haplotypes: ['HG00097.1', 'HG00099.1'],
  })
  const eightLanes = graph.settingsFetchInputs
  expect(eightLanes).not.toEqual(everyLane)

  graph.setSelectedLanes(['HG00097.1'])
  expect(graph.settingsFetchInputs).not.toEqual(eightLanes)
  graph.setSelectedLanes(undefined)
  expect(graph.fetchLaneSelection).toBeUndefined()
  expect(graph.settingsFetchInputs).toEqual(everyLane)
})

test('the track menu offers the picker once there is a choice, and the way back out of a selection', () => {
  const display = createDisplay()
  const labels = () =>
    lanesMenuItem(display).subMenu.map(i => ('label' in i ? i.label : '—'))
  display.setFeatures([mateRecord('r1', 'volvox_random')])
  expect(labels()).not.toContain('Choose lanes...')
  display.setFeatures([
    mateRecord('r1', 'volvox_random'),
    mateRecord('r2', 'sample#1#a'),
  ])
  expect(labels()).toContain('Choose lanes...')
  display.setSelectedLanes(['sample#1#a'])
  expect(labels()).toContain('Show every lane (2)')
})

test('declaredLanesOf reads a header that names lanes and nothing else', () => {
  expect(declaredLanesOf(null)).toEqual([])
  expect(declaredLanesOf({ hasCoarseTier: true })).toEqual([])
  expect(declaredLanesOf({ lanes: 'HG1' })).toEqual([])
  expect(
    declaredLanesOf({ lanes: [{ name: 'HG1#1', label: 3, group: 'HG1' }] }),
  ).toEqual([{ name: 'HG1#1', label: undefined, group: 'HG1' }])
})

test("each lane's color is its rows.colors pin, else its source's, else none, the anchor's from anchorColor", async () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
    rpc: async name =>
      name === 'CoreGetInfo'
        ? {
            hasCoarseTier: false,
            anchorAssemblyName: 'volvox',
            anchorColor: 'black',
            lanes: [
              { name: 'HG1#1', color: 'red' },
              { name: 'HG1#2', color: 'blue' },
              { name: 'HG2#1' },
            ],
          }
        : [],
  })
  await when(() => display.adapterHeader !== undefined, { timeout: 5000 })
  const colors = () =>
    ['volvox', 'HG1#1', 'HG1#2', 'HG2#1'].map(name => display.laneColor(name))
  expect(colors()).toEqual(['black', 'red', 'blue', undefined])
  display.setLaneColor('volvox', 'gold')
  display.setLaneColor('HG1#1', 'green')
  display.setLaneColor('HG2#1', 'purple')
  expect(colors()).toEqual(['gold', 'green', 'blue', 'purple'])
  expect(getConf(display, ['rows', 'colors'])).toEqual({
    volvox: 'gold',
    'HG1#1': 'green',
    'HG2#1': 'purple',
  })
  display.setLaneColor('HG1#1', undefined)
  expect(colors()).toEqual(['gold', 'red', 'blue', 'purple'])
})

test('the ribbon label table accumulates across fetches and re-keys on a mode pick', () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: {
      type: 'MCScanBlocksAdapter',
      attributeColumns: ['group', 'color'],
    },
  })
  const row = (id: string, group: string, color?: string) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand: 1,
      name: id,
      group,
      ...(color ? { color } : {}),
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 300,
      },
    })
  display.setRibbonColorField('group')
  // `color` is parsed for the labels' palette, never offered as a mode
  expect(display.ribbonColorAttributes).toEqual(['group'])
  const group = () => display.ribbonAttributeRanges.group
  display.setFeatures([row('f1', 'B1'), row('f2', 'A1a', '#4DB5E3')])
  expect(group()).toEqual({
    labels: ['B1', 'A1a'],
    colors: { A1a: '#4DB5E3' },
  })
  display.setFeatures([row('f3', 'C1'), row('f2', 'A1a')])
  expect(group()).toEqual({
    labels: ['B1', 'A1a', 'C1'],
    colors: { A1a: '#4DB5E3' },
  })
  display.setRibbonColorField('group')
  expect(group()).toEqual({ labels: ['C1', 'A1a'], colors: {} })
})

test('a ribbonColorDomain moves the label table, and the key with it', () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: {
      type: 'MCScanBlocksAdapter',
      attributeColumns: ['group'],
    },
  })
  const row = (id: string, group: string) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand: 1,
      name: id,
      group,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 300,
      },
    })
  const labels = () => {
    const range = display.ribbonAttributeRanges.group
    return range && 'labels' in range ? range.labels : []
  }
  display.setRibbonColorField('group')
  display.setFeatures([row('f1', 'B1'), row('f2', 'A1a'), row('f3', 'C1')])
  display.setLaneFrames(new Map([['volvox_random', decisionOn('ctgB', 200)]]))
  expect(labels()).toEqual(['B1', 'A1a', 'C1'])

  setConf(display, ['ribbons', 'encoding', 'color', 'scale', 'domain'], ['C1'])
  expect(labels()).toEqual(['C1', 'A1a', 'B1'])
  const ribbons = display.colorScales.find(scale => scale.id === 'ribbons')
  expect(
    ribbons?.kind === 'categorical' ? ribbons.entries.map(e => e.label) : [],
  ).toEqual(['C1', 'A1a', 'B1'])
})

test("the ribbon color's range paints the domain, and names and title name its key", () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: {
      type: 'MCScanBlocksAdapter',
      attributeColumns: ['group'],
    },
  })
  const row = (id: string, group: string) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand: 1,
      name: id,
      group,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 300,
      },
    })
  const color = {
    field: 'group',
    scale: { domain: ['C1'], range: ['#ff0000'], names: ['Core'] },
    legend: { title: 'Gene family' },
  }
  display.configuration.ribbons.encoding.setSubschema('color', color)
  display.setFeatures([row('f1', 'B1'), row('f2', 'C1')])
  display.setLaneFrames(new Map([['volvox_random', decisionOn('ctgB', 200)]]))
  const mode = resolveCategoricalMode('group', display.ribbonAttributeRanges)!
  expect(categoricalColor(mode, 'C1')).toBe('#ff0000')
  const ribbons = display.colorScales.find(scale => scale.id === 'ribbons')
  expect(ribbons?.title).toBe('Gene family')
  expect(
    ribbons?.kind === 'categorical' ? ribbons.entries.map(e => e.label) : [],
  ).toEqual(['Core', 'B1'])
  display.setRibbonColorField('group')
  expect(getSnapshot(display.configuration.ribbons.encoding.color)).toEqual(
    color,
  )
})

test("the ribbon color's scheme paints a listed domain one color per value", () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: {
      type: 'MCScanBlocksAdapter',
      attributeColumns: ['group'],
    },
  })
  const row = (id: string, group: string) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand: 1,
      name: id,
      group,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 300,
      },
    })
  display.configuration.ribbons.encoding.setSubschema('color', {
    field: 'group',
    scale: { domain: ['C1', 'B1'], scheme: 'viridis' },
  })
  display.setFeatures([row('f1', 'B1'), row('f2', 'C1')])
  const [first, last] = stopsFromRampLut(
    rampLutOf({ scheme: 'viridis' }),
    2,
  ).map(stop => stop.color)
  const mode = resolveCategoricalMode('group', display.ribbonAttributeRanges)!
  expect(categoricalColor(mode, 'C1')).toBe(first)
  expect(categoricalColor(mode, 'B1')).toBe(last)
})

test('a picked ribbon mode is written as the ribbon color channel', () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: {
      type: 'MCScanBlocksAdapter',
      attributeColumns: ['group'],
    },
  })
  const ribbonColor = () =>
    getSnapshot(display.configuration.ribbons.encoding.color)
  display.configuration.ribbons.encoding.setSubschema('color', {
    value: 'grey',
  })
  display.setRibbonColorField('group')
  setConf(display, ['ribbons', 'encoding', 'color', 'scale', 'domain'], ['C1'])
  display.setRibbonColorField('group')
  expect(ribbonColor()).toEqual({
    value: 'grey',
    field: 'group',
    scale: { domain: ['C1'] },
  })
  display.setRibbonColorValue('grey')
  expect(ribbonColor()).toEqual({ value: 'grey' })
  expect(display.ribbonColorField).toBeUndefined()
  expect(display.ribbonColor).toBe('grey')
  display.setRibbonColorField('group')
  expect(display.ribbonColorField).toBe('group')
  expect(display.ribbonColorDomain).toEqual(['C1'])
  display.setRibbonColorField('strand')
  expect(ribbonColor()).toEqual({ value: 'grey', field: 'strand' })
  expect(display.ribbonColorField).toBe('strand')
  display.setRibbonColorField('mapq')
  expect(ribbonColor()).toEqual({ value: 'grey', field: 'mapq' })
  expect(display.ribbonColorField).toBe('mapq')
  display.setRibbonColorField('other')
  expect(ribbonColor()).toEqual({ value: 'grey', field: 'other' })
})

test('a ribbon color field is a preset or a column, and a palette is refused', () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: {
      type: 'MCScanBlocksAdapter',
      attributeColumns: ['group'],
    },
  })
  const { encoding } = display.configuration.ribbons
  encoding.setSubschema('color', { field: 'group' })
  expect(display.ribbonColorField).toBe('group')
  expect(() =>
    encoding.setSubschema('color', { field: 'group', palette: ['red'] }),
  ).toThrow('RibbonColor takes value, field, scale and legend, not palette')
  for (const field of ['strand', 'identity', 'mapq', 'dnds']) {
    encoding.setSubschema('color', field)
    expect(display.ribbonColorField).toBe(field)
  }
  expect(() =>
    encoding.setSubschema('color', { scale: { type: 'strand' } }),
  ).toThrow()
})

test('identity ribbons key their ramp only when a record carries an identity', () => {
  const display = createDisplay()
  display.setRibbonColorField('identity')
  display.setFeatures([mateRecord('r1', 'volvox_random')])
  expect(display.colorScales.map(scale => scale.id)).toEqual([])
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'r2',
      refName: 'ctgA',
      start: 100,
      end: 300,
      strand: 1,
      identity: 0.93,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 300,
      },
    }),
  ])
  expect(display.colorScales.map(scale => [scale.id, scale.kind])).toEqual([
    ['ribbons', 'ramp'],
  ])
})

test('the fit sees a record cut to the canvas, the picture sees it whole', () => {
  const display = createDisplay()
  const overhang = new SimpleFeature({
    uniqueId: 'r1',
    refName: 'ctgA',
    start: 0,
    end: 1000,
    strand: 1,
    mate: {
      assemblyName: 'volvox_random',
      refName: 'ctgB',
      start: 5000,
      end: 6000,
    },
  })
  display.setFeatures([overhang])
  expect(display.lgv.settledDynamicBlocks.map(b => [b.start, b.end])).toEqual([
    [0, 800],
  ])
  const feature = overhang
  expect(display.visibleGroups.map(g => g.mates.get('volvox_random'))).toEqual([
    [{ refName: 'ctgB', start: 5000, end: 6000, orientation: 1, feature }],
  ])
  // the canvas is the 800 px view less the 2 px track outline
  const canvasBp = display.canvasWidthPx * display.lgv.bpPerPx
  expect(canvasBp).toBe(798)
  expect(
    display.fitGroups.map(g =>
      g.mates.get('volvox_random')?.map(({ start, end }) => [start, end]),
    ),
  ).toEqual([[[5000, 5000 + canvasBp]]])
  expect(display.fitGroups.map(g => g.anchor)).toEqual([
    { refName: 'ctgA', start: 0, end: canvasBp },
  ])
})

test('a record running off the viewport aligns its lane on the part it shows', () => {
  const display = createDisplay()
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'r1',
      refName: 'ctgA',
      start: 0,
      end: 1000,
      strand: 1,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 5000,
        end: 6000,
      },
    }),
  ])
  const { lgv } = display
  const anchorAbsX = laneStage.anchorCentresOn(
    display.anchorStageAt(lgv.offsetPx, lgv.bpPerPx),
    display.fitGroups,
  )
  expect(anchorAbsX.get('r1')?.x).toBe(display.canvasWidthPx / 2)
  const decision = decideLaneFrames({
    groups: display.fitGroups,
    openingsOf: display.laneOpenings,
    assemblyNames: ['volvox_random'],
    anchorX: new Map([...anchorAbsX].map(([key, { x }]) => [key, x])),
    anchorCoordOf: group => anchorAbsX.get(group.key)!.coord,
    pxOfAnchor: coord => lgv.bpToPx(coord)?.offsetPx,
    unitBp: display.visibleBpSpan,
    width: display.canvasWidthPx,
    previous: new Map(),
  }).get('volvox_random')!
  const frame = frameFromDecision(
    decision,
    lgv.bpToPx(decision.pivotAnchor)!.offsetPx,
    display.visibleBpSpan,
    display.canvasWidthPx,
  )
  expect(frame.min).toBeCloseTo(5000)
})

// A view-wide canvas overhangs the outlined track box, which clips its right
// 2px: the scrollbar's edge and the lane header's inset with it.
test('the canvas fills the track box inside the outline, at the view’s scale', () => {
  const display = createDisplay()
  const { lgv } = display
  expect(lgv.showTrackOutlines).toBe(true)
  expect(display.canvasWidthPx).toBe(lgv.width - 2)
  expect(display.visibleBpSpan / display.canvasWidthPx).toBe(lgv.bpPerPx)
})

// ctgA:300-700 against a region ending at ctgA:500 draws the half over ctgA:300-500
describe('a record crossing a displayed region’s end', () => {
  test.each([
    ['forward', 1, [1300, 1500], undefined],
    ['reverse', -1, [1500, 1700], undefined],
    ['named', 1, [1300, 1500], 'gene1'],
  ])(
    'is cut on its lane where the anchor is cut, %s',
    (_, strand, shown, name) => {
      const display = createDisplay()
      display.lgv.setDisplayedRegions([
        { refName: 'ctgA', start: 0, end: 500, assemblyName: 'volvox' },
      ])
      display.setFeatures([
        new SimpleFeature({
          uniqueId: 'r1',
          name,
          refName: 'ctgA',
          start: 300,
          end: 700,
          strand,
          mate: {
            assemblyName: 'volvox_random',
            refName: 'ctgB',
            start: 1300,
            end: 1700,
          },
        }),
      ])
      display.setLaneFrames(
        new Map([['volvox_random', decisionOn('ctgB', 1200)]]),
      )
      const [anchor, lane] = display.laneStack.lanes
      const cell = display.ribbonGeometry.cells.get('ribbons:0')!
      if (cell.kind !== 'ribbons') {
        throw new Error('ribbons:0 is not a ribbon cell')
      }
      const { data } = cell
      expect(data.instanceCount).toBe(1)
      expect([data.bp1[0], data.bp2[0]]).toEqual(
        anchor!.spanOf('ctgA', 300, 500)!.map(Math.fround),
      )
      const [lo, hi] = lane!.spanOf('ctgB', shown[0]!, shown[1]!)!
      expect([data.bp4[0], data.bp3[0]]).toEqual(
        (strand === 1 ? [lo, hi] : [hi, lo]).map(Math.fround),
      )
    },
  )
})

test("a gene-table row the anchor lacks is read on each lane's own window and joins the lanes that carry it", async () => {
  const vioB = {
    refName: 'ctgB',
    start: 150,
    end: 250,
    strand: 1,
    name: 'vioB',
  }
  const laneCalls: string[] = []
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random', 'volvox_ins'],
    rpc: async (name, args) => {
      if (name !== 'MultiWayGetFeatures') {
        return []
      }
      const [region] = args.regions as { assemblyName: string }[]
      if (region?.assemblyName === 'volvox') {
        return []
      }
      laneCalls.push(region!.assemblyName)
      return region!.assemblyName === 'volvox_random'
        ? [
            new SimpleFeature({
              uniqueId: 'vioB-row',
              ...vioB,
              assemblyName: 'volvox_random',
              mates: [{ ...vioB, assemblyName: 'volvox_ins', orientation: 1 }],
            }),
          ]
        : []
    },
  })
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures([
    mateRecord('r1', 'volvox_random', 'g1'),
    mateRecord('r2', 'volvox_ins', 'g2'),
  ])
  display.setLaneFrames(
    new Map([
      ['volvox_random', decisionOn('ctgB', 200)],
      ['volvox_ins', decisionOn('ctgB', 200)],
    ]),
  )
  await until(() => display.anchorlessGroups.length === 1)
  expect(laneCalls.sort()).toEqual(['volvox_ins', 'volvox_random'])
  const { key } = display.anchorlessGroups[0]!
  const [anchor, upper, lower] = display.laneStack.lanes
  expect(anchor!.placements.has(key)).toBe(false)
  expect(upper!.placements.has(key)).toBe(true)
  expect(lower!.placements.has(key)).toBe(true)
  expect(
    display.ribbonGeometry.targets.find(t => t.groupKey === key)?.label,
  ).toBe('vioB\nnot in volvox')
})

test('a lane passing over the whole window is a row whose header says so, and not how far', () => {
  const display = createDisplay()
  display.setFeatures(
    [
      new SimpleFeature({
        uniqueId: 'f1',
        refName: 'ctgA',
        start: 100,
        end: 300,
        strand: 1,
        mate: {
          assemblyName: 'volvox_random',
          refName: 'ctgB',
          start: 100,
          end: 300,
        },
      }),
    ],
    undefined,
    undefined,
    NO_OPS,
    ['volvox_ins'],
  )
  expect(display.rowAssemblies).toEqual(['volvox_random', 'volvox_ins'])
  const row = display.laneHeaderRows.find(r => r.assemblyName === 'volvox_ins')
  expect(row?.changes?.text).toBe('no step on the reference here')
})

describe('a chosen lane the window places nothing in', () => {
  test('is a row at the foot whose header says so', () => {
    const display = createDisplay()
    display.setSelectedLanes(['volvox_ins', 'volvox_random'])
    display.setFeatures([mateRecord('r1', 'volvox_random')])
    expect(display.rowAssemblies).toEqual(['volvox_random', 'volvox_ins'])
    const row = display.laneHeaderRows.find(
      r => r.assemblyName === 'volvox_ins',
    )
    expect(row?.changes?.text).toBe('no alignment in this window')
    expect(
      display.laneHeaderRows.find(r => r.assemblyName === 'volvox_random')
        ?.changes,
    ).toBeUndefined()
  })

  test('draws no row before the fetch lands, nor while the landed fetch did not ask for it', () => {
    const display = createDisplay()
    display.setSelectedLanes(['volvox_random', 'volvox_ins'])
    expect(display.anchorRecordsLoaded).toBe(false)
    expect(display.rowAssemblies).toEqual([])
    display.setFeatures([mateRecord('r1', 'volvox_random')], undefined, [
      'volvox_random',
    ])
    expect(display.rowAssemblies).toEqual(['volvox_random'])
    display.setFeatures([mateRecord('r1', 'volvox_random')], undefined, [
      'volvox_random',
      'volvox_ins',
    ])
    expect(display.rowAssemblies).toEqual(['volvox_random', 'volvox_ins'])
  })

  test('draws no row unless chosen, or once hidden', () => {
    const display = createDisplay()
    display.setFeatures([mateRecord('r1', 'volvox_random')])
    expect(display.rowAssemblies).toEqual(['volvox_random'])
    display.setSelectedLanes(['volvox_random', 'volvox_ins'])
    display.hideLane('volvox_ins')
    expect(display.rowAssemblies).toEqual(['volvox_random'])
  })

  test('one passing over the whole window keeps its own header', () => {
    const display = createDisplay()
    display.setSelectedLanes(['volvox_random', 'volvox_ins'])
    display.setFeatures(
      [mateRecord('r1', 'volvox_random')],
      undefined,
      undefined,
      NO_OPS,
      ['volvox_ins'],
    )
    expect(display.rowAssemblies).toEqual(['volvox_random', 'volvox_ins'])
    expect(
      display.laneHeaderRows.find(r => r.assemblyName === 'volvox_ins')?.changes
        ?.text,
    ).toBe('no step on the reference here')
  })
})

// ADR-157: a lane choice or order lands in the session at once, so it is one
// undo step, the hide-set written beside it included.
test('each lane write saves the track config to the session at once', () => {
  const { display } = createDisplayWithSession()
  const saves: string[] = []
  addMiddleware(getContainingTrack(display), (call, next) => {
    if (call.name === 'persistConfigurationNow') {
      saves.push(call.name)
    }
    return next(call)
  })
  display.setSelectedLanes(['volvox_random'])
  display.setDomain(['volvox_random', 'volvox'])
  display.showLane('volvox')
  expect(saves).toHaveLength(3)
})

describe('a track of more lanes than fit, with no lanes kept', () => {
  const MATES = 20
  const mates = Array.from({ length: MATES }, (_, i) => `mate${i}`)
  const stage = (count = MATES) => {
    const lanes = mates.slice(0, count)
    const { display, session } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', ...lanes],
      geneTracks: [
        { trackId: 'volvox_genes', assemblyNames: ['volvox'] },
        ...lanes.map(mate => ({
          trackId: `${mate}_genes`,
          assemblyNames: [mate],
        })),
      ],
    })
    display.setFeatures(
      lanes.map((mate, i) => mateRecord(`m${i}`, mate, 'gene1')),
    )
    return { display, session }
  }

  test('draws the lanes that fit unscrolled above the notice and counts the rest', () => {
    const { display } = stage()
    const capacity = display.laneCapacity
    expect(capacity).toBeGreaterThan(0)
    expect(capacity).toBeLessThan(MATES)
    expect(display.rowAssemblies).toEqual(mates.slice(0, capacity))
    expect(display.lanesPastCapacity).toBe(MATES - capacity)
    expect(display.scrollableHeight).toBe(0)
    expect(display.scrollContentHeight).toBeLessThanOrEqual(
      display.height - MORE_LANES_NOTICE_PX,
    )
    expect(display.laneChoice).toEqual([])
  })

  test('a taller track draws more of them', () => {
    const { display } = stage()
    const capacity = display.laneCapacity
    display.setHeight(1200)
    expect(display.laneCapacity).toBeGreaterThan(capacity)
    expect(display.rowAssemblies.length).toBe(display.laneCapacity)
  })

  test('a track whose lanes all fit at the floor pitch, or no more than eight of them, draws every lane', () => {
    const { display } = stage()
    display.setHeight(1500)
    expect(display.lanesPastCapacity).toBe(0)
    const few = stage(7).display
    expect(few.rowAssemblies).toHaveLength(7)
    expect(few.scrollableHeight).toBeGreaterThan(0)
    expect(few.lanesCrowded).toBe(false)
    expect(few.laneGeneTracks.get('mate0')?.trackId).toBe('mate0_genes')
  })

  test('the lanes drawn and their order stay the same across windows that place them differently', () => {
    const { display } = stage()
    const drawn = display.rowAssemblies
    display.setFeatures(
      mates.toReversed().map((mate, i) => mateRecord(`r${i}`, mate, 'gene1')),
    )
    expect(display.rowAssemblies).toEqual(drawn)
  })

  test('hiding a drawn lane lets the next one in', () => {
    const { display } = stage()
    const capacity = display.laneCapacity
    display.hideLane('mate0')
    expect(display.rowAssemblies).toEqual(mates.slice(1, capacity + 1))
  })

  test('a lane rows.spans names draws, though the track names it past the cap', () => {
    const { display } = stage()
    const spanned = mates.at(-1)!
    const capacity = display.laneCapacity
    expect(display.rowAssemblies).not.toContain(spanned)
    setConf(display, ['rows', 'spans'], { [spanned]: 'ctgB:1-500' })
    expect(display.rowAssemblies).toContain(spanned)
    expect(display.rowAssemblies).toHaveLength(capacity)
  })

  test('rows.kept draws every lane it names, each taking its gene track', () => {
    const { display } = stage()
    setConf(display, ['rows', 'kept'], mates)
    expect(display.rowAssemblies).toEqual(mates)
    expect(display.lanesPastCapacity).toBe(0)
    expect(display.lanesCrowded).toBe(false)
    expect(display.laneGeneTracks.get('mate0')?.trackId).toBe('mate0_genes')
  })

  test('the picker offers the lanes past the capacity unticked, and ticking every lane keeps them all', () => {
    const { display } = stage()
    const ticked = display.laneUniverse.filter(lane => lane.drawn)
    expect(ticked.map(lane => lane.name)).toEqual(display.rowAssemblies)
    display.chooseLanes(mates)
    expect(display.laneChoice).toEqual(mates)
    expect(display.rowAssemblies).toEqual(mates)
  })

  test('ticking every lane after choosing a few keeps them all', () => {
    const { display } = stage()
    display.setSelectedLanes(mates.slice(0, 3))
    expect(display.lanesPastCapacity).toBe(0)
    display.chooseLanes(display.laneUniverse.map(lane => lane.name))
    expect(display.rowAssemblies).toEqual(mates)
    expect(display.laneChoice).toEqual(mates)
  })

  test('the reset returns to the lanes that fit', () => {
    const { display } = stage()
    expect(laneResetLabel(display)).toBe(
      `Show the first ${display.laneCapacity} of ${MATES} lanes`,
    )
  })

  test('a capped stack takes no fallback gene track for a mate lane, but the anchor and a named track keep theirs', () => {
    const { display } = stage()
    expect(display.lanesCrowded).toBe(true)
    expect(display.laneGeneTracks.get('volvox')?.trackId).toBe('volvox_genes')
    expect(display.laneGeneTracks.has('mate0')).toBe(false)
    setConf(display, 'laneGeneTracks', ['mate1_genes'])
    expect(display.laneGeneTracks.get('mate1')?.trackId).toBe('mate1_genes')
    expect(display.laneGeneTracks.has('mate0')).toBe(false)
  })
})

describe('a capped track of piece lanes', () => {
  test('the picker ticks the pieces drawn, and unticking one leaves it out', () => {
    const haplotypes = Array.from({ length: 20 }, (_, i) => `hap${i}`)
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', ...haplotypes],
      geneTracks: [],
      laneField: 'piece',
    })
    display.setFeatures(
      haplotypes.map((hap, i) => mateRecord(`p${i}`, hap, 'gene1')),
    )
    expect(display.lanesPastCapacity).toBeGreaterThan(0)
    expect(display.rowAssemblies[0]).toMatch(/^\{hap0\}ctgB\[\d+\]$/)
    const ticked = display.laneUniverse
      .filter(lane => lane.drawn)
      .map(lane => lane.name)
    expect(ticked).toEqual(display.rowAssemblies)
    const [first, ...rest] = ticked
    display.chooseLanes(rest)
    expect(display.laneChoice).toEqual(rest.map(laneGenome))
    expect(display.rowAssemblies).toEqual(rest)
    expect(display.rowAssemblies).not.toContain(first)
  })
})

test.each([
  ['at first', undefined],
  ['after a choice of a few', 3],
])(
  'ticking every piece of the six haplotypes a track lists draws them all, %s',
  (_when, few) => {
    const haplotypes = Array.from({ length: 6 }, (_, i) => `hap${i}`)
    const { display } = createDisplayWithSession({
      syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
      trackAssemblyNames: ['volvox', ...haplotypes],
      geneTracks: [],
      laneField: 'piece',
    })
    display.setFeatures(
      haplotypes.flatMap(hap =>
        [0, 50_000, 90_000].map(
          (start, i) =>
            new SimpleFeature({
              uniqueId: `${hap}-${start}`,
              refName: 'ctgA',
              start: 100 * i,
              end: 100 * i + 90,
              strand: 1,
              mate: {
                assemblyName: hap,
                refName: 'c1',
                start,
                end: start + 90,
              },
            }),
        ),
      ),
    )
    const lanes = display.laneUniverse.map(lane => lane.name)
    expect(lanes).toHaveLength(18)
    expect(display.rowAssemblies.length).toBeLessThan(18)
    if (few !== undefined) {
      display.setSelectedLanes(lanes.slice(0, few))
    }
    display.chooseLanes(lanes)
    expect(display.rowAssemblies).toHaveLength(18)
  },
)

test.each(['assembly', 'refName', 'piece'] as const)(
  'Order lanes by structure names the drawn genomes of %s lanes, nearest the anchor first',
  laneField => {
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', 'h1', 'h2', 'h3'],
      geneTracks: [],
      laneField,
    })
    const record = (mate: string, start: number, end: number) =>
      new SimpleFeature({
        uniqueId: `${mate}-${start}`,
        refName: 'ctgA',
        start,
        end,
        strand: 1,
        mate: { assemblyName: mate, refName: 'ctgB', start, end },
      })
    display.setFeatures([
      record('h1', 0, 300),
      record('h2', 0, 900),
      record('h3', 0, 600),
    ])
    expect(display.laneStructureOrder).toEqual(['h2', 'h3', 'h1'])
    display.setDomain([...display.laneStructureOrder].reverse())
    expect(display.rowAssemblies.map(laneGenome)).toEqual(['h1', 'h3', 'h2'])
  },
)

describe('copy lanes of many genomes', () => {
  const copies = (genomes: string[], contigs: string[], perContig = 1) =>
    genomes.flatMap(genome =>
      contigs.flatMap(refName =>
        Array.from(
          { length: perContig },
          (_, i) =>
            new SimpleFeature({
              uniqueId: `${genome}-${refName}-${i}`,
              refName: 'ctgA',
              start: 100 + (i % 200),
              end: 400 + (i % 200),
              strand: 1,
              mate: { assemblyName: genome, refName, start: 100, end: 400 + i },
            }),
        ),
      ),
    )
  const stage = (genomes: string[]) =>
    createDisplayWithSession({
      trackAssemblyNames: ['volvox', ...genomes],
      geneTracks: [],
      laneField: 'refName',
    }).display

  test('a spanned copy lane draws in a stack too short for every lane', () => {
    const genomes = Array.from({ length: 12 }, (_, i) => `h${i}`)
    const display = stage(genomes)
    display.setFeatures(copies(genomes, ['c1', 'c2']))
    expect(display.lanesPastCapacity).toBeGreaterThan(0)
    for (const spanned of ['{h11}c1', '{h3}c2']) {
      setConf(display, ['rows', 'spans'], { [spanned]: 'c1:1-500' })
      expect(display.rowAssemblies).toContain(spanned)
      expect(display.rowAssemblies).toHaveLength(display.laneCapacity)
    }
  })

  test("a capped stack keeps the copy lanes of the anchor's own genome", () => {
    const contigs = Array.from({ length: 12 }, (_, i) => `c${i}`)
    const display = stage(['h1'])
    display.setFeatures(copies(['volvox'], contigs))
    expect(display.lanesPastCapacity).toBeGreaterThan(0)
    expect(display.rowAssemblies).toHaveLength(display.laneCapacity)
    expect(new Set(display.rowAssemblies.map(laneGenome))).toEqual(
      new Set(['volvox']),
    )
  })

  test('a lane passing over the window on one contig and placed on another still moves', () => {
    const display = stage(['h1', 'h2'])
    display.setFeatures(
      copies(['h1', 'h2'], ['c1']),
      'volvox',
      undefined,
      NO_OPS,
      ['h2'],
    )
    expect(display.sortableLanes).toEqual(['volvox', '{h1}c1', '{h2}c1'])
  })
})
