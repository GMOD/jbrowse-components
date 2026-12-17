import { displayPainted } from '@jbrowse/browser-test-utils'

import {
  DEMO_CONFIG,
  lgvSession,
  sessionSpec,
} from '../screenshot-spec-helpers.ts'
import { pageTrack } from './pageTrack.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// GENCODE v48 promoter windows (UCSC hub build, jbrowse.org/ucsc/hg38) as a
// session track, for figures that want promoter context without the full
// ENCODE cCRE/chromatin-state tracks.
const HG38_GENCODE_PROMOTER_TRACK = {
  type: 'FeatureTrack',
  trackId: 'gencode_promoter_hg38_ucsc',
  name: 'GENCODE v48 promoter windows (UCSC)',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'Gff3TabixAdapter',
    gffGzLocation: {
      uri: 'https://jbrowse.org/ucsc/hg38/gencode.v48.promoter_windows.sorted.gff3.gz',
      locationType: 'UriLocation',
    },
    index: {
      location: {
        uri: 'https://jbrowse.org/ucsc/hg38/gencode.v48.promoter_windows.sorted.gff3.gz.csi',
        locationType: 'UriLocation',
      },
      indexType: 'CSI',
    },
  },
}

const HG38_GENE_LANE = {
  trackId: 'ncbi_refseq_109_hg38_latest',
  transcripts: { mode: 'representative' },
  compactness: 'compact',
  height: 90,
}

const ARABIDOPSIS_WGBS_CONFIG =
  'test_data/arabidopsis_methylation/config_emseq_bisulfite.json'
const TAIR10 = 'GCF_000001735.4'
const TAIR10_GENES = `${TAIR10}-ncbiRefSeq`

// HP1's red and HP2's blue match the read lanes at this locus only.
const SNRPN_MODKIT_MULTI_TRACK = pageTrack(
  'tutorials/methylation.md',
  'HG002_snrpn_modkit_multi',
)

const IMPRINTED_SMOOTHED_TRACK = pageTrack(
  'tutorials/methylation.md',
  'HG002_imprinted_5mC_smoothed',
)

function imprintedPanel(loc: string) {
  return sessionSpec(DEMO_CONFIG, {
    sessionTracks: [IMPRINTED_SMOOTHED_TRACK],
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc,
        tracks: [
          {
            trackId: 'cpgisland_ucsc_hg38',
            type: 'LinearBasicDisplay',
            height: 40,
          },
          HG38_GENE_LANE,
          {
            trackId: 'HG002_imprinted_5mC_smoothed',
            height: 300,
            forceLoad: true,
          },
        ],
      },
    ],
  })
}

// Shared by the contexts figure and the epigenomics tour, so both show the
// same lanes.
const ARABIDOPSIS_CONTEXT_LANES = [
  { trackId: TAIR10_GENES },
  // The RefSeq genes carry nothing over the transposon, so this lane is the
  // callout's evidence. A `rows` partition by repeat class drops the
  // per-feature label the callout points at. The 1 kb filter drops four short
  // repeats and keeps the 5.1 kb element.
  {
    trackId: `${TAIR10}-repeatMasker`,
    filter: ['jexl:feature.end-feature.start>1000'],
    height: 50,
  },
  {
    trackId: 'arabidopsis_methyldackel',
    mark: 'bar',
    encoding: {
      y: {
        scale: { domainMin: 0, domainMax: 100 },
        axis: { title: '% methylated' },
      },
    },
    height: 170,
  },
]

// videos/methylation.ts films the grouping from this ungrouped state.
const snrpnReadsPanel = ({ unmarked = true } = {}) =>
  lgvSession(DEMO_CONFIG, {
    assembly: 'hg38',
    loc: 'chr15:24,948,000-24,962,000',
    tracks: [
      {
        trackId: 'cpgisland_ucsc_hg38',
        type: 'LinearBasicDisplay',
        height: 40,
      },
      HG38_GENE_LANE,
      {
        trackId: 'HG002_snrpn_5mC_reads',
        height: 320,
        forceLoad: true,
        pileup: {
          bases: {
            show: true,
            encoding: { color: 'modifications' },
            unmodified: { show: unmarked },
          },
        },
      },
    ],
  })

// The coverage band over the SNRPN CpG island (24,954,800-24,955,800), which
// sums each mode's colors: red alone in one mode, red under blue in the other.
const islandCoverageCallout = (text: string) => ({
  type: 'text' as const,
  text,
  fontSize: 18,
  leader: true,
  anchor: {
    trackId: 'HG002_snrpn_5mC_reads',
    loc: 'chr15:24,955,300',
    fracY: 0,
    dy: 22,
  },
  dx: 150,
  dy: -40,
})

