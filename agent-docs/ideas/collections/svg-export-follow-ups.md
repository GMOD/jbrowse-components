---
name: svg-export-follow-ups
description: "SVG export leftovers from the 2026-11 audit: sans-serif pileup label fits, labels cut at a scrolled track's top, a dotplot corner label, duplicated breakpoint values, thin golden coverage, circular callout text, raster rings, growing jbrowse-img pileups, the pinned-highlight box."
---

# SVG export follow-ups

Small, independent gaps from the 2026-11 export audit.

- **Pileup label fits are measured in sans-serif** (`labelFont`,
  `alignments-core/src/labelConstants.ts`) while text exports in the export's
  font. Only monospace differs, and the fade's slack covers it.
- **A feature label can be cut at a scrolled track's top**: `exactCullBand`
  admits one from just above. The records band (`paintFeatureBand.ts`) does not
  go through `labelsWithinEdges`.
- **A dotplot axis label pinned at the viewport corner sits beside a tick**
  (the rotated `ctgA` in the dotplot snapshot).
- **The breakpoint plugin copies two display-kit values** (`overlayLevel` spells
  `exportedHeight`, `CONNECTION_KEY_INSET` copies `GUTTER_INSET`); it needs the
  dependency and an exported inset.
- **Goldens are thin where the export is intricate**: no grouped sections, read
  arcs, junctions, methylation, multi-way synteny, LD with an index SNP, circular
  key, or ring.
- **Callout text is not in the circular figure's gutter** (`ringCallouts.ts`,
  `fitLayout`), so a long name clips in a square export.
- **A ring always exports as raster** (`ringSvg.tsx`) and the dialog does not say
  so.
- **Check `RenderErrorSources`' comment** (`jbrowse-img/src/renderRegion.ts`):
  `CircularView.error` may fold assembly errors in already.
- **Colored indels have no key** on screen or in an export: they are opt-in
  (ADR-277), and `hasColorKey(undefined)` is false so a constant color gets no
  chip (3f0c2e0c2a). Keying them moves ggjbrowse's legend.
- **`jbrowse-img` could default `heightMode: 'grow'`** without `sortAt`.
- **The pinned-highlight box** (`featureHighlightInk.ts`) stays at a label's
  original position when the export moved it.
