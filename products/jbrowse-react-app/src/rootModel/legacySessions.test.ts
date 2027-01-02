import PluginManager from '@jbrowse/core/PluginManager'
import { getConf, setConf } from '@jbrowse/core/configuration'
import { configuredJexlFilters } from '@jbrowse/core/util/jexlFilters'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import corePlugins from '../corePlugins.ts'
import sessionModelFactory from '../sessionModel/index.ts'
import rootModelFactory from './rootModel.ts'

import type { LinearBasicDisplayModel } from '@jbrowse/plugin-features'
import type { LinearSyntenyViewModel } from '@jbrowse/plugin-linear-comparative-view'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'
import type { LinearVariantDisplayModel } from '@jbrowse/plugin-variants'
import type { LinearWiggleDisplayModel } from '@jbrowse/plugin-wiggle/LinearWiggleDisplay/stateModel'

jest.mock('../makeWorkerInstance', () => () => {})

// A v4 session or share link, loaded the way a product loads one, and read
// back off the live display: the migrations are snapshot rewrites, so a test
// of the rewrite alone passes while the display they aim at never sees it.

// What each of v4's alignments displays drew
const ALIGNMENTS_PICTURES = {
  LinearPileupDisplay: ['read', 'pileup'],
  LinearSNPCoverageDisplay: ['read', 'coverage', 'junctions'],
  LinearReadArcsDisplay: ['read', 'readConnections'],
  LinearReadCloudDisplay: ['chain', 'pileup'],
}
const ALIGNMENTS_TYPES = Object.keys(
  ALIGNMENTS_PICTURES,
) as (keyof typeof ALIGNMENTS_PICTURES)[]

const tracks = [
  ...ALIGNMENTS_TYPES.map(type => ({
    type: 'AlignmentsTrack',
    trackId: `bam_${type}`,
    name: type,
    assemblyNames: ['volvox'],
    adapter: { type: 'BamAdapter', uri: 'a.bam' },
    displays: [{ type, displayId: `bam_${type}-${type}` }],
  })),
  {
    type: 'FeatureTrack',
    trackId: 'genes',
    name: 'genes',
    assemblyNames: ['volvox'],
    adapter: { type: 'Gff3TabixAdapter', uri: 'genes.gff3.gz' },
  },
  {
    type: 'FeatureTrack',
    trackId: 'svs',
    name: 'svs',
    assemblyNames: ['volvox'],
    adapter: { type: 'BedpeAdapter', uri: 'svs.bedpe' },
  },
  {
    type: 'FeatureTrack',
    trackId: 'loops',
    name: 'loops',
    assemblyNames: ['volvox'],
    adapter: { type: 'BedTabixAdapter', uri: 'loops.bed.gz' },
    displays: [
      {
        type: 'LinearArcDisplay',
        displayId: 'loops-LinearArcDisplay',
        renderer: { type: 'ArcRenderer', color: 'purple' },
      },
    ],
  },
  {
    type: 'FeatureTrack',
    trackId: 'fusions',
    name: 'fusions',
    assemblyNames: ['volvox'],
    adapter: { type: 'BedpeAdapter', uri: 'fusions.bedpe' },
    displays: [
      {
        type: 'LinearPairedArcDisplay',
        displayId: 'fusions-LinearPairedArcDisplay',
        color: 'jexl:defaultPairedArcColor(feature,alt)',
      },
    ],
  },
  {
    type: 'AlignmentsTrack',
    trackId: 'bam',
    name: 'bam',
    assemblyNames: ['volvox'],
    adapter: { type: 'BamAdapter', uri: 'a.bam' },
  },
  {
    type: 'AlignmentsTrack',
    trackId: 'bam_v4_config',
    name: 'bam_v4_config',
    assemblyNames: ['volvox'],
    adapter: { type: 'BamAdapter', uri: 'a.bam' },
    displays: [
      {
        type: 'LinearPileupDisplay',
        displayId: 'bam_v4_config-LinearPileupDisplay',
      },
    ],
  },
  {
    type: 'SyntenyTrack',
    trackId: 'paf',
    name: 'paf',
    assemblyNames: ['volvox', 'volvox'],
    adapter: { type: 'PAFAdapter', uri: 'a.paf' },
  },
  {
    type: 'MultiQuantitativeTrack',
    trackId: 'multi',
    name: 'multi',
    assemblyNames: ['volvox'],
    adapter: { type: 'MultiWiggleAdapter', bigWigs: ['a.bw', 'b.bw'] },
  },
  // what the hosted jb2hubs configs carry for a UCSC overlaid multiWig, and
  // v4.3.0's overlaid plot
  {
    type: 'MultiQuantitativeTrack',
    trackId: 'layered',
    name: 'layered',
    assemblyNames: ['volvox'],
    adapter: { type: 'MultiWiggleAdapter', bigWigs: ['a.bw', 'b.bw'] },
    displays: [
      { type: 'MultiLinearWiggleDisplay', defaultRendering: 'xyplot' },
    ],
  },
  {
    type: 'QuantitativeTrack',
    trackId: 'bw',
    name: 'bw',
    assemblyNames: ['volvox'],
    adapter: { type: 'BigWigAdapter', uri: 'a.bw' },
  },
  {
    type: 'VariantTrack',
    trackId: 'vcf',
    name: 'vcf',
    assemblyNames: ['volvox'],
    adapter: { type: 'VcfTabixAdapter', uri: 'a.vcf.gz' },
  },
]

