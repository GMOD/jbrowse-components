import { displayPainted } from '@jbrowse/browser-test-utils'

import { CGIAB_CONFIG, sessionSpec } from '../screenshot-spec-helpers.ts'
import { pageTrack } from './pageTrack.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// website/docs/tutorials/sv_visualization_cgiab.md: SV_138 and SV_203, the two
// junctions of the chr18-chrX exchange. The Illumina-only callsets have the
// first alone, since SV_203's chrX end is inside a full-length L1HS.
const PAGE = 'tutorials/sv_visualization_cgiab.md'
// Point CGIAB_BASE at a local copy of the chr18_chrX BAMs to shoot against a
// build not yet uploaded.
const CGIAB_BASE = process.env.CGIAB_BASE ?? 'https://jbrowse.org/demos/cgiab'
const track = (trackId: string) =>
  JSON.parse(
    JSON.stringify(pageTrack(PAGE, trackId)).replaceAll(
      /https:\/\/jbrowse\.org\/demos\/cgiab(?=\/[^"]*chr18_chrX)/g,
      CGIAB_BASE,
    ),
  ) as Record<string, unknown>

// chr18 first; the chrX window holds both of its breakends, 2 kb apart
const LOC = 'chr18:28,479,400-28,484,600 chrX:95,808,900-95,814,900'
const join = (refName: string, pos: number) => ({
  refName,
  start: pos - 15,
  end: pos + 15,
  assemblyName: 'HG008T_v3.2',
  color: 'rgba(0,0,0,0.35)',
})
const NO_LABELS = {
  records: { labels: { name: { show: false }, description: { show: false } } },
  legend: { show: false },
  height: 35,
}
const READS = {
  unit: 'chain',
  junctions: { show: false },
  readConnections: { show: true, ordinaryPairs: { show: false } },
  sort: 'svSignal',
  heightMode: 'fixed',
  pileup: { mark: { height: 2 } },
  forceLoad: true,
}

export const svCgiabDisputedSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'sv_cgiab/disputed_junction',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        track('hg008t_severus_sv'),
        track('hg008t_minda_sv'),
        track('hg008t_dragen_sv'),
        track('hg008t_nygc_sv'),
        track('repeats_hg38'),
        track('hg008t_chr18_chrx_reads'),
        track('hg008n_chr18_chrx_reads'),
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          loc: LOC,
          trackLabels: 'offset',
          tracks: [
            { trackId: 'hg008t_benchmark_sv', ...NO_LABELS },
            { trackId: 'hg008t_severus_sv', ...NO_LABELS },
            { trackId: 'hg008t_minda_sv', ...NO_LABELS },
            {
              trackId: 'hg008t_dragen_sv',
              ...NO_LABELS,
              genotypes: { show: false },
            },
            {
              trackId: 'hg008t_nygc_sv',
              legend: { show: false },
              height: 45,
            },
            { trackId: 'repeats_hg38', height: 60 },
            { trackId: 'hg008t_chr18_chrx_reads', ...READS, height: 300 },
            { trackId: 'hg008n_chr18_chrx_reads', ...READS, height: 170 },
          ],
        },
      ],
    }),
    readyText: 'chr18',
    readyTimeout: 180000,
    viewportHeight: 1195,
    annotations: [
      {
        type: 'text',
        text: 'No Illumina call here',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg008t_dragen_sv',
          loc: 'chr18:28,482,566',
          fracY: 0.7,
        },
        dx: 90,
        dy: 0,
      },
      {
        type: 'text',
        text: 'Inside a young repeat',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'repeats_hg38',
          loc: 'chrX:95,810,797',
          fracY: 0.2,
        },
        dx: 30,
        dy: -165,
      },
    ],
  },
  {
    mode: 'url',
    name: 'sv_cgiab/disputed_junction_assembly',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        track('hg008t_chr18_chrx_reads'),
        track('hg008t_chr18_chrx_reads_on_assembly'),
      ],
      views: [
        {
          type: 'LinearSyntenyView',
          mark: { interpolate: 'bump' },
          levelHeights: [260],
          tracks: [['HG008T_v3.2_pif']],
          views: [
            {
              assembly: 'GRCh38_GIABv3',
              loc: LOC,
              tracks: [
                { trackId: 'hg008t_benchmark_sv', height: 60 },
                {
                  trackId: 'hg008t_chr18_chrx_reads',
                  ...READS,
                  height: 230,
                },
              ],
            },
            {
              assembly: 'HG008T_v3.2',
              loc: 'chr18_chrX_A_hap2:29,065,600-29,071,800 chr18_chrX_B_hap2:94,514,200-94,520,400',
              highlight: [
                join('chr18_chrX_A_hap2', 29_068_686),
                join('chr18_chrX_B_hap2', 94_517_290),
              ],
              tracks: [
                {
                  trackId: 'hg008t_chr18_chrx_reads_on_assembly',
                  pileup: { mark: { height: 2 } },
                  forceLoad: true,
                  height: 200,
                },
              ],
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 180000,
    viewportHeight: 1080,
  },
]
