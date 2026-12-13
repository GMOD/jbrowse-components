---
name: browser-goldens-that-may-hide-regressions
description: "Failing canvas2d browser tests from a 2026-10-25 sweep whose new capture may be a regression. Re-run the sweep once at the release candidate and rule on what still fails, before anyone runs -u."
metadata:
  area: browser-tests
  category: ready
  order: 2
  first_move: "on the release candidate, run `node browser-tests/runner.ts --backend=canvas2d` from `products/jbrowse-web` and read each listed test's `.diff-visual.png` first"
---

# Browser goldens that may hide regressions

A `node browser-tests/runner.ts --backend=canvas2d` sweep at 9e24a41973
(2026-10-25) left these failing. No CI runs the goldens, and the list is too old
to rule on. **The release candidate is the moment. Re-run the sweep once on
it, look at these first, then `-u` the rest and delete this.**

- Pictures: `inversion paired BAM coverage-only` and `inversion pbsim
  coverage-only` (reads under the coverage), `structural variant VCF track
  renders` (no breakend ALT labels), `assembly aliases VCF track` (no labels),
  `MultiBigWig grouped rows, density` (rows lose their colors), `GFF3 track
  rendering` (expanded, no labels), `SARS-CoV2 demo screenshot` (100 to 280 px),
  `volvox inversion breakpoint split view` (not looked at).
- Asserts: `interchromosomal arcs (both feet displayed)` (`drawnAcross` 0, not 9),
  `a squeezed fit drops the subfeature labels it shrank` (its own comment says the
  premise is unproven), `exports SVG with gene track (peptide labels)` and its
  alias twin (no monospace text).
- Explained by a decision, so `-u`: `color by mapping quality` (MAPQ 30+ is
  cividis's yellow end), `color by identity shows viridis ramp` (red-grey-blue
  now, and the name is stale), `can add Linear genome view from menu` (ADR-213
  hides a lone tab's strip).
- webgpu, stale since the arc strip and band chips: `alignments-long-reads-sv-linked`,
  `inversion-pbsim-linked` and `inversion-simple-bam-linked`, whose canvas2d
  and webgl copies are current (`4791785c6c`, `7828e08a08`). webgpu goldens
  shoot in a headed Firefox Nightly on the laptop's display, which needs
  Colin's OK.
