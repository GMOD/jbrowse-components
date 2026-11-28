---
status: Accepted
summary: "In the alignments linked view under `insertSizeAndOrientation`, an unpaired split segment paints its own mapping strand, red forward and blue reverse, not its strand against the molecule's frame. The frame consensus, `CHAIN_FRAME_REV` and `framesUnpairedChainStrand` go, and the levels `unpairedSplitInverted`/`unpairedSplitSameStrand` become `unpairedSplitForward`/`unpairedSplitReverse`"
---

# ADR-289: An unpaired split segment paints its own strand

## Status

Accepted (2026-11-28), Colin's call: "it doesnt make intuitive sense to me why
blue is forward".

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
  blue and a reverse piece pink. The legend row said "Split segment (same
  strand)" over a read whose own strand was minus, and the hover had to name
  the bucket to explain it.
- `strand` already paints the same two colors by the read's own strand, so the
  same pink meant forward under one field and "agrees with the molecule" under
  the other.

## Decision

- **An unpaired split segment paints its own mapping strand** under an
  orientation field in a chain: `fwdStrand` red, `revStrand` blue, the colors
  `strand` gives.
- **Unchanged:** a paired split mate's junction levels (`splitInverted`,
  `splitSameStrand`, classed against its own primary through `CHAIN_SPLIT_*`),
  pair orientation and insert size, the unmapped-mate and interchromosomal
  levels, and every arc, connector and junction color.
- **The framing goes:** `chainStrandConsensus.ts`, `applyChainStrandFrames`,
  `CHAIN_FRAME_REV`, `chainFrame`, `withChainFrame`,
  `framesUnpairedChainStrand`, and the display members `framesChainStrand` and
  `laidOutByGroupFramed` (their readers take `laidOutByGroupUncolored`).
  `readChainHasSupp` keeps `CHAIN_SUPP_PRESENT` and the `CHAIN_SPLIT_*` bits.
- **The levels are named for what they paint.** `unpairedSplitInverted` and
  `unpairedSplitSameStrand` become `unpairedSplitForward` and
  `unpairedSplitReverse`, in that order. The legend and the read hover say
  "Split segment (forward strand)" and "Split segment (reverse strand)".

## Consequences

- An inversion's middle piece is the other color from its flanks, blue between
  red on a forward-mapped read and red between blue on a reverse one, so the
  colors no longer line up down the pileup by molecule. The arrowheads and the
  junction arcs say the same thing the colors do.
- `encoding.color.scale.domain` (or a `scale.names` key) naming
  `unpairedSplitInverted` or `unpairedSplitSameStrand` meets the "names no
  level of insertSizeAndOrientation" notice and its color goes unused. Both
  spellings arrived in v5.0.0-beta.20 (86600bbf32, 2026-11-01); v4.3.0 had no
  `encoding.color` levels, so no v4.3.0-era config carries them. A `range`
  with no `domain` now colors forward before reverse.
- A plugin reading `display.framesChainStrand` or `display.laidOutByGroupFramed`
  gets `undefined`.
- Panning no longer recolors a segment, since nothing about it depends on the
  other chains on screen.

## Rejected

| Option | Why |
| ------ | --- |
| Keeping the molecule frame | Its argument: an inversion's flipped piece was blue in every molecule, so the inverted stretch read as one blue band down the pileup whichever strand each read mapped to. Its cost: on every molecule framed reverse the color contradicted the arrowhead, and the legend and hover needed a paragraph to explain why a forward read was blue |
