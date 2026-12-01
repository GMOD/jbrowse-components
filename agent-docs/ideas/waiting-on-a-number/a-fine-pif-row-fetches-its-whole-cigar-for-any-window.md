---
name: a-fine-pif-row-fetches-its-whole-cigar-for-any-window
description: tabix returns whole lines, so a 10 kb window inside a chain-scale PIF alignment downloads and parses the row's multi-MB CIGAR. Splitting fine rows at large gaps in `make-pif`, or a CIGAR sidecar, fixes it; time a zoomed-in fine view first.
---

# A fine PIF row fetches its whole CIGAR for any window

tabix returns whole lines, so a 10 kb window inside a chain-scale block downloads
and parses a multi-MB CIGAR, clipped only after
(`executeSyntenyFeaturesAndPositions.ts`). At TP53 the hosted hg38 liftOver star
reads 0.7-0.78 MB per lane for a 300 kb window. Split fine rows at large gaps in
`make-pif`, or store the CIGAR in an offset-addressed sidecar.
[synteny-snps-from-sequence-at-base-zoom](../ready/synteny-snps-from-sequence-at-base-zoom.md)
sits on top.

**The number**: the zoomed-in case of
[time-a-two-tier-pif-to-settled-in-a-browser](time-a-two-tier-pif-to-settled-in-a-browser.md);
if parse is small beside the round trip, splitting buys little.
