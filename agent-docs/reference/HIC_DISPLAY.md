---
name: hic-display
description: Which Hi-C statistics does JBrowse compute, which departures from straw and Juicebox were declined, and which rules of the request, packing and color fail silently? Read before touching plugins/hic.
audience: internal
kind: spec
---

# The Hi-C display

## Statistics match straw and Juicebox

JBrowse draws the view; a better statistic is computed outside it and loaded as
a track. Declined on that ground:

- **Scaling the between-chromosome average by the two vectors' means.** On
  ENCODE's ENCFF053VBX at 1 Mb, a pair's mean normalized count over that average
  is 0.345 for chr8–chr9 and 0.59 for chr1–chr2 under VC, and 0.95–0.96 under
  SCALE, so a VC view between chromosomes reads off 1, as it does in Juicebox.
- **A coarser automatic binsize where the expected count per cell falls below
  1.** On hg19 GM12878 chr8 at 5 kb, from 1 Mb out, 4–27% of cells are listed
  and every listed one reads above 1. Juicebox's zoom ignores expected counts
  too; Resolution steps coarser.
- **A pseudocount added to each map's average**, `(obs + 1) / (avg + 1)`, in
  observed/control. Under one contact per bin pair the 1 swamps the average and
  depth drops out: K562 over the deeper GM12878 drew depleted everywhere but its
  amplicons. Both counts are scaled to the libraries' geometric-mean depth
  before the pseudocount instead.

Observed/control departs from Juicebox on purpose: it keeps a cell either map
lists, where Juicebox pairs only the cells both list and so drops the contacts
a condition lost. A one-sided cell the other file's normalization masks is
dropped, since a masked bin read as 0 paints a huge ratio (`joinControl.ts`).

- **Expected values come from the normalization each pair actually got.** A
  chromosome can lack one the rest of the file has, and the requested one's
  vector draws a plausible wrong ratio.
- **Depth is each file's `ALL`-map total**, or the pair's sums where that total
  is missing or below its own pair's sum; hictk 2.1.4 writes 1 there.

## Rules that fail silently

- **What was requested, resolved and applied are three normalizations.** Vectors
  are stored per type, chromosome, unit and binsize. The menu ticks the applied
  one, and resolving is a pure getter: a resolver that wrote would edit the
  session on opening a file that lacks the selection.
- **The binsize override is an offset from the automatic pick**, so it follows
  zoom rather than pinning the finest matrix at whole-genome scale.
- **An empty binsize list is an error.** The fetch is gated on it, so without
  one the display sits on the scrim and `svgReady` never settles, hanging the
  view's export.
- **A reversed region is reflected within its own span in the worker.** One
  linear map cannot express a mixed-orientation axis.
- **Two different regions are asked for in both orientations**
  (`bothOrientations`): where they overlap, a contact belongs at both `(x, y)`
  and `(y, x)`, and the file stores it once.
- **The domain is scored off finite counts.** A tiny normalization divisor gives
  Infinity, which turns every bin's color into NaN.
- **The default saturation is an exact quantile**, by selection: linear
  histogram buckets drop nearly every count into the first one.
- **The invisibility cutoff is exported from the shader**, so the bins missing
  on screen are the bins missing from the export.
- **A control whose shared chromosomes mostly differ in length is refused**
  (`controlChromosomes.ts`), since two builds share names and not coordinates.
