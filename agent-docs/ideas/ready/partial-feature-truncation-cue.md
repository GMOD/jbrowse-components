---
name: partial-feature-truncation-cue
description: NCBI eukaryote GFFs mark truncated annotations with `partial=true` and `start_range`/`end_range`, but JBrowse draws them with an ordinary square cap, so a truncated feature looks complete.
---

# A cue for a partial feature's open end

NCBI eukaryote GFFs mark truncated features with `partial=true` and
`start_range=.,N` / `end_range=N,.`; JBrowse draws an ordinary square cap. Draw a
ragged cap on the end flagged `.` only. A full slice: `RenderFeatureDataRPC`
derives a strand-corrected 2-bit flag, the packed arrays carry it (mind the
byte-offset and UBO layout in `featureGlyphShapes.ts`), a `.slang` glyph and its
Canvas2D twin draw it. Verify on a real partial gene near a contig edge first.
