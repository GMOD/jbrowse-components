import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { pageTrack } from './pageTrack.ts'

import type {
  Annotation,
  AnnotationAnchor,
  ScreenshotSpec,
} from '../screenshot-spec-types.ts'

// scripts/build_bovine_polled_reads.sh builds every track here. The pictures
// follow the PAG slide specs (round3/capture3 on ada), cut to one view each.
const BOSTAU9_HUB = 'https://jbrowse.org/ucsc/bosTau9/config.json'
const DOC = 'tutorials/pangenome_cattle.md'
const CHIP_SECTION = "Load the haplotypes at the chip's markers"
const WGS_SECTION = 'Load the same haplotypes at every SNP'
const TRIO_SECTION = "Load the trio's reads as coverage over the duplication"

const OMIA = pageTrack(DOC, 'bovine-omia-variants', { section: CHIP_SECTION })

// Medugorac et al. 2012's nine core markers are the BovineSNP50 markers between
// UMD3.1 1,760,113 and 1,983,902; on bosTau9 they run from ARS-BFGL-BAC-13059
// (2,482,685) to ARS-BFGL-BAC-7317 (2,703,664). The build script's haplotypes
// step prints the span and the AGACAAGGA counts the page's table quotes.
//
// The chip window holds eleven markers, the core and one either side, so the
// middle column (2,574,098) is a core marker. No highlight: in columns layout
// the markers sit at equal widths, not at their genomic pixels.
const CHIP_WINDOW = 'chr1:2,380,001-2,780,000'
// The every-SNP window starts past 2.36-2.40 Mb, where every haplotype differs
// from the reference (~100 SNPs per 20 kb), and ends past 2.74-2.78 Mb, where
// the Pf rows part from the Pc rows (median 52-78 differences per 20 kb against
// Pc's 2-4). The build clusters rows within each allele over 2.38-2.76 Mb.
const WGS_WINDOW = 'chr1:2,400,001-2,790,000'
// A p haplotype in the middle of the block of p rows (138 of 418) that differ
// from the reference at more than 50 of the core's 2,616 SNPs.
const OTHER_P_ROW = 'Holstein RM3749 a'

// The Friesian segment, chr1:2,629,116-2,709,243, with ~40 kb of flank each
// side as the flat control. The trio's depth ratios are the build script's
// trios step: the sire 1.85, the dam and calf about 1.
const SEGMENT_WINDOW = 'chr1:2,590,001-2,750,000'
// End first, so the sire's split reads draw one arc between the two panels.
const JOINS_WINDOW = 'chr1:2,707,501-2,710,500 chr1:2,627,801-2,630,800'

// The page prints HF964's track and says to add the dam and calf with their
// IDs in its place.
const TRIO_NAMES = {
  HF964: 'HF964 Nanopore reads (sire, Pf/Pf)',
  HF963: 'HF963 Nanopore reads (dam, p/p)',
  HF962: 'HF962 Nanopore reads (horned calf, p/p)',
}
const SIRE = 'bovine_polled_ont_HF964'
const DAM = 'bovine_polled_ont_HF963'
const CALF = 'bovine_polled_ont_HF962'

const trioTracks = Object.entries(TRIO_NAMES).map(([sample, name]) => {
  const track = pageTrack(DOC, 'bovine_polled_ont_HF964', {
    section: TRIO_SECTION,
  })
  return {
    ...(JSON.parse(JSON.stringify(track).replaceAll('HF964', sample)) as {
      trackId: string
    }),
    name,
  }
})

const facetLabels = (trackId: string) =>
  ['Pf', 'Pc', 'p'].map(row => ({
    type: 'text' as const,
    text: row,
    fontSize: 18,
    color: '#333333',
    anchor: {
      trackId,
      row,
      alignX: 'left' as const,
      alignY: 'center' as const,
    },
    dx: 48,
  }))

const callout = (
  text: string,
  anchor: AnnotationAnchor,
  dx: number,
  dy: number,
): Annotation => ({
  type: 'text',
  text,
  leader: true,
  fontSize: 18,
  anchor,
  dx,
  dy,
})

