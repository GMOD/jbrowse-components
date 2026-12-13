import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { pageTrack } from './pageTrack.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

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
// to ARS-BFGL-BAC-7317. The build script's haplotypes step prints the span and
// the AGACAAGGA counts the page's table quotes.
const CORE = [
  {
    refName: 'chr1',
    start: 2_482_684,
    end: 2_703_664,
    assemblyName: 'bosTau9',
  },
]
const HAPLOTYPE_WINDOW = 'chr1:1,330,001-3,900,000'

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
    fontSize: 24,
    color: '#333333',
    anchor: {
      trackId,
      row,
      alignX: 'left' as const,
      alignY: 'center' as const,
    },
    dx: 48,
  }))

function haplotypeFigure(name: string, trackId: string) {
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
          loc: HAPLOTYPE_WINDOW,
          highlight: CORE,
          tracks: [{ trackId: OMIA.trackId, height: 60 }, { trackId }],
        },
      ],
    }),
    readyTimeout: 240000,
    viewportWidth: 1500,
    viewportHeight: 1000,
    annotations: facetLabels(trackId),
  }
}

function trioFigure(name: string, loc: string) {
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
            ...trioTracks.map(t => ({ trackId: t.trackId, forceLoad: true })),
          ],
        },
      ],
    }),
    readyTimeout: 240000,
    viewportWidth: 1500,
    viewportHeight: 760,
  }
}

export const pangenomeCattlePolledSpecs: ScreenshotSpec[] = [
  haplotypeFigure(
    'pangenome/bovine_polled_chip',
    'bovine_polled_haplotypes_snp50',
  ),
  haplotypeFigure(
    'pangenome/bovine_polled_wgs',
    'bovine_polled_haplotypes_wgs',
  ),
  trioFigure('pangenome/bovine_polled_trio', SEGMENT_WINDOW),
  {
    ...trioFigure('pangenome/bovine_polled_joins', JOINS_WINDOW),
    // The arc's count reads off the app at 7 px in the docs column; what it
    // joins is what the picture cannot say.
    annotations: [
      {
        type: 'text',
        text: "Split reads joining the segment's end to its start",
        leader: true,
        fontSize: 20,
        maxWidth: 320,
        anchor: {
          view: 0,
          trackId: 'bovine_polled_ont_HF964',
          loc: 'chr1:2,628,300',
          fracY: 0.15,
        },
        dx: 130,
        dy: -30,
      },
    ],
  },
]
