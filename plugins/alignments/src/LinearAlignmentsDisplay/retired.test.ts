import PluginManager from '@jbrowse/core/PluginManager'
import { readConfObject } from '@jbrowse/core/configuration'
import { preprocessTrackConfigSnapshot } from '@jbrowse/core/pluggableElementTypes/models'

import AlignmentsPlugin from '../index.ts'
import { colorSlotsOf, retiredState } from './retired.ts'

import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

function alignmentsEntries(displays: Record<string, unknown>[]) {
  const pluginManager = new PluginManager([new AlignmentsPlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const out = preprocessTrackConfigSnapshot(pluginManager, {
    type: 'AlignmentsTrack',
    trackId: 't',
    name: 't',
    assemblyNames: ['volvox'],
    adapter: { type: 'BamAdapter', uri: 'a.bam' },
    displays,
  })
  return (out.displays as Record<string, unknown>[]).filter(
    d => d.type === 'LinearAlignmentsDisplay',
  )
}

test.each([
  ['LinearPileupDisplay', 'read', ['pileup']],
  ['LinearSNPCoverageDisplay', 'read', ['coverage', 'junctions']],
  ['LinearReadArcsDisplay', 'read', ['readConnections']],
  ['LinearReadCloudDisplay', 'chain', ['pileup']],
])(
  'a %s entry states the bands it drew and the ones it did not',
  (type, unit, drawn) => {
    expect(alignmentsEntries([{ type, displayId: `t-${type}` }])).toEqual([
      {
        type: 'LinearAlignmentsDisplay',
        displayId: 't-LinearAlignmentsDisplay',
        unit,
        ...Object.fromEntries(
          ['coverage', 'junctions', 'pileup', 'readConnections'].map(band => [
            band,
            { show: drawn.includes(band) },
          ]),
        ),
      },
    ])
  },
)

test('a migrated SNPCoverage entry keeps the junction arcs v4 drew', () => {
  const [entry] = alignmentsEntries([{ type: 'LinearSNPCoverageDisplay' }])
  expect(entry).toMatchObject({ junctions: { show: true } })
})

test.each([
  { showArcs: false },
  { renderers: { SNPCoverageRenderer: { showArcs: false } } },
])('a v4 SNPCoverage entry hiding its arcs by %j draws none', toggle => {
  const [entry] = alignmentsEntries([
    { type: 'LinearSNPCoverageDisplay', ...toggle },
  ])
  expect(entry).toMatchObject({
    coverage: { show: true },
    junctions: { show: false },
  })
})

test('a v4 read cloud entry on its insert-size axis draws the cloud', () => {
  const [entry] = alignmentsEntries([
    { type: 'LinearReadCloudDisplay', drawCloud: true },
  ])
  expect(entry).toMatchObject({
    unit: 'read',
    pileup: { show: false },
    readConnections: { show: true, mark: { type: 'rule' } },
  })
})

test('an explicit author value wins over the band a retired type implies', () => {
  const [entry] = alignmentsEntries([
    {
      type: 'LinearSNPCoverageDisplay',
      pileup: { show: true, mark: { height: 3 } },
      height: 400,
    },
  ])
  expect(entry).toMatchObject({
    pileup: { show: true, mark: { height: 3 } },
    height: 400,
  })
})

// The coverage band fills the display while the pileup is hidden, so the
// migration states no coverage height to match the track's.
test('a migrated SNPCoverage entry leaves the coverage height its default', () => {
  const [entry] = alignmentsEntries([
    { type: 'LinearSNPCoverageDisplay', height: 300 },
  ])
  expect(entry).not.toHaveProperty('coverage.height')
  expect(entry).toMatchObject({ pileup: { show: false }, height: 300 })
})

function bases(field: string, rest: Record<string, unknown> = {}) {
  return { bases: { show: true, encoding: { color: { field } }, ...rest } }
}

test.each([
  [{ type: 'strand' }, { encoding: { color: { field: 'strand' } } }],
  [{ type: 'mappingQuality' }, { encoding: { color: { field: 'mapq' } } }],
  [
    { type: 'insertSize' },
    { encoding: { color: { field: 'insertSizeAndOrientation' } } },
  ],
  [
    { type: 'pairOrientation' },
    { encoding: { color: { field: 'insertSizeAndOrientation' } } },
  ],
  [{ type: 'tag', tag: 'HP' }, { encoding: { color: { field: 'tags.HP' } } }],
  [{ type: 'perBaseLettering' }, { pileup: bases('base') }],
  [
    { type: 'methylation' },
    { pileup: bases('modifications', { unmodified: { show: true } }) },
  ],
  [
    { type: 'modifications', modifications: { twoColor: true } },
    { pileup: bases('modifications', { unmodified: { show: true } }) },
  ],
  [
    {
      type: 'modifications',
      modifications: { isolatedModification: 'm', threshold: 10 },
    },
    {
      pileup: bases('modifications', {
        filter: [
          { field: 'probability', gte: 0.1 },
          { field: 'code', oneOf: ['m'] },
        ],
      }),
    },
  ],
])('a v4 colorBy %j becomes %j', (colorBy, slots) => {
  expect(colorSlotsOf(colorBy)).toEqual(slots)
})

// The schema declares `colorBy` retired, so the shorthand router asks it the
// same question a `displays` entry does.
test('a v4 colorBy reaches the display through displayDefaults too', () => {
  const pluginManager = new PluginManager([new AlignmentsPlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const out = preprocessTrackConfigSnapshot(pluginManager, {
    type: 'AlignmentsTrack',
    trackId: 't',
    name: 't',
    assemblyNames: ['volvox'],
    adapter: { type: 'BamAdapter', uri: 'a.bam' },
    displayDefaults: { colorBy: { type: 'pairOrientation' } },
  })
  expect(
    (out.displays as Record<string, unknown>[]).find(
      d => d.type === 'LinearAlignmentsDisplay',
    ),
  ).toMatchObject({
    encoding: { color: { field: 'insertSizeAndOrientation' } },
  })
})

test('lifts the settings off the pre-4.x nested sub-nodes', () => {
  expect(
    retiredState.lift({
      type: 'LinearAlignmentsDisplay',
      PileupDisplay: {
        type: 'LinearPileupDisplay',
        colorBy: { type: 'modifications' },
        filterBy: { flagInclude: 0, flagExclude: 1536 },
      },
      SNPCoverageDisplay: { type: 'LinearSNPCoverageDisplay' },
    }),
  ).toMatchObject({
    pileup: bases('modifications'),
    // 1536 keeps unmapped reads, which the default 1540 drops
    filter: [{ field: 'flags.UNMAP' }],
  })
  expect(retiredState.keys).toEqual(
    expect.arrayContaining(['PileupDisplay', 'SNPCoverageDisplay']),
  )
})

test("lifts a v4.3.0 session's snpCovHeight into the coverage band's height", () => {
  expect(retiredState.lift({ snpCovHeight: 80 })).toEqual({
    coverage: { height: 80 },
  })
  expect(retiredState.keys).toContain('snpCovHeight')
})

// what a v4.3.0 session holds: its mixin wrote the `*Setting` names back out
test('lifts the released *Setting spelling, which wins over the bare one', () => {
  expect(
    retiredState.lift({
      colorBy: { type: 'strand' },
      colorBySetting: { type: 'insertSizeAndOrientation' },
      filterBySetting: { flagInclude: 0, flagExclude: 1540 },
      trackMaxHeight: 900,
      hideMismatchesSetting: true,
    }),
  ).toEqual({
    encoding: { color: { field: 'insertSizeAndOrientation' } },
    // the default masks, so nothing to write
    filter: [],
    pileup: { maxLayoutHeight: 900, mismatches: { show: false } },
  })
})

// v4's read cloud toggled these off from its menu; on, they asked for nothing
test("the read cloud's hidden singletons and proper pairs lift", () => {
  expect(
    retiredState.lift({ drawSingletons: false, drawProperPairs: false }),
  ).toEqual({
    filter: [{ field: 'alone', equal: false }],
    readConnections: { ordinaryPairs: { show: false } },
  })
  expect(
    retiredState.lift({ drawSingletons: true, drawProperPairs: true }),
  ).toEqual({})
})

// a v4 filterBy was the whole filter, so the display's own replaces the
// sub-node's rather than inheriting its tag filter
test("an instance's v4 filter replaces its sub-node's whole", () => {
  const { filter } = retiredState.lift({
    PileupDisplay: {
      filterBySetting: {
        flagInclude: 0,
        flagExclude: 1540,
        tagFilter: { tag: 'HP', value: '1' },
      },
    },
    filterBySetting: { flagInclude: 0, flagExclude: 1028 },
  }) as { filter: FieldPredicate[] }
  // 1028 keeps QC-failed reads, which the default 1540 drops
  expect(filter).toEqual([{ field: 'flags.QCFAIL' }])
  expect(
    retiredState.lift({
      filterBySetting: { tagFilter: { tag: 'HP', value: '1' } },
    }).filter,
  ).toEqual([{ field: 'tags.HP', equal: '1' }])
})

// v4's filterBy held the read members alone, so its lift leaves a v4
// LinearReadArcsDisplay's draw verbs to their own lift
test('a v4 filter lift names no junction or connection field', () => {
  const { filter } = retiredState.lift({
    filterBySetting: { flagInclude: 0, flagExclude: 1028 },
  }) as { filter: FieldPredicate[] }
  expect(
    filter.some(p => /^(junction|connection|breakpoint)\./.test(p.field)),
  ).toBe(false)
})

test('a v4 sort carries into sort by its v5 name, counted from 0', () => {
  expect(
    retiredState.lift({
      sortedBy: {
        type: 'Base pair',
        pos: 101,
        refName: 'ctgA',
        assemblyName: 'volvox',
      },
    }),
  ).toEqual({
    sort: { field: 'base', pos: 100, refName: 'ctgA' },
  })
  expect(
    retiredState.lift({
      sortedBy: { type: 'tag', pos: 5, refName: 'ctgA', tag: 'HP' },
    }),
  ).toEqual({ sort: { field: 'tags.HP', pos: 4, refName: 'ctgA' } })
  expect(
    retiredState.lift({
      sortedBy: { type: 'tag', pos: 5, refName: 'ctgA', tag: '' },
    }),
  ).toEqual({})
  expect(
    retiredState.lift({
      sortedBy: { type: 'Start location', pos: 5, refName: 'ctgA' },
    }),
  ).toEqual({})
})

test("a v4.3.0 display's showLegend state lifts to legend.show", () => {
  expect(retiredState.lift({ showLegend: true })).toEqual({
    legend: { show: true },
  })
  expect(
    retiredState.lift({ PileupDisplay: { showLegend: false } }),
  ).toMatchObject({
    legend: { show: false },
  })
})

test('a v4 arc lineWidth strokes every connection at it', () => {
  expect(
    alignmentsEntries([{ type: 'LinearReadArcsDisplay', lineWidth: 3 }]),
  ).toMatchObject([
    { readConnections: { encoding: { strokeWidth: { value: 3 } } } },
  ])
})

test('an instance with only live props lifts nothing', () => {
  expect(retiredState.lift({ type: 'LinearAlignmentsDisplay' })).toEqual({})
})

// v4.3.0's SNP coverage display was a wiggle display, axis state and all
test.each([
  [
    'the nested sub-node',
    {
      type: 'LinearAlignmentsDisplay',
      PileupDisplay: { type: 'LinearPileupDisplay' },
      SNPCoverageDisplay: {
        type: 'LinearSNPCoverageDisplay',
        scale: 'log',
        constraints: { max: 100 },
        displayCrossHatches: true,
      },
    },
  ],
  [
    'a standalone display',
    {
      type: 'LinearSNPCoverageDisplay',
      scale: 'log',
      constraints: { max: 100 },
      displayCrossHatches: true,
    },
  ],
])('a v4.3.0 coverage axis on %s loads as a log axis to 100', (_, v4) => {
  const pluginManager = new PluginManager([new AlignmentsPlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const conf = pluginManager
    .getDisplayType('LinearAlignmentsDisplay')
    .configSchema.create({
      type: 'LinearAlignmentsDisplay',
      displayId: 'd',
      ...retiredState.lift(v4),
    })
  const y = ['coverage', 'encoding', 'y']
  expect(readConfObject(conf, [...y, 'scale', 'type'])).toBe('log')
  expect(readConfObject(conf, [...y, 'scale', 'domainMax'])).toBe(100)
  expect(readConfObject(conf, [...y, 'axis', 'grid'])).toBe(true)
  expect(retiredState.keys).toEqual(
    expect.arrayContaining(['scale', 'constraints', 'displayCrossHatches']),
  )
})

// A v4.3.0 instance as a session loads it: its state lifted, then its retired
// type's bands, onto the display's config
function v4Conf(v4: Record<string, unknown>) {
  const pluginManager = new PluginManager([new AlignmentsPlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const displayType = pluginManager.getDisplayType('LinearAlignmentsDisplay')
  const lifted = retiredState.lift(v4)
  const retired = displayType.retiredTypes.find(r => r.type === v4.type)
  return displayType.configSchema.create({
    type: 'LinearAlignmentsDisplay',
    displayId: 'd',
    ...(retired?.migrate?.(lifted) ?? lifted),
  })
}

// v4.3.0's pileup held "Show soft clipping" and its SNP coverage "Show sashimi
// arcs" as instance state
test('v4.3.0 soft clipping and arcs lift off the nested sub-nodes', () => {
  const conf = v4Conf({
    type: 'LinearAlignmentsDisplay',
    configuration: 't-LinearAlignmentsDisplay',
    PileupDisplay: {
      type: 'LinearPileupDisplay',
      configuration: 't-LinearAlignmentsDisplay-LinearPileupDisplay',
      showSoftClipping: true,
    },
    SNPCoverageDisplay: {
      type: 'LinearSNPCoverageDisplay',
      configuration: 't-LinearAlignmentsDisplay-LinearSNPCoverageDisplay',
      showArcs: false,
    },
  })
  expect(readConfObject(conf, ['pileup', 'softclips', 'show'])).toBe(true)
  expect(readConfObject(conf, ['junctions', 'show'])).toBe(false)
  expect(retiredState.keys).toEqual(
    expect.arrayContaining(['showSoftClipping', 'showArcs']),
  )
})

test("a v4.3.0 pileup's mismatches faded by quality lift off either shape", () => {
  const faded = { encoding: { opacity: { field: 'baseQuality', value: null } } }
  for (const instance of [
    { type: 'LinearPileupDisplay', mismatchAlpha: true },
    {
      type: 'LinearAlignmentsDisplay',
      PileupDisplay: { type: 'LinearPileupDisplay', mismatchAlpha: true },
    },
  ]) {
    expect(retiredState.lift(instance)).toMatchObject({
      pileup: { mismatches: faded },
    })
  }
  expect(retiredState.keys).toContain('mismatchAlpha')
})

test("a standalone v4.3.0 pileup's soft clipping lifts", () => {
  const conf = v4Conf({
    type: 'LinearPileupDisplay',
    configuration: 't-LinearPileupDisplay',
    showSoftClipping: true,
  })
  expect(readConfObject(conf, ['pileup', 'softclips', 'show'])).toBe(true)
  expect(readConfObject(conf, ['coverage', 'show'])).toBe(false)
})

test("a standalone v4.3.0 SNP coverage's hidden arcs stay hidden", () => {
  const conf = v4Conf({
    type: 'LinearSNPCoverageDisplay',
    configuration: 't-LinearSNPCoverageDisplay',
    showArcs: false,
  })
  expect(readConfObject(conf, ['junctions', 'show'])).toBe(false)
  expect(readConfObject(conf, ['pileup', 'show'])).toBe(false)
})

// v4.3.0's SNP coverage menu: "Show insertion/clipping counts", "Show
// insertion/clipping indicators" and the sashimi arcs' minimum score
test('v4.3.0 SNP coverage interbase and arc score state lifts', () => {
  const conf = v4Conf({
    type: 'LinearAlignmentsDisplay',
    configuration: 't-LinearAlignmentsDisplay',
    PileupDisplay: {
      type: 'LinearPileupDisplay',
      configuration: 't-LinearAlignmentsDisplay-LinearPileupDisplay',
    },
    SNPCoverageDisplay: {
      type: 'LinearSNPCoverageDisplay',
      configuration: 't-LinearAlignmentsDisplay-LinearSNPCoverageDisplay',
      showInterbaseIndicators: false,
      minArcScore: 5,
    },
  })
  expect(readConfObject(conf, ['coverage', 'interbase', 'show'])).toBe(false)
  expect(readConfObject(conf, 'filter')).toEqual([
    { field: 'junction.reads', gte: 5 },
  ])
  expect(retiredState.keys).toEqual(
    expect.arrayContaining([
      'minArcScore',
      'showInterbaseCounts',
      'showInterbaseIndicators',
    ]),
  )
})

// v5's one interbase layer draws both, so hiding either hides it
test.each([
  [{ showInterbaseCounts: false }],
  [{ showInterbaseIndicators: false }],
])('a v4.3.0 coverage hiding %o hides the interbase layer', hidden => {
  expect(
    retiredState.lift({ type: 'LinearSNPCoverageDisplay', ...hidden }),
  ).toEqual({ coverage: { interbase: { show: false } } })
})

test('a v4.3.0 coverage at its default arc score lifts nothing', () => {
  expect(
    retiredState.lift({
      type: 'LinearSNPCoverageDisplay',
      showInterbaseCounts: true,
      showInterbaseIndicators: true,
      minArcScore: 0,
    }),
  ).toEqual({})
})

// v4.3.0's "Replace lower panel with..." kept the coverage above. The nested
// shapes are the hosted v4.3.0's
const lowerPanel = (type: string, state: Record<string, unknown> = {}) => ({
  type: 'LinearAlignmentsDisplay',
  lowerPanelType: type,
  PileupDisplay: { type, heightPreConfig: 205, ...state },
  SNPCoverageDisplay: { type: 'LinearSNPCoverageDisplay', heightPreConfig: 45 },
})

// What the container drew around a pileup, which its lift states
const CONTAINER = {
  unit: 'read',
  coverage: { show: true },
  junctions: { show: true },
  pileup: { show: true },
  readConnections: { show: false },
}

test('a lower panel of read arcs draws them at its height under the coverage', () => {
  expect(retiredState.lift(lowerPanel('LinearReadArcsDisplay'))).toEqual({
    ...CONTAINER,
    height: 250,
    pileup: { show: false },
    readConnections: { show: true, height: 205 },
  })
})

test('a lower panel of linked reads stacks templates, and draws a cloud where v4 did', () => {
  expect(retiredState.lift(lowerPanel('LinearReadCloudDisplay'))).toEqual({
    ...CONTAINER,
    unit: 'chain',
  })
  expect(
    retiredState.lift(
      lowerPanel('LinearReadCloudDisplay', { drawCloud: true }),
    ),
  ).toEqual({
    ...CONTAINER,
    height: 250,
    pileup: { show: false },
    readConnections: { show: true, mark: 'rule', height: 205 },
  })
})

test('a pileup lower panel states what it drew, and a dragged height', () => {
  const pileup = lowerPanel('LinearPileupDisplay')
  expect(retiredState.lift(pileup)).toEqual(CONTAINER)
  expect(retiredState.lift({ ...pileup, height: 400 })).toEqual({
    ...CONTAINER,
    height: 400,
  })
})

test("a lower panel's own settings lift with it", () => {
  const conf = v4Conf(
    lowerPanel('LinearReadArcsDisplay', {
      lineWidth: 5,
      drawInter: false,
      drawLongRange: false,
    }),
  )
  expect(
    readConfObject(conf, [
      'readConnections',
      'encoding',
      'strokeWidth',
      'value',
    ]),
  ).toBe(5)
  expect(readConfObject(conf, 'filter')).toHaveLength(2)
  expect(
    readConfObject(
      v4Conf(lowerPanel('LinearPileupDisplay', { featureHeight: 3 })),
      ['pileup', 'mark', 'height'],
    ),
  ).toBe(3)
})
