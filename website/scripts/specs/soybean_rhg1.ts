import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { pageTrack } from './pageTrack.ts'

import type {
  ActionAnchor,
  Annotation,
  ScreenshotAction,
  ScreenshotSpec,
} from '../screenshot-spec-types.ts'

// The PAG workshop's shared session; these spikes move to a permanent path
// before the page lands.
const CONFIG = 'https://jbrowse.org/demos/soybean/config.json'
const PAGE = 'tutorials/soybean_rhg1.md'
const WM82 = 'GCF_000004515.6'

const DEPTH_TRACK = pageTrack(PAGE, 'rhg1_read_depth')
const DEPTH_ID = DEPTH_TRACK.trackId

// PLAC8, inside Williams 82's one copy of the unit
// (chr18:1,630,829-1,662,049); the page names the same base.
const SORT_COLUMN: ActionAnchor = {
  trackId: DEPTH_ID,
  row: 'PI 598124 (Valliyodan 2016)',
  loc: 'chr18:1,645,500',
}

const SORT_ITEM = 'Sort rows by cn here'

const depthSession = (depthHeight: number) =>
  sessionSpec(CONFIG, {
    sessionTracks: [DEPTH_TRACK],
    views: [
      {
        type: 'LinearGenomeView',
        assembly: WM82,
        // past the repeat's right end so the floating key sits over the flank
        loc: 'chr18:1,627,000-1,672,000',
        tracks: [
          { trackId: 'soybean_rhg1_copies_Wm82', height: 70 },
          { trackId: DEPTH_ID, height: depthHeight },
        ],
      },
    ],
  })

// What tour-specs.ts opens. By locus with no row, since the app's player cannot
// ring a row; any row sorts on the same column.
export const soybeanTourFixtures = {
  unsortedDepth: depthSession(360),
  sortColumn: { trackId: DEPTH_ID, loc: 'chr18:1,645,500', fracY: 0.5 },
  sortItem: SORT_ITEM,
}

const DEPTH_READY = displayPainted('mark-display')

const typeCallout = (row: string, text: string): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId: DEPTH_ID, row, alignX: 'left', dx: -4 },
  dx: 300,
  dy: 0,
})

const openSortMenu: ScreenshotAction[] = [
  { type: 'hover', anchor: SORT_COLUMN },
  { type: 'delay', ms: 800 },
  { type: 'rightclick', anchor: SORT_COLUMN },
  { type: 'waitForText', text: SORT_ITEM },
]

// Two lines of each type and two single copies, by row name in
// soybean_rhg1_depth.bed.gz, highest copy number first. soybean_rhg1_rows.tsv
// has each one's type and GRIN rating, and soybean_rhg1_copies.bed.gz its
// copies: 11, 9, 3, 3, 1, 1. Essex is PI 548667.
const VARIETIES = {
  'Jack (PRJNA503613)': 'Jack',
  'PI 88788 (Lee 2015)': 'PI 88788',
  'Peking (Cook 2014)': 'Peking',
  'PI 437654 (Cook 2014)': 'PI 437654',
  'PI 548667 (Valliyodan 2016)': 'Essex',
  'Williams 82 (PRJNA343259)': 'Williams 82',
}

const COPIES_TRACK = {
  type: 'FeatureTrack',
  trackId: 'rhg1_copies_by_variety',
  name: 'Rhg1 copies from read depth, six varieties',
  assemblyNames: [WM82],
  adapter: DEPTH_TRACK.adapter,
  displays: [
    {
      type: 'LinearMarkDisplay',
      facet: { field: 'grin_scn_race3', sort: ['Resistant', 'Susceptible'] },
      rows: {
        field: 'sample',
        kept: Object.keys(VARIETIES),
        sort: Object.keys(VARIETIES),
        labels: VARIETIES,
        color: {
          field: 'type',
          scale: {
            domain: ['PI 88788', 'Peking', 'single copy'],
            range: ['#762a83', '#2166ac', '#8a8a8a'],
          },
        },
      },
      encoding: {
        y: {
          scale: { domainMin: 0, domainMax: 15 },
          axis: { title: 'Copies' },
        },
      },
      marks: [{ mark: 'bar', encoding: { y: 'cn' } }],
    },
  ],
}

// The facet's band names again, large enough to read in the docs column. The
// page names the two colors; the key would also list the hidden rows' types.
const ratingLabel = (row: string, text: string): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  maxWidth: 130,
  anchor: { trackId: COPIES_TRACK.trackId, row, loc: 'chr18:1,666,200' },
  dx: 0,
  dy: 25,
})

const DARK = { encoding: { color: { value: '#333' } } }

