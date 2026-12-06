import { BEZIER_CONNECTOR_MAX_REACH_PX } from '@jbrowse/core/util'

// How deep a discordant connector dips below the reads it joins, shared by the
// alignments connector mark and BreakpointSplitView's AlignmentConnections.
//
// The depth is `band * f(spanBp)`, keyed on base pairs so it does not restate
// the x-axis; `f` is a log lerp like junctions' `arcHeightFraction`, on an
// SV-scale window. The band must be a layout quantity (a pileup section's
// `pileupHeight`, a split-view panel's height), not a scroll-dependent one.
//
// The dip may overshoot the band and draws over what lies below. The connector
// feed lets a dip take half the room below its row (`flooredBend` in
// plugins/alignments); all the room piles the curves into a stripe. Shoot
// cancer_sv/derivative_inserts before changing that share.
const MIN_DIP_FRAC = 0.3
const MAX_DIP_FRAC = 0.95
const DIP_REF_MIN_BP = 1_000
const DIP_REF_MAX_BP = 1_000_000

function dipFraction(spanBp: number | undefined) {
  // no span (interchromosomal, or two assemblies) takes the deepest dip
  if (spanBp === undefined) {
    return MAX_DIP_FRAC
  }
  const lo = Math.log(DIP_REF_MIN_BP)
  const norm = Math.min(
    1,
    Math.max(
      0,
      (Math.log(Math.max(1, spanBp)) - lo) / (Math.log(DIP_REF_MAX_BP) - lo),
    ),
  )
  return MIN_DIP_FRAC + (MAX_DIP_FRAC - MIN_DIP_FRAC) * norm
}

/**
 * Apex depth in px for a discordant connector covering `spanBp`, drawn under a
 * band `bandPx` tall. Pass no span for a connection whose ends share no
 * coordinate system, which gives that band's deepest dip.
 */
export function discordantDipPx(bandPx: number, spanBp?: number) {
  // Clamp the band, not the depth, so events past the ceiling keep distinct
  // depths.
  const band = Math.min(Math.max(0, bandPx), BEZIER_CONNECTOR_MAX_REACH_PX)
  return band * dipFraction(spanBp)
}
