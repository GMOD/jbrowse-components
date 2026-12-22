// The JBrowse 2 v5 paper's structural variant figure, which the paper repo
// syncs from figures.lock. Its two parts are SV tutorial figures, narrower and
// with larger callouts, since the paper prints the figure at its full text
// width. Part a keeps the app bar and part b, below it, does not repeat it.
import {
  BAND,
  READS,
  bandLabel,
  callout,
  junction,
  junctionScaffold,
  rowLabel,
  scaffoldOverview,
} from './cgiab-junction.ts'

import type { Annotation, ScreenshotSpec } from '../screenshot-spec-types.ts'

const FONT = 18
// two lines for "chr13 breakend", so it stays clear of the row labels
const ONE_LINE = { fontSize: FONT, strokeWidth: 3 }
const STYLE = { ...ONE_LINE, maxWidth: FONT * 5 }
// from a breakend band's top down to its record in the SV calls track
const TO_CALL = 40
const CHR13 = BAND
const CHR3 = `${BAND} ~ ${BAND}`

export const partLabel = (part: number, text: string): Annotation => ({
  type: 'text',
  text,
  fontSize: 48,
  anchor: {
    selector: `[data-part="${part}"]`,
    alignX: 'left',
    alignY: 'top',
    dx: -48,
    dy: 60,
  },
})

const PAPER = { width: 820 }

export const paperSvSpecs: ScreenshotSpec[] = [
  junctionScaffold('paper/sv_junction_scaffold', {
    ...PAPER,
    sessionName: 'HG008-T: chr13-chr3 junction',
    level: 60,
    reads: 322,
    readRowHeight: 3,
    readArcs: 60,
    coverage: 20,
    annotations: [
      rowLabel('hap1', 1, FONT),
      // facing each other over the chromosome boundary, above the read curves
      callout(
        'chr13 breakend',
        { selector: CHR13, view: [0, 0], alignY: 'top', dy: TO_CALL },
        130,
        -2,
        STYLE,
      ),
      callout(
        'chr3 breakend',
        { selector: CHR3, view: [0, 0], alignY: 'top', dy: TO_CALL },
        -50,
        -2,
        STYLE,
      ),
      junction(1, STYLE),
      bandLabel('SV calls', 'draft benchmark somatic SVs', 30, FONT),
      bandLabel('aggregate\nread links', READS, 56, FONT),
      bandLabel('per-read\nlinks', READS, 122, FONT),
      bandLabel('split reads', READS, 185, FONT),
      bandLabel('unsplit reads', READS, 278, FONT),
    ],
  }),
  scaffoldOverview('paper/sv_scaffold_overview', {
    ...PAPER,
    // three genomes take the view's header to a second line at this width
    trim: -36,
    hideAppBar: true,
    level: 60,
    annotations: [
      rowLabel('hap2', 0, FONT),
      rowLabel('GRCh38', 1, FONT),
      rowLabel('hap1', 2, FONT),
      callout(
        'chr13 breakend',
        { selector: CHR13, view: [0, 1], alignY: 'top' },
        -40,
        30,
        ONE_LINE,
      ),
      callout(
        'chr3 breakend',
        { selector: CHR3, view: [0, 1], alignY: 'top' },
        -50,
        30,
        ONE_LINE,
      ),
      junction(2, STYLE),
    ],
  }),
  {
    mode: 'compose',
    name: 'paper/sv_translocation',
    parts: ['paper/sv_junction_scaffold', 'paper/sv_scaffold_overview'],
    gutter: 16,
    // room for the part labels, which would cover each view's menu
    sideMargin: 60,
    annotations: [partLabel(0, 'a'), partLabel(1, 'b')],
  },
]
