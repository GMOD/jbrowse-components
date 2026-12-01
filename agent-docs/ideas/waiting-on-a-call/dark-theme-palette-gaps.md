---
name: dark-theme-palette-gaps
description: "One question for Colin: in the dark theme, do the two light grounds that data colors sit on go dark, the variant matrix's reference grey and the score heatmap's white middle? Recommended yes, with every data hue left as it is. Read before proposing a palette merge."
---

# In the dark theme, do the two light data grounds go dark?

- **Variant matrix**: `rowBackground` fills the rows with `REFERENCE_COLOR`
  `#ccc`, so a dark-theme track is a bright block. `UNPHASED_COLOR` black shows
  only because that ground is light (`genotypes.reference.show` takes the fill
  away).
- **Score heatmap**: `WIGGLE_RECT_MIDDLE` is white, so a row near its `origin`
  glares.

**Recommended: yes.** Both are grounds, not categories. A dark value for each,
and a light one for unphased with them, resolved on the main thread. It changes
the dark theme only: no light-theme pixel, no figure, no config slot, so it can
follow 5.0.0. Judge it on two dark captures.

**Recommended: every hue stays one value in both themes**, and nothing merges:

- Strand is red forward and blue reverse already, pale on read bodies
  (`#EC8B8B`, `#8F8FD8`) and saturated on marks (`tomato`, `cornflowerblue`).
  ADR-289 and ADR-295 rest on the read pair.
- Synteny with no color: linear ribbons keep red and dotplots black. Multi-way
  paints strand by default (`RIBBON_IMPLIED_FIELD`).
- The modification and tag colors are conventions from other browsers. Synteny's
  CIGAR colors sit on a band that is light in both themes (`bandGround.ts`).
- The no-value grey is `NO_CATEGORY_COLOR` where a scale paints it. The other
  greys mean other things (a rule, a border, an unlisted base), and merging them
  moves some by 30 L*.
- The pointer reds (current region, guide line, dotplot drag, hovered matrix
  connector, LD ticks) stand out in both themes as they are.