function haplotypeFigure(
  name: string,
  trackId: string,
  loc: string,
  callouts: Annotation[],
) {
  return {
    mode: 'url' as const,
    name,
    url: sessionSpec(BOSTAU9_HUB, {
      sessionTracks: [
        OMIA,
        pageTrack(DOC, trackId, {
          section: trackId.endsWith('snp50') ? CHIP_SECTION : WGS_SECTION,
        }),
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'bosTau9',
          loc,
          tracks: [
            { trackId: OMIA.trackId, height: 60 },
            // The caption decodes grey and blue, and the facet labels name
            // the groups; the key would sit over the Pf and Pc rows.
            { trackId, legend: { show: false } },
          ],
        },
      ],
    }),
    readyTimeout: 240000,
    viewportWidth: 1500,
    viewportHeight: 1000,
    annotations: [...facetLabels(trackId), ...callouts],
  }
}

// `facetSire` is the joins step's Group by -> Split reads on the sire's track,
// which puts his split reads in a band of their own.
function trioFigure(name: string, loc: string, facetSire = false) {
  return {
    mode: 'url' as const,
    name,
    url: sessionSpec(BOSTAU9_HUB, {
      sessionTracks: [OMIA, ...trioTracks],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'bosTau9',
          loc,
          tracks: [
            { trackId: OMIA.trackId, height: 64 },
            ...trioTracks.map(t => ({
              trackId: t.trackId,
              forceLoad: true,
              ...(t.trackId === SIRE
                ? { height: 250, ...(facetSire ? { facet: 'split' } : {}) }
                : { height: 150 }),
            })),
          ],
        },
      ],
    }),
    readyTimeout: 240000,
    viewportWidth: 1500,
    viewportHeight: 990,
  }
}

// One pill over the dam's reads, its leader on hers and an arrow on to the
// calf's, at the locus where the sire's split reads stop.
function damAndCalf(loc: string, dx: number, view?: number): Annotation[] {
  const at = (trackId: string, fracY: number) => ({
    ...(view === undefined ? {} : { view }),
    trackId,
    loc,
    fracY,
  })
  return [
    {
      ...callout(
        'Dam and calf: reads run straight through',
        at(DAM, 0.6),
        dx,
        75,
      ),
      maxWidth: 380,
    },
    {
      type: 'arrow',
      fromAnchor: {
        ...at(DAM, 0.6),
        dx: dx > 0 ? dx - 120 : dx + 120,
        dy: 100,
      },
      anchor: at(CALF, 0.55),
    },
  ]
}

// The page's lead: the trio's tracks for the sire and the calf alone, whose
// runs are about equally deep, so one axis compares them.
const SIRE_AND_CALF = Object.entries({
  [SIRE]: 'Sire (HF964): polled',
  [CALF]: 'His calf (HF962): horned',
}).map(([trackId, name]) => ({
  ...trioTracks.find(t => t.trackId === trackId)!,
  trackId,
  name,
}))

// What tour-specs.ts opens: the sire over his calf across the whole segment.
export const cattleTourFixtures = {
  sireTrackId: SIRE,
  joinsWindow: JOINS_WINDOW,
  segment: sessionSpec(BOSTAU9_HUB, {
    sessionTracks: SIRE_AND_CALF,
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'bosTau9',
        loc: SEGMENT_WINDOW,
        tracks: SIRE_AND_CALF.map(({ trackId }) => ({
          trackId,
          forceLoad: true,
          height: trackId === SIRE ? 290 : 170,
        })),
      },
    ],
  }),
}