export const methylationVideoFixtures = {
  ungrouped: snrpnReadsPanel(),
  readsTrackId: 'HG002_snrpn_5mC_reads',
  bamUrl:
    'https://jbrowse.org/demos/methylation/HG002_SNRPN_5mC_haplotagged.bam',
  readsAbsent: lgvSession(DEMO_CONFIG, {
    assembly: 'hg38',
    loc: 'chr15:24,953,500-24,957,500',
    tracks: [
      {
        trackId: 'cpgisland_ucsc_hg38',
        type: 'LinearBasicDisplay',
        height: 40,
      },
      HG38_GENE_LANE,
    ],
  }),
}

// Taller lane and reads than the figure's: a video plays at
// deviceScaleFactor 1, where a 3px read is three screen pixels.
export const bisulfiteVideoFixtures = {
  wgbsTrackId: 'arabidopsis_wgbs',
  cpgPileup: lgvSession(ARABIDOPSIS_WGBS_CONFIG, {
    assembly: TAIR10,
    loc: 'chr1:4,398,000-4,412,000',
    tracks: [
      ...ARABIDOPSIS_CONTEXT_LANES,
      {
        trackId: 'arabidopsis_wgbs',
        coverage: { show: false },
        pileup: {
          mark: { height: 5 },
          bases: { show: true, encoding: { color: 'bisulfite' } },
        },
        heightMode: 'fixed',
        height: 200,
      },
    ],
  }),
}

