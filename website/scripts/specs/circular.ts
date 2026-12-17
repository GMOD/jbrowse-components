import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const DEMO = 'test_data/config_demo.json'

// Built by scripts/build_circular_synteny.sh.
const CIRCULAR_SYNTENY =
  'https://jbrowse.org/demos/circular_synteny/config.json'
const CHROMOSOMES = [
  ...Array.from({ length: 19 }, (_, i) => `chr${i + 1}`),
  'chrX',
]
const LIFTOVER = 'hg38ToMm39_liftover'
const DENSITY_RING = {
  trackId: 'hg38ToMm39_gene_density',
  mark: 'rect',
  encoding: {
    color: { scale: { type: 'linear', range: ['#ffffff', '#d95f02'] } },
  },
  height: 40,
}

function circularSyntenyView(
  regions: string[],
  tracks: unknown[],
  extra: Record<string, unknown> = {},
) {
  return sessionSpec(CIRCULAR_SYNTENY, {
    views: [
      {
        type: 'CircularView',
        assembly: ['hg38', 'mm39'],
        regions,
        height: 780,
        filter: [{ field: 'length', gte: 100000 }],
        tracks,
        ...extra,
      },
    ],
  })
}

// Built by scripts/build_circular_synteny.sh (QUERY=panTro6) and
// scripts/build_circular_synteny_fasta.sh.
const demoConfig = (name: string) =>
  `https://jbrowse.org/demos/${name}/config.json`
const HUMAN_AUTOSOMES = Array.from({ length: 22 }, (_, i) => `chr${i + 1}`)

// The widest X ribbon, chrX:10,447,551..34,924,653 reverse, as drawn once
// hovered: only a hovered or selected ribbon is an element. The overlay
// resolves no chord anchor; the id is the PIF row index plus the first genome,
// stable while the file is. The box's centre falls in the hollow under the
// arc, so a callout aims at its top edge, the ribbon's crest.
const X_RIBBON = 'path[data-testid="ribbon-28-t-hg38"]'

const circularSyntenyReady = {
  readySelector: displayPainted('circular-chord-display'),
  readyTimeout: 180000,
  viewportWidth: 1000,
  viewportHeight: 900,
} as const

const COLO829_COVERAGE = {
  type: 'MultiQuantitativeTrack',
  trackId: 'colo829_coverage_pair',
  name: 'COLO829 coverage',
  assemblyNames: ['hg19'],
  adapter: {
    type: 'MultiWiggleAdapter',
    subadapters: [
      {
        type: 'BigWigAdapter',
        name: 'Tumor',
        color: '#d7191c',
        bigWigLocation: {
          uri: 'https://jbrowse.org/genomes/hg19/COLO829/colo_tumor.bw',
        },
      },
      {
        type: 'BigWigAdapter',
        name: 'Normal',
        color: '#2c7bb6',
        bigWigLocation: {
          uri: 'https://jbrowse.org/genomes/hg19/COLO829/colo_normal.bw',
        },
      },
    ],
  },
}

