---
name: browser-goldens-that-may-hide-regressions
description: "Canvas2d browser tests that failed a 2026-10-25 sweep and have not been ruled on, and two coverage-only goldens retaken with reads in them. Rule on the two, then re-run the sweep once at the release candidate, before anyone runs -u."
metadata:
  area: browser-tests
  category: ready
  order: 4
  first_move: "decide whether a display as tall as its coverage band should draw reads, which the two `coverage-only` tests in `suites/long-reads-inversions.ts` now do; then run `node browser-tests/runner.ts --backend=canvas2d` from `products/jbrowse-web` on the release candidate"
---

# Browser goldens that may hide regressions

No CI runs the goldens. A `node browser-tests/runner.ts --backend=canvas2d` sweep
at 9e24a41973 (2026-10-25) left a list failing, and what is below has not been
ruled on since. **Re-run the sweep once on the release candidate, look at these
first, then `-u` the rest and delete this.**

- **Retaken without a ruling.** `inversion paired BAM coverage-only` and
  `inversion pbsim coverage-only` set `height: 45` and `coverage.height: 45`. The
  goldens published in `393c93aabe` show a Pileup band under a coverage band
  about half that tall. Either the layout should give coverage all 45 px, or the
  tests should set `pileup: { show: false }`, and the goldens are retaken.
- **Golden older than the sweep**: `assembly aliases VCF track` (the sweep drew no
  labels), `MultiBigWig grouped rows, density` (rows lost their colors), `GFF3
  track rendering` (expanded, no labels), `SARS-CoV2 demo screenshot` (100 to
  280 px).
- **Assert**: `a squeezed fit drops the subfeature labels it shrank`, whose own
  comment says the premise is unproven.
- **webgpu, stale since the arc strip and band chips**:
  `alignments-long-reads-sv-linked`, `inversion-pbsim-linked` and
  `inversion-simple-bam-linked`. webgpu goldens shoot in a headed Firefox Nightly
  on the laptop's display, which needs Colin's OK.
