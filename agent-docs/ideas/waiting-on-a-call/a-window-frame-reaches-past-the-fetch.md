---
name: a-window-frame-reaches-past-the-fetch
description: A `window` step's frame (a smoothed trend, rolling mean or moving average on the mark display) counts rows, so it is cut at the fetch edge and its reach in bases follows the zoom. Read before proposing a trend line or bp-unit frame on wiggle.
---

# A window frame reaches past the fetch

A `window` step's `frame` counts rows over the buffered fetch, so `windowStep.ts`
cuts it at the fetch edge and the first and last rows average fewer. On HG002's
chr15 bedMethyl (94 bp per CpG) a 500-row frame spans ~47 kb each side; a narrower
view averages cut frames at both edges, and a refetch moves the cut, drawn as if
whole.

- **Pad the fetch** by frame times a row-spacing estimate; sparse stretches stay
  short, dense ones overfetch.
- **Mark the cut rows**: write rows held and fade or break the line.
- **Both.** `pathSeries.ts`'s `frameSpanBp` measures the span either needs.

Two more: over a BigWig the same row frame covers more bases each zoom step, so a
frame in bases may be wanted (shoot a phyloP BigWig first); and a trend on the
wiggle display falls under ADR-227's reconsider conditions.
