---
name: circular-view-open-items
description: "Open circular-view items after the ring, chord and circular-synteny rounds (ADR-177): records under the chord gate that draw nothing, overlay canvases never reaching a ring, zoom rebuilding the ribbon hit cache, the Canvas2D rung's per-frame repaint."
---

# Circular view open items

- **A file under the chord gate still ships records that draw nothing.** The gate
  reads the index's estimate (`installChordFetch`), so a file under 5 MB fetches
  every SNV, which is a chord with one locus: ClinVar on chr22 alone loads about
  100k and draws almost none. The lever is the worker dropping records with no
  other end through ADR-163's `mate` step; it touches the SV inspector's
  `visibleFeatureIds`.
- **Overlay layers never reach a ring**, which samples one canvas per strip
  (`ringStripCanvas`): density band, indel glyphs, labels, MAF overlays.
- **A zoom rebuilds the ribbon hit cache** (`ribbonHitTest`), where a rotation
  keeps it.
- **The Canvas2D rung repaints every frame**, seconds at 67k ribbons.
- **A zoom by the buttons cuts long contig names at the top edge.** It holds the
  rim's top where it was, and the small contigs a zoom brings in (hg19's
  `chr6_ssto_hap7`) have longer names than the margin was fitted to.
