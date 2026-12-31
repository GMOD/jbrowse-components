---
name: linear-read-vs-ref-draws-wrong-ends-and-grey-mapq
description: "Linear read vs ref draws a supplementary segment's breakpoint off by the indel minimap2 lumps at the end of an SA CIGAR (73 bp in one read), and coloring its ribbons by mapping quality paints grey, since its features do not carry `mappingQual`."
---

# Two wrong pictures in linear read vs ref

Both are in `buildReadVsRefFeatures` (`packages/cigar-utils`), which the dotplot
version shares. Reproduced on COLO829 read `577825b7` near chr3:25,359,000 in the
`cancer_sv` demo.

## A breakpoint is drawn off by a lumped indel

minimap2 and pbmm2 write an SA entry's CIGAR as one match and at most one indel,
the net of all of them, beside the clip: `6990S17426M73D32494S` where the
record's own largest indel is 8 bp. The ribbon then stops at chr3:25,359,495
where the validated call has 25,359,568. The error is always at the breakpoint.
In that demo's reads, 83 of 370 SA entries carry a lumped indel of 20 bp or
more, each larger than any indel in the record it stands for.

**Fix:** give a segment read from an SA tag no CIGAR where its CIGAR ends in an
indel, ignoring the clip (`/[ID](\d+[SH])?$/`), so it draws as a plain block
between its true ends. The rule cleared every lumped entry among 436 and matched
none of 525 records' own CIGARs. Drawing the block without a CIGAR was tried in
the app on this read and put the end at 25,359,568; the rule itself was not.

- **Clear it after `totalLength` is computed.** For a supplementary record that
  length comes from the first SA entry's CIGAR, and an empty string gives a read
  of length zero.
- **Do not clear every SA CIGAR.** NGMLR writes the full one (41 of 41 entries at
  a SKBR3 locus), and a 5 kb deletion inside such a segment would vanish.
- **What stays wrong:** the middle of a segment whose lumped indel stands for a
  real large one, by up to 2 kb for a 5 kb deletion. Fetching each supplementary
  record at its locus would fix that too; `fetchPrimaryAlignment` already makes
  that kind of fetch. bwa's SA format was not checked.

[small-fixes-in-modification-and-split-read-parsing](small-fixes-in-modification-and-split-read-parsing.md)
moves the SA decoders together; do this in whichever lands second.

## Color by mapping quality paints grey

The synteny colors read `mappingQual` (`attributeOf` in
`synteny-core/src/colorRamps.ts`). Here the primary carries `score` and the
other segments `mapq`, so every ribbon paints as having no value under a mapping
quality key. Set `mappingQual` on each segment, omitted for 255 as the
comparative adapters do. Tried in the app by editing the features: the ribbons
paint.
