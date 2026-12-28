---
name: browser-goldens-that-may-hide-regressions
description: "Canvas2d browser tests that failed a 2026-10-25 sweep and have not been ruled on, and webgl and webgpu goldens that are older than the app. Re-run the sweep once at the release candidate and rule on what still fails, before anyone runs -u."
metadata:
  area: browser-tests
  category: ready
  order: 4
  first_move: "on the release candidate, run `node browser-tests/runner.ts --backend=canvas2d` from `products/jbrowse-web` and read each listed test's `.diff-visual.png` first"
---

# Browser goldens that may hide regressions

No CI runs the goldens. A `node browser-tests/runner.ts --backend=canvas2d` sweep
at 9e24a41973 (2026-10-25) left a list failing, and what is below has not been
ruled on since. **Re-run the sweep once on the release candidate, look at these
first, then `-u` the rest and delete this.**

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
- **webgl, stale in the inversion suite**: `simple inversion BAM rendering` differs
  by 44% on 2026-12-27, and the two `coverage-only` goldens are from August, where
  the canvas2d copies of all three are current.
