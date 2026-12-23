import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { CANCER_SV_BASE } from './cancer_sv.ts'

import type {
  ScreenshotSpec,
  SessionUrlSpec,
} from '../screenshot-spec-types.ts'

// website/docs/tutorials/sv_callset_review.md
const CONFIG = `${CANCER_SV_BASE}/config.json`
const REVIEW = 'https://jbrowse.org/demos/colo829_review/'

const TUMOR = 'COLO829_tumor_ont'

const READS = {
  forceLoad: true,
  unit: 'chain',
  readConnections: { show: true, ordinaryPairs: { show: false } },
  sort: 'svSignal',
}

const callReads = (tumor: object) =>
  sessionSpec(CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc: 'chr7:151,049,070-151,050,070 chr15:84,141,473-84,142,473',
        tracks: [
          { trackId: 'COLO829_somatic_sv', height: 70 },
          { trackId: TUMOR, ...tumor, height: 300 },
          { trackId: 'COLO829BL_normal_ont', ...READS, height: 230 },
        ],
      },
    ],
  })

// What tour-specs.ts opens: call_reads with the tumor still one read per row,
// in the order the reads start.
export const svCallsetReviewTourFixtures = {
  tumorTrackId: TUMOR,
  start: callReads({
    forceLoad: READS.forceLoad,
    readConnections: READS.readConnections,
  }),
}

const card = (
  name: string,
  vcfId: string,
  crop?: SessionUrlSpec['crop'],
): ScreenshotSpec => ({
  crop,
  mode: 'url',
  name: `sv_callset_review/${name}`,
  noSession: true,
  url: REVIEW,
  readyText: 'Is the call real?',
  actions: [
    { type: 'type', selector: '#q', value: vcfId, clear: true },
    { type: 'waitForText', text: '1 shown' },
  ],
  viewportWidth: 1300,
  viewportHeight: 790,
  liveLabel: 'Open the review page',
})

export const svCallsetReviewSpecs: ScreenshotSpec[] = [
  card('card_somatic', 'r_56_1'),
  // below the toolbar, which the card above it shows
  card('card_germline', 'r_2_0', { x: 0, y: 128, width: 1300, height: 662 }),
  {
    mode: 'compose',
    name: 'sv_callset_review/two_cards',
    parts: [
      'sv_callset_review/card_somatic',
      'sv_callset_review/card_germline',
    ],
    columns: 1,
    gutter: 24,
  },
  {
    mode: 'url',
    name: 'sv_callset_review/inspector',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'SvInspectorView',
          assembly: 'hg38',
          uri: `${CANCER_SV_BASE}/COLO829.somatic-sv.vcf.gz`,
          height: 600,
        },
      ],
    }),
    readyText: 'chr1',
    readyTimeout: 90000,
    actions: [
      {
        type: 'type',
        selector: '[data-testid="spreadsheet-search"]',
        value: 'PASS',
        clear: true,
      },
      { type: 'waitForText', text: '100 of 168' },
    ],
    viewportHeight: 700,
  },
  {
    mode: 'url',
    name: 'sv_callset_review/call_reads',
    url: callReads(READS),
    readyTimeout: 240000,
    viewportHeight: 892,
  },
]
