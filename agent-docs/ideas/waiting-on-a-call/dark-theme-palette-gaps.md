---
name: dark-theme-palette-gaps
description: Several data color sets (alignments modification fills and tag laps, variant matrix reference cells, the wiggle heatmap midpoint, synteny CIGAR colors) resolve to one light value in both themes, so dark tracks paint light-theme color.
---

# The palette's dark-theme gaps

Sets with one light value and no `dark` counterpart. One question: relight the
set, or declare it a brand and let the surface move.

- **The modification fills and the categorical tag laps** (`palette.ts`,
  `colorTagUtils.ts`): the ML/MM colors are conventions users know from other
  browsers; three tag laps are already relit for distinguishability. Legend
  swatches follow.
- **The variant matrix**: `REFERENCE_COLOR` `#ccc` bright, `UNPHASED_COLOR` black
  invisible on dark.
- **The wiggle heatmap's** `WIGGLE_RECT_MIDDLE` `#ffffff`.
- **Synteny's `defaultCigarColors`**, only if the band ground (light by design,
  `bandGround.ts`) changes.
