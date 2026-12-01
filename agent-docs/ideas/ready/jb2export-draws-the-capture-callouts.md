---
name: jb2export-draws-the-capture-callouts
description: jb2export has no callouts; `jb2capture --annotations` does. The LGV export resolves loc, feature, row and dotplot anchors without a browser once the overlay is split into anchor → rect and rect → SVG, shared by both tools.
---

# jb2export draws the capture callouts

**Ruling**: the whole vocabulary through one shared split, so one spec draws the
same callouts in both tools. A subset written straight into the export would ship
in a day and drift.

`jb2capture --annotations` draws over a live page
(`products/jbrowse-capture/src/annotationOverlay.ts`); jb2export draws none.
ADR-262 keeps jb2export on the session path, so the model answers what the DOM
does:

- `loc`: `getHighlightCoords`, offset by the export's `trackBoxOffsets`.
- `feature`: the display's `featuresNamed`, if its `renderDataMap` is what the SVG
  drew (unverified).
- `row`: `rowsTopOffset` and `effectiveRowHeight`, without on-screen scroll.
- `hLoc`/`vLoc`: the dotplot axes' `bpToPx`.
- `selector`, `text`, `residue` and `graphNode` stay capture-only.

The split: anchor → rect per host, then rect → SVG elements as data with text
measured by core's `measureText`, whose Helvetica table over-measures the default
serif, the safe side. It goes in `lgvSvgDocument.tsx` as a `<g>` after
`<SVGViewChrome>` inside the `exportMargin` translate;
`LinearGenomeView-HighlightSVGComponent` is clipped to the tracks and
`wrapSvgExport`'s `Wrapper` is outside the `<svg>`.
