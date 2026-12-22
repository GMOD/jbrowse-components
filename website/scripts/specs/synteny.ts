import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import {
  HG38_HS1_CONFIG,
  UCSC_HG38_CONFIG,
  VOLVOX,
  menuCascade,
  sessionSpec,
  CGIAB_CONFIG,
  HPYLORI_CONFIG,
  RUBBERBAND,
} from '../screenshot-spec-helpers.ts'
import {
  BAND,
  junctionScaffold,
  rowLabel,
  scaffoldOverview,
} from './cgiab-junction.ts'
import {
  ECOLI_AVA_INVERSION_CALLOUT,
  ECOLI_AVA_STACK_HEIGHT,
  ecoliAvaStack,
} from './demoBase.ts'
import {
  PORTAL_LOCI,
  portalHaplotypeLanes,
  portalLaunchFewLanes,
} from './genomes_pangenome.ts'

import type {
  ScreenshotAction,
  ScreenshotSpec,
  SessionUrlSpec,
} from '../screenshot-spec-types.ts'

// Shrinks each gene track's isoform chip to its icon. A chip still showing
// its label is a MUI Chip; the icon it shrinks to is a button, so each pass
// opens the next unread one.
const readEveryIsoformNotice = (count: number): ScreenshotAction[] =>
  Array.from({ length: count }).flatMap(() => [
    {
      type: 'click' as const,
      selector: '.MuiChip-root[data-testid="track-control-isoform"]',
    },
    { type: 'waitForText' as const, text: 'Representative transcript' },
    { type: 'press' as const, key: 'Escape' },
    {
      type: 'waitForText' as const,
      text: 'Representative transcript',
      hidden: true,
    },
    { type: 'delay' as const, ms: 300 },
  ])

// K-12 and seven strains of other serotypes (O157, O6, O18, O1, O139, O7 and
// a Shigella flexneri), few enough lanes that gene labels read
const ECOLI_SEROTYPE_LANES = [
  'MG1655',
  'Sakai',
  'CFT073',
  'UTI89',
  'APEC_O1',
  'E24377A',
  'IAI39',
  'Sflexneri_301',
]
const HG38_CHR2_FUSION = 'chr2:112,100,000-115,100,000'
// Between the chimp chr2A chain's end (113,404,812) and its chr2B chain's
// start (113,624,423) on hg38; the fusion site (IJdo et al. 1991) is inside.
const HG38_CHR2_FUSION_HIGHLIGHT = [
  {
    refName: 'chr2',
    assemblyName: 'hg38',
    start: 113_404_812,
    end: 113_624_423,
    label: 'Fusion site',
    color: 'rgba(120,120,120,0.12)',
  },
]
// Down the tree from human, so breaks and flips grow top to bottom.
const HG38_VERTEBRATES_TREE_ORDER = [
  'panTro6',
  'gorGor6',
  'ponAbe3',
  'rheMac10',
  'calJac4',
  'mm39',
  'canFam6',
  'bosTau9',
]

export const DOTPLOT_CONFIG = 'test_data/config_dotplot.json'
const AMYLASE_CONFIG = 'test_data/amylase/config.json'
// scripts/build_grape_peach_cacao_synteny.sh, which also hosts the pairwise
// grape-peach anchors that mcscan_synteny_grape_peach.md loads
const GRAPE_PEACH_CONFIG =
  'https://jbrowse.org/demos/grape_peach_cacao/config.json'
const GRAPE = 'GCF_030704535.1'
const PEACH = 'GCF_000346465.2'
const T2T_APES_CACTUS_CONFIG =
  'https://jbrowse.org/demos/t2t_apes_cactus/config.json'
const SYRI_CONFIG = 'test_data/syri/config.json'
// SyRI's types in plotsr's order
const SYRI_ACCESSIONS = ['Col-0', 'Ler', 'Cvi', 'Eri', 'Kyo', 'Sha']
const SYRI_TYPES = ['SYN', 'INV', 'TRANS', 'INVTR', 'DUP', 'INVDP']
const AMYLASE_HG38 = 'chr1:103,520,894-103,832,637'

// `geneColor` lands on all three gene tracks; in bacteria the `gene` attribute
// is the ortholog id, so one symbol takes one color in every panel. Leaving it
// unset keeps the URL byte-identical to the published figure.
export function hpyloriSyntenyWithGenes({
  geneColor,
}: { geneColor?: { field: string } } = {}) {
  const geneTrack = (trackId: string) => ({
    trackId,
    filter: ['geneLike'],
    // a key per panel lists a different subset and covers the right-edge genes
    ...(geneColor
      ? { encoding: { color: geneColor }, legend: { show: false } }
      : {}),
  })
  return sessionSpec(HPYLORI_CONFIG, {
    views: [
      {
        type: 'LinearSyntenyView',
        mark: { interpolate: 'bump' },
        // a flat string[] puts every track on level 0 and leaves level 1 empty
        tracks: [['26695_vs_chc155'], ['chc155_vs_j99']],
        views: [
          {
            // 26695 runs opposite to the other strains here; [rev] straightens
            // the level-0 ribbons so only J99's inversion crosses
            loc: 'NC_018939v1:1489400-1509400[rev]',
            assembly: 'GCF_000307795.1',
            tracks: [geneTrack('GCF_000307795.1-ncbiGff')],
          },
          {
            loc: 'NZ_AP026446v1:99000-119000',
            assembly: 'GCF_025998455.1',
            tracks: [geneTrack('GCF_025998455.1-ncbiGff')],
          },
          {
            loc: 'NZ_CP011330v1:1238100-1258100',
            assembly: 'GCF_000982695.1',
            tracks: [geneTrack('GCF_000982695.1-ncbiGff')],
          },
        ],
      },
    ],
  })
}

export const HG38_PANTRO6_CONFIG = 'test_data/hg38_panTro6_synteny/config.json'

// An RB1 intron holds a full-length human L1HS absent from the chimp ortholog,
// flanked by repeats both species share.
export const RB1_L1_LOCUS = {
  hg38: 'chr13:48,459,000-48,477,500',
  panTro6: 'chr13:29,450,000-29,459,000',
}

// A human-specific AluYb8 in PICALM, downstream of an AluY chimp shares.
export const PICALM_ALU_LOCUS = {
  hg38: 'chr11:85,978,000-85,986,000',
  panTro6: 'chr11:81,727,500-81,735,000',
}

// A hosted liftOver chain is one chromosome-scale block, so zooming in on it
// exercises the worker's oversized-block clip.
export function hg38ChimpSynteny(
  locus: { hg38: string; panTro6: string } = RB1_L1_LOCUS,
) {
  // panTro6 has no MANE, so 'representative' cuts the isoform stacks. Pinning a
  // featureHeight draws each short exon as a square beside flat repeat bars.
  const genes = (id: string) => ({
    trackId: id,
    transcripts: { mode: 'representative' },
    heightMode: 'grow',
  })
  // 'fit' inflates the boxes and drops labels; the repeat names are the point.
  // `compact` is the densest mode that still draws them; `collapsed` does not.
  const rmsk = (id: string) => ({
    trackId: id,
    heightMode: 'grow',
    compactness: 'compact',
  })
  return sessionSpec(HG38_PANTRO6_CONFIG, {
    views: [
      {
        type: 'LinearSyntenyView',
        mark: { interpolate: 'bump' },
        tracks: [['hg38_panTro6_synteny']],
        views: [
          {
            assembly: 'hg38',
            loc: locus.hg38,
            // RepeatMasker next to the synteny band, where it meets the indels
            tracks: [genes('hg38-genes'), rmsk('hg38-rmsk')],
            trackLabels: 'offset',
          },
          {
            assembly: 'panTro6',
            loc: locus.panTro6,
            tracks: [rmsk('panTro6-rmsk'), genes('panTro6-genes')],
            trackLabels: 'offset',
          },
        ],
      },
    ],
  })
}

// PAR1 to the end of the euchromatic MSY: what the self-alignment covers.
const CHRY_MSY_LOCUS = 'chrY:2,700,000-26,600,000'

// The P1-P5 Yq palindromes (Rhie et al. 2023), shared by the dotplot's box and
// the synteny view so both figures frame one interval.
const CHRY_YQ_PALINDROMES = 'chrY:21,200,000-26,000,000'

// The 401,640 bp inverted self-alignment at chrY:22,368,211-22,769,851 (the
// RBMY1 palindrome), with ~30 kb of flank.
const CHRY_P_PALINDROME_WINDOW = 'chrY:22,330,000-22,810,000'

// The GFF is keyed on RefSeq accessions; the fixture's `refNameAliases` maps
// them to chrY, without which this lane draws nothing.
const CHRY_GENE_LANE = {
  trackId: 'hs1_chrY_genes',
  filter: ['geneLike'],
  transcripts: { mode: 'representative' },
  compactness: 'compact',
  // 'auto' adds RefSeq's sentence-long descriptions at this density
  labels: { description: { show: false } },
  height: 60,
}

function tnnt3Session(view: Record<string, unknown> = {}) {
  return sessionSpec(HG38_HS1_CONFIG, {
    views: [
      {
        type: 'LinearSyntenyView',
        encoding: { color: 'strand' },
        tracks: [['hg38_hs1_synteny']],
        // shown, the alt-contig mate labels sit on the ribbons compared
        offscreen: { show: false },
        // the caption decodes blue; the key sat on the ribbons
        legend: { show: false },
        ...view,
        views: [
          {
            assembly: 'hg38',
            loc: 'chr11:1,881,000-1,955,000',
            tracks: [
              {
                trackId: 'hg38-genes',
                transcripts: { mode: 'representative' },
              },
            ],
            trackLabels: 'offset',
          },
          {
            // the hg38 window shifted by the +83.7 kb hg38->hs1 offset
            assembly: 'hs1',
            loc: 'chr11:1,964,700-2,038,700',
            // the hs1 GFF carries regulatory features alongside the genes
            tracks: [
              {
                trackId: 'hs1-genes',
                transcripts: { mode: 'representative' },
                filter: ['geneLike'],
              },
            ],
            trackLabels: 'offset',
          },
        ],
      },
    ],
  })
}

const TNNT3_FRAME = {
  mode: 'url' as const,
  viewportWidth: 1200,
  viewportHeight: 520,
  readySelector: displayPainted('synteny_canvas'),
  readyTimeout: 120000,
}

// All eight lanes but platypus store this region forward, so a blue ribbon is
// an inversion against hg38. Swapping a lane can break that.
function tnnt3StarSession() {
  const lanes = [
    'panTro6',
    'ponAbe3',
    'rheMac10',
    'GCF_040939455.1',
    'GCA_033439345.1',
    'hetGla2',
    'loxAfr3',
    'GCF_004115215.2',
  ]
  return sessionSpec('https://jbrowse.org/ucsc/hg38/config-staging.json', {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc: 'NC_000011.10:1822626-2024102',
        tracks: [
          {
            trackId: 'hg38_liftOver_multiway',
            rows: { sort: lanes, kept: lanes },
            ribbons: { encoding: { color: 'strand' } },
            // the hub's GC bars are the inverted-ribbon blue
            laneTracks: [],
            height: (lanes.length + 1) * 60,
          },
        ],
      },
    ],
  })
}

// NCBI's taxonomy over the genomes the conserved gene order page draws at TNNT3
// that hg38's star holds a chain to, less three GenArk genomes whose contig
// sizes come from hgdownload, which times out
const TNNT3_SPECIES_TREE =
  '((((((((((((((hg38,gorGor6,(panPan3,panTro6)),ponAbe3),nomLeu3),((chlSab2,(macFas5,rheMac10),papAnu4),rhiRox1)),calJac4),(micMur2,otoGar3)),(mm39,rn7)),((bosTau9,susScr11,vicPac2),canFam6)),triMan1,dasNov3),sarHar1),ornAna2),galGal6),xenTro10),danRer11);'

function tnnt3SpeciesTreeSession() {
  return sessionSpec('https://jbrowse.org/ucsc/hg38/config-staging.json', {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc: 'NC_000011.10:1822626-2024102',
        tracks: [
          {
            trackId: 'hg38_liftOver_multiway',
            rows: {
              kept: (TNNT3_SPECIES_TREE.match(/[\w.]+/g) ?? []).filter(
                name => name !== 'hg38',
              ),
              tree: TNNT3_SPECIES_TREE,
              axis: { width: 130 },
            },
            // the hub's GC bars are the inverted-ribbon blue
            laneTracks: [],
            height: 1080,
          },
        ],
      },
    ],
  })
}

function hostedStarSession(
  db: string,
  loc: string,
  lanes: string[],
  display: Record<string, unknown> = {},
  genes: Record<string, unknown> = {},
) {
  return sessionSpec(`https://jbrowse.org/ucsc/${db}/config-staging.json`, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: db,
        loc,
        tracks: [
          { trackId: `${db}-ncbiRefSeq`, ...genes },
          {
            trackId: `${db}_liftOver_multiway`,
            rows: { sort: lanes, kept: lanes },
            height: (lanes.length + 1) * 34,
            ...display,
          },
        ],
      },
    ],
  })
}

