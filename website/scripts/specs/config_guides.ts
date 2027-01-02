// One figure per config recipe whose snippet draws something, for the guides
// under website/docs/config_guides. Each spec carries the guide's own snippet
// (a session track, or the setting a spec track repeats), so a figure and its
// recipe cannot drift apart without this file saying so. Where the recipe's
// own data is not hosted, the comment on the spec says what stands in.
import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { DEMO_CONFIG, VOLVOX, sessionSpec } from '../screenshot-spec-helpers.ts'
import { VOLVOX_SV_CRAM, VOLVOX_SV_CRAM_ADAPTER } from './alignments.ts'
import { CLUSTERED_READY, CN_HEATMAP_SETTINGS } from './cnv1000g.ts'
import { CE11_GENE_TRACK } from './maf.ts'
import { DOTPLOT_CONFIG } from './synteny.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const DOG_CONFIG = 'test_data/dog10k/config.json'
// Where the IGF1 haplotype matrix (167 canids) separates by body size
const IGF1_WINDOW = 'chr15:41,478,000-41,572,000'

const GRAPE_PEACH_CACAO =
  'https://jbrowse.org/demos/grape_peach_cacao/config.json'

export const configGuideSpecs: ScreenshotSpec[] = [
  // config_guides/assemblies.md, "Listing many assemblies and versions": a
  // session naming no assembly opens on the import form
  {
    mode: 'url',
    name: 'config_guides/assembly_categories',
    url: '?config=test_data/assembly_categories/config.json&sessionName=Screenshot',
    readySelector: '[data-testid="import-form"] [role="combobox"]',
    viewportWidth: 950,
    viewportHeight: 560,
    actions: [
      {
        type: 'click',
        selector: '[data-testid="import-form"] [role="combobox"]',
      },
      { type: 'waitForText', text: 'Older versions' },
      { type: 'delay', ms: 500 },
    ],
    clicksOpen: 'the assembly list',
  },
  // config_guides/synteny_track.md, "Quick start: PAF from minimap2": the guide's
  // `assemblyNames` order puts the query (peach) on the top row and the target
  // (grape) on the bottom.
  {
    mode: 'url',
    name: 'config_guides/synteny_paf',
    url: sessionSpec(DOTPLOT_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: ['grape_peach_paf'],
          encoding: { color: 'strand', opacity: 0.7 },
          levelHeights: [300],
          views: [
            {
              assembly: 'peach',
              loc: 'Pp06:1-4,500,000',
              tracks: [{ trackId: 'peach_genes', compactness: 'compact' }],
            },
            {
              assembly: 'grape',
              loc: 'chr6:1-10,000,000',
              tracks: [{ trackId: 'grape_genes', compactness: 'compact' }],
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
  },

  // config_guides/synteny_track.md, "From an ortholog table": the `displays` entry opens the
  // blocks track as one lane per genome under the anchor genome's gene track.
  {
    mode: 'url',
    name: 'config_guides/synteny_blocks_lanes',
    url: sessionSpec(GRAPE_PEACH_CACAO, {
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
              rows: { kept: ['GCF_000346465.2', 'GCF_000208745.1'] },
              height: 230,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportHeight: 600,
  },

  // config_guides/hic_track.md, "Display settings". The default track sits above the
  // configured one over the same window, so the frame shows what KR, a log
  // scale, viridis and the legend change.
  {
    mode: 'url',
    name: 'config_guides/hic_display_settings',
    url: sessionSpec(DEMO_CONFIG, {
      sessionTracks: [
        {
          type: 'HicTrack',
          trackId: 'hic_kr',
          name: 'Hi-C (KR, log scale)',
          assemblyNames: ['hg19'],
          adapter: {
            type: 'HicAdapter',
            uri: 'https://jbrowse.org/genomes/hg19/intra_nofrag_30.hic',
          },
          displayDefaults: {
            data: { normalization: 'KR' },
            encoding: {
              color: { scale: { type: 'log', scheme: 'viridis' } },
            },
            legend: { show: true },
          },
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg19',
          loc: 'chr8:50,366,343-61,321,733',
          trackLabels: 'offset',
          tracks: [
            { trackId: 'hic', height: 260 },
            { trackId: 'hic_kr', height: 260 },
          ],
        },
      ],
    }),
    viewportHeight: 775,
    readySelector: displayPainted('hic-display'),
    readyTimeout: 120000,
    slowLiveSession: false,
  },

  // config_guides/hic_track.md, "Loops and interactions as arcs". The demo
  // config's `hic_gm12878_loops_strong` is the guide's recipe: link marks with a
  // `filter` step. ENCODE's HiCCUPS file has no score column (every score is
  // "."), so the step reads `observed`, the contact count behind each call, in
  // place of the recipe's `score`.
  {
    mode: 'url',
    name: 'config_guides/hic_loops_arcs',
    url: sessionSpec(DEMO_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr5:157,150,000-159,950,000',
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'mane_hg38',
              labels: { description: { show: false } },
              height: 62,
            },
            { trackId: 'hic_gm12878_loops', height: 170 },
            { trackId: 'hic_gm12878_loops_strong', height: 170 },
          ],
        },
      ],
    }),
    viewportHeight: 760,
    readyText: 'observed 170 or more',
    readyTimeout: 120000,
  },

  // config_guides/hic_track.md, "Compartments and subcompartments": the BED's itemRgb column
  // paints each class, GM12878 over K562 across the window where the two
  // eigenvectors change sign.
  {
    mode: 'url',
    name: 'config_guides/hic_subcompartments',
    url: sessionSpec(DEMO_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr5:140,000,000-165,000,000',
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'hic_gm12878_subcompartments',
              compactness: 'compact',
              height: 50,
            },
            {
              trackId: 'hic_k562_subcompartments',
              compactness: 'compact',
              height: 50,
            },
          ],
        },
      ],
    }),
    viewportHeight: 360,
    readyText: 'K562 subcompartments',
    readyTimeout: 120000,
  },

  // config_guides/maf_track.md, "Species rows": `rows.sort`, `rows.colors` and
  // `encoding.y: identity` on the ce11 26-way, in place of the guide's volvox
  // sample.
  {
    mode: 'url',
    name: 'config_guides/maf_identity_rows',
    url: sessionSpec('test_data/ce_maf.json', {
      sessionTracks: [CE11_GENE_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'ce11',
          loc: 'chrI:2,999,000-3,002,000',
          trackLabels: 'offset',
          tracks: [
            { trackId: 'ce11_ncbi_refseq', heightMode: 'grow' },
            {
              trackId: 'ce11.26way',
              rows: {
                sort: ['caePb3'],
                colors: { caePb3: '#f28e2b' },
              },
              encoding: { y: 'identity' },
            },
          ],
        },
      ],
    }),
    readyText: 'chrI',
    readyTimeout: 90000,
    viewportHeight: 640,
  },

  // config_guides/customizing_feature_colors.md: the no-build plugin's `customColor`
  // callback. The default track sits above so the callback's three colors
  // stand against the unset palette.
  {
    mode: 'url',
    name: 'config_guides/jexl_custom_color',
    url: sessionSpec('test_data/no_build_plugin/config.json', {
      sessionTracks: ['volvox_genes_default', 'volvox_genes_custom'].map(
        (trackId, i) => ({
          type: 'FeatureTrack',
          trackId,
          name: i === 0 ? 'genes, default colors' : 'genes, customColor',
          assemblyNames: ['volvox'],
          adapter: {
            type: 'Gff3TabixAdapter',
            gffGzLocation: {
              uri: `${VOLVOX_SV_CRAM}/volvox.sort.gff3.gz`,
              locationType: 'UriLocation',
            },
            index: {
              location: {
                uri: `${VOLVOX_SV_CRAM}/volvox.sort.gff3.gz.tbi`,
                locationType: 'UriLocation',
              },
            },
          },
          ...(i === 1
            ? {
                displayDefaults: {
                  encoding: {
                    color: { value: 'jexl:customColor(feature)' },
                  },
                },
              }
            : {}),
        }),
      ),
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'volvox',
          loc: 'ctgA:1,000-9,000',
          trackLabels: 'offset',
          tracks: ['volvox_genes_default', 'volvox_genes_custom'].map(
            trackId => ({
              trackId,
              height: 140,
              filter: ['geneLike'],
            }),
          ),
        },
      ],
    }),
    readyText: 'ctgA',
    readyTimeout: 60000,
    viewportHeight: 535,
  },

  // config_guides/alignments_track.md: `insertSizeAndOrientation` and `height: 250` on the
  // volvox SV CRAM, under the same reads with the slots unset.
  {
    mode: 'url',
    name: 'config_guides/alignments_insert_size_color',
    url: sessionSpec(VOLVOX, {
      sessionTracks: [
        {
          type: 'AlignmentsTrack',
          trackId: 'sv_reads_plain',
          name: 'volvox-sv reads, defaults',
          assemblyNames: ['volvox'],
          adapter: VOLVOX_SV_CRAM_ADAPTER,
        },
        {
          type: 'AlignmentsTrack',
          trackId: 'sv_reads_colored',
          name: 'volvox-sv reads, insertSizeAndOrientation',
          assemblyNames: ['volvox'],
          adapter: VOLVOX_SV_CRAM_ADAPTER,
          displayDefaults: {
            encoding: { color: 'insertSizeAndOrientation' },
            legend: { show: true },
            height: 250,
          },
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'volvox',
          loc: 'ctgA:1-4,500',
          trackLabels: 'offset',
          tracks: [
            { trackId: 'sv_reads_plain', height: 250 },
            { trackId: 'sv_reads_colored' },
          ],
        },
      ],
    }),
    readyText: 'ctgA',
    readyTimeout: 60000,
    viewportHeight: 760,
  },

  // config_guides/variant_track.md, "Coloring variants": the guide's `jexl:maf(feature)`
  // threshold scale on the Dog10K IGF1 callset. The track's own display carries
  // the same settings in `displayDefaults`; this spec sets them on the view's
  // track entry, which lands in the same place.
  {
    mode: 'url',
    name: 'config_guides/variant_maf_color',
    url: sessionSpec(DOG_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'UU_Cfam_GSD_1.0',
          loc: IGF1_WINDOW,
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'canFam4_ncbi_refseq',
              transcripts: { mode: 'representative' },
              height: 80,
            },
            {
              trackId: 'dog10k_igf1_haplotype',
              height: 300,
              encoding: {
                color: {
                  field: 'jexl:maf(feature)',
                  scale: {
                    type: 'threshold',
                    domain: [0.01, 0.05],
                    range: ['#ccc', '#74a9cf', '#045a8d'],
                  },
                  legend: { title: 'Minor allele frequency' },
                },
              },
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('variant-display'),
    readyTimeout: 120000,
    viewportHeight: 635,
  },

  // config_guides/variant_track.md, "Auto-coloring samples by metadata": `rows.color` naming
  // a column of the samples TSV, which the Dog10K config attaches to the IGF1
  // callset.
  {
    mode: 'url',
    name: 'config_guides/variant_rows_color',
    url: sessionSpec(DOG_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'UU_Cfam_GSD_1.0',
          loc: IGF1_WINDOW,
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'canFam4_ncbi_refseq',
              transcripts: { mode: 'representative' },
              height: 80,
            },
            {
              trackId: 'dog10k_igf1_haplotype',
              height: 560,
              rows: { color: 'size' },
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('variant-display'),
    readyTimeout: 120000,
    viewportHeight: 890,
  },

  // config_guides/quantitative_track.md, "Many signals in one track": a
  // `MultiWiggleAdapter` over a `bigWigs` list, one row per file. The demo
  // config's PUR copy-number track is that form with 104 files, which only reads
  // once clustered, so the individuals sharing a deletion sit together.
  {
    mode: 'url',
    name: 'config_guides/quantitative_multiwig_clustered',
    url: sessionSpec(DEMO_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr4:68,480,000-68,660,000',
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'ncbi_refseq_109_hg38_latest',
              compactness: 'compact',
              filter: [{ field: 'type', equal: 'gene' }],
              height: 80,
            },
            {
              ...CN_HEATMAP_SETTINGS,
              trackId: 'pur_copynumber_1000g',
              height: 300,
              runClustering: true,
              rows: { axis: { tree: false } },
            },
          ],
        },
      ],
    }),
    readySelector: CLUSTERED_READY,
    readyTimeout: 300000,
    viewportHeight: 635,
  },

  // config_guides/quantitative_track.md, "A row per group, its subtracks overlaid":
  // `rows.field: group` on the PBMC pseudobulk accessibility track at MS4A1.
  {
    mode: 'url',
    name: 'config_guides/quantitative_rows_group',
    url: sessionSpec(DEMO_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr11:60,450,000-60,490,000',
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'pbmc5k_scatac_pseudobulk_hg38',
              height: 400,
              rows: { field: 'group' },
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('wiggle-display'),
    readyTimeout: 120000,
    viewportHeight: 625,
  },
]
