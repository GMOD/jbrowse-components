---
name: cigar-indel-pairing-follows-the-cigar-not-pixels
description: visitCigarPairedIndelSegments pairs rendered segments greedily, so a sub-pixel partner lets a D pair with the next gap's I and leaves a 62 Mbp deletion lone in Colored mode and the dotplot. Pair adjacent D/I ops in the CIGAR instead.
---

# CIGAR indel pairing follows the CIGAR, not pixels

ADR-275 pairs a D and an I only when both are rendered, and
`visitCigarPairedIndelSegments` bridges sub-pixel matches, so a sub-pixel partner
lets a D pair with the next gap's I. On `hs1ToMm39.over.chain.pif.gz` chrX
(`21851I 4470494D ~31 kb M 209565I 62459961D`) a 62 Mbp deletion is left lone;
650 of the file's 662 gaps of 100 kb or more have both sides nonzero. Since
ADR-277 it shows in Colored indels and the dotplot.

- Treat a maximal run of adjacent D and I as one segment in
  `visitCigarRenderedSegments`: unaligned when it holds both, rendered when either
  side reaches a pixel.
- Keep `coarseCigar.ts` from folding a kept indel's partner away, or the coarse
  tier still draws the lone D; that rebuilds the hosted PIFs' `cr:Z:`.
- Pin this op sequence at both zooms and tiers.