// The window spans seven consecutive MCScan blocks out of .anchors.simple; a
// one-block window draws `.anchors.simple` as a single slab.
function mcscanFilePartSpecs(): ScreenshotSpec[] {
  // blocks first in the level so the gene threads paint on top
  const part = (
    name: string,
    trackIds: string[],
    label: string,
    opacity?: number,
  ) => ({
    mode: 'url' as const,
    name,
    url: sessionSpec(GRAPE_PEACH_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: [trackIds],
          mark: { interpolate: 'linear' },
          // the grey chr marks are gene pairs to other chromosomes
          offscreen: { show: false },
          ...(opacity === undefined ? {} : { encoding: { opacity } }),
          levelHeights: [260],
          collapseEmptyRows: true,
          views: [
            {
              assembly: GRAPE,
              loc: 'chr9:1-11,300,000',
              tracks: [],
            },
            {
              assembly: PEACH,
              loc: 'chrG3:2,150,000-7,300,000',
              tracks: [],
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 60000,
    viewportHeight: 445,
    // in the view header's empty stretch right of the location boxes, which
    // covers no control and no ribbon
    annotations: [
      {
        type: 'text' as const,
        anchor: {
          selector: '[data-testid="follow-synteny-toggle"]',
          alignX: 'right' as const,
          dx: 715,
        },
        fontSize: 20,
        maxWidth: 520,
        text: label,
      },
    ],
  })
  return [
    part(
      'mcscan_synteny/anchors',
      ['grape_peach_anchors'],
      'Gene pairs only (.anchors)',
    ),
    part(
      'mcscan_synteny/anchors_simple',
      ['grape_peach_anchors_simple', 'grape_peach_anchors'],
      'Blocks (.anchors.simple) behind the gene pairs',
      // lighter than the default, so the gene pairs read over the blocks
      0.2,
    ),
  ]
}

// Peach chrG7 against the grape chr8 lane alone, where five blocks meet: by
// strand each block mixes both colors, by block each takes one.
function mcscanBlockPartSpecs(): ScreenshotSpec[] {
  const part = (
    name: string,
    ribbons: Record<string, unknown>,
    annotations: SessionUrlSpec['annotations'] = [],
  ): SessionUrlSpec => ({
    mode: 'url',
    name,
    url: sessionSpec(GRAPE_PEACH_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: PEACH,
          loc: 'chrG7:8,400,000-15,200,000',
          tracks: [
            {
              trackId: 'grape_peach_anchors',
              type: 'MultiWaySyntenyDisplay',
              rows: { kept: [`{${GRAPE}}chr8`] },
              height: 300,
              // the caption decodes the colors; the keys sat on the ribbons
              legend: { show: false },
              ribbons,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 520,
    annotations,
  })
  return [
    part('mcscan_synteny/blocks_by_strand', { encoding: { opacity: 0.6 } }, [
      {
        // a forward pair's red line runs inside block252's blue fan
        type: 'text',
        text: 'Both strands inside one block',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: 'grape_peach_anchors',
          loc: 'chrG7:9,860,000',
          fracY: 0.2,
        },
        dx: 520,
      },
    ]),
    // The six blocks of 30 or more genes in this window, from
    // grape.peach.anchors (block0 is the file's first); the default palette
    // gave block250 and block252, side by side, two near-identical browns.
    part('mcscan_synteny/blocks_by_block', {
      encoding: {
        color: {
          field: 'block',
          scale: {
            domain: [
              'block249',
              'block252',
              'block250',
              'block243',
              'block246',
              'block247',
            ],
            range: [
              '#1b9e77',
              '#d95f02',
              '#7570b3',
              '#e7298a',
              '#66a61e',
              '#e6ab02',
            ],
          },
        },
        opacity: 0.6,
      },
      filter: [{ field: 'blockSpan', gte: 30 }],
    }),
  ]
}

const ECOLI_STRAINS = ['K12', 'Sakai', 'CFT073', 'NCTC86', 'IAI39']
const ECOLI_IDENTITY_TRACK = {
  type: 'SyntenyTrack',
  trackId: 'ecoli_ava_identity',
  name: 'K-12 against each strain, identity',
  assemblyNames: ECOLI_STRAINS,
  adapter: {
    type: 'PAFAdapter',
    uri: 'https://jbrowse.org/demos/ecoli_pangenome/all_vs_all.paf.gz',
    assemblyNames: ECOLI_STRAINS,
  },
  displays: [
    {
      type: 'LinearMarkDisplay',
      displayId: 'ecoli_ava_identity-LinearMarkDisplay',
      rows: 'mate.assemblyName',
      filter: ["jexl:feature.mate.assemblyName != 'K12'"],
      encoding: { y: { scale: { zero: false } } },
      marks: [{ mark: 'rule', encoding: { y: 'identity', strokeWidth: 2 } }],
    },
  ],
}

// Shared with `syntenyVideoFixtures.allVsAllLanes`. The launch needs a plain
// LGV: a rubberband in a LinearSyntenyView row offers no Launch submenu.
const ECOLI_ONE_VS_ALL_LANES = sessionSpec(
  'https://jbrowse.org/demos/ecoli_pangenome/config.json',
  {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'K12',
        loc: 'chr:795,000-815,000',
        tracks: [
          {
            trackId: 'ecoli_ava',
            facet: { field: 'mateAssembly', hidden: ['K12'] },
            pileup: { mark: { height: 14 } },
            height: 135,
          },
        ],
      },
    ],
  },
)

// The window covers K-12 chr:807,327, where all_vs_all.paf breaks Sakai's
// alignment around a 38.5 kb phage insert.
const ECOLI_ROUND_TRIP_START = sessionSpec(
  'https://jbrowse.org/demos/ecoli_pangenome/config.json',
  {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'K12',
        loc: 'chr:783,000-832,000',
        tracks: [
          {
            trackId: 'ecoli_ava',
            facet: { field: 'mateAssembly', hidden: ['K12'] },
            pileup: { mark: { height: 14 } },
            height: 135,
          },
        ],
      },
    ],
  },
)

// The MAF menu lists only strains with a row under the drag, so the window must
// hold blocks carrying all five; inside an accessory island it lists one.
function ecoliMafRows(genesHeight?: number) {
  return sessionSpec('https://jbrowse.org/demos/ecoli_pangenome/config.json', {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'K12',
        loc: 'chr:800,100-804,300',
        tracks: [
          {
            trackId: 'K12_genes',
            filter: ['geneLike'],
            compactness: 'compact',
            ...(genesHeight === undefined ? {} : { height: genesHeight }),
          },
          // at the default height each strain row is too thin to aim a drag at
          {
            trackId: 'ecoli_pggb_maf',
            rows: { axis: { tree: true } },
            height: 150,
          },
        ],
      },
    ],
  })
}
const ECOLI_MAF_ROWS = ecoliMafRows()
// The tour's: the synteny view its launch opens arrives under this one, so the
// gene lane is trimmed to its one row to bring that view's ribbons into the
// frame before the alignment view is closed.
const ECOLI_MAF_ROWS_TOUR = ecoliMafRows(60)

// Shared by the `multiway_synteny/grasses_rice_lanes` still and the launch tour.
const GRASSES_RICE_LANES = sessionSpec(
  'https://jbrowse.org/demos/orthofinder_grasses/config.json',
  {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'rice',
        loc: '3:31,590,000-31,775,000',
        // no separate rice gene track: the display's anchor lane draws the
        // same genes
        tracks: [
          {
            trackId: 'grasses_orthogroups',
            type: 'MultiWaySyntenyDisplay',
            rows: { sort: ['sorghum', 'brachypodium', 'setaria', 'maize'] },
            height: 480,
          },
        ],
      },
    ],
  },
)

const LGV_TRACK_ZOOM_SESSION = sessionSpec(
  'https://jbrowse.org/demos/grape_peach_cacao/config.json',
  {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'GCF_030704535.1',
        loc: 'chr11:828,000-866,000',
        tracks: [
          {
            trackId: 'GCF_030704535.1-ncbiRefSeq',
            filter: ['geneLike'],
            compactness: 'compact',
          },
          {
            trackId: 'grape_peach_cacao_blocks',
            type: 'MultiWaySyntenyDisplay',
            rows: {
              sort: [
                'GCF_000346465.2',
                'GCF_000208745.1',
                'poplar',
                'citrus',
                'arabidopsis',
                'tomato',
              ],
            },
            height: 340,
          },
        ],
      },
    ],
  },
)

const STX2B = { view: [0, 1], trackId: 'Sakai_genes', feature: 'stx2B' }

// The launch figures' drag span; every strain aligns across it, so the dialog
// opens on all five rows.
const ALL_VS_ALL_SPAN = { start: 'chr:800,000', end: 'chr:808,000' }

// Each frame replays the actions before it, since a capture is one page load.
function launchFromSelectionParts(): ScreenshotSpec[] {
  const url = ECOLI_ONE_VS_ALL_LANES
  // Menu rows go by testid: the track's name is also its label in the view, and
  // a text match resolves to that label first.
  const select = [
    {
      type: 'drag' as const,
      fromAnchor: { loc: ALL_VS_ALL_SPAN.start, band: RUBBERBAND },
      toAnchor: { loc: ALL_VS_ALL_SPAN.end, band: RUBBERBAND },
    },
    {
      type: 'waitForSelector' as const,
      selector: '[data-testid="cascading-submenu-launch"]',
    },
    {
      type: 'click' as const,
      selector: '[data-testid="cascading-submenu-launch"]',
    },
    {
      type: 'waitForSelector' as const,
      selector: '[data-testid="cascading-menuitem-linear_synteny_view..."]',
    },
    { type: 'delay' as const, ms: 500 },
  ]
  const openDialog = [
    {
      type: 'click' as const,
      selector: '[data-testid="cascading-menuitem-linear_synteny_view..."]',
    },
    { type: 'waitForText' as const, text: 'Panels, top to bottom' },
    { type: 'delay' as const, ms: 4000 },
  ]
  const base = {
    mode: 'url' as const,
    url,
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 120000,
  }
  return [
    {
      ...base,
      name: 'multiway_synteny/ecoli_launch_selection',
      viewportHeight: 420,
      actions: select,
      annotations: [
        {
          type: 'box',
          anchor: {
            selector:
              '[data-testid="cascading-menuitem-linear_synteny_view..."]',
          },
        },
      ],
    },
    {
      ...base,
      name: 'multiway_synteny/ecoli_launch_result',
      viewportHeight: 620,
      actions: [
        ...select,
        ...openDialog,
        // The run's `no longer part of a state tree` warns come from this
        // click and are benign: the replaced LGV's observers read dead nodes
        // once before React unmounts them.
        { type: 'click', text: 'Replace current view' },
        {
          type: 'waitForSelector',
          selector: displayPainted('synteny_canvas'),
        },
        // the grey chr marks are alignments to elsewhere in the genomes
        { type: 'click', selector: '[aria-label="Synteny display settings"]' },
        { type: 'click', text: 'Off-screen mates' },
        { type: 'press', key: 'Escape' },
        {
          type: 'waitForSelector',
          selector: displayPainted('synteny_canvas'),
        },
      ],
      // the settings button keeps focus after Escape, and its tooltip with it
      tooltip: 'hide',
      clicksChange: 'hide the off-screen mate marks',
    },
    {
      ...base,
      name: 'multiway_synteny/ecoli_launch_dialog',
      viewportHeight: 680,
      // The dialog centres in the window, so a crop rather than a shorter
      // window drops the empty band under it.
      crop: { x: 0, y: 0, width: 1500, height: 592 },
      actions: [
        ...select,
        {
          type: 'click',
          selector: '[data-testid="cascading-menuitem-linear_synteny_view..."]',
        },
        { type: 'waitForText', text: 'Panels, top to bottom' },
        { type: 'waitForAppSettled' },
      ],
    },
  ]
}

// Three of oat's seven groups: the whole genome is a 21x21 grid of few-pixel
// cells, and off-group cells show up in any subset.
const OAT_HOMOEOLOG_GROUPS = [
  '4A',
  '4C',
  '4D',
  '5A',
  '5C',
  '5D',
  '7A',
  '7C',
  '7D',
]

// Most peach chr1 anchors have their grape mate off grape chr1 (the gamma
// paleohexaploidy), which is what the off-screen mate marks draw.
function peachGrapeSynteny({
  marks,
  peachLoc = 'chrG1',
  grapeLoc = 'chr1',
}: { marks?: boolean; peachLoc?: string; grapeLoc?: string } = {}) {
  return sessionSpec(
    'https://jbrowse.org/demos/grape_peach_cacao/config.json',
    {
      views: [
        {
          type: 'LinearSyntenyView',
          // marks are on by default, so only the off state needs stating
          ...(marks ? {} : { offscreen: { show: false } }),
          views: [
            {
              assembly: 'GCF_000346465.2',
              loc: peachLoc,
              hideNoTracksActive: true,
            },
            {
              assembly: 'GCF_030704535.1',
              loc: grapeLoc,
              hideNoTracksActive: true,
            },
          ],
          tracks: [['grape_peach_cacao_blocks']],
        },
      ],
    },
  )
}

export function ecoliOneVsAllUrl(
  levelHeight: number,
  {
    firstLevelHeight = levelHeight,
    rowsTrackHeight = 100,
    config = 'https://jbrowse.org/demos/ecoli_pangenome/config.json',
    sessionName = 'Screenshot',
    // IAI39 must sit next to K12 for a K12<->IAI39 band to exist
    stacked = ['IAI39', 'Sakai', 'CFT073', 'NCTC86'],
    legend = true,
  } = {},
) {
  return sessionSpec(
    config,
    {
      views: [
        {
          type: 'LinearSyntenyView',
          views: [
            {
              assembly: 'K12',
              loc: 'chr:1-4,641,652',
              tracks: [
                {
                  trackId: 'ecoli_ava',
                  // `minimap2 -X` built the PAF, so the K12 lane would be empty
                  facet: { field: 'mateAssembly', hidden: ['K12'] },
                  pileup: {
                    // at 3.2kb/px the SNPs, each at a 1px floor, paint a solid wall
                    mismatches: { show: false },
                    // the gaps are the information; a 7px bar hides them
                    mark: { height: 20 },
                  },
                  height: rowsTrackHeight,
                },
              ],
            },
            ...stacked.map(assembly => ({ assembly })),
          ],
          tracks: ['ecoli_ava'],
          mark: { interpolate: 'linear' },
          // matches the lanes, which color by strand
          encoding: { color: 'strand' },
          filter: [{ field: 'length', gte: 10000 }],
          collapseEmptyRows: true,
          ...(legend ? {} : { legend: { show: false } }),
          levelHeights: stacked.map((_, i) =>
            i === 0 ? firstLevelHeight : levelHeight,
          ),
        },
      ],
    },
    sessionName,
  )
}

