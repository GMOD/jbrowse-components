---
status: Accepted
summary: "A multi-way ribbon colored by strand is the inverted color where it is drawn crossed, so a lane flipped whole adds no color and an inversion inside it keeps its own"
---

# ADR-313: A lane's ribbon takes the inverted color where it is drawn crossed

## Status

Accepted (2027-01-02).

## Context

A multi-way lane that runs against its anchor is flipped so its ribbons run
straight. Its ribbons kept the genomes' relative strand as their color, so a
flipped lane was blue from end to end on both its sides. On human
chr17:34-38 Mb over seven primates, chimpanzee's collinear genes were blue
against human, and the AATF to HNF1B inversion between gorilla and Sumatran
orangutan, the one place the ribbons crossed, was red. Tutorials had to say
which blue was an inversion and which was the direction a chromosome is stored
in.

## Decision

- **The color is the drawn twist**: the record's strand, turned once for each end
  its lane draws right to left (`Lane.turned`). A lane answers per contig and the
  anchor per region, since either can hold both directions.
- **The turn comes from the frame or region, never from px.** A view rounds the
  anchor to whole px, so a gene under 1 px wide has no direction left, and in a
  view drawn right to left each one came out inverted.
- **The flip has its own mark**, the `reversed vs` and `lane flipped` chips on the
  lane's header.
- **The key says "Same direction" and "Inverted"**, and the hover's `Inverted`
  line follows the same rule.
- **`ribbons.filter` on `strand` tests the record's strand.** A flip during a pan
  would otherwise add and remove ribbons.
- **The tables' `strand` columns stay the records'.**

The linear synteny view keeps the record's strand. It flips no row unasked, so a
blue ribbon there is one drawn crossed until the reader flips a row.

## Alternatives

- **Recoloring the two primate figures alone.** The track would still open with
  the collinear genes blue.
- **Grey in place of red by default.** It reads well where inversions are the
  subject, and the figures on 17q set it. The two-genome views color by the same
  red and blue, so the default stays.
- **One flip per lane multiplied into the strand.** Wrong on a lane with contigs
  side by side, and under an anchor with one region reversed.

## Consequences

- A record or block across two anchor regions drawn opposite ways takes one
  color, that of its longer piece, though the other piece is drawn the other way.
- A lane inverted across the whole window, as *E. coli* IAI39 is at the *yih*
  genes, has ribbons in the same-direction color. Its chip is what says so.
- Pinning a lane unflipped turns its ribbons blue, and crosses them.
