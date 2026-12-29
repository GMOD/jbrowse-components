---
name: identity-coloring-on-a-liftover-pif-measures-gaps
description: A UCSC chain states no mismatches, so Identity coloring on a liftOver PIF paints how gapped a block is. Human against chimp reads 13% at the median. Waits on whether to hide the mode, relabel it, or leave it.
---

# Identity coloring on a liftOver PIF measures gaps

chain2paf writes `num_matches` as the sum of the CIGAR's `M`, mismatches
included, and no `de`, `id`, `=` or `X`. `pafIdentity` falls back to
`num_matches / block_len`, so a chain's identity is the share of it that is not
gap. In the first 3 MB of the hosted hg38ToPanTro6 PIF, 295 blocks over 1 Mb read
0.02% to 98.8%, median 13%. The main chr17 block reads 27%.

`COLOR_MODES` says Identity needs "a CIGAR with =/X or a de tag", but the menu
offers it once any value has loaded (`attributeRanges`), and the columns always
give one. The hover and the feature details state the same number.

**The call**, for after 5.0.0:

- **Hide it** where nothing in the file states a mismatch. Lacking `de`,
  `id` and `=`/`X` is not enough: minimap2 without `-c` writes none of them, and its
  `num_matches` does estimate real matches. A row with a CIGAR whose `num_matches`
  equals its `M` total states no mismatch, or is a perfect match.
- **Relabel it** there, as the share of the block aligned.
- **Leave it**, and say so in the liftOver tracks' descriptions.

Nothing here needs a PIF change or a rebuild. jb2hubs asks for the same gate in
its `synteny-upstream-asks` idea ("Gate colour modes on the data").
