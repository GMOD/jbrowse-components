---
name: a-track-grid-of-two-metadata-fields
description: hs1's 190 T2T ENCODE rows are 14 cell lines by 8 antibodies, which a list cannot show. A track selector grid picks tracks by cell, row or column, perhaps colored by signal at the locus. Read before adding a track selector mode.
---

# A track grid of two metadata fields

Proposed 2026-12-22; nothing is built. A third drawing of the track selector's
list beside Tree and Table: two metadata fields as rows and columns, each cell
the tracks holding that pair. An empty cell is an experiment nobody ran.

- **Picking**: a click on a cell, row header or column header shows those
  tracks. `trackTable` already holds the facets and `groupingFields` to choose
  the two fields from ([ADR-271](../../architecture-decision-records/adr-271-the-track-filters-are-chips-the-tree-and-table-share.md)).
- **A third field needs a choice.** Each ENCODE cell holds four `View` values
  (coverage, enrichment, two peak sets), so a facet chip picks which one a
  click shows.
- **A row or column as one multi-row track**: all 11 H3K27ac cell lines as one
  track, through what "Create multi-row track..." does for a selection.
- **Cells colored by signal at the current locus**, so a track is picked by what
  it shows there. Unmeasured: about one bigWig summary read per cell, 58 on hs1.
- **The declarative form comes first**: a session spec naming tracks by query,
  such as `{ where: { Antibody: 'H3K27ac' } }`, which a grid click would write.

It adds no level to the tree, the objection in
[one-track-list-hierarchy-drawn-calmly](one-track-list-hierarchy-drawn-calmly.md).

## How many track lists fill one

Hosted UCSC configs, 2026-12-22:

| Config | Tracks | Sets that form a grid |
| --- | --- | --- |
| hs1 | 628 | 190 ENCODE tracks, `Cell Line` × `Antibody`, 58 of 112 cells filled |
| hg19 | 491 | 50 Denisova tracks, `Subset` × `Frequency`, 50 of 54 cells filled |
| hg38 | 573 | none; its commonest metadata key is on 43 tracks |
| mm39 | 145 | none |

## The call

Whether a mode so few hosted lists fill is worth having, judged from a mockup of
the hs1 set with and without signal color. If the color is slow or says little,
"Filter to tracks like this" in a track's ⋯ menu, setting the chips from that
track's own values, may be enough.
