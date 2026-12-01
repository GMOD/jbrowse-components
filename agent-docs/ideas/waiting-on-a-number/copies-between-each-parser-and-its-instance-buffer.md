---
name: copies-between-each-parser-and-its-instance-buffer
description: Each gmod parser's output is copied before the GPU instance buffer (alignments' per-event objects, BED's second object, VCF's five objects a variant), and grammar rule 1 refuses any copy the drawing gives no reason for.
---

# Copies between each parser and its instance buffer

[GRAMMAR_OF_GRAPHICS](../../reference/GRAMMAR_OF_GRAPHICS.md) rule 1: any copy
between the parser and the instance buffer needs a reason the drawing gives. Traced
2026-09-23; the ranking is inferred from region sizes. Bench each before landing,
in this order:

- **Alignments**: a `FeatureData` per read and an object per mismatch, gap or
  modification (`features/*/extract.ts`) before typed arrays; per-base modes
  write columns directly.
- **Feature display**: BED spreads into a second object, then a `SimpleFeature`
  (`plugins/bed/src/util.ts`); a layout tree and an object per primitive before
  `packRenderArrays`.
- **Wiggle**: `processFeaturesFromArrays` interleaves positions and copies scores
  (ADR-227 keeps it off the encoder; the mark display reads bbi's arrays, ADR-193).
- **VCF**: five or six objects per variant on the matrix path.
