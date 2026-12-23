import { agentBrief } from './agent.ts'
import { OWN_FILE, configTracks, rebuildTracks } from './configTracks.ts'
import { buildRecipe } from './recipe.ts'

import type { SessionSpec } from './decode.ts'

const base = 'https://jbrowse.org/code/jb2/main/'
const config = 'test_data/volvox/config.json'

function tracksOf(spec: SessionSpec) {
  return configTracks({ base, config, spec })
}

function lgv(tracks: NonNullable<SessionSpec['views']>[number]['tracks']) {
  return {
    views: [{ type: 'LinearGenomeView', assembly: 'volvox', tracks }],
  }
}

test("a config track's slots become the defaults of a track on the reader's file", () => {
  const [track, ...rest] = tracksOf(
    lgv([{ trackId: 'volvox_cram', height: 300, notASlot: true }]),
  )
  expect(rest).toEqual([])
  expect(track).toEqual({
    type: 'AlignmentsTrack',
    trackId: 'volvox_cram',
    name: expect.any(String),
    assemblyNames: ['volvox'],
    adapter: { type: 'CramAdapter', uri: OWN_FILE },
    displayDefaults: { height: 300 },
  })
})

test('a multi-wiggle takes one BigWig of the reader\'s per row', () => {
  const [track] = tracksOf(lgv([{ trackId: 'volvox_microarray_multi', height: 200 }]))
  expect(track?.adapter).toEqual({
    type: 'MultiWiggleAdapter',
    bigWigs: [`${OWN_FILE}_1`, `${OWN_FILE}_2`],
  })
})

test('a track the spec only names carries nothing to a config', () => {
  expect(tracksOf(lgv(['volvox_cram', { trackId: 'volvox_cram' }]))).toEqual(
    [],
  )
})

test('a display the track would not open as by default is declared', () => {
  const [track] = tracksOf(
    lgv([
      {
        trackId: 'gff3tabix_genes',
        type: 'LinearMultiRowFeatureDisplay',
        height: 250,
      },
    ]),
  )
  expect(track?.displayDefaults).toBeUndefined()
  expect(track?.displays).toEqual([
    { type: 'LinearMultiRowFeatureDisplay', height: 250 },
  ])
})

const chromhmm = {
  base,
  config: 'test_data/config_demo.json',
  spec: {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg19',
        tracks: ['broad_chromhmm_multirow_hg19'],
      },
    ],
  },
}

test("a config track's own displays carry over, without their displayId, though the spec sets nothing", () => {
  const [track] = configTracks(chromhmm)
  expect(track?.adapter).toEqual({ type: 'BigBedAdapter', uri: OWN_FILE })
  expect(track?.displays).toEqual([
    expect.objectContaining({
      type: 'LinearMultiRowFeatureDisplay',
      rows: expect.objectContaining({ field: 'cellType' }),
    }),
  ])
  expect(track?.displays?.[0]).not.toHaveProperty('displayId')
})

test("the spec's settings go over a config track's own display", () => {
  const [track] = configTracks({
    ...chromhmm,
    spec: {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg19',
          tracks: [{ trackId: 'broad_chromhmm_multirow_hg19', height: 240 }],
        },
      ],
    },
  })
  expect(track?.displays).toEqual([
    expect.objectContaining({
      type: 'LinearMultiRowFeatureDisplay',
      rows: expect.objectContaining({ field: 'cellType' }),
      height: 240,
    }),
  ])
})

test("a spec display other than the config's own opens first, with its settings", () => {
  const spec = {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg19',
        tracks: [
          {
            trackId: 'broad_chromhmm_multirow_hg19',
            type: 'LinearBasicDisplay',
            height: 240,
          },
        ],
      },
    ],
  }
  const [track] = configTracks({ ...chromhmm, spec })
  expect(track?.displays?.[0]).toEqual({
    type: 'LinearBasicDisplay',
    height: 240,
  })
  expect(track?.displays?.map(display => display.type)).toEqual([
    'LinearBasicDisplay',
    'LinearMultiRowFeatureDisplay',
  ])
})

test('a config track whose spec settings no display can carry is named as missing', () => {
  const { tracks, missing } = rebuildTracks({
    ...chromhmm,
    spec: {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg19',
          tracks: [
            {
              trackId: 'broad_chromhmm_multirow_hg19',
              type: 'LinearAlignmentsDisplay',
              height: 90,
            },
          ],
        },
      ],
    },
  })
  expect(tracks).toEqual([])
  expect(missing).toHaveLength(1)
})

