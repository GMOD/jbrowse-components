---
name: a-text-mark-over-a-facet-pileup-labels-the-section-below
description: A `text` mark beside a `rect` in a LinearMarkDisplay whose `facet` runs a `pileup` draws each section's labels one section low, where their halo covers the next section's rects. Seen on the AlphaGenome 2 per-gene effect tracks, which dropped the text mark to ship.
---

# A text mark over a facet pileup labels the section below

A `text` mark beside a `rect` in a LinearMarkDisplay with
`facet: { field: 'cell_type', transform: [{ type: 'pileup' }] }` draws each
section's labels one section low, under the next section's rects (the AlphaGenome
2 per-gene effect track before `00b7b20510`, chr21:38,790,000-39,330,000, seven
sections). The rect lands right, so the text layer's `row` lane, or the table it
is read through, disagrees: `placeTextMarks` (`textMarks.ts`) centres in the band
`rowSlot(row, i, state.rowTable)` names, so likely the section offset is added
twice or a lane index is read section-relative. Done when that config labels each
gene in its own section and the tracks get their text mark back.