export const methylationSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'methylation/arabidopsis_wgbs_contexts',
    url: sessionSpec(ARABIDOPSIS_WGBS_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: TAIR10,
          loc: 'chr1:4,398,000-4,412,000',
          tracks: [
            ...ARABIDOPSIS_CONTEXT_LANES,
            {
              trackId: 'arabidopsis_wgbs',
              coverage: { show: false },
              pileup: {
                mark: { height: 3 },
                bases: {
                  show: true,
                  encoding: { color: 'bisulfite' },
                  filter: [{ field: 'context' }],
                },
              },
              heightMode: 'fixed',
              height: 180,
            },
          ],
        },
      ],
    }),
    readyText: 'MethylDackel',
    readyTimeout: 90000,
    viewportHeight: 860,
    annotations: [
      // TAIR10_Transposable_Elements.txt names the element AT1TE14315
      // (META1, LTR/Copia). Ensembl Plants' AT4TE22180 is a chr4 id, so take
      // names from TAIR. The left label stops at "CpG only" because what
      // gene-body methylation does is contested.
      // Both pills sit in the gene lane's empty lower half.
      {
        type: 'text' as const,
        text: 'expressed gene body: CpG only',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: TAIR10_GENES,
          feature: 'AT1G12930',
          loc: 'chr1:4,402,000',
        },
        dx: 150,
        dy: 70,
      },
      {
        type: 'text' as const,
        text: 'LTR/Copia transposon, silenced: all three contexts',
        fontSize: 20,
        maxWidth: 300,
        leader: true,
        anchor: {
          trackId: `${TAIR10}-repeatMasker`,
          loc: 'chr1:4,409,500',
          fracY: 0.3,
        },
        dx: -60,
        dy: -70,
      },
    ],
  },
  // PAY22766 is the Hia5-treated sample, PBA15131 the no-enzyme control.
  // Data: https://epi2me.nanoporetech.com/chromatin-acc-hg002/
  {
    mode: 'url',
    name: 'methylation/chromatin_accessibility_6ma',
    url: sessionSpec(DEMO_CONFIG, {
      sessionTracks: [HG38_GENCODE_PROMOTER_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          // The 6mA peak needs flanking background to read as significant.
          loc: 'chr12:6,528,000-6,543,000',
          tracks: [
            // The hub gene track has unlabeled pseudogene entries upstream of
            // GAPDH here.
            {
              trackId: 'ncbi_refseq_109_hg38_latest',
              transcripts: { mode: 'representative' },
            },
            'gencode_promoter_hg38_ucsc',
            {
              trackId: 'PAY22766-nanopore',
              // Past the BAM byte budget; without forceLoad both lanes banner.
              forceLoad: true,
              // The basecaller also emits 5mC/5hmC; the filter keeps 6mA.
              // compactness is not a slot on this display; fixed height and
              // mark.height make the rows compact.
              heightMode: 'fixed',
              pileup: {
                mark: { height: 3 },
                bases: {
                  show: true,
                  encoding: { color: 'modifications' },
                  filter: [{ field: 'code', oneOf: ['a'] }],
                },
              },
              legend: { show: true },
            },
            {
              trackId: 'PBA15131-nanopore',
              forceLoad: true,
              heightMode: 'fixed',
              pileup: {
                mark: { height: 3 },
                bases: {
                  show: true,
                  encoding: { color: 'modifications' },
                  filter: [{ field: 'code', oneOf: ['a'] }],
                },
              },
            },
          ],
        },
      ],
    }),
    readyTimeout: 120000,
    // Below 1030 the bottom lane clips.
    viewportHeight: 1030,
    // The pills sit over the left flank, where 6mA density is lowest, clear of
    // the promoter peak.
    annotations: [
      {
        type: 'text' as const,
        text: 'Hia5-treated',
        fontSize: 22,
        anchor: {
          trackId: 'PAY22766-nanopore',
          loc: 'chr12:6,530,200',
          fracY: 0.28,
        },
      },
      {
        type: 'text' as const,
        text: 'No-enzyme control',
        fontSize: 22,
        anchor: {
          trackId: 'PBA15131-nanopore',
          loc: 'chr12:6,530,200',
          fracY: 0.28,
        },
      },
    ],
  },

  {
    mode: 'url',
    name: 'methylation/hg002_snrpn_marked_only',
    url: snrpnReadsPanel({ unmarked: false }),
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 90000,
    // Below 742 the bottom lane clips.
    viewportHeight: 742,
    hideSelectors: ['.MuiTooltip-popper'],
    tooltip: 'hide',
    annotations: [islandCoverageCallout('only the methylated calls: red')],
  },

  {
    mode: 'url',
    name: 'methylation/hg002_snrpn_fill_unmarked',
    url: snrpnReadsPanel(),
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 90000,
    // Below 742 the bottom lane clips.
    viewportHeight: 742,
    hideSelectors: ['.MuiTooltip-popper'],
    tooltip: 'hide',
    annotations: [islandCoverageCallout('blue added: the unmethylated reads')],
  },

  {
    mode: 'compose',
    name: 'methylation/hg002_snrpn_mod_modes',
    parts: [
      'methylation/hg002_snrpn_marked_only',
      'methylation/hg002_snrpn_fill_unmarked',
    ],
  },

  // The config guide's bedMethyl section: one modkit file through
  // BedTabixAdapter, its `m` rows drawn as one subtrack. The track ships in
  // config_demo.json, so the spec names it without a session copy.
  {
    mode: 'url',
    name: 'methylation/hg002_snrpn_bedmethyl',
    url: sessionSpec(DEMO_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr15:24,948,000-24,962,000',
          tracks: [
            {
              trackId: 'cpgisland_ucsc_hg38',
              type: 'LinearBasicDisplay',
              height: 40,
            },
            HG38_GENE_LANE,
            { trackId: 'HG002_snrpn_modkit_hp1', height: 120 },
          ],
        },
      ],
    }),
    readyText: 'HG002 methylation HP1',
    readyTimeout: 90000,
    viewportHeight: 560,
  },

  {
    mode: 'url',
    name: 'methylation/hg002_snrpn_combined',
    url: sessionSpec(DEMO_CONFIG, {
      sessionTracks: [SNRPN_MODKIT_MULTI_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr15:24,948,000-24,962,000',
          tracks: [
            {
              trackId: 'cpgisland_ucsc_hg38',
              type: 'LinearBasicDisplay',
              height: 40,
            },
            HG38_GENE_LANE,
            {
              trackId: 'HG002_snrpn_modkit_multi',
              height: 170,
            },
            {
              trackId: 'HG002_snrpn_5mC_reads',
              height: 460,
              forceLoad: true,
              facet: 'tags.HP',
              pileup: {
                bases: {
                  show: true,
                  encoding: { color: 'modifications' },
                  unmodified: { show: true },
                },
              },
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 90000,
    viewportHeight: 1085,
    // over the CpG island (chr15:24,954,900-24,955,900) the modkit beds
    // average 91% on HP1 and 7.5% on HP2
    annotations: [
      {
        type: 'text',
        text: 'HP1: methylated',
        fontSize: 16,
        leader: true,
        anchor: {
          trackId: 'HG002_snrpn_modkit_multi',
          row: 'HP1',
          loc: 'chr15:24,955,400',
          fracY: 0.3,
        },
        dx: -330,
        dy: 0,
      },
      {
        type: 'text',
        text: 'HP2: unmethylated',
        fontSize: 16,
        leader: true,
        anchor: {
          trackId: 'HG002_snrpn_modkit_multi',
          row: 'HP2',
          loc: 'chr15:24,955,400',
          fracY: 0.85,
        },
        dx: 300,
        dy: -45,
      },
    ],
  },

  {
    mode: 'url',
    name: 'methylation/hg002_imprinted_smoothed',
    url: imprintedPanel('chr15:24,800,000-25,200,000'),
    readySelector: displayPainted('mark-display'),
    readyTimeout: 90000,
    viewportHeight: 725,
    // HP2's average dips to 0 at the SNRPN CpG island and sits at 90-97% from
    // there to about 25.11 Mb; SNHG14 starts upstream, so the plateau is not
    // all of it
    annotations: [
      {
        type: 'text',
        text: 'HP2 unmethylated at the SNRPN promoter',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'HG002_imprinted_5mC_smoothed',
          row: 'HP2',
          loc: 'chr15:24,955,300',
          fracY: 0.9,
        },
        dx: -60,
        dy: -20,
      },
      {
        type: 'text',
        text: 'HP2 methylated for ~150 kb downstream',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'HG002_imprinted_5mC_smoothed',
          row: 'HP2',
          loc: 'chr15:25,060,000',
          fracY: 0.08,
        },
        dy: 90,
      },
    ],
  },
]
