---
name: browser-goldens-that-may-hide-regressions
description: "webgl and webgpu browser goldens older than the app. The canvas2d ones were swept and ruled on at 2027-01-02: every test passes."
metadata:
  area: browser-tests
  category: ready
  order: 4
  first_move: "ask Colin for the laptop's display, then run `node browser-tests/runner.ts --backend=webgpu` over the two inversion and long-read suites and read each `.diff-visual.png`"
---

# Browser goldens that may hide regressions

No CI runs the goldens. The canvas2d sweep of 2027-01-02 passes all 249 tests
after 71 goldens were retaken, each difference traced to a change made on
purpose. What is left:

- **webgpu, stale since the arc strip and band chips**:
  `alignments-long-reads-sv-linked`, `inversion-pbsim-linked` and
  `inversion-simple-bam-linked`. webgpu goldens shoot in a headed Firefox Nightly
  on the laptop's display, which needs Colin's OK.
- **webgl, stale in the inversion suite**: `simple inversion BAM rendering` differs
  by 44% on 2026-12-27, and the two `coverage-only` goldens are from August, where
  the canvas2d copies of all three are current.