export const pangenomeCattlePolledSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'pangenome/bovine_polled_sire_calf',
    url: sessionSpec(BOSTAU9_HUB, {
      sessionTracks: SIRE_AND_CALF,
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'bosTau9',
          loc: SEGMENT_WINDOW,
          highlight: [
            {
              refName: 'chr1',
              assemblyName: 'bosTau9',
              start: 2_629_115,
              end: 2_709_243,
              label: 'Friesian POLLED duplication, 80 kb',
              color: 'rgba(33,102,172,0.07)',
            },
          ],
          tracks: SIRE_AND_CALF.map(({ trackId }) => ({
            trackId,
            forceLoad: true,
            height: 230,
            coverage: { height: 140, alleles: { show: false } },
            // the sire's 19 reads across the join; the calf's one arc is a
            // gap of a few reads inside the segment
            filter: [{ field: 'junction.reads', gte: 5 }],
          })),
        },
      ],
    }),
    readyTimeout: 240000,
    viewportWidth: 1000,
    viewportHeight: 730,
    // samtools coverage, flank, segment, flank: the sire 15.4, 33.9, 18.8; the
    // calf 18.6, 18.3, 18.7
    annotations: [
      callout(
        'Depth doubles',
        { trackId: SIRE, loc: 'chr1:2,709,100', fracY: 0.3 },
        78,
        -25,
      ),
      callout(
        'Depth stays level',
        { trackId: CALF, loc: 'chr1:2,709,100', fracY: 0.42 },
        45,
        -50,
      ),
    ],
  },
  haplotypeFigure(
    'pangenome/bovine_polled_chip',
    'bovine_polled_haplotypes_snp50',
    CHIP_WINDOW,
    [
      callout(
        'Core markers: polled rows grey',
        {
          trackId: 'bovine_polled_haplotypes_snp50',
          row: 'Pc',
          alignX: 'center',
          alignY: 'top',
        },
        -260,
        -120,
      ),
      callout(
        'These p rows carry other alleles',
        {
          trackId: 'bovine_polled_haplotypes_snp50',
          row: OTHER_P_ROW,
          alignX: 'center',
        },
        300,
        0,
      ),
    ],
  ),
  haplotypeFigure(
    'pangenome/bovine_polled_wgs',
    'bovine_polled_haplotypes_wgs',
    WGS_WINDOW,
    [
      callout(
        'Pf and Pc rows match the reference',
        {
          trackId: 'bovine_polled_haplotypes_wgs',
          row: 'Pc',
          loc: 'chr1:2,560,000',
          alignY: 'top',
        },
        200,
        -60,
      ),
      callout(
        'p rows on another haplotype',
        {
          trackId: 'bovine_polled_haplotypes_wgs',
          row: OTHER_P_ROW,
          loc: 'chr1:2,620,000',
        },
        260,
        0,
      ),
      callout(
        'Pf rows part from Pc here',
        {
          trackId: 'bovine_polled_haplotypes_wgs',
          row: 'Pf',
          loc: 'chr1:2,760,000',
        },
        -260,
        60,
      ),
    ],
  ),
  {
    ...trioFigure('pangenome/bovine_polled_trio', SEGMENT_WINDOW),
    // The segment runs 2,629,116-2,709,243. Depth is the build's trios step:
    // the sire 33.2 over the segment against 17.9 over its flanks.
    annotations: [
      callout(
        'Sire: depth doubles across the segment',
        { trackId: SIRE, loc: 'chr1:2,690,000', fracY: 0.13 },
        150,
        -35,
      ),
      callout(
        'Dam: flat, reads run straight through',
        { trackId: DAM, loc: 'chr1:2,670,000', fracY: 0.3 },
        -350,
        50,
      ),
      callout(
        'Calf: the same',
        { trackId: CALF, loc: 'chr1:2,670,000', fracY: 0.3 },
        -350,
        50,
      ),
    ],
  },
  {
    ...trioFigure('pangenome/bovine_polled_joins', JOINS_WINDOW, true),
    annotations: [
      callout(
        'Split reads end here',
        { view: 0, trackId: SIRE, loc: 'chr1:2,709,243', fracY: 0.4 },
        220,
        -35,
      ),
      callout(
        '...and restart here',
        { view: 0, trackId: SIRE, loc: 'chr1:2,629,116', fracY: 0.4 },
        -220,
        45,
      ),
      ...damAndCalf('chr1:2,709,243', 330, 0),
    ],
  },
]
