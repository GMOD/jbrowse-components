---
name: a-window-frame-reaches-past-the-fetch
description: A `window` step's frame (a moving average on the mark display) counts rows, so the fetch edge cuts it in a view under twice its span. Ruled build, padding the fetch by the held rows' frame span. Read before proposing a bp-unit frame on wiggle.
---

# A window frame reaches past the fetch

A `window` step's `frame` counts rows over the buffered fetch, so `windowStep.ts`
cuts it at the fetch edge and the first and last rows average fewer. On HG002's
chr15 bedMethyl (94 bp per CpG) a 500-row frame spans ~47 kb each side; a narrower
view averages cut frames at both edges, and a refetch moves the cut, drawn as if
whole. The fetch buffer is half the view width (`regionHost.ts`), so the cut
reaches the screen only in a view narrower than about twice the frame's span.
Trigger: the methylation tutorial's 50-row frame (`frame: [-50, 50]`, ~4.7 kb
each side at 94 bp per CpG), panned at under about 9.4 kb.

**Ruling: pad the fetch, and leave the line as it is drawn.**

- **The pad comes from the rows held.** Measure the window step's frame span
  over the held rows, as `pathSeries.ts`'s private `frameSpanBp` does for a path
  layer, and keep it on the model. `fetchNeeded` reads it untracked, never
  through `rpcProps()`, so the pad does not enter the fetch key. A refetch
  widens each needed region by it on both sides, inside its displayed region,
  as `binnedFetchRegions` (`markRequest.ts`) already widens a fetch to the
  widest bin edge. Row spacing in a per-site file does not change
  with zoom, so the held span carries to the next fetch; a first fetch has
  none and stays unpadded, as today.
- **Why not mark the cut rows**: fading or breaking the line changes what
  every windowed track shows at its edges, a visible change the pad does not
  need. If a first fetch's cut edge still reads wrong after the pad lands, that
  is a call for Colin then.
- Pin it with a test that the rows a padded fetch draws inside the view
  average whole frames.

Not part of this: a frame in bases, wanted because over a BigWig the same row
frame covers more bases each zoom step (a new spelling, so shoot a phyloP
BigWig first); and a trend on the wiggle display, which falls under ADR-227's
reconsider conditions.
