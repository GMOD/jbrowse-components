import {
  cascadeBoxes,
  lgvSession,
  menuCascade,
} from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The output of scripts/build_chipseq_peaks.sh. Point CHIPSEQ_PEAKS_BASE at a
// local `npx serve --cors` of it to render before the upload.
const BASE =
  process.env.CHIPSEQ_PEAKS_BASE ?? 'https://jbrowse.org/demos/chipseq_peaks'
const CONFIG = `${BASE}/config.json`

const GENES = 'hg38-ncbiRefSeqSelect'

// Called without the input at SNORD118, where ChIP and input are equal
const FALSE_PEAK = 'chr17:8,173,133-8,173,740'

// What tour-specs.ts opens: per1_dex_vs_untreated with a row per file.
export const chipseqTourFixtures = {
  trackId: 'gr_signal',
  rowPerFile: lgvSession(CONFIG, {
    assembly: 'hg38',
    loc: 'chr17:8,146,000-8,178,000',
    tracks: [
      GENES,
      { trackId: 'gr_signal', height: 300, rows: 'source' },
      'gr_peaks',
    ],
  }),
}

export const chipseqPeaksSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'chipseq_peaks/per1_dex_vs_untreated',
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: 'chr17:8,146,000-8,178,000',
      tracks: [GENES, { trackId: 'gr_signal', height: 260 }, 'gr_peaks'],
    }),
    viewportHeight: 735,
    annotations: [
      {
        type: 'text',
        text: 'called only without the input',
        leader: true,
        anchor: { trackId: 'gr_peaks', row: 'Dex, no input', loc: FALSE_PEAK },
        dx: -150,
        dy: -130,
      },
    ],
  },
  {
    mode: 'url',
    name: 'chipseq_peaks/snord118_input_peak',
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: 'chr17:8,170,000-8,177,000',
      tracks: [GENES, { trackId: 'gr_signal', height: 260 }, 'gr_peaks'],
    }),
    viewportHeight: 735,
    annotations: [{ type: 'box', anchor: { loc: FALSE_PEAK }, pad: 4 }],
  },
  // The window puts PER1's peaks to the right of the open menu.
  {
    mode: 'url',
    name: 'chipseq_peaks/rows_by_group',
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: 'chr17:8,130,000-8,162,000',
      tracks: [{ trackId: 'gr_signal', height: 260, rows: 'source' }],
    }),
    viewportHeight: 620,
    actions: [
      { type: 'click', selector: '[data-testid="track_menu_icon"]' },
      ...menuCascade(['Plot type', 'Rows by group', 'Bar plot']),
    ],
    annotations: cascadeBoxes(['Plot type', 'Rows by group', 'Bar plot']),
  },
]
