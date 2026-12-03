// The two thresholds every re-decision a pan can flip shares, in one place
// because two subsystems re-choose on them: the synteny follow (its block, its
// envelope's contig, its refused spread) and the multi-way lane (its contig,
// its block, its mirror).

// Without a margin, two candidates covering the same window within a few bp
// (a segmental duplication, a fragmented assembly, two rows of an all-vs-all
// file) trade places on the rounding a pan produces, and the followed panel
// snaps between paralogous loci while the anchor moves smoothly.
const SWITCH_MARGIN = 1.5

// A lane holds longer, since leaving a contig or block takes away ribbons the
// reader is looking at when a zoom-out brings in a larger match.
export const LANE_SWITCH_MARGIN = 3

// A vote past this share in either direction turns a lane round;
// anything between is a window showing both orientations, and flipping it
// would hide half.
export const NEARLY_ALL = 0.9

/** the incumbent unless the best clears it by the switch margin */
export function preferIncumbent<T extends { overlap: number }>(
  best: T | undefined,
  incumbent: T | undefined,
  margin = SWITCH_MARGIN,
) {
  return incumbent && best && best.overlap < incumbent.overlap * margin
    ? incumbent
    : best
}

/**
 * The evidence one record adds to a contig vote: one per gene for a named
 * record, anchor bp for a nameless alignment. On a gene table a single long
 * gene must not outvote a dozen orthologs, while on an alignment source a 2 Mb
 * block still has to outweigh twenty repeat hits. The multi-way lane, the
 * launched panel and the followed row all vote with this, so the three land on
 * one contig from one dataset.
 */
export function voteEvidence(named: boolean, anchorBp: number) {
  return named ? 1 : anchorBp
}
