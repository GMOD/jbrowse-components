import { displayPainted } from '@jbrowse/browser-test-utils'

import {
  DEMO_CONFIG,
  lgvSession,
  sessionSpec,
} from '../screenshot-spec-helpers.ts'
import { pageTrack } from './pageTrack.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// QuicK-mer2 1kb copy number for 104 PUR individuals. CCL3L1/CCL4L1 spans every
// copy number from 0 to 10 across them, the widest spread of the textbook
// multiallelic loci measured. Do not re-pick it by reputation.
const CCL3L1_WINDOW = 'chr17:36,080,000-36,270,000'

// The colored columns run chr17:36,193,000-36,457,000, so the block is about a
// third of this window. build_signal_zarr.ts covered chr17:35000000-37500000;
// past that the flanks render empty and read as two-copy sequence.
const CCL3L1_CONTEXT_WINDOW = 'chr17:35,975,000-36,675,000'

// The page's SV map fence, which names the track; config_demo.json's copy
// shows its filename.
const SV_MAP_TRACK = 'integrated_sv_map_v2'
const GENE_TRACK = 'ncbi_refseq_109_hg38_latest'

// Six PUR individuals from 10 to 0 copies over the unit, high to low. Ten rows
// on a shared axis leave the diploid baseline indistinguishable from a
// plateau. The axis tops out at 12: HG01177 reads exactly 10 over
// 36,181,641-36,196,272, and a 0-10 axis clipped that plateau at its edge.
const LADDER_TRACK = pageTrack('tutorials/population_cnv.md', 'pur_cnv_ladder')

// Pinned: a domainQuantile clip pins the top just above 2 and clamps the
// amplifications, and autoscaling changes what a color means per window. 0..4,
// not 0..6: the ramp divides both sides by the longer one, so a 0..6 domain
// caps a homozygous deletion at half saturation.
export const CN_HEATMAP_SETTINGS = {
  mark: 'rect',
  origin: 2,
  encoding: {
    y: { scale: { domainMin: 0, domainMax: 4 } },
    color: {
      scale: { range: ['#2166ac', '#b2182b'] },
      legend: { title: 'Copy number' },
    },
  },
}

const PAGE = 'tutorials/population_cnv.md'

// 1000 Genomes 30x CRAMs, sliced to the page's windows by
// scripts/build_cnv_trio_1000g_slices.sh. Counted with samtools (MAPQ>=20, 5 kb
// windows), HG00637 reads 0 inside UGT2B17's deletion and inside chr3's long
// allele against about 1,000 in each flank, so the lane is nearly empty there
// (stray low-MAPQ reads remain); HG00554 runs straight through UGT2B17 and reads
// 492 against ~1,100 over chr3's short allele, which it carries on one copy.
const HG00637_READS = pageTrack(PAGE, 'hg00637_cram')
const HG00554_READS = {
  ...HG00637_READS,
  trackId: 'hg00554_cram',
  name: 'HG00554 high coverage',
  uri: 'https://jbrowse.org/demos/cnv1000g/HG00554.cnv_windows.cram',
}
const READ_TRACKS = [HG00637_READS, HG00554_READS]
// Over 160-180 kb a 30x CRAM is past the byte budget, and without forceLoad
// each lane banners instead of drawing its reads.
// `arcs: false` drops the arc band where no pair spans anything in view.
const readLanes = (height: number, { arcs = true } = {}) =>
  READ_TRACKS.map(t => ({
    trackId: t.trackId,
    height,
    forceLoad: true,
    ...(arcs ? {} : { readConnections: { show: false } }),
  }))

const CN_HEATMAP = {
  ...CN_HEATMAP_SETTINGS,
  trackId: 'pur_copynumber_1000g',
}

// `data-clustered` sits on the first-paint element, so this waits for the
// clustered frame even with `rows: { axis: { tree: false } }`.
export const CLUSTERED_READY = `${displayPainted('wiggle-display')}[data-clustered="true"]`

// Loads jbrowse-plugin-zarr from its published beta bundle, so these figures
// need network for the plugin.
export const CNV_CONFIG = 'test_data/1000g_cnv/config.json'