test("the steps walk a config track's own display settings", () => {
  const recipe = buildRecipe(
    `${base}?config=${chromhmm.config}&session=spec-${encodeURIComponent(JSON.stringify(chromhmm.spec))}`,
  )
  const track = recipe?.steps[1]
  expect(track?.substeps?.map(step => step.title)).toContain(
    'Track menu → One row per → Attribute...',
  )
  expect(recipe?.unmapped).toEqual([])
})

test("a session track keeps its own config and takes the spec's settings", () => {
  const own = {
    type: 'FeatureTrack',
    trackId: 'mine',
    name: 'Mine',
    assemblyNames: ['volvox'],
    adapter: { type: 'BedAdapter', uri: 'mine.bed' },
    displayDefaults: { height: 80, showLabels: false },
  }
  expect(
    tracksOf({
      sessionTracks: [own],
      ...lgv([{ trackId: 'mine', displaySnapshot: { height: 120 } }]),
    }),
  ).toEqual([{ ...own, displayDefaults: { height: 120, showLabels: false } }])
})

test("the brief leaves the goal to the reader and names the view's tracks", () => {
  const spec = lgv([{ trackId: 'volvox_cram', height: 300 }])
  const brief = agentBrief({ base, config, spec })
  const lines = brief.split('\n')
  expect(lines[0]).toMatch(/^My goal: \[/)
  expect(brief).toContain(`Config it loads: ${base}${config}`)
  expect(brief).toMatch(
    /- .*volvox_cram.*AlignmentsTrack, a CRAM file .*drawn as LinearAlignmentsDisplay/,
  )
  expect(brief).toContain('npx @jbrowse/cli@next validate')
  expect(JSON.parse(brief.slice(brief.indexOf('{')))).toEqual(spec)
})

test("a pairwise adapter names the track's query and target, which it reads off its own config", () => {
  const [track] = configTracks({
    base,
    config: 'https://jbrowse.org/demos/hg002/config.json',
    spec: {
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: [['hg002v1.2_mat_vs_pat']],
          views: ['chr8_MATERNAL', 'chr8_PATERNAL'].map(loc => ({
            assembly: 'hg002v1.2',
            loc,
            tracks: [{ trackId: 'hg002v1.2_mat_vs_pat', height: 40 }],
          })),
        },
      ],
    },
  })
  expect(track?.adapter).toEqual({
    type: 'ChainAdapter',
    uri: OWN_FILE,
    queryAssembly: 'hg002v1.2',
    targetAssembly: 'hg002v1.2',
  })
})

function rowsOf(config: string, assembly: string, trackId: string) {
  return configTracks({
    base,
    config,
    spec: {
      views: [{ type: 'LinearGenomeView', assembly, tracks: [trackId] }],
    },
  })
}

test('a track of several genomes lists them on its adapter, keeps its csi index, and brings the gene track of each row', () => {
  const [rows, ...genes] = rowsOf(
    'https://jbrowse.org/demos/ecoli_pangenome/config.json',
    'K12',
    'ecoli_pggb_rows',
  )
  const strains = ['K12', 'CFT073', 'Sakai', 'NCTC86', 'IAI39']
  expect(rows?.adapter).toEqual({
    type: 'PIFAdapter',
    uri: OWN_FILE,
    csi: true,
    assemblyNames: strains,
  })
  expect(genes).toEqual(
    strains.map(strain => ({
      type: 'FeatureTrack',
      trackId: `${strain}_genes`,
      name: `${strain} genes`,
      assemblyNames: [strain],
      adapter: { type: 'Gff3TabixAdapter', uri: OWN_FILE, csi: true },
    })),
  )
})

test('names in the file that differ from the assemblies stay mapped', () => {
  const [rows, ...genes] = rowsOf(
    'https://jbrowse.org/demos/hprc_haplotypes/config.json',
    'hg38',
    'gstt_rows',
  )
  expect(rows?.adapter).toEqual({
    type: 'PAFAdapter',
    uri: OWN_FILE,
    assemblyNames: ['hg38', 'HG00133.1', 'HG00128.2'],
    assemblyNameToPanSN: {
      hg38: 'GRCh38',
      'HG00133.1': 'HG00133.1',
      'HG00128.2': 'HG00128.2',
    },
  })
  expect(genes.map(track => track.trackId)).toEqual([
    'genes_hg38',
    'genes_HG00133.1',
    'genes_HG00128.2',
  ])
})

test("the adapter keeps the columns the figure's colors read", () => {
  const [rows] = rowsOf(
    'https://jbrowse.org/demos/arabidopsis_pangenome/config.json',
    'TAIR10',
    'syri_1001g',
  )
  expect(rows?.adapter?.attributeColumns).toEqual(['syri', 'color'])
})
