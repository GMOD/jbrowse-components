---
name: the-coverage-bar-counts-secondary-alignments-without-marking-them
description: The pileup now tints secondary alignments and stacks them below, but the coverage bar still counts them unmarked; in one HG002 ONT repeat it reads 800 where primary and supplementary reads give 260. Mark their share with a cap that reuses the bar pass, add a Group by dimension, or leave the hover to say it?
---

# The coverage bar counts secondary alignments without marking them

[ADR-291](../../architecture-decision-records/adr-291-a-secondary-alignment-draws-as-one.md)
tints a secondary alignment and lays it out below the primary and supplementary
reads. The coverage bar still counts it. At HG002 ONT chr17:43,250,000-43,266,000
the bar reads about 800 where the primary and supplementary records give about
260, the visible rows are primary reads, and the coverage hover's "Secondary"
row is the only place the split is written.

Secondary depth differs from a strand or haplotype split. Those divide one true
depth into groups, which **Group by** already compares, each section with a
coverage band of the section's reads. A secondary alignment counts a read a
second time, so the depth without them is the one `samtools depth` reports.

## The call

- **A cap that reuses the bar pass.** Where a region has secondary alignments,
  draw the total-depth bars in the cap color and a second bar buffer, the depth
  without secondaries, in the coverage grey over them. Both buffers use the
  bars' own binning and the bar shader, so the cap needs no pyramid, no level
  uniform and no flag: a modification layer covers the cap by drawing after it,
  and the MAF display, which ships no second buffer, is untouched. Estimated at
  about 150 lines against the 600 of the version below. Unbuilt, and it has no
  line at the boundary, so it needs a render at RNU2 and at RHD before a
  ruling.
- **A `secondary` Group by dimension.** Two sections, each with a coverage band
  of the section's reads. It compares the two and gives no default cue. A read
  dimension touches about eight files (`facetLabels.ts`, `readFieldLevels.ts`,
  `groupFeatures.ts` and the filter and type lists).
- **Leave it.** The hover row and the key stay the only cues.

## What was built and left off main

`worktree-agent-abc861b22ee95ff88` (`f4bb07ccc5`) draws a blue-grey cap over a
1.25 px slate line at the depth without secondaries, the pair Colin picked from
renders on 2026-11-27. It packs a power-of-two pyramid of runs in the worker so
the line is one value per bin of one to two pixels, and draws it with two new
shaders. A review found the layout and depths correct and three small defects:
the Canvas2D cap sat 0.8 px right of its bars on a flipped region, the cap
overhung a shorter neighbouring bar by about half a pixel between power-of-two
zooms, and the shared band state gained a `showSecondaryCap` flag the MAF
display had to set. `worktree-agent-ab64587b68c771510` (`5ab89eea42`) holds the
earlier coverage marks V1 to V9.
