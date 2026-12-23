---
name: exported-section-names-stand-over-the-separators
description: "An SVG export draws its region separators over section names, MAF band titles and the pileup-cut caption, which the screen lifts above them; the axis is already clear."
---

# Exported section names still have separators through them

On screen every one of these stands above the region separators (`FixedChrome`).
In an export `SVGTracks.tsx` draws the separators over the display's body, then
the axis (`SvgYAxis`) and the key, but `GroupLabelBoxes` (alignments, features,
variants, marks), `SvgMafBandLabels` and the pileup-cut caption are part of the
body. It shows only where a separator falls within the first hundred px or so, a
first region that narrow. Reproduced for a faceted mark track whose first region
is 20 px wide.

The way in: the export's fixed text as something the view draws after its
separators, as the axis and key are, so each display states its section names
once for the chips and the export both. That is a getter on four displays, so
wait for a figure that needs it.