export const syntenySpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'synteny_offscreen_mates',
    // A collinear block, peach chrG7 against grape chr4, with both rows framed
    // so its ribbons run straight down. The genes past it on peach align to
    // grape chr7, which the lower row does not show, so they are a run of
    // marks. A click frame is left out: the mate window it opens is ~140 kb
    // against this row's 1 Mb, which fans the ribbons. So is the tooltip,
    // which opens over the run it describes.
    url: peachGrapeSynteny({
      marks: true,
      peachLoc: 'chrG7:17,000,000..18,020,000',
      grapeLoc: 'chr4:21,110,000..23,400,000',
    }),
    viewportWidth: 1400,
    viewportHeight: 424,
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    // below the app bar
    crop: { x: 0, y: 46, width: 1400, height: 378 },
    // the pill sits in the peach row's empty track strip, clear of the marks
    annotations: [
      {
        type: 'text',
        text: 'peach genes whose grape mate is on chr7, not shown',
        fontSize: 16,
        maxWidth: 600,
        leader: true,
        // the arrow stops above the strip rather than on its marks
        anchor: {
          view: [0, 0],
          loc: 'chrG7:17,880,000',
          alignY: 'bottom',
          dy: -4,
        },
        dx: -230,
        dy: -26,
      },
    ],
  },

  // also guards the oversized-block clip: a blank canvas here means it broke
  {
    mode: 'url',
    name: 'synteny_human_chimp_cigar_modes',
    url: hg38ChimpSynteny(),
    viewportWidth: 1200,
    viewportHeight: 691,
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 60000,
  },
  {
    mode: 'url',
    name: 'synteny_te_picalm_alu',
    url: hg38ChimpSynteny(PICALM_ALU_LOCUS),
    viewportWidth: 1200,
    viewportHeight: 667,
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 60000,
  },

  {
    mode: 'url',
    name: 'dotplot',
    // The median block is 675 bp, so any length floor thins the diagonals,
    // which are made of sub-pixel dots.
    url: sessionSpec(DOTPLOT_CONFIG, {
      views: [
        {
          type: 'DotplotView',
          views: [{ assembly: 'peach' }, { assembly: 'grape' }],
          tracks: ['grape_peach_paf'],
          filter: [{ field: 'length', gte: 0 }],
        },
      ],
    }),
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 60000,
  },

  {
    mode: 'url',
    name: 'linear_synteny',
    url: sessionSpec(DOTPLOT_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: ['grape_peach_synteny_mcscan'],
          mark: { interpolate: 'linear' },
          encoding: { color: 'query', opacity: 0.8 },
          // the launch init reads levelHeights, not a `levels` snapshot
          levelHeights: [360],
          autoDiagonalize: true,
          views: [{ assembly: 'peach' }, { assembly: 'grape' }],
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 60000,
  },

  {
    mode: 'url',
    name: 'multiway_synteny/grape_peach_cacao',
    // Row order peach / cacao / grape: diagonalize cascades top-down and only
    // cleans a ~1:1 pair, so cacao-grape goes last where nothing re-scrambles it.
    url: sessionSpec(
      'https://jbrowse.org/demos/grape_peach_cacao/config.json',
      {
        views: [
          {
            type: 'LinearSyntenyView',
            views: [
              { assembly: 'GCF_000346465.2' },
              { assembly: 'GCF_000208745.1' },
              { assembly: 'GCF_030704535.1' },
            ],
            tracks: ['grape_peach_cacao_blocks'],
            encoding: { color: 'reference' },
            autoDiagonalize: true,
            collapseEmptyRows: true,
          },
        ],
      },
    ),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportHeight: 433,
    // One color traced both ways. grape.blocks: cacao chr3's mates sit on
    // peach chrG5 (1,393 genes, chrG2 496) and grape chr2, chr17 and chr16
    // (780, 746, 630); purple is the one hue no other cacao chromosome shares.
    annotations: [
      {
        type: 'text',
        text: 'Cacao chr3 (purple): mostly peach chrG5',
        leader: true,
        fontSize: 17,
        // by refLabel testid, scoped to the row, since the pill names the label
        // (cacao's row has a chr2 too); a `{ view, loc }` anchor would land on
        // this collapsed row's ruler
        anchor: {
          view: [0, 0],
          selector: '[data-testid="refLabel-chrG5"]',
          alignX: 'right',
          alignY: 'bottom',
          dx: 20,
          dy: 25,
        },
        dx: -60,
      },
      {
        type: 'text',
        text: 'and grape chr2, chr16 and chr17',
        leader: true,
        fontSize: 17,
        anchor: {
          view: [0, 2],
          selector: '[data-testid="refLabel-chr2"]',
          alignX: 'left',
          alignY: 'top',
          dx: 20,
          dy: -30,
        },
        dx: -60,
      },
    ],
  },

  {
    mode: 'url',
    name: 'multiway_synteny/grape_peach_cacao_gene_orthologs',
    viewportHeight: 822,
    url: sessionSpec(
      'https://jbrowse.org/demos/grape_peach_cacao/config.json',
      {
        views: [
          {
            type: 'LinearSyntenyView',
            views: [
              {
                assembly: 'GCF_000346465.2',
                loc: 'chrG7:18,565,100-18,700,100',
                tracks: [
                  {
                    trackId: 'GCF_000346465.2-ncbiRefSeq',
                    filter: ['geneLike'],
                    compactness: 'compact',
                  },
                ],
              },
              {
                assembly: 'GCF_030704535.1',
                loc: 'chr11:787,000-914,000',
                tracks: [
                  {
                    trackId: 'GCF_030704535.1-ncbiRefSeq',
                    filter: ['geneLike'],
                    compactness: 'compact',
                  },
                ],
              },
              {
                assembly: 'GCF_000208745.1',
                loc: 'chr9:3,898,700-4,003,700',
                tracks: [
                  {
                    trackId: 'GCF_000208745.1-ncbiRefSeq',
                    filter: ['geneLike'],
                    compactness: 'compact',
                  },
                ],
              },
            ],
            tracks: ['grape_peach_cacao_blocks'],
            mark: { interpolate: 'bump' },
            encoding: { color: 'syntenicDepth' },
            // the caption decodes grey and orange; the key sat on the ribbons
            legend: { show: false },
          },
        ],
      },
    ),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    // The ribbon fan is real: four grape TMTT synthase copies share one peach
    // and one cacao mate. The windows start past a second array (grape
    // 774-784 kb) that would paint the same dark orange from the left edge.
    annotations: [
      {
        // in the empty right half of the lower band, the arrow on the fan
        // leaving the array, so the pill covers neither genes nor labels
        type: 'text',
        text: 'Tandem grape copies, one peach and one cacao gene',
        fontSize: 18,
        maxWidth: 300,
        leader: true,
        dx: 140,
        dy: 10,
        anchor: {
          // without the view path the anchor resolves against peach, on top
          view: [0, 1],
          trackId: 'GCF_030704535.1-ncbiRefSeq',
          loc: 'chr11:866,000',
          alignY: 'bottom',
          dy: 30,
        },
      },
    ],
  },

  {
    mode: 'url',
    name: 'multiway_synteny/blocks_one_vs_all',
    url: sessionSpec(
      'https://jbrowse.org/demos/grape_peach_cacao/config.json',
      {
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'GCF_030704535.1',
            loc: 'chr11:778,000-866,000',
            tracks: [
              {
                trackId: 'GCF_030704535.1-ncbiRefSeq',
                filter: ['geneLike'],
                compactness: 'compact',
              },
              {
                trackId: 'grape_peach_cacao_blocks',
                facet: 'mateAssembly',
                pileup: {
                  mark: { height: 14 },
                },
                // six lanes; any shorter clips the last one
                height: 140,
              },
            ],
          },
        ],
      },
    ),
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 120000,
    viewportHeight: 494,
    // Both pills sit under the lanes. A `row` anchor
    // does not resolve on this faceted pileup, so each lane is its row's
    // centre as a fraction of the 140 px track: arabidopsis at 39 px, citrus
    // at 55.
    annotations: [
      {
        type: 'text',
        text: 'blue: opposite strand',
        fontSize: 15,
        leader: true,
        anchor: {
          trackId: 'grape_peach_cacao_blocks',
          fracY: 0.39,
          loc: 'chr11:829,500',
        },
        // under the lanes, clear of their bars
        dx: 270,
        dy: 60,
      },
      {
        type: 'text',
        text: 'arabidopsis: 3 mates',
        fontSize: 15,
        leader: true,
        anchor: {
          trackId: 'grape_peach_cacao_blocks',
          fracY: 0.28,
          loc: 'chr11:818,000',
        },
        // under the six lanes, where the track is empty
        dx: 150,
        dy: 75,
      },
    ],
  },

  // The domain orders lanes by how much of the block each keeps: a ribbon only
  // joins adjacent lanes, so a sparse lane mid-stack cuts every chain below it.
  {
    mode: 'url',
    name: 'multiway_synteny/lgv_track_lanes',
    url: sessionSpec(
      'https://jbrowse.org/demos/grape_peach_cacao/config.json',
      {
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'GCF_030704535.1',
            loc: 'chr11:778,000-866,000',
            tracks: [
              {
                trackId: 'GCF_030704535.1-ncbiRefSeq',
                filter: ['geneLike'],
                compactness: 'compact',
              },
              {
                trackId: 'grape_peach_cacao_blocks',
                type: 'MultiWaySyntenyDisplay',
                rows: {
                  sort: [
                    'GCF_000346465.2',
                    'GCF_000208745.1',
                    'poplar',
                    'citrus',
                    'arabidopsis',
                    'tomato',
                  ],
                },
                height: 340,
              },
            ],
          },
        ],
      },
    ),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 694,
    // the citrus pill in the band over its lane, the tomato one on its
    // lane's empty stretch
    annotations: [
      {
        type: 'text',
        text: 'blue: citrus runs reversed',
        fontSize: 15,
        leader: true,
        anchor: {
          trackId: 'grape_peach_cacao_blocks',
          lane: 'citrus',
          loc: 'chr11:812,500',
          fracY: 0,
          // up into the blue ribbons over the lane
          dy: -16,
        },
        dx: 260,
        dy: 0,
      },
      {
        type: 'text',
        text: 'grey: its ortholog is out of view',
        fontSize: 15,
        leader: true,
        anchor: {
          trackId: 'grape_peach_cacao_blocks',
          lane: 'tomato',
          loc: 'chr11:803,200',
          fracY: 1,
          // the span bar draws under the lane's gene labels
          dy: 14,
        },
        // past the gene a ribbon from arabidopsis ends on
        dx: 460,
        dy: 0,
      },
    ],
  },

  {
    mode: 'url',
    name: 'multiway_synteny/lgv_track_lanes_colored',
    url: sessionSpec(
      'https://jbrowse.org/demos/grape_peach_cacao/config.json',
      {
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'GCF_030704535.1',
            loc: 'chr11:778,000-866,000',
            tracks: [
              {
                trackId: 'GCF_030704535.1-ncbiRefSeq',
                filter: ['geneLike'],
                compactness: 'compact',
              },
              {
                trackId: 'grape_peach_cacao_blocks',
                type: 'MultiWaySyntenyDisplay',
                rows: {
                  sort: [
                    'GCF_000346465.2',
                    'GCF_000208745.1',
                    'poplar',
                    'citrus',
                    'arabidopsis',
                    'tomato',
                  ],
                },
                ribbons: { encoding: { color: 'strand' } },
                height: 340,
              },
            ],
          },
        ],
      },
    ),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 692,
  },

  // The click lands in the grape-peach gutter at a gene the whole stack chains
  // through.
  {
    mode: 'url',
    name: 'multiway_synteny/lgv_track_clicked',
    url: LGV_TRACK_ZOOM_SESSION,
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 694,
    tooltip: 'hide',
    clicksChange:
      "select a ribbon, outlining its ortholog group and opening the pair's details",
    actions: [
      {
        type: 'click',
        anchor: {
          loc: 'chr11:836,500',
          trackId: 'grape_peach_cacao_blocks',
          fracY: 0.15,
        },
      },
    ],
    // the clicked ribbon's right edge in the grape-peach gutter, with the pill
    // over unclicked ribbons, clear of every gene and its label
    annotations: [
      {
        type: 'text',
        text: 'the clicked group, outlined',
        fontSize: 15,
        leader: true,
        anchor: {
          trackId: 'grape_peach_cacao_blocks',
          loc: 'chr11:837,800',
          fracY: 0,
          dy: 60,
        },
        dx: 170,
        dy: 4,
      },
    ],
  },

  {
    mode: 'url',
    name: 'pangenome/hprc_cfhr_lanes',
    url: portalLaunchFewLanes('cfh', 3),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight: 900,
    // HG002#1 is the first lane of the form without CFHR3 and CFHR1; the pill
    // sits in its empty stretch
    annotations: [
      {
        type: 'text',
        text: 'no CFHR3, no CFHR1',
        fontSize: 16,
        leader: true,
        anchor: {
          trackId: 'hprc_v2_1_walk_lanes',
          lane: 'HG002#1',
          loc: 'chr1:196,780,000',
        },
        dx: 200,
        dy: 0,
      },
    ],
  },

  {
    mode: 'url',
    name: 'pangenome/hprc_igl_deletion_lanes',
    url: portalHaplotypeLanes(PORTAL_LOCI.igl),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportHeight: 620,
    // the pill sits between the two empty rows it names
    annotations: [
      {
        type: 'text',
        text: 'both rows skip this window',
        fontSize: 16,
        leader: true,
        anchor: {
          trackId: 'hprc_v2_1_walk_lanes',
          lane: 'HG002#2',
          loc: 'chr22:22,830,000',
        },
        dx: -260,
        dy: 22,
      },
    ],
  },

  {
    mode: 'url',
    name: 'multiway_synteny/ecoli_island_lanes',
    url: sessionSpec('https://jbrowse.org/demos/ecoli_pangenome/config.json', {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:1,436,000-1,484,000',
          // the view's gridlines hold only for the anchor lane
          axis: { grid: false },
          tracks: [
            // at 60 px the five-to-two depth drop reads as a hairline
            { trackId: 'ecoli_pggb_depth', height: 120 },
            {
              trackId: 'ecoli_ava',
              type: 'MultiWaySyntenyDisplay',
              rows: { sort: ['NCTC86', 'CFT073', 'Sakai', 'IAI39'] },
              height: 340,
              encoding: {
                color: {
                  field:
                    "jexl:feature.name && (startsWith(feature.name,'paa') || startsWith(feature.name,'fea') || feature.name == 'tynA') ? 'island' : 'other'",
                  scale: {
                    domain: ['island', 'other'],
                    range: ['#d62728', 'goldenrod'],
                    names: ['feaR, tynA, paa operon', 'other genes'],
                  },
                  legend: { title: 'K-12 island genes' },
                },
              },
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 712,
  },

  {
    mode: 'url',
    name: 'multiway_synteny/vertebrate_hox_lanes',
    url: sessionSpec(
      'https://jbrowse.org/demos/orthofinder_vertebrates/config.json',
      {
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'human',
            loc: '2:176,060,000-176,320,000',
            tracks: [
              {
                trackId: 'vertebrates_orthogroups',
                type: 'MultiWaySyntenyDisplay',
                rows: { sort: ['chicken', 'frog', 'gar', 'zebrafish'] },
                height: 480,
              },
            ],
          },
        ],
      },
    ),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 700,
  },

  {
    mode: 'url',
    name: 'multiway_synteny/drosophila_lanes',
    url: sessionSpec(
      'https://jbrowse.org/demos/orthofinder_drosophila/config.json',
      {
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'melanogaster',
            loc: '3L:5,789,000-5,931,000',
            tracks: [
              {
                trackId: 'drosophila_orthogroups',
                type: 'MultiWaySyntenyDisplay',
                rows: {
                  sort: ['simulans', 'yakuba', 'pseudoobscura', 'virilis'],
                },
                height: 480,
              },
            ],
          },
        ],
      },
    ),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 700,
    // the simulans-yakuba gutter, the second of four, where the Bre1-vn
    // genes' ribbons fan right
    annotations: [
      {
        type: 'text',
        text: 'Bre1 to vn sit further along in yakuba',
        fontSize: 17,
        leader: true,
        anchor: {
          trackId: 'drosophila_orthogroups',
          loc: '3L:5,830,000',
          fracY: 0.42,
        },
        dx: 120,
        dy: -10,
      },
    ],
  },

  // Strand color is what shows siamang's lane as inverted, since the flipped
  // lane draws it straight.
  {
    mode: 'url',
    name: 'multiway_synteny/primate_tp53_lanes',
    url: sessionSpec(
      'https://jbrowse.org/demos/primate_orthologs/config.json',
      {
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'hg38',
            loc: 'chr17:7,400,000-7,700,000',
            tracks: [
              {
                trackId: 'primate_orthologs',
                ribbons: { encoding: { color: 'strand' } },
                // the caption decodes the two colors; the key sat on the
                // chimp-bonobo ribbons
                legend: { show: false },
                height: 620,
              },
            ],
          },
        ],
      },
    ),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 180000,
    viewportHeight: 833,
    tooltip: 'hide',
    annotations: [
      {
        type: 'text',
        text: 'Siamang drawn flipped',
        leader: true,
        fontSize: 16,
        // a straight blue ribbon in the Bornean orangutan-siamang band, sixth of
        // seven;
        // the pill sits in the white gap right of it
        anchor: {
          trackId: 'primate_orthologs',
          loc: 'chr17:7,480,000',
          fracY: 0.77,
        },
        dx: 265,
        dy: 5,
      },
    ],
  },

  {
    mode: 'url',
    name: 'multiway_synteny/primate_chr17_inversions',
    url: sessionSpec(
      'https://jbrowse.org/demos/primate_orthologs/config.json',
      {
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'hg38',
            loc: 'chr17:34,000,000-38,000,000',
            tracks: [
              {
                trackId: 'primate_orthologs',
                ribbons: { encoding: { color: 'strand' } },
                legend: { show: false },
                height: 620,
              },
            ],
          },
        ],
      },
    ),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 180000,
    viewportHeight: 860,
    // the AATF-HNF1B block crosses itself in the gorilla-Sumatran orangutan
    // band, the fourth of seven; fracY picks that band
    annotations: [
      {
        type: 'text',
        text: 'Orangutan: inverted vs its flanks',
        leader: true,
        fontSize: 16,
        anchor: {
          trackId: 'primate_orthologs',
          loc: 'chr17:37,300,000',
          fracY: 0.5,
        },
        dx: -420,
        dy: -20,
      },
    ],
  },

  // A lane follows one contig, so only a synteny view draws both chimp halves.
  {
    mode: 'url',
    name: 'multiway_synteny/primate_chr2_fusion',
    url: sessionSpec(
      'https://jbrowse.org/demos/primate_orthologs/config.json',
      {
        views: [
          {
            type: 'LinearSyntenyView',
            views: [
              { assembly: 'hg38', loc: 'chr2', hideNoTracksActive: true },
              {
                assembly: 'GCF_028858775.2',
                regions: ['chr12', 'chr13'],
                hideNoTracksActive: true,
              },
            ],
            tracks: [['primate_orthologs']],
            encoding: { color: 'target', opacity: 1 },
            autoDiagonalize: true,
            levelHeights: [300],
          },
        ],
      },
    ),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportHeight: 600,
    annotations: [
      {
        type: 'text',
        text: 'fusion site',
        leader: true,
        anchor: { view: [0, 0], loc: 'chr2:113,600,000', fracY: 1 },
        dx: 0,
        dy: 110,
      },
    ],
  },

  // No highlight on the O-antigen cluster: a K-12 highlight spans every lane,
  // and a lane on its own coordinates puts gndA under it.
  {
    mode: 'url',
    name: 'multiway_synteny/ecoli_symbol_oantigen',
    url: sessionSpec('https://jbrowse.org/demos/ecoli_orthologs/config.json', {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'MG1655',
          loc: 'NC_000913.3:2,095,000-2,115,000',
          tracks: [
            {
              trackId: 'ecoli_orthologs',
              rows: { kept: ECOLI_SEROTYPE_LANES },
              height: 560,
              // strand color here mostly shows deposit orientation and drowns
              // the gene colors
              ribbons: {
                encoding: { color: { value: 'rgb(130,130,130)' } },
              },
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    // 80px under the last lane holds the two callouts, which point up at the
    // bottom edge of the S. flexneri lane, under the gene labels: gnd, the last gene every lane shares, and the
    // serotype genes after it. A lane's `loc` is the view's column.
    viewportHeight: 900,
    annotations: [
      {
        type: 'text',
        text: 'his to gnd: the same genes in every lane',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'ecoli_orthologs',
          lane: 'Sflexneri_301',
          loc: 'NC_000913.3:2,099,400',
          alignY: 'bottom',
        },
        dx: 0,
        dy: 70,
      },
      {
        type: 'text',
        text: 'after gnd: genes differ by serotype',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'ecoli_orthologs',
          lane: 'Sflexneri_301',
          loc: 'NC_000913.3:2,104,500',
          alignY: 'bottom',
        },
        dx: 0,
        dy: 70,
      },
    ],
  },

  // The human chromosome 2 fusion site (IJdo et al. 1991) sits in the gap near
  // 113.4 Mb: the window reaches far enough each side for the apes' 2A and 2B
  // to hold the two halves.
  {
    mode: 'url',
    name: 'multiway_synteny/hg38_vertebrates_chr2',
    url: sessionSpec('https://jbrowse.org/demos/hg38_vertebrates/config.json', {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: HG38_CHR2_FUSION,
          highlight: HG38_CHR2_FUSION_HIGHLIGHT,
          tracks: [
            'hg38-ncbiRefSeq',
            {
              trackId: 'hg38_liftover_multiway',
              ribbons: { encoding: { color: 'strand' } },
              rows: { sort: HG38_VERTEBRATES_TREE_ORDER },
              height: 700,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportHeight: 1060,
    // the chimp chr2B chain starts at 113,624,423, the highlight's right edge
    annotations: [
      {
        type: 'text',
        text: "chimp's lane starts at the fusion site",
        fontSize: 14,
        leader: true,
        anchor: {
          trackId: 'hg38_liftover_multiway',
          lane: 'panTro6',
          loc: 'chr2:113,640,000',
        },
        // on the lane's own empty stretch left of the fusion site, under
        // its header
        dx: -380,
        dy: 14,
      },
    ],
  },

  {
    mode: 'url',
    name: 'multiway_synteny/hg38_vertebrates_chr2_copies',
    url: sessionSpec('https://jbrowse.org/demos/hg38_vertebrates/config.json', {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: HG38_CHR2_FUSION,
          highlight: HG38_CHR2_FUSION_HIGHLIGHT,
          tracks: [
            'hg38-ncbiRefSeq',
            {
              trackId: 'hg38_liftover_multiway',
              ribbons: { encoding: { color: 'strand' } },
              rows: {
                field: 'refName',
                kept: ['panTro6', 'gorGor6', 'ponAbe3'],
                sort: ['panTro6', 'gorGor6', 'ponAbe3'],
              },
              height: 700,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportHeight: 1060,
    // chimp's chr2A chain ends at 113,404,812 and its chr2B one starts at
    // 113,624,423; each pill sits in the empty side of the band above its
    // lane, clear of the lane's header and genes
    annotations: [
      {
        type: 'text',
        text: 'chimp 2B: right of the fusion',
        fontSize: 16,
        leader: true,
        anchor: {
          trackId: 'hg38_liftover_multiway',
          lane: '{panTro6}chr2B',
          loc: 'chr2:113,700,000',
          fracY: 0,
        },
        dx: -380,
        dy: -30,
      },
      {
        type: 'text',
        text: 'chimp 2A: left of it',
        fontSize: 16,
        leader: true,
        anchor: {
          trackId: 'hg38_liftover_multiway',
          lane: '{panTro6}chr2A',
          loc: 'chr2:113,300,000',
          fracY: 0,
        },
        dx: 380,
        dy: -30,
      },
    ],
  },

  // built by scripts/build_t2t_apes_cactus_multiway.sh
  // The window reaches past the MAPT inversion (Zody et al. 2008) on both
  // sides, so each lane's frame follows its flanks and the header names the
  // inversion; a window inside the flanks frames on the inverted block.
  {
    mode: 'url',
    name: 'multiway_synteny/t2t_apes_cactus_mapt',
    url: sessionSpec(T2T_APES_CACTUS_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr17:44,300,000-47,800,000',
          tracks: [
            'hg38-ncbiRefSeq',
            {
              trackId: 't2t_apes_cactus',
              height: 600,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportHeight: 1000,
    // the two crossings over MAPT: human to chimpanzee, red between blue
    // flanks since the window sits in chimp's 41 Mb chr17 inversion, and Bornean
    // orangutan to siamang; fracY picks the band, seven lanes in 600 px
    annotations: [
      {
        type: 'text',
        text: 'Chimpanzee: inverted vs its flanks',
        leader: true,
        anchor: {
          trackId: 't2t_apes_cactus',
          loc: 'chr17:45,900,000',
          fracY: 0.13,
        },
        dx: 320,
        dy: -85,
      },
      {
        type: 'text',
        text: 'Siamang: back the human way',
        leader: true,
        anchor: {
          trackId: 't2t_apes_cactus',
          loc: 'chr17:46,000,000',
          fracY: 0.855,
        },
        dx: 300,
        dy: 0,
      },
    ],
  },

  // built by scripts/build_amylase_haplotypes.sh
  {
    mode: 'url',
    name: 'multiway_synteny/hprc_amylase_stack',
    url: sessionSpec(AMYLASE_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          views: [
            {
              assembly: 'HG01361.1',
              loc: 'CM089019.1:103,831,655-104,050,048',
              tracks: ['hprc_genes_HG01361_1'],
            },
            {
              assembly: 'hg38',
              loc: AMYLASE_HG38,
              tracks: ['hg38_ncbiRefSeq_ucsc'],
            },
            {
              assembly: 'HG00133.1',
              loc: 'CM090045.1:103,669,666-103,981,330',
              tracks: ['hprc_genes_HG00133_1'],
            },
            {
              assembly: 'NA18608.2',
              loc: 'CM089849.1:103,796,766-104,203,421',
              tracks: ['hprc_genes_NA18608_2'],
            },
            {
              assembly: 'HG00232.1',
              loc: 'CM089991.1:103,491,008-103,991,760',
              tracks: ['hprc_genes_HG00232_1'],
            },
          ],
          tracks: ['amylase_adjacent'],
          encoding: { color: 'strand' },
          mark: { interpolate: 'bump' },
          levelHeights: [110, 110, 110, 110],
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight: 1400,
    // The caption decodes blue; the key sat on the top ribbon.
    hideSelectors: ['[data-testid="floating-legend"]'],
    // Each row's AMY1 count, at a copy whose name is unique in its row:
    // HG00232.1 has five AMY1C, so its callout takes AMY1A.
    annotations: (
      [
        ['hprc_genes_HG01361_1', 'AMY1C', '1 AMY1 copy'],
        ['hg38_ncbiRefSeq_ucsc', 'AMY1C', '3 AMY1 copies'],
        ['hprc_genes_HG00133_1', 'AMY1C', '3 AMY1 copies'],
        ['hprc_genes_NA18608_2', 'AMY1C', '5 AMY1 copies'],
        ['hprc_genes_HG00232_1', 'AMY1A', '7 AMY1 copies'],
      ] as const
    ).map(([trackId, feature, text], i) => ({
      type: 'text' as const,
      text,
      fontSize: 16,
      leader: true,
      anchor: { view: [0, i], trackId, feature },
      dx: 0,
      dy: 55,
    })),
  },

  {
    mode: 'url',
    name: 'multiway_synteny/hprc_gstt1_lanes',
    url: portalLaunchFewLanes('gstt1', 2),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight: 1240,
    // the first label in document order is the topmost lane carrying the gene
    annotations: [
      {
        type: 'text',
        text: 'GSTT1',
        leader: true,
        anchor: { text: 'GSTT1', alignY: 'top', dy: -6 },
        dx: -60,
        dy: 0,
      },
    ],
  },

  // built by scripts/build_syri_synteny.sh
  {
    mode: 'url',
    name: 'syri/col_ler_chr4',
    url: sessionSpec(SYRI_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          views: [
            { assembly: 'Col-0', loc: 'Chr4:1-6,000,000' },
            { assembly: 'Ler', loc: 'Chr4:1-6,000,000' },
          ],
          tracks: [['syri']],
          encoding: {
            color: { field: 'syri', scale: { domain: SYRI_TYPES } },
            opacity: 0.9,
          },
          mark: { interpolate: 'bump' },
          render: { antialias: false },
          collapseEmptyRows: true,
          levelHeights: [260],
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportHeight: 460,
  },

  {
    mode: 'url',
    name: 'syri/six_accessions',
    url: sessionSpec(SYRI_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          views: SYRI_ACCESSIONS.map(assembly => ({ assembly })),
          tracks: ['syri'],
          encoding: {
            color: { field: 'syri', scale: { domain: SYRI_TYPES } },
            opacity: 0.9,
          },
          filter: [{ field: 'length', gte: 10_000 }],
          mark: { interpolate: 'bump' },
          render: { antialias: false },
          collapseEmptyRows: true,
          levelHeights: SYRI_ACCESSIONS.slice(1).map(() => 150),
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportHeight: 1040,
    // syri.paf's two longest INV records in these bands: Col-0 Chr4
    // 1,612,605-2,782,621 against Ler, and Kyo Chr3 2,865,972-5,267,990
    // against Sha. Each leader leaves its row's ruler for the band below.
    annotations: [
      {
        type: 'text',
        text: "Col-0's Chr4 inversion",
        fontSize: 18,
        leader: true,
        anchor: { view: [0, 0], loc: 'Chr4:2,200,000', fracY: 1 },
        dx: 170,
        dy: 70,
      },
      {
        type: 'text',
        text: "Sha's Chr3 inversion",
        fontSize: 18,
        leader: true,
        anchor: { view: [0, 4], loc: 'Chr3:4,000,000', fracY: 1 },
        dx: 170,
        dy: 70,
      },
    ],
  },

  {
    mode: 'url',
    name: 'syri/col0_lanes',
    url: sessionSpec(SYRI_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'Col-0',
          loc: 'Chr4:1-6,000,000',
          // the caption decodes orange; both keys sat on rows and lanes
          tracks: [
            {
              trackId: 'syri_regions_on_Col-0',
              legend: { show: false },
              height: 110,
            },
            {
              trackId: 'syri',
              legend: { show: false },
              height: 640,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 1000,
  },

  {
    mode: 'url',
    name: 'syri/tair10_1001g',
    url: sessionSpec(
      'https://jbrowse.org/demos/arabidopsis_pangenome/config.json',
      {
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'TAIR10',
            // the first 1.2 Mb is grey in every row
            loc: 'Chr4:1,200,000-4,000,000',
            tracks: [
              {
                trackId: 'syri_regions_on_TAIR10',
                // the caption decodes orange; the key sat on the top rows
                legend: { show: false },
                height: 644,
              },
            ],
          },
        ],
      },
    ),
    readyText: 'Tnz-1',
    readySelector: '[data-testid="mark-display"] canvas',
    readyTimeout: 120000,
    viewportHeight: 870,
    // syri_regions.bed.gz: INV 3,061,550-3,950,519 in ET-86.4, Tnz-1,
    // Rabacal-1, Areeiro-1 and IP-Gra-0, 3,219,891-3,766,815 in IP-Ven-0
    annotations: [
      {
        type: 'text',
        text: 'A second inversion in six accessions',
        leader: true,
        fontSize: 16,
        anchor: {
          trackId: 'syri_regions_on_TAIR10',
          row: 'IP-Gra-0',
          loc: 'Chr4:3,500,000',
        },
        dx: -70,
        dy: -150,
      },
    ],
  },

  {
    mode: 'url',
    name: 'multiway_synteny/hg38_vertebrates_17p_strand',
    url: sessionSpec('https://jbrowse.org/demos/hg38_vertebrates/config.json', {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr17:15,200,000-16,400,000',
          tracks: [
            'hg38-ncbiRefSeq',
            {
              trackId: 'hg38_liftover_multiway',
              ribbons: { encoding: { color: 'strand' } },
              rows: { sort: HG38_VERTEBRATES_TREE_ORDER },
              height: 600,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportHeight: 1000,
    // the two drawing rules a picture can show; fracY picks the band above
    // the lane, nine lanes in 600 px
    annotations: [
      {
        type: 'text',
        text: 'Flipped lane: straight, still blue',
        leader: true,
        fontSize: 16,
        anchor: {
          trackId: 'hg38_liftover_multiway',
          loc: 'chr17:16,250,000',
          fracY: 0.1,
        },
        dx: -880,
        dy: 60,
      },
      {
        type: 'text',
        text: 'Block runs against its neighbours',
        leader: true,
        fontSize: 16,
        anchor: {
          trackId: 'hg38_liftover_multiway',
          loc: 'chr17:16,182,000',
          fracY: 0.8,
        },
        dx: -330,
        dy: -40,
      },
    ],
  },

  {
    mode: 'url',
    name: 'multiway_synteny/grasses_rice_lanes',
    url: GRASSES_RICE_LANES,
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 700,
    annotations: [
      {
        type: 'text',
        text: "Maize's second copy, on 5, is not drawn",
        fontSize: 17,
        leader: true,
        anchor: { text: 'also on 5', alignX: 'right' },
        dx: 60,
        dy: -18,
      },
    ],
  },

  // The rhesus window is the human span scaled by 0.994, the assemblies' local
  // length ratio, on LYZ's partner; otherwise the ribbons shear. The default
  // alpha washes out a dozen ribbons. 600 kb holds CPSF6 to RAB3IP, where
  // LYZ's ribbon is 15 px wide; at the session's 3 Mb it is a sliver.
  {
    mode: 'url',
    name: 'selection_pressure/lysozyme',
    url: sessionSpec(
      'https://jbrowse.org/demos/primate_selection/config.json',
      {
        views: [
          {
            type: 'LinearSyntenyView',
            views: [
              {
                assembly: 'human',
                loc: '12:69,050,000-69,650,000',
                tracks: [
                  {
                    trackId: 'human_genes',
                    labels: { description: { show: false } },
                    compactness: 'compact',
                  },
                ],
              },
              {
                assembly: 'rhesus',
                loc: '11:76,186,000-76,782,000',
                tracks: [
                  {
                    trackId: 'rhesus_genes',
                    labels: { description: { show: false } },
                    compactness: 'compact',
                  },
                ],
              },
            ],
            tracks: [['primate_orthologs']],
            encoding: { color: 'dnds', opacity: 0.95 },
            mark: { interpolate: 'bump' },
          },
        ],
      },
    ),
    readyTimeout: 300000,
    viewportHeight: 580,
    // The callout claims no more than the section does: LYZ stands apart, a
    // hypothesis, not a demonstration of selection.
    annotations: [
      {
        type: 'text',
        text: 'LYZ: dN/dS above 1',
        leader: true,
        // the middle of LYZ's ribbon, under the human genes; the pill sits
        // right of it, since centred it covers the ribbon it names
        anchor: {
          view: [0, 0],
          trackId: 'human_genes',
          loc: '12:69,351,288',
          fracY: 1,
          dy: 50,
        },
        dx: 140,
        dy: 0,
      },
    ],
  },

  // The dS domain is pinned at about every pair type's 90th percentile, so a
  // cell's color is a dS and not a rank among the values in view.
  {
    mode: 'url',
    name: 'homoeolog_synteny/oat_ds',
    url: sessionSpec('https://jbrowse.org/demos/oat_homoeologs/config.json', {
      views: [
        {
          type: 'DotplotView',
          displayName: 'Oat self-alignment, dS',
          views: [
            { assembly: 'oat', regions: OAT_HOMOEOLOG_GROUPS },
            { assembly: 'oat', regions: OAT_HOMOEOLOG_GROUPS },
          ],
          tracks: ['oat_homoeologs'],
          encoding: {
            color: {
              field: 'ds',
              scale: { domainMin: 0, domainMax: 0.25 },
              legend: { title: 'dS' },
            },
          },
        },
      ],
    }),
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 300000,
    viewportHeight: 767,
    viewportWidth: 900,
    annotations: [
      {
        type: 'text',
        text: 'A–D pairs: low dS',
        leader: true,
        anchor: { hLoc: '5A', vLoc: '5D' },
        dx: 40,
        dy: -95,
      },
      {
        type: 'text',
        text: 'Pairs with C: higher dS',
        leader: true,
        anchor: { hLoc: '5A', vLoc: '5C' },
        dx: 20,
        dy: 130,
      },
    ],
  },

  // melanogaster repeats between the others so every band touches it and
  // 'reference' resolves to it; in a plain chain it resolves to simulans.
  {
    mode: 'url',
    name: 'orthofinder_synteny/drosophila',
    url: sessionSpec(
      'https://jbrowse.org/demos/orthofinder_drosophila/config.json',
      {
        views: [
          {
            type: 'LinearSyntenyView',
            views: [
              { assembly: 'simulans' },
              { assembly: 'melanogaster' },
              { assembly: 'yakuba' },
              { assembly: 'melanogaster' },
              { assembly: 'pseudoobscura' },
              { assembly: 'melanogaster' },
              { assembly: 'virilis' },
            ],
            tracks: ['drosophila_orthogroups'],
            encoding: { color: 'reference', opacity: 0.15 },
            autoDiagonalize: true,
            diagonalizeAnchorRow: 1,
            coord: { ratio: 1 },
            collapseEmptyRows: true,
            levelHeights: [150, 150, 150, 150, 150, 150],
            mark: { interpolate: 'linear' },
          },
        ],
      },
    ),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportHeight: 1240,
    // pseudoobscura's X is the one row label carrying [rev]; a bare 'X'
    // matches melanogaster's first
    annotations: [
      {
        // the arrow lands on the brown 3L ribbons arriving at the X
        type: 'text',
        text: 'Melanogaster 3L lands on the X here',
        fontSize: 18,
        anchor: {
          text: 'X [rev]',
          alignX: 'right',
          alignY: 'top',
          dx: 70,
          dy: -6,
        },
        dx: 40,
        dy: -60,
        leader: true,
      },
    ],
  },

  // Re-derive the window's counts with
  //   python3 scripts/orthofinder_window_stats.py grasses \
  //     --row 'sorghum 1:5,934,000-6,126,000[rev]' \
  //     --row 'rice 3:31,590,000-31,775,000' \
  //     --row 'maize 1:286,676,000-287,665,000 5:6,261,000-6,790,000[rev]' \
  //     --query rice
  // Each row frames its own copy of the block. coord.ratio squeezes rice and
  // sorghum to a sliver, and a wider rice window fills the top band with genes
  // the maize windows miss, so the two bands stop counting the same genes.
  {
    mode: 'url',
    name: 'orthofinder_synteny/grasses_maize_wgd',
    viewportHeight: 1200,
    url: sessionSpec(
      'https://jbrowse.org/demos/orthofinder_grasses/config.json',
      {
        views: [
          {
            type: 'LinearSyntenyView',
            views: [
              {
                // Sorghum and maize 5 run backwards against rice; unflipped,
                // each draws as an hourglass.
                assembly: 'sorghum',
                loc: '1:5,934,000-6,126,000[rev]',
                tracks: [
                  {
                    trackId: 'sorghum_genes',
                    filter: ['geneLike'],
                    compactness: 'compact',
                    labels: {
                      name: { show: false },
                      description: { show: false },
                    },
                    height: 40,
                  },
                ],
              },
              {
                assembly: 'rice',
                loc: '3:31,590,000-31,775,000',
                tracks: [
                  {
                    trackId: 'rice_genes',
                    filter: ['geneLike'],
                    compactness: 'compact',
                    labels: {
                      name: { show: false },
                      description: { show: false },
                    },
                    height: 40,
                  },
                ],
              },
              {
                assembly: 'maize',
                loc: '1:286,676,000-287,665,000 5:6,261,000-6,790,000[rev]',
                tracks: [
                  {
                    trackId: 'maize_genes',
                    filter: ['geneLike'],
                    compactness: 'compact',
                    labels: {
                      name: { show: false },
                      description: { show: false },
                    },
                    height: 40,
                  },
                ],
              },
            ],
            tracks: ['grasses_orthogroups'],
            // 'target' colors the bottom band by maize chromosome; 'reference'
            // paints one color when each row holds one or two chromosomes. At
            // opacity 1 a crossing shows only the last ribbon; at 0.35 the top
            // band washes out
            encoding: { color: 'target', opacity: 0.65 },
            // curves knot where the two fans meet on maize 5's side
            mark: { interpolate: 'linear' },
            // the bottom band's crossings are unavoidable and need the room
            levelHeights: [190, 500],
            // the grey numbered marks are links to chromosomes out of view
            offscreen: { show: false },
          },
        ],
      },
    ),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    actions: readEveryIsoformNotice(3),
    // each arrow lands on its maize copy's own stretch of the bottom row
    annotations: [
      {
        type: 'text',
        text: 'Copy on maize 1 (blue)',
        leader: true,
        anchor: {
          view: [0, 2],
          trackId: 'maize_genes',
          loc: '1:286,900,000',
          fracY: 0,
        },
        // above the maize ruler, in the band, so the ruler's labels read
        dx: 40,
        dy: -120,
      },
      {
        type: 'text',
        text: 'Copy on maize 5 (purple)',
        leader: true,
        anchor: {
          view: [0, 2],
          trackId: 'maize_genes',
          loc: '5:6,450,000',
          fracY: 0,
        },
        // above the maize ruler, in the band, so the ruler's labels read
        dx: -40,
        dy: -120,
      },
    ],
  },

  // One orthogroup holds a gene's A, B and D homoeologs together, so each
  // tauschii chromosome draws to all three of its wheat group. Fit-to-width
  // puts each tauschii chromosome over its group; coord.ratio would squeeze
  // tauschii into the middle third and cross every fan. Unplaced Un is left
  // off: its links converge on one point mid-row.
  {
    mode: 'url',
    name: 'orthofinder_synteny/wheat',
    url: sessionSpec(
      'https://jbrowse.org/demos/orthofinder_wheat/config.json',
      {
        views: [
          {
            type: 'LinearSyntenyView',
            views: [
              { assembly: 'tauschii' },
              {
                assembly: 'wheat',
                loc: '1A 1B 1D 2A 2B 2D 3A 3B 3D 4A 4B 4D 5A 5B 5D 6A 6B 6D 7A 7B 7D',
              },
            ],
            tracks: [['wheat_orthogroups']],
            // 'query' paints each link by its tauschii chromosome
            encoding: { color: 'query', opacity: 0.15 },
            // the group order along wheat is the finding; diagonalizing
            // interleaves the groups
            autoDiagonalize: false,
            collapseEmptyRows: true,
            levelHeights: [430],
            mark: { interpolate: 'linear' },
          },
        ],
      },
    ),
    readySelector: displayPainted('synteny_canvas'),
    // 120s times out on a GPU-less CI runner
    readyTimeout: 300000,
    viewportHeight: 640,
    // the row controls cover 7B and 7D at the right edge
    hideSelectors: ['[data-testid="lgv-mini-controls"]'],
    // where the two translocated bundles leave tauschii: the end of 5, the
    // start of 7
    annotations: [
      {
        type: 'text',
        text: 'from 5 to 4A',
        fontSize: 18,
        leader: true,
        anchor: {
          view: [0, 0],
          loc: '5:582,000,000',
          alignY: 'bottom',
          dy: 25,
        },
        dx: -80,
        dy: 60,
      },
      {
        type: 'text',
        text: 'from 7 to 4A',
        fontSize: 18,
        leader: true,
        anchor: {
          view: [0, 0],
          // the 7 bundle leaves 7's start for 4A at a slant, so 30 px under
          // the ruler it runs above the end of 6
          loc: '6:400,000,000',
          alignY: 'bottom',
          dy: 30,
        },
        dx: 110,
        dy: 70,
      },
    ],
  },

  // Re-derive the counts with
  //   python3 scripts/orthofinder_window_stats.py wheat \
  //     --row 'tauschii 1 2 3 4 5 6 7' --row 'wheat 4A' --query wheat
  {
    mode: 'url',
    name: 'orthofinder_synteny/wheat_4a',
    url: sessionSpec(
      'https://jbrowse.org/demos/orthofinder_wheat/config.json',
      {
        views: [
          {
            type: 'LinearSyntenyView',
            views: [
              // the whole D genome: that only three of seven chromosomes reach
              // 4A is the content
              { assembly: 'tauschii' },
              { assembly: 'wheat', loc: '4A' },
            ],
            tracks: [['wheat_orthogroups']],
            // 'reference' paints the whole figure one color: every link lands
            // on 4A. At opacity 0.15 the two translocated bundles read as smoke
            encoding: { color: 'query', opacity: 0.5 },
            // the order along 4A is the finding; diagonalizing rewrites it
            autoDiagonalize: false,
            // no coord.ratio: a shared bp/px draws 4A a sixth of the frame wide
            collapseEmptyRows: true,
            levelHeights: [430],
            mark: { interpolate: 'linear' },
          },
        ],
      },
    ),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportHeight: 640,
    // Each arrow lands just under the tauschii ruler where its bundle
    // leaves: the X under 4, the end of 5 and the start of 7.
    annotations: [
      {
        type: 'text',
        text: '4A inverted against 4',
        fontSize: 18,
        leader: true,
        anchor: {
          view: [0, 0],
          loc: '4:195,000,000',
          alignY: 'bottom',
          dy: 48,
        },
        dx: -100,
        dy: 30,
      },
      {
        type: 'text',
        text: 'Segment from 5',
        fontSize: 18,
        leader: true,
        anchor: {
          view: [0, 0],
          loc: '5:582,000,000',
          alignY: 'bottom',
          dy: 25,
        },
        dx: -60,
        dy: 40,
      },
      {
        type: 'text',
        text: 'Segment from 7',
        fontSize: 18,
        leader: true,
        anchor: {
          view: [0, 0],
          loc: '7:110,000,000',
          alignY: 'bottom',
          dy: 50,
        },
        dx: 80,
        dy: 30,
      },
    ],
  },

  // Durum 1A 1B over wheat 1A 1B, once from the orthogroups (`expand` pairs
  // the copies in listing order) and once from the MCScanX_h blocks. On the
  // msa4 build, of the index-paired links where both durum and wheat hold 2-4
  // copies, 948 join the same subgenome, 359 join A to B and 680 go to wheat D;
  // the wheat-durum blocks chain 18,563 A-A and 19,012 B-B anchors and none
  // A-B. Wheat 1D is left off: a few durum 1B blocks land on it.
  ...(['orthogroups', 'blocks'] as const).map(source => ({
    mode: 'url' as const,
    name: `orthofinder_synteny/wheat_durum_${source}`,
    url: sessionSpec(
      'https://jbrowse.org/demos/orthofinder_wheat/config.json',
      {
        views: [
          {
            type: 'LinearSyntenyView',
            views: [
              { assembly: 'durum', loc: '1A 1B' },
              { assembly: 'wheat', loc: '1A 1B' },
            ],
            tracks: [[`wheat_${source}`]],
            encoding: {
              color: 'query',
              opacity: source === 'blocks' ? 0.5 : 0.3,
            },
            autoDiagonalize: false,
            collapseEmptyRows: true,
            levelHeights: [430],
            mark: { interpolate: 'linear' },
            // the 1D chips label links whose mates lie on the 1D the view
            // leaves out
            offscreen: { show: false },
          },
        ],
      },
    ),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 300000,
    viewportHeight: 640,
    // The faint durum 1B -> wheat 1A diagonal runs from durum 1B's start to
    // wheat 1A's; the arrow lands on it 90 px under the durum ruler, which it
    // crosses under durum 1A's ~463 Mb.
    annotations:
      source === 'orthogroups'
        ? [
            {
              type: 'text' as const,
              text: 'Durum 1B to wheat 1A',
              fontSize: 18,
              leader: true,
              anchor: {
                view: [0, 0],
                loc: '1A:463,000,000',
                alignY: 'bottom' as const,
                dy: 90,
              },
              dx: -60,
              dy: 40,
            },
          ]
        : [],
  })),

  {
    mode: 'url',
    name: 'multiway_synteny/ecoli_pangenome',
    url: sessionSpec('https://jbrowse.org/demos/ecoli_pangenome/config.json', {
      views: [ecoliAvaStack('ecoli_ava')],
    }),
    viewportHeight: ECOLI_AVA_STACK_HEIGHT,
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    annotations: [ECOLI_AVA_INVERSION_CALLOUT],
  },

  // Both windows span the same 120 kb, so the rows share a bp/px, and start
  // at the shared backbone block (Sakai 1,210,882 <-> K12 1,031,619) so its
  // ribbon runs level. all_vs_all.paf.gz: that block ends at Sakai 1,246,166
  // and K12's next block (1,067,658) resumes at Sakai 1,308,861, so the Sakai
  // span between is the island, and both ribbons sit in the window.
  {
    mode: 'url',
    name: 'multiway_synteny/ecoli_stx_island',
    url: sessionSpec('https://jbrowse.org/demos/ecoli_pangenome/config.json', {
      views: [
        {
          type: 'LinearSyntenyView',
          views: [
            {
              assembly: 'K12',
              loc: 'chr:1,026,000-1,146,000',
              tracks: [
                {
                  trackId: 'K12_genes',
                  filter: ['geneLike'],
                  compactness: 'compact',
                },
              ],
            },
            {
              assembly: 'Sakai',
              loc: 'chr:1,205,000-1,325,000',
              highlight: [
                {
                  refName: 'chr',
                  start: 1_246_166,
                  end: 1_308_861,
                  label: 'Not in K-12',
                  color: 'rgba(120,120,120,0.10)',
                },
              ],
              tracks: [
                {
                  trackId: 'Sakai_genes',
                  filter: ['geneLike'],
                  compactness: 'compact',
                },
              ],
            },
          ],
          tracks: [['ecoli_ava']],
          mark: { interpolate: 'bump' },
          // the grey chr marks are alignments to the far flanks at K12 ~566 kb
          offscreen: { show: false },
        },
      ],
    }),
    viewportHeight: 560,
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    annotations: [
      {
        type: 'text',
        text: 'Shiga toxin genes',
        leader: true,
        anchor: { ...STX2B, alignY: 'top', dy: -4 },
        // above and right, in the band's empty span over the island
        dx: 40,
        dy: -100,
      },
    ],
  },

  // Separate specs, not `stages`, so each frame takes only its own height. The
  // paa window would launch a pairwise view: three strains do not align there.
  ...launchFromSelectionParts(),
  {
    mode: 'compose',
    name: 'multiway_synteny/ecoli_launch_from_selection',
    parts: [
      'multiway_synteny/ecoli_launch_selection',
      'multiway_synteny/ecoli_launch_result',
    ],
  },
  // Not ecoli_pggb_ava: its NCTC86 is the reverse-complemented 4,903,501 bp
  // deposit, which draws as a whole-genome inversion, and it holds every pair
  // in both directions, doubling the overlap shading.
  // K12 and IAI39 only: the bands below repeat ecoli_pangenome.
  {
    mode: 'url',
    name: 'multiway_synteny/ecoli_one_vs_all_whole_genome',
    url: ecoliOneVsAllUrl(150, { stacked: ['IAI39'], legend: false }),
    viewportHeight: 520,
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    // IAI39 is the second of the four lanes left once K12's is hidden
    annotations: [
      {
        type: 'text',
        text: 'IAI39 runs reversed here',
        leader: true,
        anchor: {
          view: [0, 0],
          trackId: 'ecoli_ava',
          loc: 'chr:1,950,000',
          fracY: 0.38,
        },
        dx: 0,
        dy: 120,
      },
    ],
  },

  // ECOLI_IDENTITY_TRACK matches the page's own config fence
  {
    mode: 'url',
    name: 'multiway_synteny/ecoli_identity_rows',
    url: sessionSpec('https://jbrowse.org/demos/ecoli_pangenome/config.json', {
      sessionTracks: [ECOLI_IDENTITY_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:1-4,641,652',
          tracks: [
            {
              trackId: 'ecoli_ava_identity',
              height: 400,
            },
          ],
        },
      ],
    }),
    viewportHeight: 620,
    readySelector: displayPainted('mark-display'),
    readyTimeout: 120000,
    // all_vs_all.paf.gz, length-weighted identity to K-12: NCTC86 99.51%,
    // Sakai 98.2%, IAI39 97.6%, CFT073 97.3%
    annotations: [
      {
        type: 'text',
        text: 'NCTC86: flat near 99.5%',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'ecoli_ava_identity',
          row: 'NCTC86',
          loc: 'chr:3,400,000',
          fracY: 0.04,
        },
        // down into the row's empty middle, under its line
        dx: 0,
        dy: 45,
      },
    ],
  },

  // A session spec cannot open the import form: sessionSpec rejects a
  // LinearSyntenyView with fewer than two views.
  {
    mode: 'url',
    name: 'multiway_synteny/ecoli_import_form',
    url: sessionSpec('https://jbrowse.org/demos/ecoli_pangenome/config.json', {
      views: [],
    }),
    readyText: 'Select a view to launch',
    readyTimeout: 60000,
    viewportHeight: 455,
    clicksChange: "open a Linear synteny view's import form from the Add menu",
    actions: [
      { type: 'click', text: 'Add' },
      { type: 'waitForText', text: 'Linear synteny view' },
      { type: 'click', text: 'Linear synteny view' },
      // the rows summary renders once a track is selected
      {
        type: 'waitForSelector',
        selector: '[data-testid="quick-start-rows"]',
      },
    ],
    annotations: [
      // the arrow comes in under the MANUAL toggle to the button's lower
      // edge, so both toggle labels stay readable
      {
        type: 'text',
        text: 'Quick start: launch from one track',
        anchor: { text: 'Quick start', alignY: 'bottom' },
        leader: true,
        dx: 470,
        dy: 14,
        maxWidth: 520,
      },
      {
        // the five-strain track opens with two picked; the checkboxes under
        // this heading add the rest
        type: 'text',
        text: 'Tick the strains to stack',
        // the picker's checkboxes, K12 and Sakai ticked by default
        anchor: { text: 'NCTC86', alignY: 'top' },
        leader: true,
        dx: 60,
        dy: -45,
        maxWidth: 520,
      },
    ],
  },

  {
    mode: 'url',
    name: 'mcscan_synteny/gamma_copies',
    // a lane per grape copy, the older chr9 one above peach and the ortholog
    // on chr11 below, each gutter joining peach genes to one copy's
    url: sessionSpec(GRAPE_PEACH_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: PEACH,
          loc: 'chrG7:18,290,000-18,660,000',
          tracks: [
            {
              trackId: 'grape_peach_anchors',
              type: 'MultiWaySyntenyDisplay',
              rows: {
                sort: [`{${GRAPE}}chr9`, PEACH, `{${GRAPE}}chr11`],
                kept: [`{${GRAPE}}chr9`, `{${GRAPE}}chr11`],
              },
              // the caption names the one color; the key sat on the ribbons
              legend: { show: false },
              height: 420,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 640,
    // grape.peach.anchors over this peach window: 50 pairs to grape chr11,
    // 9 to chr9. fracY picks the gutter: upper ~0.3, lower ~0.72.
    annotations: [
      {
        type: 'text',
        text: 'Older copy: 9 gene pairs',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: 'grape_peach_anchors',
          loc: 'chrG7:18,420,000',
          fracY: 0.3,
        },
        dx: 60,
        dy: -30,
      },
      {
        type: 'text',
        text: 'Ortholog: 50 gene pairs',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: 'grape_peach_anchors',
          loc: 'chrG7:18,630,000',
          fracY: 0.72,
        },
        dx: -60,
        dy: 30,
      },
    ],
  },

  ...mcscanBlockPartSpecs(),
  {
    mode: 'compose',
    name: 'mcscan_synteny/blocks',
    parts: [
      'mcscan_synteny/blocks_by_strand',
      'mcscan_synteny/blocks_by_block',
    ],
  },

  ...mcscanFilePartSpecs(),
  {
    mode: 'compose',
    name: 'mcscan_synteny/anchors_vs_simple',
    parts: ['mcscan_synteny/anchors', 'mcscan_synteny/anchors_simple'],
  },

  {
    mode: 'url',
    name: 'mcscan_synteny/dotplot',
    url: sessionSpec(GRAPE_PEACH_CONFIG, {
      views: [
        {
          type: 'DotplotView',
          views: [{ assembly: PEACH }, { assembly: GRAPE }],
          tracks: ['grape_peach_anchors'],
          autoDiagonalize: true,
        },
      ],
    }),
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 60000,
    // chrG2's run with chr13 is the diagonal's longest clean stretch; chrG6's
    // with chr7 lies well off it
    annotations: [
      {
        type: 'text',
        text: 'main diagonal',
        fontSize: 16,
        leader: true,
        anchor: { hLoc: 'chrG2:1-15,000,000', vLoc: 'chr13' },
        dx: 60,
        dy: 100,
      },
      {
        type: 'text',
        text: 'another copy',
        fontSize: 16,
        leader: true,
        anchor: {
          hLoc: 'chrG6:15,000,000-24,000,000',
          vLoc: 'chr7',
          alignY: 'bottom',
        },
        dx: 60,
        dy: 60,
      },
    ],
  },

  // A collinear forward run of 21 pairs, about 140 kb on each side, so the
  // ribbons run parallel, and unpaired genes sit beside the paired ones.
  {
    mode: 'url',
    name: 'mcscan_synteny/gene_level',
    url: sessionSpec(GRAPE_PEACH_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          views: [
            {
              assembly: GRAPE,
              loc: 'chr13:1,190,000-1,345,000',
              tracks: [
                {
                  trackId: `${GRAPE}-ncbiRefSeq`,
                  filter: ['geneLike'],
                  compactness: 'compact',
                  height: 70,
                },
              ],
            },
            {
              assembly: PEACH,
              loc: 'chrG2:26,925,000-27,075,000',
              tracks: [
                {
                  trackId: `${PEACH}-ncbiRefSeq`,
                  filter: ['geneLike'],
                  compactness: 'compact',
                  height: 70,
                },
              ],
            },
          ],
          tracks: [['grape_peach_anchors']],
          mark: { interpolate: 'linear' },
          levelHeights: [220],
          // the grey chr marks are gene pairs to other chromosomes
          offscreen: { show: false },
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 60000,
    // any shorter clips the peach gene lane
    viewportHeight: 616,
    // grape.bed: rna-XM_019224033.1 (chr13 1,199,685-1,201,216, the gene
    // LOC104881104) is in no .anchors pair with this window's peach genes;
    // rna-XM_002278769.4
    // (1,250,170-1,255,109) is
    annotations: [
      {
        type: 'text',
        text: 'unpaired gene',
        fontSize: 16,
        leader: true,
        anchor: {
          view: [0, 0],
          trackId: `${GRAPE}-ncbiRefSeq`,
          feature: 'LOC104881104',
          alignY: 'bottom',
        },
        dx: 190,
        dy: 70,
      },
      {
        type: 'text',
        text: 'one ribbon, one gene pair',
        fontSize: 16,
        leader: true,
        anchor: {
          view: [0, 0],
          loc: 'chr13:1,252,600',
          alignY: 'bottom',
        },
        dx: -150,
        dy: 110,
      },
    ],
  },

  // One-to-one pairs beside depth-2 and depth-3 ones in one window, so the
  // grey and both oranges are all in frame.
  {
    mode: 'url',
    name: 'mcscan_synteny/syntenic_depth',
    url: sessionSpec(GRAPE_PEACH_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          views: [
            {
              assembly: GRAPE,
              loc: 'chr3:2,825,000-2,970,000',
              tracks: [
                {
                  trackId: `${GRAPE}-ncbiRefSeq`,
                  filter: ['geneLike'],
                  compactness: 'compact',
                  height: 70,
                },
              ],
            },
            {
              assembly: PEACH,
              loc: 'chrG8:18,055,000-18,225,000',
              tracks: [
                {
                  trackId: `${PEACH}-ncbiRefSeq`,
                  filter: ['geneLike'],
                  compactness: 'compact',
                  height: 70,
                },
              ],
            },
          ],
          tracks: [['grape_peach_anchors']],
          mark: { interpolate: 'linear' },
          levelHeights: [220],
          encoding: { color: 'syntenicDepth' },
          // the grey chr marks are the other copies' pairs, off screen
          offscreen: { show: false },
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 60000,
    viewportHeight: 616,
    // grape.peach.anchors: peach rna-XM_007201738.2 (chrG8 18,110,308) pairs
    // with three grape genes, one of them rna-XM_002282939.4 here on chr3
    annotations: [
      {
        type: 'text',
        text: 'One peach gene, three grape copies',
        leader: true,
        fontSize: 18,
        anchor: {
          view: [0, 1],
          loc: 'chrG8:18,112,500',
          alignY: 'top',
          dy: -70,
        },
        dx: 60,
        dy: -40,
      },
    ],
  },

  {
    ...TNNT3_FRAME,
    name: 'genomes_synteny/ribbons_default',
    url: tnnt3Session(),
    // the menu itself stays shut: open, it covers the ribbons compared. The
    // frame label sits in the app bar's empty middle, off its menus.
    annotations: [
      {
        type: 'text',
        x: 300,
        y: 33,
        fontSize: 22,
        text: 'Straight ribbons',
      },
      {
        type: 'text',
        text: 'Curved lines: this menu',
        leader: true,
        fontSize: 16,
        anchor: { selector: '[aria-label="Synteny display settings"]' },
        dx: 140,
        dy: 165,
      },
    ],
  },
  {
    ...TNNT3_FRAME,
    name: 'genomes_synteny/ribbons_curved',
    url: tnnt3Session({ mark: { interpolate: 'bump' } }),
    annotations: [
      {
        type: 'text',
        x: 300,
        y: 33,
        fontSize: 22,
        text: 'Curved lines',
      },
    ],
  },
  {
    mode: 'compose',
    name: 'genomes_synteny/ribbon_settings',
    parts: [
      'genomes_synteny/ribbons_default',
      'genomes_synteny/ribbons_curved',
    ],
  },

  {
    mode: 'url',
    name: 'multiway_synteny/species_tree_tnnt3',
    url: tnnt3SpeciesTreeSession(),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight: 1310,
  },

  {
    mode: 'url',
    name: 'genomes_synteny/star_lanes',
    url: tnnt3StarSession(),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportWidth: 1300,
    viewportHeight: 770,
    annotations: [
      {
        type: 'text',
        text: 'Platypus: only short pieces',
        leader: true,
        fontSize: 16,
        // the blue slivers in the elephant-platypus band, the last of eight
        anchor: {
          trackId: 'hg38_liftOver_multiway',
          loc: 'chr11:1,985,000',
          fracY: 0.9,
        },
        dx: -330,
        dy: -5,
      },
    ],
  },

  {
    mode: 'url',
    name: 'genomes_synteny/mouse_strains_nnt',
    url: hostedStarSession(
      'mm39',
      'chr13:119,460,000-119,560,000',
      [
        'GCA_964188535.1',
        'GCA_921999865.2',
        'GCA_921998555.2',
        'GCA_001624215.1',
        'GCA_921997145.2',
        'GCA_921997125.2',
        'GCA_001624505.1',
        'GCA_921998325.2',
        'GCA_001624745.1',
        'GCA_001624835.1',
        'GCA_001624775.1',
        'GCA_921999005.2',
        'GCA_921997135.2',
        'GCF_900094665.2',
      ],
      // one gene in the window, so the gene track gives its height to the
      // lanes; the hub's GC bars are the inverted-ribbon blue, and each lane's
      // strain-prefixed transcript ids repeat the RefSeq track above
      {
        height: 15 * 52,
        laneTracks: [],
        labels: { name: { show: false } },
      },
      { height: 70 },
    ),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportWidth: 1300,
    viewportHeight: 1102,
    liveLabel: 'Open the mouse strains at Nnt',
    // 129S1's chain opens a 16,813 bp insertion at mm39 chr13:119,511,998
    // (C57BL/6NJ's 16,392 bp at the same base); the T2T C57BL/6J chain runs
    // through unbroken. Each arrow lands on its strain's lane, at the top of
    // its genes, where the insertion's wedge opens above it.
    annotations: [
      {
        type: 'text',
        text: 'Nnt exons 7–11, missing from mm39',
        leader: true,
        fontSize: 16,
        anchor: {
          trackId: 'mm39_liftOver_multiway',
          // 129S1/SvImJ
          lane: 'GCA_921998555.2',
          loc: 'chr13:119,511,998',
          alignY: 'top',
        },
        dx: 200,
        dy: -10,
      },
      {
        type: 'text',
        text: 'C57BL/6J T2T: no insertion',
        leader: true,
        fontSize: 16,
        anchor: {
          trackId: 'mm39_liftOver_multiway',
          lane: 'GCA_964188535.1',
          loc: 'chr13:119,511,998',
          alignY: 'top',
        },
        dx: 260,
        dy: -10,
      },
    ],
  },

  {
    mode: 'url',
    name: 'genomes_synteny/human_17q21_haplotypes',
    // H9 hap2, the H2 inversion carrier, sits next to hg38, then hap1
    url: hostedStarSession(
      'hg38',
      'chr17:45,300,000-46,800,000',
      [
        'GCA_054883265.1',
        'GCA_054883195.1',
        'GCA_018852615.2',
        'GCA_018506965.1',
        'hs1',
      ],
      {
        ribbons: { encoding: { color: 'strand' } },
        labels: { name: { show: false } },
        laneTracks: [],
        height: 6 * 60,
      },
    ),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportWidth: 1300,
    viewportHeight: 725,
    liveLabel: 'Open the five haplotypes at 17q21.31',
    annotations: [
      {
        type: 'text',
        text: 'Inverted in H9 hap2',
        leader: true,
        fontSize: 16,
        // the band between hg38 and H9 hap2, the first lane
        anchor: {
          trackId: 'hg38_liftOver_multiway',
          loc: 'chr17:46,050,000',
          fracY: 0.2,
        },
        dx: 230,
        dy: 30,
      },
    ],
  },

  // Each of sheep chr1-3 above the two cattle chromosomes it aligns to, in
  // the order they lie along it, so the ribbons fan out without crossing.
  {
    mode: 'url',
    name: 'genomes_synteny/cattle_sheep_fusions',
    url: sessionSpec('test_data/cattle_sheep_synteny/config.json', {
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: [['bosTau9_to_GCF_016772045.2_liftOver']],
          encoding: { color: 'strand' },
          mark: { interpolate: 'bump' },
          filter: [{ field: 'length', gte: 100_000 }],
          levelHeights: [320],
          // the caption decodes the two colors; the key sat on the ribbons
          legend: { show: false },
          views: [
            {
              assembly: 'GCF_016772045.2',
              regions: ['chr1', 'chr2', 'chr3'],
              hideNoTracksActive: true,
            },
            {
              assembly: 'bosTau9',
              regions: ['chr3', 'chr1', 'chr8', 'chr2', 'chr11', 'chr5'],
              hideNoTracksActive: true,
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight: 620,
    // sheep chr1 holds cattle chr3 reversed to 120,801,861 and cattle chr1
    // forward from 120,925,663 (the liftOver PIF's query rows)
    annotations: [
      {
        type: 'text',
        text: 'Fusion point',
        leader: true,
        anchor: { view: [0, 0], loc: 'chr1:120,860,000', fracY: 1 },
        dx: 150,
        dy: 110,
      },
    ],
  },

  // One dotplot per haplotype: both on one y axis double every diagonal.
  {
    mode: 'url',
    name: 'sv_cgiab/dotplot_haplotypes',
    url: sessionSpec(CGIAB_CONFIG, {
      views: (['hap1', 'hap2'] as const).map(hap => ({
        type: 'DotplotView',
        displayName: `HG008-T v3.2 ${hap} vs GRCh38`,
        views: [
          { assembly: 'GRCh38_GIABv3' },
          { assembly: 'HG008T_v3.2', regions: [`*_${hap}`] },
        ],
        tracks: ['HG008T_v3.2_pif'],
        autoDiagonalize: true,
        height: 640,
      })),
      layout: {
        direction: 'horizontal',
        children: [
          { views: [0], size: 50 },
          { views: [1], size: 50 },
        ],
      },
    }),
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 90000,
    viewportWidth: 1800,
    viewportHeight: 820,
    annotations: [
      // The fused scaffold's whole row, so its chr3 piece and its chr13 piece
      // read as one sequence.
      {
        type: 'box',
        strokeWidth: 3,
        // flush to the row, clear of the next row's axis label
        pad: 0,
        anchor: { view: 0, vLoc: 'chr3_chr13_hap1' },
      },
      {
        type: 'text',
        text: 'chr13 and chr3 on one scaffold',
        leader: true,
        anchor: { view: 0, hLoc: 'chr13', vLoc: 'chr3_chr13_hap1' },
        dx: 40,
        dy: 80,
      },
      {
        type: 'text',
        text: 'chr13 intact',
        leader: true,
        anchor: { view: 1, hLoc: 'chr13', vLoc: 'chr13_hap2' },
        dx: 40,
        dy: 80,
      },
    ],
  },

  // The tutorial's two scaffold figures in the default red callouts, the
  // paper's blue pairing left to its own specs. Three callouts on the
  // junction figure: the facet chips already name the split and unsplit
  // reads.
  junctionScaffold('sv_cgiab/junction_synteny', {
    assemblyReads: 170,
    annotations: [
      rowLabel('hap1', 1),
      {
        type: 'text',
        text: 'chr13 breakend',
        fontSize: 19,
        leader: true,
        anchor: { selector: BAND, view: [0, 0], alignY: 'top' },
        dx: 190,
        dy: 70,
      },
      {
        type: 'text',
        text: 'chr3 breakend',
        fontSize: 19,
        leader: true,
        anchor: { selector: `${BAND} ~ ${BAND}`, view: [0, 0], alignY: 'top' },
        dx: 140,
        dy: 70,
      },
      {
        type: 'text',
        text: 'the same reads run unbroken on hap1',
        fontSize: 19,
        leader: true,
        anchor: { selector: BAND, view: [0, 1], alignY: 'top' },
        dx: 0,
        dy: -100,
      },
    ],
  }),
  scaffoldOverview('sv_cgiab/synteny_view', {
    annotations: [
      rowLabel('hap2', 0),
      rowLabel('GRCh38', 1),
      rowLabel('hap1', 2),
      {
        type: 'text',
        text: 'chr13 breakend',
        fontSize: 19,
        leader: true,
        anchor: { selector: BAND, view: [0, 1], alignY: 'top' },
        dx: -150,
        dy: 40,
      },
      {
        type: 'text',
        text: 'chr3 breakend',
        fontSize: 19,
        leader: true,
        anchor: { selector: `${BAND} ~ ${BAND}`, view: [0, 1], alignY: 'top' },
        dx: -150,
        dy: 40,
      },
      {
        type: 'text',
        text: 'junction',
        fontSize: 19,
        leader: true,
        anchor: { selector: BAND, view: [0, 2], alignY: 'center' },
        dx: 170,
        dy: 8,
      },
    ],
  }),

  {
    mode: 'url',
    name: 'sv_synteny/dotplot',
    url: sessionSpec(HPYLORI_CONFIG, {
      views: [
        {
          type: 'DotplotView',
          tracks: ['26695_vs_j99'],
          // the axis order Quick start produces, so the tutorial's clicks land
          // on this plot
          views: [
            { assembly: 'GCF_000307795.1' },
            { assembly: 'GCF_000982695.1' },
          ],
        },
      ],
    }),
    // 26695 1,071,698-1,155,835 runs forward against J99 612,715-695,712
    // while the backbone runs reverse (the PIF's rows)
    annotations: [
      {
        type: 'text',
        text: 'Inverted block',
        leader: true,
        anchor: {
          hLoc: 'NC_018939v1:1,071,698-1,155,835',
          vLoc: 'NZ_CP011330v1:612,715-695,712',
        },
        dx: 150,
        dy: 90,
      },
    ],
  },

  {
    mode: 'url',
    name: 'sv_synteny/linear_synteny_genes',
    viewportHeight: 822,
    url: hpyloriSyntenyWithGenes(),
    readyText: 'NC_018939v1',
    readyTimeout: 60000,
  },

  {
    mode: 'url',
    name: 'sv_synteny/ortholog_colors',
    url: hpyloriSyntenyWithGenes({ geneColor: { field: 'gene' } }),
    readyText: 'NC_018939v1',
    readyTimeout: 60000,
    // the default 800 clips the bottom strain's gene labels
    viewportHeight: 842,
    annotations: [
      {
        type: 'text',
        text: 'sppA: one color in every strain',
        leader: true,
        anchor: {
          view: [0, 2],
          trackId: 'GCF_000982695.1-ncbiGff',
          feature: 'sppA',
        },
        dx: 150,
        dy: 60,
      },
    ],
  },

  // The hosted PIF with its two assemblyNames swapped, so the view draws
  // nothing and raises the warning.
  {
    mode: 'url',
    name: 'sv_synteny/assembly_order_warning',
    url: sessionSpec(HPYLORI_CONFIG, {
      sessionTracks: [
        {
          type: 'SyntenyTrack',
          trackId: 'hpylori_reversed_assembly_names',
          name: '26695 vs CHC155 (assemblyNames reversed)',
          assemblyNames: ['GCF_000307795.1', 'GCF_025998455.1'],
          adapter: {
            type: 'PIFAdapter',
            assemblyNames: ['GCF_000307795.1', 'GCF_025998455.1'],
            uri: 'https://jbrowse.org/demos/hpylori/26695_vs_chc155.pif.gz',
            csi: true,
          },
        },
      ],
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: [['hpylori_reversed_assembly_names']],
          collapseEmptyRows: true,
          levelHeights: [200],
          views: [
            { assembly: 'GCF_000307795.1', loc: 'NC_018939v1' },
            { assembly: 'GCF_025998455.1', loc: 'NZ_AP026446v1' },
          ],
        },
      ],
    }),
    // the icon lands after the canvas reports its empty draw
    readySelector: '[aria-label*="synteny warning"]',
    readyTimeout: 120000,
    allowUnsettled: true,
    viewportHeight: 425,
    clicksOpen: 'the synteny warnings dialog',
    actions: [
      { type: 'click', selector: '[aria-label*="synteny warning"]' },
      { type: 'waitForText', text: 'Synteny warnings' },
    ],
  },

  // ────────────────────────────────────────────────────────────────────────
  // Dotplot / synteny interactions
  // ────────────────────────────────────────────────────────────────────────

  {
    mode: 'url',
    name: 'dotplot_add',
    url: sessionSpec(VOLVOX, { views: [] }),
    readyText: 'Select a view to launch',
    viewportWidth: 900,
    crop: { x: 0, y: 0, width: 900, height: 460 },
    stages: [
      {
        actions: [
          { type: 'click', text: 'Add' },
          { type: 'waitForText', text: 'Dotplot view' },
        ],
        annotations: [
          { type: 'box', anchor: { text: 'Add' } },
          { type: 'box', anchor: { text: 'Dotplot view' } },
        ],
      },
      {
        actions: [
          { type: 'click', text: 'Dotplot view' },
          { type: 'waitForText', text: 'Quick start' },
          { type: 'click', text: 'Manual' },
          { type: 'waitForText', text: 'Select assemblies for dotplot view' },
        ],
      },
    ],
  },

  {
    mode: 'url',
    name: 'synteny_from_dotplot_view',
    // Keep the default 800 height: the drag is a raw canvas coordinate, and a
    // height change moves its target block so the launch never happens.
    url: sessionSpec(DOTPLOT_CONFIG, {
      views: [
        {
          type: 'DotplotView',
          views: [{ assembly: 'peach' }, { assembly: 'grape' }],
          tracks: [
            'grape_peach_synteny_mcscan',
            'grape_peach_synteny_mcscan_simple',
          ],
        },
      ],
    }),
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 60000,
    actions: [
      // one diagonal block, peach Pp01 vs grape chr1
      { type: 'drag', from: { x: 126, y: 259 }, to: { x: 224, y: 311 } },
      { type: 'waitForText', text: 'Linear synteny view' },
    ],
    // PARK_CURSOR would drop the rubberband and its menu along with the readout
    tooltip: 'hide',
    stages: [
      {},
      // the first close_view button is the dotplot's, views[0]
      {
        actions: [
          { type: 'click', text: 'Linear synteny view' },
          {
            type: 'waitForSelector',
            selector: displayPainted('synteny_canvas'),
          },
          { type: 'waitForAppSettled' },
          { type: 'click', selector: '[data-testid="close_view"]' },
        ],
      },
    ],
  },
  // Below ~30 kb the dispersed repeats black the plot out; above ~100 kb only
  // the palindromes survive. A hang with no error here is a remote fetch.
  {
    mode: 'url',
    name: 'dotplot_self_chry',
    url: sessionSpec('test_data/chry_self/config.json', {
      views: [
        {
          type: 'DotplotView',
          tracks: ['hs1_chrY_self'],
          views: [
            { assembly: 'T2T_chrY', loc: CHRY_MSY_LOCUS },
            { assembly: 'T2T_chrY_self', loc: CHRY_MSY_LOCUS },
          ],
          filter: [{ field: 'length', gte: 25000 }],
        },
      ],
    }),
    // near-square, so the palindrome crossings stay symmetric
    viewportWidth: 1000,
    viewportHeight: 760,
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 180000,
    // published coordinates: TSPY at chrY:9.05-9.75 Mb in T2T-CHM13v2
    annotations: [
      {
        type: 'box',
        anchor: {
          hLoc: 'chrY:9,050,000-9,750,000',
          vLoc: 'chrY:9,050,000-9,750,000',
        },
      },
      {
        type: 'text',
        text: 'TSPY array',
        fontSize: 17,
        anchor: {
          hLoc: 'chrY:9,050,000-9,750,000',
          vLoc: 'chrY:9,050,000-9,750,000',
          alignY: 'bottom',
          dy: 40,
        },
      },
      {
        type: 'box',
        anchor: {
          hLoc: CHRY_YQ_PALINDROMES,
          vLoc: CHRY_YQ_PALINDROMES,
        },
      },
      {
        type: 'text',
        text: 'Yq palindromes',
        fontSize: 17,
        anchor: {
          hLoc: CHRY_YQ_PALINDROMES,
          vLoc: CHRY_YQ_PALINDROMES,
          alignX: 'left',
          dx: -130,
        },
      },
    ],
  },

  // Not `dotplot_self_chry` reused: that figure already sits above this one on
  // the page. The 100 kb minimum matches the ribbon part below.
  {
    mode: 'url',
    name: 'synteny_self_chry_palindromes_family',
    url: sessionSpec('test_data/chry_self/config.json', {
      views: [
        {
          type: 'DotplotView',
          tracks: ['hs1_chrY_self'],
          views: [
            { assembly: 'T2T_chrY', loc: CHRY_YQ_PALINDROMES },
            { assembly: 'T2T_chrY_self', loc: CHRY_YQ_PALINDROMES },
          ],
          filter: [{ field: 'length', gte: 100000 }],
        },
      ],
    }),
    viewportWidth: 1000,
    // any shorter clips the bottom axis labels
    viewportHeight: 740,
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 180000,
    annotations: [
      {
        type: 'box',
        anchor: {
          hLoc: CHRY_P_PALINDROME_WINDOW,
          vLoc: CHRY_P_PALINDROME_WINDOW,
        },
      },
      // A compose has no annotation layer, so the arrow can only reach the
      // seam with the lower part.
      {
        type: 'arrow',
        strokeWidth: 3,
        fromAnchor: {
          hLoc: CHRY_P_PALINDROME_WINDOW,
          vLoc: CHRY_P_PALINDROME_WINDOW,
          alignY: 'bottom',
          dy: 16,
        },
        // a selector anchor centres on the canvas and slopes the arrow
        anchor: {
          hLoc: CHRY_P_PALINDROME_WINDOW,
          vLoc: CHRY_P_PALINDROME_WINDOW,
          alignY: 'bottom',
          dy: 122,
        },
      },
    ],
  },

  // Same track and minimum length as the dotplot part above.
  {
    mode: 'url',
    name: 'synteny_self_chry_palindromes_zoom',
    url: sessionSpec('test_data/chry_self/config.json', {
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: ['hs1_chrY_self'],
          encoding: { color: 'strand', opacity: 0.4 },
          mark: { interpolate: 'bump' },
          filter: [{ field: 'length', gte: 100000 }],
          levelHeights: [220],
          collapseEmptyRows: true,
          views: [
            {
              assembly: 'T2T_chrY',
              loc: CHRY_P_PALINDROME_WINDOW,
              tracks: [CHRY_GENE_LANE],
            },
            {
              assembly: 'T2T_chrY_self',
              loc: CHRY_P_PALINDROME_WINDOW,
              tracks: [CHRY_GENE_LANE],
            },
          ],
        },
      ],
    }),
    // same width as the dotplot it is composed under
    viewportWidth: 1000,
    viewportHeight: 602,
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 180000,
    // Far left, where the band holds only the self match and the mirror arm. A
    // synteny band has no locus anchor, so the pill anchors on the canvas.
    annotations: [
      {
        type: 'text',
        fontSize: 17,
        maxWidth: 440,
        text: 'Two equally good alignments, overlaid: to itself, and to its mirror image',
        anchor: {
          selector: '[data-testid="synteny_canvas"]',
          alignX: 'left',
          alignY: 'top',
          dx: 16,
          dy: 18,
        },
      },
    ],
  },

  {
    mode: 'compose',
    name: 'synteny_self_chry_palindromes',
    parts: [
      'synteny_self_chry_palindromes_family',
      'synteny_self_chry_palindromes_zoom',
    ],
  },

  {
    mode: 'url',
    name: 'gallery/yeast_dotplot',
    url: sessionSpec('test_data/yeast_synteny/config.json', {
      views: [
        {
          type: 'DotplotView',
          views: [{ assembly: 'R64' }, { assembly: 'YJM1447' }],
          tracks: ['dotplot_track'],
          autoDiagonalize: true,
        },
      ],
    }),
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 90000,
  },
  ...launchMenuStills(),
]

// Fixtures for videos/synteny.ts.
export const syntenyVideoFixtures = {
  // two rows naming no assembly open the import form
  emptySyntenyForm: sessionSpec(HPYLORI_CONFIG, {
    views: [{ type: 'LinearSyntenyView', views: [{}, {}] }],
  }),
  grassesLanes: GRASSES_RICE_LANES,
  // the part of each assembly's displayName no other row shares
  strains: {
    top: { label: '26695', assembly: 'GCF_000307795.1' },
    middle: { label: 'CHC155', assembly: 'GCF_025998455.1' },
    bottom: { label: 'J99', assembly: 'GCF_000982695.1' },
  },
  // The state `multiway_synteny/blocks_one_vs_all` captures. A plain LGV: a
  // rubberband in a LinearSyntenyView row offers no Launch submenu.
  restackLanes: sessionSpec(
    'https://jbrowse.org/demos/grape_peach_cacao/config.json',
    {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GCF_030704535.1',
          loc: 'chr11:778,000-866,000',
          tracks: [
            {
              trackId: 'GCF_030704535.1-ncbiRefSeq',
              filter: ['geneLike'],
              compactness: 'compact',
            },
            {
              trackId: 'grape_peach_cacao_blocks',
              facet: 'mateAssembly',
              pileup: { mark: { height: 14 } },
              height: 140,
            },
          ],
        },
      ],
    },
  ),
  // The span must hold a .blocks row whose peach and cacao cells both resolve
  // (the grape locus at 836 kb), or the dialog opens on one panel.
  restackSpan: { start: 'chr11:800,000', end: 'chr11:850,000' },
  // the assembly the drag is made on, so row 0 of the dialog's list
  restackAnchor: 'GCF_030704535.1',
  // The tutorial's MAPT session moved to a collinear stretch of 17q21 short of
  // the inversion's flanks and of the BRCA1-NBR1 duplication, so a pan keeps
  // every ape on one block. Opened 300 kb further left, the Bornean orangutan
  // and siamang lanes are drawn opposite to human though their sequence runs
  // the same way, and the pan keeps that decision.
  apesPan: sessionSpec(T2T_APES_CACTUS_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc: 'chr17:41,900,000-43,100,000',
        // no separate hg38 gene track: the anchor lane draws the same genes,
        // and under the capture's software WebGL every extra track slows each
        // frame of the drag
        tracks: [{ trackId: 't2t_apes_cactus', height: 560 }],
      },
    ],
  }),
  allVsAllLanes: ECOLI_ONE_VS_ALL_LANES,
  roundTripStart: ECOLI_ROUND_TRIP_START,
  mafRows: ECOLI_MAF_ROWS_TOUR,
  mafTrackId: 'ecoli_pggb_maf',
  mafRowSpan: { start: 'chr:800,300', end: 'chr:804,100' },
  // Sakai's alignments on both sides of its prophage must fall within the
  // launch's outlier reach (1.5 selections from the median)
  roundTripSpan: { start: 'chr:787,000', end: 'chr:828,000' },
  allVsAllSpan: ALL_VS_ALL_SPAN,
  // The dialog lists mates in the track's `assemblyNames` order, so IAI39
  // opens last. Each move renames its button: MoveButton's aria-label carries
  // the panel's position.
  allVsAllMoved: 'IAI39',
  // Collapsed, the three chain blocks here merge into one row and a
  // right-click lands on whatever fragment is under the cursor.
  liftoverLgv: sessionSpec(UCSC_HG38_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        // the window the TNNT3 ribbon figures frame, so the launch lands on it
        loc: 'chr11:1,881,000-1,955,000',
        tracks: [
          {
            trackId: 'hg38-ncbiRefSeqCurated',
            transcripts: { mode: 'representative' },
            height: 90,
          },
          {
            trackId: 'hg38_to_hs1_liftOver',
            pileup: { collapsed: false, mark: { height: 14 } },
            height: 70,
          },
        ],
      },
    ],
  }),
  // Inside TNNT3: over the deletion left of it, the menu grows an "Open
  // deletion details" row for the CIGAR op under the cursor.
  liftoverBlock: 'chr11:1,925,000',
  // `mcscan_synteny/dotplot` minus `autoDiagonalize`, so the reorder is still
  // to happen on camera
  unorderedDotplot: sessionSpec(GRAPE_PEACH_CONFIG, {
    views: [
      {
        type: 'DotplotView',
        views: [{ assembly: PEACH }, { assembly: GRAPE }],
        tracks: ['grape_peach_anchors'],
      },
    ],
  }),
}

function launchMenuStills(): ScreenshotSpec[] {
  return [
    {
      mode: 'url',
      name: 'multiway_synteny/ecoli_alignment_menu',
      url: ECOLI_ONE_VS_ALL_LANES,
      readySelector: displayPainted('pileup-display'),
      readyTimeout: 120000,
      viewportHeight: 440,
      tooltip: 'hide',
      clicksOpen: "an alignment's context menu at its Launch submenu",
      actions: [
        // canvas-drawn lanes take only a locus and a depth
        {
          type: 'rightclick',
          anchor: { trackId: 'ecoli_ava', loc: 'chr:801,000', fracY: 0, dy: 8 },
        },
        { type: 'waitForText', text: 'Open feature details' },
        // the Launch submenu arrives a fetch after the menu
        ...menuCascade(['Launch', 'Linear synteny view, all assemblies here']),
        { type: 'hover', text: 'Linear synteny view with' },
        { type: 'delay', ms: 500 },
      ],
      annotations: [
        { type: 'box', anchor: { text: 'Linear synteny view with' } },
        {
          type: 'box',
          anchor: { text: 'Linear synteny view, all assemblies here' },
        },
        { type: 'box', anchor: { text: 'at the matching region' } },
      ],
    },
    {
      mode: 'url',
      name: 'multiway_synteny/lane_header_menu',
      url: sessionSpec(
        'https://jbrowse.org/demos/grape_peach_cacao/config.json',
        {
          views: [
            {
              type: 'LinearGenomeView',
              assembly: 'GCF_030704535.1',
              loc: 'chr11:778,000-866,000',
              tracks: [
                {
                  trackId: 'grape_peach_cacao_blocks',
                  type: 'MultiWaySyntenyDisplay',
                  rows: {
                    sort: ['GCF_000346465.2', 'GCF_000208745.1', 'poplar'],
                  },
                  height: 260,
                },
              ],
            },
          ],
        },
      ),
      readySelector: displaySettled('multiway-synteny-display'),
      readyTimeout: 120000,
      viewportHeight: 520,
      tooltip: 'hide',
      clicksOpen: "a lane's context menu",
      actions: [
        {
          type: 'rightclick',
          selector: '[data-testid="multiway-lane-label-GCF_000346465.2"]',
        },
        { type: 'waitForText', text: 'Re-anchor on peach' },
        { type: 'delay', ms: 500 },
      ],
      annotations: [
        { type: 'box', anchor: { text: 'Open peach at the matching region' } },
        { type: 'box', anchor: { text: 'Re-anchor on peach' } },
      ],
    },
    {
      mode: 'url',
      name: 'maf_row_menu',
      url: ECOLI_MAF_ROWS,
      readySelector: displayPainted('maf-display'),
      readyTimeout: 180000,
      viewportHeight: 560,
      tooltip: 'hide',
      actions: [
        // ends short of the tour's span so the menu opens inside the frame
        {
          type: 'drag',
          fromAnchor: {
            loc: 'chr:800,800',
            trackId: 'ecoli_pggb_maf',
            band: '[data-testid="maf-rows"]',
            fracY: 0.02,
          },
          toAnchor: {
            loc: 'chr:802,400',
            trackId: 'ecoli_pggb_maf',
            band: '[data-testid="maf-rows"]',
            fracY: 0.98,
          },
        },
        { type: 'waitForText', text: 'Linear synteny view, K12 vs' },
        { type: 'hover', text: 'Open aligned genome at the matching region' },
        { type: 'waitForText', text: 'CFT073 chr:' },
        { type: 'delay', ms: 500 },
      ],
      annotations: [
        {
          type: 'box',
          anchor: { text: 'Open aligned genome at the matching region' },
        },
      ],
    },
  ]
}
