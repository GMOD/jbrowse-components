---
name: an-insertion-between-reference-bases-in-a-taf-has-no-hover
description: "A TAF block spanning no reference base draws its insertion marker, but hovering or clicking it finds nothing, and a real deletion ending at that block goes undrawn; look at every block touching the anchor."
---

# An insertion between reference bases in a TAF has no hover

A TAF run of insertion columns can be a block of its own with no reference
base, which `blockOverlaps` keeps. Two readers of the blocks miss it:

- `describeInsertion` (`findRowHover.ts`) looks its blocks up by base, which
  never answers a zero-width one, so the marker has no hover or click. Run:
  blocks `[100,102] [102,102] [102,104]` draw two markers at 102 and only the
  one in a based block answers. Have it read every block touching the anchor.
- `rowFlankOf` (`rowFlank.ts`) takes the block as the neighbour, finds no
  reference column in it, and calls the gap beside it unbounded, so a deletion
  ending there is not drawn. Read, not run. Step over zero-width neighbours.

Probably rare: none of the repo's TAF files holds such a block, about 65,000
blocks in `chrI.taf.gz` included.
