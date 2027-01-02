---
status: Accepted
summary: "A multi-way lane pair marks an alignment whose other end is out of view with a tick in its ribbon's color, where the ribbons are colored by a declared category and the ticks cover at most a quarter of the edge"
---

# ADR-310: A lane marks an alignment's off-screen end in its category color

## Status

Accepted (2027-01-01).

## Context

A ribbon needs both its ends in view. On Arabidopsis Chr4:1-6,000,000, SyRI calls
53 translocations and duplications between Col-0 and five accessions, and 41 of
them have their other end on another chromosome. The multi-row track above the
lanes showed all 53, and the lanes showed nothing for the 41.

The display ticked unmatched genes for gene-pair sources alone, because an
alignment source's ticks tile into bars
([ADR-138](adr-138-aligned-bp-ranks-and-gates-the-off-screen-mate-marks.md) has
the linear view's gate for the same problem).

## Decision

- **Only ribbons colored by a category mark** (`isAttributeLabels`). The color is
  what the mark says. Strand and identity are on every alignment, so chains and a
  raw PAF keep an empty edge.
- **A band whose marks would cover over a quarter of its edge draws none.** They
  come back on zooming in.
- **The mark stands on the lane the pair is read from**: the anchor, or the upper
  of two mate lanes. Those records are already fetched. The other edge would need
  a second query per pair.
- **A mark is 12 px tall and at least 2.5 px wide**, against the linear view's
  6 px and 1.5 px in grey, since a narrower one loses its color.
- **`offscreen.show` turns it off**, as on the linear view, along with the
  gene-pair ticks.

## Rejected

| Proposal | Why not |
| --- | --- |
| Ticks on alignments that have a ribbon too | A lone tick then reads the same as a ribbon's end |
| ADR-138's floor of 4 px of aligned sequence per contig | These events are single and short, 1 to 15 kb at 4 kb per pixel, so it drops every mark on the Cvi and Eri band |
| Wider ribbons for short alignments | It overstates their size, and the 41 have no ribbon to widen |
