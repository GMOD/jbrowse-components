---
name: a-scaled-strokewidth-has-no-key-section
description: "`strokeWidth` is the only scaled channel the key never lists, though the tooltip prints it and the guide's own splice-junction example encodes read count as link width. A width key is a change to how the key looks, which is why this waits."
---

# A scaled strokeWidth has no key section

`ScaledChannel` is `'color' | 'shape'` (`legend.ts:159`), and `CHANNELS` holds
those two, so a mark whose `strokeWidth` maps a field through a scale draws
widths the reader is given no way to read. The channel is not otherwise
forgotten: `MarkTooltip`'s `strokeWidthRow` prints the field and the value on
hover, `markProblems` has rules for it, and the Links section of the mark
display guide encodes a junction's read count as `strokeWidth` with a log range
of `[1, 8]` — the flagship example of the channel.

No ADR or parked idea declines a width key, so this reads as unbuilt rather
than declined.

**Why it waits:** the key is a stack of sections with swatches, and a width key
is three or four strokes at the scale's ends with their values beside them —
a new swatch kind and a new section shape, i.e. a change to what the key looks
like. Vega-Lite and ggplot2 both emit one.

What a decision needs: a picture of the junction track with a width key beside
today's color key, on the same locus.
