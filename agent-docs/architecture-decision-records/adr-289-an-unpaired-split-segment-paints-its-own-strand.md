---
status: Accepted
summary:
  "In the linked view under `insertSizeAndOrientation`, an unpaired split
  segment paints its own strand, light red forward and blue reverse, not its
  strand against the molecule's frame. The frame consensus,
  `CHAIN_FRAME_REV` and `framesUnpairedChainStrand` go, and the levels
  `unpairedSplitInverted`/`unpairedSplitSameStrand` become
  `unpairedSplitReverse`/`unpairedSplitForward` in the same places"
---

# ADR-289: An unpaired split segment paints its own strand

## Status

Accepted (2026-11-28) after two independent reviews of the built prototype, both
of which ruled for it. Colin raised it: "it doesnt make intuitive sense to me
why blue is forward".

## Context

- **The linked view framed a split segment against its molecule.** With
  `unit: 'chain'` and `insertSizeAndOrientation`, an unpaired split segment
  painted `fwdStrand` (`colorFwdStrand`, #EC8B8B) where its strand agreed with
  the molecule's frame and `revStrand` (`colorRevStrand`, #8F8FD8) where it was
  flipped. `attachChainFields` framed each chain on its primary's strand
  (216937f8d3, 2026-02-10), and `consensusChainStrandFrames` re-voted the frames
  across the molecules on screen with a global sign anchored (4b79318214,
  2026-08-13), since on a foldback the primary flag is arbitrary.
- **On a molecule whose frame came out reverse, the color contradicted the
  arrowhead.** A forward-mapped piece, its arrowhead pointing right, painted
  blue and a reverse piece light red. A sequencing strand is random, so that was
  about half the molecules. The legend row said "Split segment (same strand)"
  over a read whose own strand was minus, and the hover had to name the bucket
  to explain it.
- `strand` already paints the same two colors by the read's own strand, so the
  same light red meant forward under one field and "agrees with the molecule"
  under the other.

## Decision

- **An unpaired split segment paints its own mapping strand** under an
  orientation field in a chain: `fwdStrand` light red, `revStrand` blue, the
  colors `strand` gives. The legend and the read hover say "Split segment
  (forward strand)" and "Split segment (reverse strand)", and the hover's
  location line shows the same strand as `(+)` or `(-)`.
- **Unchanged:** a paired split mate's junction levels (`splitInverted`,
  `splitSameStrand`, classed against its own primary through `CHAIN_SPLIT_*`),
  pair orientation and insert size, the unmapped-mate and interchromosomal
  levels, and every arc, connector and junction color.
- **The framing goes:** `chainStrandConsensus.ts`, `applyChainStrandFrames`,
  `CHAIN_FRAME_REV`, `chainFrame`, `withChainFrame`,
  `framesUnpairedChainStrand`, and the display members `framesChainStrand` and
  `laidOutByGroupFramed` (their readers take `laidOutByGroupUncolored`).
  `readChainHasSupp` keeps `CHAIN_SUPP_PRESENT` and the `CHAIN_SPLIT_*` bits.
- **The levels are named for what they paint, in the places the old ones held.**
  `unpairedSplitInverted` (painted `revStrand`) becomes `unpairedSplitReverse`,
  and `unpairedSplitSameStrand` (painted `fwdStrand`) becomes
  `unpairedSplitForward`, reverse listed first as before.

## Consequences

- An inversion's middle piece is the other color from its flanks, blue between
  light red on a forward-mapped read and light red between blue on a reverse
  one, so the colors no longer line up down the pileup by molecule. At HG008-T
  chr3:184,711,500 the single blue band becomes two mirror-image row patterns,
  one per sequencing strand. The arrowheads and the junction arcs say what the
  colors do.
- **A `range` or `names` written without a `domain`** indexes the levels by
  position. The eleventh entry still colors and names the `revStrand` bucket and
  the twelfth the `fwdStrand` one, as under v5.0.0-beta.20 to beta.23, so no
  color swaps; what the bucket means changes from "flipped against the molecule"
  to "reverse strand" (`declaredCategoryColors.test.ts`, `colorLabels.test.ts`).
- **A `scale.domain` naming `unpairedSplitInverted` or
  `unpairedSplitSameStrand`** gets the display's "names no level of
  insertSizeAndOrientation" notice, that domain entry's range color goes unused,
  and the segments keep their default colors. No alias maps the old names,
  because the old meaning matches no new level, and an alias would recolor a
  different set of segments with no notice. Both spellings arrived in
  v5.0.0-beta.20 (86600bbf32, 2026-11-01); v4.3.0 had no `encoding.color`
  levels, and no hosted config or sibling repo writes them, so per the beta-only
  rule (ADR-212, ADR-236) there is no lift.
- The tables' `level` column, which jb2export, ggjbrowse and the agent tools
  read, names the new levels.
- A plugin reading `display.framesChainStrand` or `display.laidOutByGroupFramed`
  gets `undefined`.
- Panning or opening a second region no longer flips a segment between forward
  and reverse, since nothing about it depends on the other chains on screen. A
  chain counts as split from a supplementary record or a non-empty SA tag on
  any of its records loaded, so a segment paints its split color whether or not
  its partner records are loaded. A paired mate's junction kind reads its
  primary's and supplementaries' strands off the SA tags too, taking a
  supplementary's first entry as its primary, as the SAM convention puts it.

## Rejected

| Option                                                                                                                                                                                                                              | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keeping the molecule frame, today's colors                                                                                                                                                                                          | Its argument: an inversion's flipped piece was blue in every molecule, so the inverted stretch read as one blue band down the pileup whichever strand each read mapped to. Its cost: on every molecule framed reverse, about half of them, the color contradicted the arrowhead. At STK11 (RERF-LC-KJ ONT, chr19:1,201,271-1,232,962) the two forward flanks were "inverted" and the reverse middle "same strand", because the middle is the primary. At HG00151 chr1:197,785,500 two-piece reads of one structure and strand (`7f08dafa`, `6b289bcf`) colored opposite ways. The frame was read only from a loaded primary, else forward, so with the far end off screen the colors were plain mapping strand under labels saying "same strand" and "inverted", and the consensus changed a molecule's color with what else was on screen. On volvox's long reads (ctgA:1,000-36,000) it painted a reverse-mapped segment "same strand" (`tables.test.ts`) |
| The arrowhead follows the frame (`2f10b16d4f`, today's colors)                                                                                                                                                                      | Color and arrowhead agree, but the arrowhead stops showing the mapping strand. At the COLO829 ONT split-read deletion (PTEN, chr10:87,936,000-87,957,000) all seven supporting reads point right though three map reverse, and a piece's arrow flips when a second region is opened. A blind reviewer read inversions fastest with it and named its arrows as false                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Frame = the sign of forward minus reverse aligned length over the molecule's pieces, read from the SA tag, with no consensus pass (unbuilt; labels "Split segment (molecule's main direction)" and "(flipped within its molecule)") | It removes the dependence on the primary flag and on what is loaded, and keeps a small inversion's single band, since the flanks outweigh the middle. It keeps color and arrowhead disagreeing on every molecule whose majority runs reverse, about half of them at any locus, so the arrowhead contradiction this ADR removes stays                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
