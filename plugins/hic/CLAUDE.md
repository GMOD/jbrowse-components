# Hi-C

Statistics match straw and Juicebox; a better one is computed outside and loaded
as a track. Declined on that ground: scaling the between-chromosome average by
the vectors' means, a coarser automatic binsize where the expected count is
under 1, and a pseudocount on each map's average in observed/control (both
counts scale to the geometric-mean depth first instead). Observed/control keeps
a cell either map lists, where Juicebox pairs only the cells both list.

- **Expected values come from the normalization each pair actually got**; a
  chromosome can lack the requested one, whose vector draws a plausible wrong
  ratio.
- Depth is the `ALL`-map total, or the pair's sums where that is missing or
  below its own pair's (hictk 2.1.4 writes 1).
- Requested, resolved and applied normalization are three things. Resolving is a
  pure getter: one that wrote would edit the session on opening a file.
- **An empty binsize list is an error**, or `svgReady` never settles and the
  view's export hangs.
- A reversed region is reflected within its own span in the worker, and two
  different regions are asked for in both orientations (`bothOrientations`),
  since the file stores a contact once.
- Score the domain off finite counts: one Infinity turns every bin's color to
  NaN. The default saturation is an exact quantile; linear buckets drop nearly
  every count into the first.
