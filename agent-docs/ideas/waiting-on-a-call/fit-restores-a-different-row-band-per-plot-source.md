---
name: fit-restores-a-different-row-band-per-plot-source
description: "Row height ▸ Fit puts back the band the base config states, so the same visible plot loses its row gaps under Fit when the display wrote it as a delta and keeps them when an admin wrote it in config.json. Making it consistent changes a default look."
---

# Fit restores a different row band per plot source

`baseRowProportion` (`markConfigViews.ts:171`) reads `baseDisplayConfig`, which
is the config.json entry or the one the session added the track with — never a
`trackConfigDeltas` write — and falls back to `DEFAULT_HEIGHT_BAND` (1) when
that entry names no `marks`. Row height ▸ Fit then writes that band
(`rowHeightMenu.ts:103`), so:

- a plot the display worked out by itself, or one written through "Edit
  marks...", is a delta carrying `band: 0.8` (`NORMAL_ROW_PROPORTION`), and
  Normal → Fit raises it to 1, closing the gaps between rows;
- the identical plot stated in config.json comes back to 0.8, gaps and all.

Reading the base is the house pattern for a *reset* (`packages/tree-sidebar/CLAUDE.md`),
and ac8d87061c added this so that Fit would undo a preset's thinning rather than
leave the rows thin with gaps. What it did not intend is the same visible plot
behaving two ways.

**The call:** what should Fit's band be? Two coherent answers.

- **Fit always fills its band**, and a config-stated band is honoured only while
  no preset is in effect. Consistent, and it drops the preset sniff
  (`rowHeightMenu.ts:103` value-compares `rowStep` and `rowProportion` to guess
  whether the reader picked a preset) along with the `baseDisplayConfig` read.
  It changes the picture for anyone who hand-wrote `height.band` and then picks
  Fit.
- **The band belongs to the plot, not the preset**, so a preset never writes it
  and Fit never restores it. Fit then leaves the gaps a Normal preset made,
  which is the complaint ac8d87061c fixed.

Either way the band and the row step want to be one coupled axis, which
`rows.step`'s own JSDoc already calls them.

What a decision needs: a spliced feature track at Normal and at Fit, before and
after, on one locus.