// No whole-genome figure: swiftshader cannot rasterize 2504 rows x ~3100 bins
// before puppeteer's protocolTimeout, though a real browser renders it.
// `regions` on this config are unprefixed (`1`, `10`), matching
// the assembly's index; a chr-prefixed name launches a blank view.

export const cnv1000gSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'cnv1000g/ccl3l1_ladder',
    url: sessionSpec(DEMO_CONFIG, {
      sessionTracks: [LADDER_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: CCL3L1_WINDOW,
          // HG00553's zero-copy run, the unit every row's plateau spans;
          // hg38's RefSeq names its genes CCL3L3 and CCL4L2, so the label
          // carries the name the page uses.
          highlight: [
            {
              refName: 'chr17',
              assemblyName: 'hg38',
              start: 36_181_641,
              end: 36_239_109,
              label: 'CCL3L1 copy unit',
              color: 'rgba(0,0,0,0.06)',
            },
          ],
          tracks: [
            { trackId: GENE_TRACK, compactness: 'compact', height: 80 },
            {
              trackId: 'pur_cnv_ladder',
              // ~120px a row, tall enough for the axis to tick between 0 and 12
              height: 720,
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('wiggle-display'),
    readyTimeout: 120000,
    viewportHeight: 1050,
  },

  {
    mode: 'url',
    name: 'cnv1000g/ugt2b17_biallelic',
    url: sessionSpec(DEMO_CONFIG, {
      sessionTracks: [pageTrack(PAGE, SV_MAP_TRACK), ...READ_TRACKS],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr4:68,480,000-68,660,000',
          tracks: [
            {
              trackId: GENE_TRACK,
              compactness: 'compact',
              // Gene records only: `geneLike` admits pseudogenes and leaves
              // the extra rows that overflow 80px.
              filter: [{ field: 'type', equal: 'gene' }],
              height: 80,
            },
            // the records' labels say CN0 and DUP; the key sat on the DUP bar
            {
              trackId: SV_MAP_TRACK,
              genotypes: { show: false },
              legend: { show: false },
            },
            ...readLanes(120, { arcs: false }),
            {
              ...CN_HEATMAP,
              height: 300,
              runClustering: true,
              rows: { axis: { tree: false } },
              // the callout and the caption name the dark blue
              legend: { show: false },
            },
          ],
        },
      ],
    }),
    readySelector: CLUSTERED_READY,
    readyTimeout: 300000,
    viewportHeight: 1050,
    // HG00637's reads stop at the deletion's left end (about 68,508 kb) and
    // leave the span empty; HG00554's run across it. The clustered heatmap's
    // top rows are the individuals with no copy.
    annotations: [
      {
        type: 'text',
        text: 'HG00637: reads stop at the ends',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg00637_cram',
          loc: 'chr4:68,508,000',
          fracY: 0.6,
        },
        dx: 160,
        dy: 0,
      },
      {
        type: 'text',
        text: 'HG00554: reads run through',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg00554_cram',
          loc: 'chr4:68,560,000',
          fracY: 0.6,
        },
        dx: 160,
        dy: -45,
      },
      {
        type: 'text',
        text: 'no copy (dark blue)',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: CN_HEATMAP.trackId,
          loc: 'chr4:68,600,000',
          fracY: 0.03,
        },
        dx: 250,
        dy: 40,
      },
    ],
  },

  {
    mode: 'url',
    name: 'cnv1000g/zarr_cohort',
    url: lgvSession(CNV_CONFIG, {
      assembly: 'hg38',
      loc: CCL3L1_CONTEXT_WINDOW,
      tracks: [
        {
          trackId: 'ncbi_refseq_hg38',
          compactness: 'compact',
          height: 80,
        },
        {
          ...CN_HEATMAP_SETTINGS,
          trackId: 'cnv_1000g_zarr',
          type: 'LinearWiggleDisplay',
          // 2504 rows: each is sub-pixel, so the stack is the unit.
          height: 640,
          runClustering: true,
          // No row labels: at sub-pixel rows they fall back to population
          // swatches, interleaved at random by the clustering.
          rows: { axis: { tree: false, labels: false } },
        },
      ],
    }),
    readySelector: CLUSTERED_READY,
    readyTimeout: 300000,
    viewportHeight: 972,
    // Sub-pixel row-boundary jitter between runs.
    diffThreshold: 0.02,
    // The label sits in the right flank, the diploid strip the block is read
    // against, and its leader names the block; `dy` clears the score ramp in
    // the same corner.
    annotations: [
      {
        type: 'text',
        text: 'CCL3L1 / CCL4L1',
        fontSize: 19,
        leader: true,
        anchor: {
          trackId: 'cnv_1000g_zarr',
          // inside the CCL3L1 unit (36,181,641-36,239,109)
          loc: 'chr17:36,210,000',
          fracY: 0,
          dy: 130,
        },
        // into the right flank, clear of the block's last columns
        dx: 400,
      },
    ],
  },

  // The page's two-allele deletion, with the reads of one individual for each
  // allele: HGSVC3's 114 kb call (162,794,345-162,908,546) and the 21.9 kb one
  // inside it (162,807,955). Clustered over this window the heatmap stacks, top
  // down: two short alleles (no copy over 162,808-162,830 kb), one short, two
  // long (no copy over the whole call), then one long beside one short or
  // none. Each callout names one individual's row: HG00637 (no copy over the
  // whole call, the reads above) and HG00731 (no copy over the short allele
  // alone).
  {
    mode: 'url',
    name: 'cnv1000g/two_allele_reads',
    url: sessionSpec(CNV_CONFIG, {
      sessionTracks: [pageTrack(PAGE, 'hgsvc3_sv_insdel'), ...READ_TRACKS],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          // past the long allele's right end (162,908,546), so HG00637's
          // depth returns in view
          loc: 'chr3:162,730,000-162,930,000',
          tracks: [
            // the records' labels say DEL; the callouts name the blue
            {
              trackId: 'hgsvc3_sv_insdel',
              filter: ['jexl:alleleLength(feature)>=5000'],
              genotypes: { show: false },
              legend: { show: false },
              height: 90,
            },
            // HG00554's coverage at 90px, so its halved depth reads
            ...readLanes(150).map(t =>
              t.trackId === 'hg00554_cram'
                ? { ...t, height: 200, coverage: { height: 90 } }
                : t,
            ),
            {
              ...CN_HEATMAP_SETTINGS,
              trackId: 'cnv_1000g_zarr',
              type: 'LinearWiggleDisplay',
              height: 300,
              runClustering: true,
              rows: { axis: { tree: false, labels: false } },
              legend: { show: false },
            },
          ],
        },
      ],
    }),
    readySelector: CLUSTERED_READY,
    readyTimeout: 300000,
    viewportHeight: 1050,
    diffThreshold: 0.02,
    annotations: [
      // HG00637 reads 0 inside the long allele; HG00554 reads 492 against
      // ~1,100 over the short one (the counts above READ_TRACKS)
      {
        type: 'text',
        text: 'HG00637: no reads across the long allele',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg00637_cram',
          loc: 'chr3:162,860,000',
          fracY: 0.6,
        },
        dx: -80,
        dy: -60,
      },
      {
        type: 'text',
        text: 'HG00554: depth halves over the short one',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg00554_cram',
          loc: 'chr3:162,818,000',
          fracY: 0.5,
        },
        dx: 230,
        dy: -60,
      },
      {
        type: 'text',
        text: '114 kb allele on both copies',
        leader: true,
        anchor: {
          trackId: 'cnv_1000g_zarr',
          row: 'HG00637',
          loc: 'chr3:162,880,000',
        },
        dx: -60,
        dy: -95,
      },
      {
        type: 'text',
        // HG00731 reads 0 over 162,808,247-162,827,799 and 2 either side
        text: '21.9 kb allele on both copies',
        leader: true,
        anchor: {
          trackId: 'cnv_1000g_zarr',
          row: 'HG00731',
          loc: 'chr3:162,815,000',
        },
        dx: -120,
        dy: 0,
      },
    ],
  },
]
