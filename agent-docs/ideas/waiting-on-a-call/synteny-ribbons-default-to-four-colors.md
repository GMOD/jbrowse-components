---
name: synteny-ribbons-default-to-four-colors
description: An uncolored synteny alignment paints red, grey, steel blue or black depending on the view, so the same PIF changes color when moved between linear synteny, multi-way, chord and dotplot.
---

# Synteny ribbons default to four colors

An uncolored alignment paints red in linear synteny (`DEFAULT_RIBBON_CSS`, the
CIGAR `M`), `rgb(130,130,130)` in multi-way (`RIBBON_GREY`), steel blue in chord
(`DEFAULT_ABGR`) and black in the dotplot. One default from `synteny-core`, read by
all four; the dotplot keeps black only if a capture says so. The call is the color
(red ties to the CIGAR legend, grey reads as uncolored), on captures of one PIF in
each view; uncolored figures reshoot.

The same captures show a related palette problem: in `hs1_mm39_synteny.png`
chromosomes past chr17 take pale tints that nearly vanish at
`encoding.opacity` 0.4, and 0.8 turns the rest heavy.