export const soybeanRhg1Specs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'soybean/rhg1_copies_by_variety',
    url: sessionSpec(CONFIG, {
      sessionTracks: [COPIES_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: WM82,
          // starts early enough that the row names sit left of the first bin
          loc: 'chr18:1,620,500-1,676,000',
          trackLabels: 'hidden',
          tracks: [
            {
              trackId: 'soybean_rhg1_copies_Wm82',
              height: 42,
              filter: ["jexl:feature.type=='gene'"],
              ...DARK,
              utrs: DARK,
            },
            {
              trackId: COPIES_TRACK.trackId,
              height: 480,
              legend: { show: false },
            },
          ],
        },
      ],
    }),
    readySelector: DEPTH_READY,
    readyTimeout: 300000,
    viewportWidth: 1000,
    viewportHeight: 720,
    annotations: [
      ratingLabel('PI 88788 (Lee 2015)', 'Resistant: extra copies'),
      ratingLabel('PI 548667 (Valliyodan 2016)', 'Susceptible: one copy'),
    ],
  },

  {
    mode: 'url',
    name: 'soybean/rhg1_assemblies',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: ['soybean_rhg1_lanes'],
          levelHeights: [35, 35],
          views: [
            {
              assembly: 'Jack',
              loc: 'CM066140.1:1,629,547-1,757,532',
              tracks: [{ trackId: 'soybean_rhg1_copies_Jack', height: 66 }],
            },
            {
              assembly: 'Peking',
              loc: 'CM101198.1:1,709,059-1,837,044',
              tracks: [{ trackId: 'soybean_rhg1_copies_Peking', height: 82 }],
            },
            {
              assembly: WM82,
              loc: 'chr18:1,628,829-1,664,049',
              tracks: [
                { trackId: 'soybean_rhg1_copies_Wm82', height: 50 },
                { trackId: 'soybean_scn_kasp', height: 30 },
              ],
            },
          ],
        },
      ],
    }),
    readyTimeout: 300000,
    viewportWidth: 1280,
    viewportHeight: 760,
  },

  {
    mode: 'url',
    name: 'soybean/rhg1_depth_menu',
    // Short rows: the menu is the point, not the 123 rows behind it.
    url: depthSession(360),
    readySelector: DEPTH_READY,
    readyTimeout: 300000,
    viewportWidth: 1280,
    viewportHeight: 690,
    actions: openSortMenu,
    annotations: [{ type: 'box', anchor: { text: SORT_ITEM } }],
  },

  {
    mode: 'url',
    name: 'soybean/rhg1_depth_sorted',
    url: depthSession(740),
    readySelector: DEPTH_READY,
    readyTimeout: 300000,
    viewportWidth: 1280,
    viewportHeight: 1060,
    actions: [
      ...openSortMenu,
      { type: 'click', text: SORT_ITEM },
      { type: 'waitForAppSettled' },
    ],
    // Each leader ends at its row's left edge, on the Type strip; the rows'
    // types are soybean_rhg1_rows.tsv's, Jack 11 copies, Peking 3, Williams
    // 82 the reference's one.
    annotations: [
      typeCallout('Jack (PRJNA503613)', 'PI 88788 type (purple): most copies'),
      typeCallout('Peking (Valliyodan 2016)', 'Peking type (blue): three'),
      typeCallout('Williams 82 (PRJNA343259)', 'single copy'),
    ],
  },

  {
    mode: 'url',
    name: 'soybean/rhg1_chip',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: WM82,
          loc: 'chr18:630,829-2,662,049',
          // The repeat in Williams 82, the one copy the page's depth rows
          // count against. A faint tint: the bars under it keep their blue.
          highlight: [
            {
              refName: 'chr18',
              assemblyName: WM82,
              start: 1_628_829,
              end: 1_664_049,
              label: 'Rhg1 repeat',
              color: 'rgba(214,137,16,0.16)',
            },
          ],
          // The genotype matrix and LD triangle stay out: 1,500 rows of
          // sub-pixel SNP columns read as stripes, and neither states the
          // claim the caption makes.
          tracks: [{ trackId: 'soybean_rhg1_chip_fst_typed', height: 200 }],
        },
      ],
    }),
    readyTimeout: 300000,
    viewportWidth: 1280,
    viewportHeight: 440,
    // chr18's highest Fst SNP (0.74), 9.5 kb past the repeat's right end;
    // 1,661,902 inside the repeat and 1,680,676 and 1,689,160 past it follow.
    annotations: [
      {
        type: 'text',
        text: "chr18's highest Fst",
        leader: true,
        anchor: {
          trackId: 'soybean_rhg1_chip_fst_typed',
          loc: 'chr18:1,673,576',
          score: 0.74,
        },
        dx: 120,
        dy: -10,
      },
    ],
  },

  {
    mode: 'url',
    name: 'soybean/rhg4',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: ['soybean_rhg4_lanes'],
          levelHeights: [45],
          views: [
            {
              assembly: 'Peking',
              loc: 'CM101188.1:8,462,408-8,554,246',
              tracks: [{ trackId: 'soybean_rhg4_copies_Peking', height: 40 }],
            },
            {
              assembly: WM82,
              loc: 'chr8:8,345,470-8,385,174',
              tracks: [
                { trackId: 'soybean_rhg4_copies_Wm82', height: 30 },
                { trackId: 'soybean_rhg4_genes', height: 60 },
                { trackId: 'soybean_scn_kasp', height: 30 },
                // the caption names the strips' and the cells' colors; the
                // key covered the right flank's cells
                {
                  trackId: 'soybean_rhg4_depth',
                  height: 740,
                  legend: { show: false },
                },
              ],
            },
          ],
        },
      ],
    }),
    readyTimeout: 300000,
    viewportWidth: 1280,
    viewportHeight: 1350,
    // Peking-type lines with Rhg4-a read a median 2.0 copies over the unit
    // (8,356,000-8,378,000); Rhg4-b and PI 88788-type lines read about 1.
    // The config hides 59 single-copy lines; seven stay as the baseline.
    annotations: [
      {
        type: 'text',
        text: 'Rhg4-a lines: extra copies',
        maxWidth: 400,
        leader: true,
        anchor: {
          trackId: 'soybean_rhg4_depth',
          row: 'PI 468915 (Valliyodan 2016)',
          // mid-band: the read depth runs ~8,356,000-8,370,000
          loc: 'chr8:8,364,000',
          // the Williams 82 panel of the synteny view
          view: [0, 1],
        },
        dx: -140,
        dy: -70,
      },
    ],
  },
]