function setup() {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const root = rootModelFactory({ pluginManager, sessionModelFactory }).create(
    {
      jbrowse: {
        configuration: { rpc: { defaultDriver: 'MainThreadRpcDriver' } },
        assemblies: [
          {
            name: 'volvox',
            sequence: {
              type: 'ReferenceSequenceTrack',
              trackId: 'volvox_refseq',
              adapter: {
                type: 'FromConfigSequenceAdapter',
                features: [
                  {
                    refName: 'ctgA',
                    uniqueId: 'a',
                    start: 0,
                    end: 1000,
                    seq: 'A'.repeat(1000),
                  },
                ],
              },
            },
          },
        ],
        tracks,
      },
    },
    { pluginManager },
  )
  return { root, pluginManager }
}

function v4Session(trackType: string, trackId: string, display: object) {
  return {
    name: 'v4',
    views: [
      {
        id: 'lgv',
        type: 'LinearGenomeView',
        offsetPx: 0,
        bpPerPx: 1,
        displayedRegions: [
          { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
        ],
        tracks: [
          {
            id: 't1',
            type: trackType,
            configuration: trackId,
            displays: [{ id: 'd1', ...display }],
          },
        ],
      },
    ],
  }
}

async function load(snap: Record<string, unknown>) {
  const { root, pluginManager } = setup()
  await pluginManager.preloadSessionTypes(snap)
  root.setSession(snap)
  const session = root.session!
  return {
    display: (session.views[0] as LinearGenomeViewModel).tracks[0]!
      .displays[0]!,
    notifications: (session.snackbarMessages as { message: string }[]).map(
      n => n.message,
    ),
  }
}

// A v4 link's or default session's `tracks` entry, opened as a view opens one
async function launch(trackId: string, settings: Record<string, unknown>) {
  const snap = {
    name: 'v4 link',
    views: [
      {
        id: 'lgv',
        type: 'LinearGenomeView',
        displayedRegions: [
          { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
        ],
      },
    ],
  }
  const { root, pluginManager } = setup()
  await pluginManager.preloadSessionTypes(snap)
  root.setSession(snap)
  const session = root.session!
  const view = session.views[0] as LinearGenomeViewModel
  await view.launchTrack(trackId, { settings })
  return {
    view,
    display: view.tracks[0]!.displays[0]!,
    notifications: (session.snackbarMessages as { message: string }[]).map(
      n => n.message,
    ),
  }
}

async function loadWiggle(snap: Record<string, unknown>) {
  const { display, notifications } = await load(snap)
  return { display: display as LinearWiggleDisplayModel, notifications }
}

test('a v4 feature display keeps its label, glyph and chevron toggles', async () => {
  const display = (
    await load(
      v4Session('FeatureTrack', 'genes', {
        type: 'LinearBasicDisplay',
        configuration: 'genes-LinearBasicDisplay',
        trackShowLabels: false,
        trackShowDescriptions: false,
        trackSubfeatureLabels: 'below',
        trackGeneGlyphMode: 'longestCoding',
        trackDisplayDirectionalChevrons: false,
        trackDisplayMode: 'compact',
      }),
    )
  ).display as LinearBasicDisplayModel
  expect(display.showNames).toBe(false)
  expect(display.showDescriptions).toBe(false)
  expect(display.subfeatureLabels).toBe('below')
  expect(display.transcriptMode).toBe('representative')
  expect(display.showChevrons).toBe(false)
  expect(display.compactness).toBe('compact')
})

test('a v4 view with its gridlines off opens with no grid, and its highlight toggles drop without a warning', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const { root, pluginManager } = setup()
  const snap = v4Session('FeatureTrack', 'genes', {
    type: 'LinearBasicDisplay',
    configuration: 'genes-LinearBasicDisplay',
  })
  const [view] = snap.views
  const v4 = {
    ...snap,
    views: [
      {
        ...view,
        showGridlines: false,
        highlightsVisible: false,
        labelsVisible: false,
      },
    ],
  }
  await pluginManager.preloadSessionTypes(v4)
  root.setSession(v4)
  const lgv = root.session!.views[0] as LinearGenomeViewModel
  expect(lgv.axisGrid).toBe(false)
  expect(warn).not.toHaveBeenCalled()
  warn.mockRestore()
})

test('a v4 link opens a retired display type with the settings its config entry loads with', async () => {
  const { view, display, notifications } = await launch('bam', {
    type: 'LinearReadCloudDisplay',
    height: 300,
    coverage: { show: true },
  })
  expect(display.type).toBe('LinearAlignmentsDisplay')
  expect(display.height).toBe(300)
  expect(getConf(display, 'unit')).toBe('chain')
  expect(getConf(display, ['junctions', 'show'])).toBe(false)
  // what the link states wins over what the old type implies
  expect(getConf(display, ['coverage', 'show'])).toBe(true)
  expect(notifications).toEqual([])

  await view.launchTrack('bam', { settings: { type: 'LinearPileupDisplay' } })
  expect(getConf(display, ['coverage', 'show'])).toBe(false)
})

function pictureOf(display: Parameters<typeof getConf>[0]) {
  return [
    getConf(display, 'unit'),
    ...['coverage', 'pileup', 'junctions', 'readConnections'].filter(band =>
      getConf(display, [band, 'show']),
    ),
  ]
}

test.each(ALIGNMENTS_TYPES)(
  'a track a v4 config draws as %s draws what a session or a link names instead',
  async configured => {
    const trackId = `bam_${configured}`
    const alone = await launch(trackId, {})
    expect(pictureOf(alone.display)).toEqual(ALIGNMENTS_PICTURES[configured])
    for (const type of ALIGNMENTS_TYPES) {
      const picture = ALIGNMENTS_PICTURES[type]
      const session = await load(
        v4Session('AlignmentsTrack', trackId, {
          type,
          configuration: `${trackId}-${type}`,
        }),
      )
      expect(pictureOf(session.display)).toEqual(picture)
      const { view, display } = await launch(trackId, { type })
      expect(pictureOf(display)).toEqual(picture)
      await view.launchTrack(trackId, { settings: { type: configured } })
      expect(pictureOf(display)).toEqual(ALIGNMENTS_PICTURES[configured])
    }
  },
)

test.each([
  ['LinearReadCloudDisplay', { drawCloud: true }, ['read', 'readConnections']],
  ['LinearSNPCoverageDisplay', { showArcs: false }, ['read', 'coverage']],
])(
  'a v4 session of a %s with %j hides what its own toggle hid',
  async (type, toggle, picture) => {
    const { display } = await load(
      v4Session('AlignmentsTrack', 'bam', {
        type,
        configuration: `bam-${type}`,
        ...toggle,
      }),
    )
    expect(pictureOf(display)).toEqual(picture)
  },
)

test.each(ALIGNMENTS_TYPES)(
  'a v4 alignments view with a setting changed draws coverage and reads over a %s config',
  async configured => {
    const trackId = `bam_${configured}`
    const { display } = await load(
      v4Session('AlignmentsTrack', trackId, {
        type: 'LinearAlignmentsDisplay',
        configuration: `${trackId}-LinearAlignmentsDisplay`,
        PileupDisplay: {
          type: 'LinearPileupDisplay',
          configuration: `${trackId}-LinearAlignmentsDisplay-LinearPileupDisplay`,
          colorBySetting: { type: 'strand' },
        },
      }),
    )
    expect(pictureOf(display)).toEqual([
      'read',
      'coverage',
      'pileup',
      'junctions',
    ])
  },
)

// The bands each view drew, and reads chained where either chained them
test.each([
  [
    'LinearAlignmentsDisplay',
    'LinearPileupDisplay',
    ['read', 'coverage', 'pileup', 'junctions'],
  ],
  [
    'LinearAlignmentsDisplay',
    'LinearReadArcsDisplay',
    ['read', 'coverage', 'pileup', 'junctions', 'readConnections'],
  ],
  ['LinearReadCloudDisplay', 'LinearPileupDisplay', ['chain', 'pileup']],
])(
  'a v4 session with a track as %s in one view and %s in the other draws both',
  async (one, other, picture) => {
    for (const types of [
      [one, other],
      [other, one],
    ]) {
      const views = types.map((type, i) => {
        const [view] = v4Session('AlignmentsTrack', 'bam', {
          id: `d${i}`,
          type,
          configuration: `bam-${type}`,
        }).views
        return {
          ...view,
          id: `lgv${i}`,
          tracks: view!.tracks.map(t => ({ ...t, id: `t${i}` })),
        }
      })
      const { display } = await load({ name: 'v4', views })
      expect(pictureOf(display)).toEqual(picture)
    }
  },
)

test('a v4 link naming an arc display keeps the marks it states', async () => {
  const { display } = await launch('loops', {
    type: 'LinearArcDisplay',
    marks: [{ mark: 'point' }],
  })
  expect(getConf(display, 'marks')).toEqual([{ mark: { type: 'point' } }])
})

test('a v4 link opens a matrix in columns, unless it states a layout', async () => {
  const matrix = { type: 'LinearVariantMatrixDisplay' }
  const { display } = await launch('vcf', matrix)
  expect(getConf(display, 'variantLayout')).toBe('columns')
  const stated = await launch('vcf', { ...matrix, variantLayout: 'genomic' })
  expect(getConf(stated.display, 'variantLayout')).toBe('genomic')
})

test('a v4 pileup display on a config.json track keeps its settings', async () => {
  const { display } = await load(
    v4Session('AlignmentsTrack', 'bam', {
      type: 'LinearPileupDisplay',
      configuration: 'bam-LinearPileupDisplay',
      colorBySetting: { type: 'strand' },
      heightPreConfig: 333,
    }),
  )
  expect(display.type).toBe('LinearAlignmentsDisplay')
  expect(getConf(display, ['encoding', 'color', 'field'])).toBe('strand')
  expect(getConf(display, ['coverage', 'show'])).toBe(false)
  expect(display.height).toBe(333)
})

test('a v4 pileup display keeps its settings on a config.json that still spells the old type', async () => {
  const { display } = await load(
    v4Session('AlignmentsTrack', 'bam_v4_config', {
      type: 'LinearPileupDisplay',
      configuration: 'bam_v4_config-LinearPileupDisplay',
      colorBySetting: { type: 'strand' },
    }),
  )
  expect(getConf(display, ['encoding', 'color', 'field'])).toBe('strand')
  expect(getConf(display, ['coverage', 'show'])).toBe(false)
})

test('a v4 synteny alignments display keeps its color, filter and mismatch toggle', async () => {
  const { display } = await load(
    v4Session('SyntenyTrack', 'paf', {
      type: 'LGVSyntenyDisplay',
      configuration: 'paf-LGVSyntenyDisplay',
      colorBySetting: { type: 'mappingQuality' },
      filterBySetting: { flagInclude: 0, flagExclude: 4, readName: 'chr1' },
      hideMismatchesSetting: true,
    }),
  )
  expect(display.type).toBe('LGVSyntenyDisplay')
  expect(getConf(display, ['encoding', 'color', 'field'])).toBe('mapq')
  expect(getConf(display, ['pileup', 'mismatches', 'show'])).toBe(false)
  expect(JSON.stringify(getConf(display, 'filter'))).toContain('chr1')
})

test('a v4 read-arcs display on a config.json track keeps drawing arcs', async () => {
  const { display } = await load(
    v4Session('AlignmentsTrack', 'bam', {
      type: 'LinearReadArcsDisplay',
      configuration: 'bam-LinearReadArcsDisplay',
    }),
  )
  expect(getConf(display, ['readConnections', 'show'])).toBe(true)
  expect(getConf(display, ['pileup', 'show'])).toBe(false)
  expect(getConf(display, ['coverage', 'show'])).toBe(false)
})

test('a v4 multi-wiggle display opens as rows, in its order and colors', async () => {
  const { display, notifications } = await loadWiggle(
    v4Session('MultiQuantitativeTrack', 'multi', {
      type: 'MultiLinearWiggleDisplay',
      configuration: 'multi-MultiLinearWiggleDisplay',
      rendererTypeNameState: 'multirowdensity',
      layout: [
        { name: 'b', source: 'b', color: 'red' },
        { name: 'A sample', source: 'a' },
      ],
    }),
  )
  expect(notifications).toEqual([])
  expect(display.type).toBe('LinearWiggleDisplay')
  expect(display.isRowLayout).toBe(true)
  expect(display.renderingType).toBe('density')
  expect(display.rowSort).toEqual(['b', 'a'])
  expect(display.rowLabels).toEqual({ a: 'A sample' })
  expect(getConf(display, ['rows', 'colors'])).toEqual({ b: 'red' })
})

// A v4 multi-bigwig the user added themselves is a session track, so the entry
// the lifted settings land on still spells the retired type and meets the
// retired-type fold a second time when it hydrates.
test('a v4 multi-wiggle SESSION track opens as rows', async () => {
  const { display } = await loadWiggle({
    name: 'v4',
    sessionTracks: [
      {
        type: 'MultiQuantitativeTrack',
        trackId: 'st_multi',
        name: 'st_multi',
        assemblyNames: ['volvox'],
        adapter: { type: 'MultiWiggleAdapter', bigWigs: ['a.bw', 'b.bw'] },
        displays: [
          {
            type: 'MultiLinearWiggleDisplay',
            displayId: 'st_multi-MultiLinearWiggleDisplay',
          },
        ],
      },
    ],
    views: [
      {
        id: 'lgv',
        type: 'LinearGenomeView',
        offsetPx: 0,
        bpPerPx: 1,
        displayedRegions: [
          { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
        ],
        tracks: [
          {
            id: 't1',
            type: 'MultiQuantitativeTrack',
            configuration: 'st_multi',
            displays: [
              {
                id: 'd1',
                type: 'MultiLinearWiggleDisplay',
                configuration: 'st_multi-MultiLinearWiggleDisplay',
                rendererTypeNameState: 'multirowxy',
              },
            ],
          },
        ],
      },
    ],
  })
  expect(display.type).toBe('LinearWiggleDisplay')
  expect(display.renderingType).toBe('xyplot')
  expect(display.isRowLayout).toBe(true)
  expect(getConf(display, ['rows', 'field'])).toBe('source')
})

test('a v4 multi-wiggle SESSION track left overlaid stays overlaid', async () => {
  const { display } = await loadWiggle({
    name: 'v4',
    sessionTracks: [
      {
        type: 'MultiQuantitativeTrack',
        trackId: 'st_multi2',
        name: 'st_multi2',
        assemblyNames: ['volvox'],
        adapter: { type: 'MultiWiggleAdapter', bigWigs: ['a.bw', 'b.bw'] },
        displays: [
          {
            type: 'MultiLinearWiggleDisplay',
            displayId: 'st_multi2-MultiLinearWiggleDisplay',
          },
        ],
      },
    ],
    views: [
      {
        id: 'lgv',
        type: 'LinearGenomeView',
        offsetPx: 0,
        bpPerPx: 1,
        displayedRegions: [
          { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
        ],
        tracks: [
          {
            id: 't1',
            type: 'MultiQuantitativeTrack',
            configuration: 'st_multi2',
            displays: [
              {
                id: 'd1',
                type: 'MultiLinearWiggleDisplay',
                configuration: 'st_multi2-MultiLinearWiggleDisplay',
                rendererTypeNameState: 'xyplot',
              },
            ],
          },
        ],
      },
    ],
  })
  expect(getConf(display, ['rows', 'field'])).toBe('')
  expect(display.isRowLayout).toBe(false)
})

test('a v4 multi-wiggle display left overlaid stays overlaid', async () => {
  const { display } = await loadWiggle(
    v4Session('MultiQuantitativeTrack', 'multi', {
      type: 'MultiLinearWiggleDisplay',
      configuration: 'multi-MultiLinearWiggleDisplay',
      rendererTypeNameState: 'xyplot',
    }),
  )
  expect(display.isRowLayout).toBe(false)
  expect(display.renderingType).toBe('xyplot')
})

test('a v4 multi-wiggle display on its default opens as rows', async () => {
  const { display } = await loadWiggle(
    v4Session('MultiQuantitativeTrack', 'multi', {
      type: 'MultiLinearWiggleDisplay',
      configuration: 'multi-MultiLinearWiggleDisplay',
    }),
  )
  expect(display.isRowLayout).toBe(true)
  expect(display.renderingType).toBe('xyplot')
})

// the lifted arrangement names no field, and must not switch the rows off
test('a v4 multi-wiggle display arranged on its default keeps its rows', async () => {
  const { display } = await loadWiggle(
    v4Session('MultiQuantitativeTrack', 'multi', {
      type: 'MultiLinearWiggleDisplay',
      configuration: 'multi-MultiLinearWiggleDisplay',
      layout: [
        { name: 'b', source: 'b' },
        { name: 'a', source: 'a' },
      ],
      clusterTree: '(b:1,a:1);',
    }),
  )
  expect(display.isRowLayout).toBe(true)
  expect(display.rowSort).toEqual(['b', 'a'])
  expect(getConf(display, ['rows', 'tree', 'newick'])).toBe('(b:1,a:1);')
})

test("a hosted config's overlaid multi-wiggle opens overlaid", async () => {
  const { display } = await loadWiggle(
    v4Session('MultiQuantitativeTrack', 'layered', {
      type: 'LinearWiggleDisplay',
      configuration: 'layered-LinearWiggleDisplay',
    }),
  )
  expect(display.isRowLayout).toBe(false)
  expect(display.renderingType).toBe('xyplot')
})

test('a v4 wiggle display keeps the scale, field, grid and colors a reader set', async () => {
  const { display } = await loadWiggle(
    v4Session('QuantitativeTrack', 'bw', {
      type: 'LinearWiggleDisplay',
      configuration: 'bw-LinearWiggleDisplay',
      scale: 'log',
      autoscale: 'localsd',
      constraints: { min: 1 },
      posColor: 'green',
      summaryScoreMode: 'max',
      displayCrossHatches: true,
      rendererTypeNameState: 'line',
    }),
  )
  expect(display.renderingType).toBe('line')
  expect(getConf(display, ['encoding', 'y', 'scale', 'type'])).toBe('log')
  expect(getConf(display, ['encoding', 'y', 'scale', 'fenceQuantile'])).toBe(1)
  expect(getConf(display, ['encoding', 'y', 'scale', 'domainMin'])).toBe(1)
  expect(getConf(display, ['encoding', 'y', 'field'])).toBe('maxScore')
  expect(getConf(display, ['encoding', 'y', 'axis', 'grid'])).toBe(true)
  expect(getConf(display, ['encoding', 'color', 'scale', 'range'])).toEqual([
    '#e01e26',
    'green',
  ])
})

test('a v4 LD heatmap of a VCF opens the track on its own display, and the console says what draws LD', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const { display, notifications } = await load(
    v4Session('VariantTrack', 'vcf', {
      type: 'LDDisplay',
      configuration: 'vcf-LDDisplay',
      heightPreConfig: 400,
      lineZoneHeight: 50,
    }),
  )
  expect(display.type).toBe('LinearVariantDisplay')
  expect(getConf(display, 'height')).toBe(
    getConf((await launch('vcf', {})).display, 'height'),
  )
  expect(notifications).toEqual([])
  expect(warn.mock.calls.flat().join(' ')).toContain('LDTrack')
  warn.mockRestore()
})

test('a v4 variant display keeps its labels and descriptions off', async () => {
  const { display } = await load(
    v4Session('VariantTrack', 'vcf', {
      type: 'LinearVariantDisplay',
      configuration: 'vcf-LinearVariantDisplay',
      trackShowLabels: false,
      trackShowDescriptions: false,
      trackDisplayMode: 'compact',
      heightPreConfig: 150,
    }),
  )
  const labels = ['records', 'labels'] as const
  expect(getConf(display, [...labels, 'name', 'show'])).toBe(false)
  expect(getConf(display, [...labels, 'description', 'show'])).toBe(false)
  expect(getConf(display, ['records', 'compactness'])).toBe('compact')
  expect(display.height).toBe(150)
})

test('a v4 clustered multi-sample variant display loads with its order, tree and filters', async () => {
  const display = (
    await load(
      v4Session('VariantTrack', 'vcf', {
        type: 'MultiLinearVariantDisplay',
        configuration: 'vcf-MultiLinearVariantDisplay',
        layout: [{ name: 'HG00097', color: '#e41a1c' }, { name: 'HG00096' }],
        clusterTree: '(HG00097:1,HG00096:1);',
        subtreeFilter: ['HG00097'],
        jexlFilters: ["get(feature,'QUAL')>30"],
      }),
    )
  ).display as LinearVariantDisplayModel
  expect(display.type).toBe('LinearVariantDisplay')
  expect(configuredJexlFilters(display)).toEqual([
    "jexl:get(feature,'QUAL')>30",
  ])
  expect(display.rowSort).toEqual(['HG00097', 'HG00096'])
  expect(getConf(display, ['rows', 'tree', 'newick'])).toBe(
    '(HG00097:1,HG00096:1);',
  )
  expect(getConf(display, ['rows', 'kept'])).toEqual(['HG00097'])
  expect(getConf(display, ['rows', 'colors'])).toEqual({})
})

test.each([
  ['LinearMultiSampleVariantDisplay', 'genomic'],
  ['LinearMultiSampleVariantMatrixDisplay', 'columns'],
])(
  'a beta session naming %s opens as the variant display, laid out %s',
  async (type, layout) => {
    const display = (
      await load(
        v4Session('VariantTrack', 'vcf', {
          type,
          configuration: `vcf-${type}`,
        }),
      )
    ).display as LinearVariantDisplayModel
    expect(display.type).toBe('LinearVariantDisplay')
    expect(getConf(display, 'variantLayout')).toBe(layout)
  },
)

function wiggleSlots(display: Parameters<typeof getConf>[0]) {
  return {
    rows: getConf(display, ['rows', 'field']),
    height: getConf(display, 'height'),
    mark: { extent: getConf(display, ['mark', 'extent']) },
  }
}

async function reload({ root, pluginManager }: ReturnType<typeof setup>) {
  const snap = getSnapshot(root.session!)
  await pluginManager.preloadSessionTypes(snap)
  root.setSession(snap)
  return (root.session!.views[0] as LinearGenomeViewModel).tracks[0]!
    .displays[0]!
}

test.each([
  [{}, { rows: 'source', height: 200, mark: { extent: 'none' } }],
  [
    { rows: '', height: 100, mark: { extent: 'min-max' } },
    { rows: '', height: 100, mark: { extent: 'min-max' } },
  ],
])(
  'a multi-wiggle session track spelling %j reads %j, before and after a reload',
  async (spelled, expected) => {
    const harness = setup()
    const { root, pluginManager } = harness
    const snap = {
      ...v4Session('MultiQuantitativeTrack', 'st_fresh', {
        type: 'LinearWiggleDisplay',
        configuration: 'st_fresh-LinearWiggleDisplay',
      }),
      sessionTracks: [
        {
          type: 'MultiQuantitativeTrack',
          trackId: 'st_fresh',
          name: 'st_fresh',
          assemblyNames: ['volvox'],
          adapter: { type: 'MultiWiggleAdapter', bigWigs: ['a.bw', 'b.bw'] },
          displays: [
            {
              type: 'LinearWiggleDisplay',
              displayId: 'st_fresh-LinearWiggleDisplay',
              ...spelled,
            },
          ],
        },
      ],
    }
    await pluginManager.preloadSessionTypes(snap)
    root.setSession(snap)
    const display = (root.session!.views[0] as LinearGenomeViewModel).tracks[0]!
      .displays[0]!
    expect(display.type).toBe('LinearWiggleDisplay')
    expect(wiggleSlots(display)).toEqual(expected)
    expect(wiggleSlots(await reload(harness))).toEqual(expected)
  },
)

test('a multi-wiggle track a reader overlays stays overlaid after a reload', async () => {
  const harness = setup()
  const { root, pluginManager } = harness
  const snap = v4Session('MultiQuantitativeTrack', 'multi', {
    type: 'LinearWiggleDisplay',
    configuration: 'multi-LinearWiggleDisplay',
  })
  await pluginManager.preloadSessionTypes(snap)
  root.setSession(snap)
  const track = (root.session!.views[0] as LinearGenomeViewModel).tracks[0]!
  const display = track.displays[0] as LinearWiggleDisplayModel
  expect(display.type).toBe('LinearWiggleDisplay')
  expect(display.isRowLayout).toBe(true)
  display.setRowLayout(false)
  track.persistConfigurationNow()
  const reloaded = (await reload(harness)) as LinearWiggleDisplayModel
  expect(reloaded.isRowLayout).toBe(false)
  expect(getConf(reloaded, ['rows', 'field'])).toBe('')
})

// v4.3.0's arc plugin is gone (ADR-163); its two displays open as the mark
// display drawing what they drew.
test('a v4 arc display opens as links', async () => {
  const { display, notifications } = await load(
    v4Session('FeatureTrack', 'loops', {
      type: 'LinearArcDisplay',
      configuration: 'loops-LinearArcDisplay',
    }),
  )
  expect(notifications).toEqual([])
  expect(display.type).toBe('LinearMarkDisplay')
  expect(getConf(display, 'marks')).toEqual([{ mark: { type: 'link' } }])
})

test('a v4 paired arc display opens as links to each mate', async () => {
  const { display, notifications } = await load(
    v4Session('FeatureTrack', 'fusions', {
      type: 'LinearPairedArcDisplay',
      configuration: 'fusions-LinearPairedArcDisplay',
    }),
  )
  expect(notifications).toEqual([])
  expect(display.type).toBe('LinearMarkDisplay')
  expect(getConf(display, 'marks')).toEqual([
    {
      mark: { type: 'link' },
      transform: [{ type: 'mate' }],
      encoding: { x2: { refName: 'mate.refName', pos: 'mate.start' } },
    },
  ])
})

test('a v4 arc display on a session track opens as links', async () => {
  const { display } = await load({
    name: 'v4',
    sessionTracks: [
      {
        type: 'FeatureTrack',
        trackId: 'st_loops',
        name: 'st_loops',
        assemblyNames: ['volvox'],
        adapter: { type: 'BedTabixAdapter', uri: 'st.bed.gz' },
        displays: [
          { type: 'LinearArcDisplay', displayId: 'st_loops-LinearArcDisplay' },
        ],
      },
    ],
    views: [
      {
        id: 'lgv',
        type: 'LinearGenomeView',
        offsetPx: 0,
        bpPerPx: 1,
        displayedRegions: [
          { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
        ],
        tracks: [
          {
            id: 't1',
            type: 'FeatureTrack',
            configuration: 'st_loops',
            displays: [
              {
                id: 'd1',
                type: 'LinearArcDisplay',
                configuration: 'st_loops-LinearArcDisplay',
              },
            ],
          },
        ],
      },
    ],
  })
  expect(display.type).toBe('LinearMarkDisplay')
  expect(getConf(display, 'marks')).toEqual([{ mark: { type: 'link' } }])
})

// The usual v4 share link: the config names no arc display, and the reader
// picked one from the track menu, so only the session says so.
test('a v4 paired arc display picked from the menu opens as links', async () => {
  const { display, notifications } = await load(
    v4Session('FeatureTrack', 'svs', {
      type: 'LinearPairedArcDisplay',
      configuration: 'svs-LinearPairedArcDisplay',
    }),
  )
  expect(notifications).toEqual([])
  expect(display.type).toBe('LinearMarkDisplay')
  expect(getConf(display, 'marks')).toEqual([
    {
      mark: { type: 'link' },
      transform: [{ type: 'mate' }],
      encoding: { x2: { refName: 'mate.refName', pos: 'mate.start' } },
    },
  ])
})

const refseqSession = (display: object) =>
  v4Session('ReferenceSequenceTrack', 'volvox_refseq', {
    type: 'LinearReferenceSequenceDisplay',
    configuration: 'volvox_refseq-LinearReferenceSequenceDisplay',
    ...display,
  })

// A fresh root each time, as a page load is: the assembly config a reload
// starts from is the config.json's, so an edit written into it in place would
// survive a same-root reload and still be gone on the next visit.
test("an assembly sequence track's hidden rows stay hidden after a reload", async () => {
  const { root, pluginManager } = setup()
  const snap = refseqSession({})
  await pluginManager.preloadSessionTypes(snap)
  root.setSession(snap)
  const track = (root.session!.views[0] as LinearGenomeViewModel).tracks[0]!
  const display = track.displays[0]!
  setConf(display, ['reverse', 'show'], false)
  setConf(display, ['translation', 'show'], false)
  track.persistConfigurationNow()
  const saved = getSnapshot(root.session!)
  expect(
    JSON.stringify(getSnapshot(root.jbrowse.assemblies[0]!.sequence)),
  ).not.toContain('show')

  const fresh = setup()
  await fresh.pluginManager.preloadSessionTypes(saved)
  fresh.root.setSession(saved)
  const reloaded = (fresh.root.session!.views[0] as LinearGenomeViewModel)
    .tracks[0]!.displays[0]!
  expect(getConf(reloaded, ['forward', 'show'])).toBe(true)
  expect(getConf(reloaded, ['reverse', 'show'])).toBe(false)
  expect(getConf(reloaded, ['translation', 'show'])).toBe(false)
})

test('a v4 reference sequence display keeps its hidden rows', async () => {
  const { display } = await load(
    refseqSession({ showReverse: false, showTranslation: false }),
  )
  expect(getConf(display, ['forward', 'show'])).toBe(true)
  expect(getConf(display, ['reverse', 'show'])).toBe(false)
  expect(getConf(display, ['translation', 'show'])).toBe(false)
})

// A v5 beta named hidden ribbons by the adapter's feature id, which a re-sorted
// file hands to another record; those ids are dropped on load, not migrated
test("a beta synteny display's hidden feature ids load as nothing hidden", async () => {
  const { root, pluginManager } = setup()
  const lgv = (id: string) => ({
    id,
    type: 'LinearGenomeView',
    displayedRegions: [
      { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
    ],
  })
  const snap = {
    name: 'beta',
    views: [
      {
        id: 'synteny',
        type: 'LinearSyntenyView',
        views: [lgv('top'), lgv('bottom')],
        levels: [
          {
            type: 'LinearSyntenyViewHelper',
            tracks: [
              {
                id: 't1',
                type: 'SyntenyTrack',
                configuration: 'paf',
                displays: [
                  {
                    id: 'd1',
                    type: 'LinearSyntenyDisplay',
                    configuration: 'paf-LinearSyntenyDisplay',
                    hiddenFeatureIds: ['0-q-volvox'],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  }
  await pluginManager.preloadSessionTypes(snap)
  root.setSession(snap)
  const view = root.session!.views[0] as LinearSyntenyViewModel
  const display = view.levels[0]!.tracks[0]!.displays[0]!
  expect(display.type).toBe('LinearSyntenyDisplay')
  expect(view.hiddenFeatureCount).toBe(0)
  expect(getSnapshot(display)).not.toHaveProperty('hiddenFeatureIds')
})

test('a v4 synteny view keeps its hidden indels, curves and location markers, and drops its matches-only toggle without a warning', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const { root, pluginManager } = setup()
  const lgv = (id: string) => ({
    id,
    type: 'LinearGenomeView',
    displayedRegions: [
      { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
    ],
  })
  const snap = {
    name: 'v4',
    views: [
      {
        id: 'synteny',
        type: 'LinearSyntenyView',
        views: [lgv('top'), lgv('bottom')],
        drawCIGAR: false,
        drawCIGARMatchesOnly: true,
        drawCurves: true,
        drawLocationMarkers: true,
        levels: [
          {
            type: 'LinearSyntenyViewHelper',
            tracks: [
              {
                id: 't1',
                type: 'SyntenyTrack',
                configuration: 'paf',
                displays: [
                  {
                    id: 'd1',
                    type: 'LinearSyntenyDisplay',
                    configuration: 'paf-LinearSyntenyDisplay',
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  }
  await pluginManager.preloadSessionTypes(snap)
  root.setSession(snap)
  const view = root.session!.views[0] as LinearSyntenyViewModel
  expect(view.cigarMode).toBe('off')
  expect(view.interpolate).toBe('bump')
  expect(view.axisGrid).toBe(true)
  expect(warn).not.toHaveBeenCalled()
  warn.mockRestore()
})