export const circularSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'circular_view/coverage_ring_chords',
    url: sessionSpec(DEMO, {
      views: [
        {
          type: 'CircularView',
          assembly: 'hg19',
          height: 780,
          legend: { show: true },
          tracks: [
            {
              trackId: 'ngmlr_cov',
              encoding: { y: { scale: { type: 'log' } } },
              height: 80,
            },
            'breast_cancer_sniffles_hg19_traonly_tabix',
          ],
        },
      ],
    }),
    readySelector: displayPainted('circular-ring-canvas'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 900,
  },

  // No legend: the view's key shows one swatch for the whole track, in the
  // first source's color. The caption names the two bands. Tumor sits outside
  // because an inner band resolves coarser.
  {
    mode: 'url',
    name: 'circular_view/tumor_normal_rings',
    url: sessionSpec(DEMO, {
      sessionTracks: [COLO829_COVERAGE],
      views: [
        {
          type: 'CircularView',
          assembly: 'hg19',
          height: 780,
          tracks: [
            {
              trackId: 'colo829_coverage_pair',
              rows: { field: 'source', sort: ['Tumor', 'Normal'] },
              encoding: { y: { scale: { domainMin: 0, domainMax: 100 } } },
              height: 140,
            },
            'truthset_somaticSVs_COLO829',
          ],
        },
      ],
    }),
    readySelector: displayPainted('circular-ring-canvas'),
    readyTimeout: 180000,
    viewportWidth: 1000,
    viewportHeight: 900,
  },

  // A resting ribbon is canvas, with no element to anchor (ShapePaths draws
  // DOM paths for the hovered and selected shapes only), and an ideogram arc
  // has none either. The label is the human chrX's: of the two "chrX" texts
  // the text anchor takes the smaller box, the more nearly vertical one.
  {
    mode: 'url',
    name: 'circular_synteny/ribbons',
    url: circularSyntenyView(CHROMOSOMES, [LIFTOVER]),
    ...circularSyntenyReady,
    annotations: [
      {
        type: 'text',
        text: 'Every human X ribbon ends on the mouse X',
        fontSize: 18,
        leader: true,
        anchor: { text: 'chrX' },
        // right, in the frame's empty bottom-right corner
        dx: 90,
        dy: 20,
      },
    ],
  },

  {
    mode: 'url',
    name: 'circular_synteny/color_by_strand',
    url: circularSyntenyView(CHROMOSOMES, [LIFTOVER], {
      encoding: { color: 'strand' },
      legend: { show: true },
    }),
    ...circularSyntenyReady,
  },

  // The strand reading on three chromosome pairs, where each ribbon can be
  // told apart; the whole circle is half blue from mouse chromosomes assembled
  // the other way round.
  {
    mode: 'url',
    name: 'circular_synteny/x_strand',
    url: circularSyntenyView(['chr1', 'chr2', 'chrX'], [LIFTOVER], {
      encoding: { color: 'strand' },
      legend: { show: true },
    }),
    ...circularSyntenyReady,
    // the human chrX label, as in circular_synteny/ribbons
    annotations: [
      {
        type: 'text',
        text: 'Human X: blocks both ways',
        fontSize: 18,
        leader: true,
        anchor: { text: 'chrX' },
        dx: 90,
        dy: 30,
      },
    ],
  },

  {
    mode: 'url',
    name: 'circular_synteny/rings',
    url: circularSyntenyView(CHROMOSOMES, [DENSITY_RING, LIFTOVER], {
      legend: { show: true },
    }),
    readySelector: displayPainted('circular-ring-canvas'),
    readyTimeout: 180000,
    viewportWidth: 1000,
    viewportHeight: 900,
  },

  {
    mode: 'url',
    name: 'circular_synteny/ribbon_hover',
    url: circularSyntenyView(
      ['chr1', 'chr2', 'chrX'],
      [DENSITY_RING, LIFTOVER],
      {
        legend: { show: true },
      },
    ),
    readySelector: displayPainted('circular-ring-canvas'),
    readyTimeout: 180000,
    tooltip: 'expect',
    clicksOpen: "a ribbon's tooltip",
    actions: [
      { type: 'hover', anchor: { chord: 'chrX:10,447,551..34,924,653' } },
      { type: 'delay', ms: 1500 },
    ],
    annotations: [
      {
        type: 'text',
        text: 'Hovered ribbon',
        leader: true,
        // the ribbon's crest, nudged into the band
        anchor: { selector: X_RIBBON, alignY: 'top', dy: 25 },
        dx: 220,
        dy: 260,
      },
    ],
    viewportWidth: 1000,
    viewportHeight: 900,
  },
  {
    mode: 'url',
    name: 'circular_synteny/chimp_strand',
    url: sessionSpec(demoConfig('circular_synteny_chimp'), {
      views: [
        {
          type: 'CircularView',
          assembly: ['hg38', 'panTro6'],
          regions: [
            { assembly: 'hg38', refNames: [...HUMAN_AUTOSOMES, 'chrX'] },
            {
              assembly: 'panTro6',
              refNames: [
                'chr1',
                'chr2A',
                'chr2B',
                ...HUMAN_AUTOSOMES.slice(2),
                'chrX',
              ],
            },
          ],
          height: 780,
          filter: [{ field: 'length', gte: 100000 }],
          encoding: { color: 'strand' },
          legend: { show: true },
          tracks: ['hg38ToPanTro6_liftover'],
        },
      ],
    }),
    ...circularSyntenyReady,
  },

  {
    mode: 'url',
    name: 'circular_synteny/yersinia',
    url: sessionSpec(demoConfig('circular_synteny_yersinia'), {
      views: [
        {
          type: 'CircularView',
          assembly: ['CO92', 'KIM'],
          height: 780,
          filter: [{ field: 'length', gte: 5000 }],
          encoding: { color: 'strand' },
          legend: { show: true },
          tracks: ['KIM_to_CO92'],
        },
      ],
    }),
    ...circularSyntenyReady,
  },

  {
    mode: 'url',
    name: 'circular_synteny/brassica_triplication',
    url: sessionSpec(demoConfig('circular_synteny_brassica'), {
      views: [
        {
          type: 'CircularView',
          assembly: ['TAIR10', 'Brapa'],
          regions: [{ assembly: 'TAIR10', refNames: ['Chr4'] }],
          height: 780,
          filter: [{ field: 'length', gte: 1000 }],
          tracks: ['Brapa_to_TAIR10'],
        },
      ],
    }),
    ...circularSyntenyReady,
  },

  {
    mode: 'url',
    name: 'circular_synteny/brassica_mosaic',
    url: sessionSpec(demoConfig('circular_synteny_brassica'), {
      views: [
        {
          type: 'CircularView',
          assembly: ['TAIR10', 'Brapa'],
          height: 780,
          filter: [{ field: 'length', gte: 1000 }],
          tracks: ['Brapa_to_TAIR10'],
        },
      ],
    }),
    ...circularSyntenyReady,
  },
]
