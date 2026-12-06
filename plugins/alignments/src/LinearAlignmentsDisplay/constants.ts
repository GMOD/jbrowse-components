export {
  LABEL_FADE_FLOOR,
  LONG_INSERTION_MIN_LENGTH,
  LONG_INSERTION_TEXT_THRESHOLD_PX,
  MIN_HEIGHT_FOR_TEXT,
  MIN_PX_PER_BP_FOR_TEXT,
  MIN_QUALITY_LETTER_OPACITY,
  getInsertionType,
  insertionBarWidth,
  labelFadeOpacity,
  labelFont,
  minAvailPxForLabel,
  textWidthForNumber,
} from '@jbrowse/alignments-core'
export type { InsertionType } from '@jbrowse/alignments-core'

// What one pileup row stands for: a read, or a chain of a read's mate and
// split segments joined by QNAME. The pileup connectors are the orthogonal
// `pileup.connectors` and draw over either unit.
//
// Read is the default and chain an opt-in. A data-resolved `auto` unit (chain,
// dropping to read on spliced reads) was declined: it is library
// detection, a spliced read in view is not a reliable RNA-seq signal, and a unit
// resolved from data either jumps the track or lies to the settings-alone
// getters (`prefersOffset`, `canSortReads`, `facetForUnit`). Chain reads best on
// WGS and long reads, adds rows on paired RNA-seq (a chain spans its intron) and
// little on exome (mates overlap). It earns its place on any data for split
// reads and SV evidence, for showing two "supporting reads" at a variant are one
// fragment's mates, and for exon linkage by mates.
export const ALIGNMENTS_UNITS = ['read', 'chain'] as const
export type AlignmentsUnit = (typeof ALIGNMENTS_UNITS)[number]

// The two marks the read-connection band draws, as `readConnections.mark.type`
// spells them: a `link`, the arc rising with the span between a pair's ends,
// and a `rule`, the read cloud's flat line at Y=|tlen|, which leaves the modal
// pairs out unless `ordinaryPairs.show` keeps them. They share one band and the
// cloud repurposes its Y axis, so they are one choice rather than two switches.
export const READ_CONNECTIONS_MARKS = ['link', 'rule'] as const
export type ReadConnectionsMark = (typeof READ_CONNECTIONS_MARKS)[number]

// Each mark's name in the menu's radios and on the band's chip.
export const READ_CONNECTIONS_MARK_LABELS: Record<ReadConnectionsMark, string> =
  {
    link: 'Per-read arcs',
    rule: 'Read cloud',
  }

// What the band draws, as the model's `drawnReadConnections` answers it: its
// mark, or 'off' while `readConnections.show` is.
export type ReadConnectionsMode = 'off' | ReadConnectionsMark

export function drawnReadConnectionsOf(
  show: boolean,
  mark: ReadConnectionsMark,
): ReadConnectionsMode {
  return show ? mark : 'off'
}

export const READ_CONNECTIONS_WIDTH_SCALES = ['log', 'linear'] as const
export type ReadConnectionsWidthScale =
  (typeof READ_CONNECTIONS_WIDTH_SCALES)[number]

// Where a layer sits against the coverage band (`junctions.placement`,
// `readConnections.placement`): overlay on it, above in a band over it, or
// below in a band under it. Each layer holds its own setting, and only junctions
// has 'auto', which sends a junction below where it would cross another; arcs
// have no such side assignment, so one shared enum would offer them a value
// that means nothing.
export const READ_CONNECTIONS_PLACEMENTS = [
  'overlay',
  'above',
  'below',
] as const
export type ReadConnectionsPlacement =
  (typeof READ_CONNECTIONS_PLACEMENTS)[number]

// 'overlay' draws every arc over the coverage band, 'above' in a reserved strip
// above it, 'below' in the reserved strip below it, 'auto' splits each junction
// to minimize crossings.
export const JUNCTIONS_PLACEMENTS = [
  'overlay',
  'above',
  'below',
  'auto',
] as const
export type JunctionsPlacement = (typeof JUNCTIONS_PLACEMENTS)[number]

// Whether a point feature (mismatch / small insertion) may intercept a
// click/hover. Clickable when zoomed to base level (bpPerPx <= 1), when
// frequency filtering is off (the feature then draws fully opaque), or when its
// frequency survived the depth-dependent draw threshold. The
// `mismatchFrequencies`/`interbaseFrequencies` bytes are pre-zeroed below
// `featureFrequencyThreshold` (see computeFrequenciesAndThresholds), and the
// draw fade reads that same array, so `> 0` == "drawn as signal, not the noise
// floor". Single source of truth so the mismatch and insertion gates can't
// drift apart.
//
// This gates on *significance*, not visibility: below-threshold features must
// not steal clicks from the read body underneath. Visibility is a separate,
// gradual thing — a zeroed feature still paints at `frequencyFade`'s floor
// (alpha == pxPerBp), which is genuinely faint only once well past 1 bp/px. So
// between ~1 and ~3 bp/px a thresholded feature is plainly visible yet
// deliberately inert. Don't "fix" that by keying this off drawn alpha; that
// would hand clicks back to the noise this is meant to suppress.
export function passesFrequencyGate(
  bpPerPx: number,
  frequencyByte: number,
  fadeLowFrequency: boolean,
) {
  return bpPerPx <= 1 || !fadeLowFrequency || frequencyByte > 0
}

// Returns the minimum frequency at which a feature (mismatch, insertion, etc.)
// is shown at a given coverage depth. Features below this threshold are zeroed
// out. At low depth we require high frequency (80%) since a single read's noise
// is more visible; at high depth we relax to 30% since the signal is more
// statistically meaningful.
export function featureFrequencyThreshold(depth: number) {
  if (depth < 10) {
    return 0.8
  }
  if (depth >= 30) {
    return 0.3
  }
  return 0.8 + ((depth - 10) / 20) * (0.3 - 0.8)
}
