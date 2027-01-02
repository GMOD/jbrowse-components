---
name: browser-goldens-that-may-hide-regressions
description: "webgl and webgpu browser goldens older than the app. canvas2d passes everywhere, and the alignments and inversion suites are current on all three backends at 2027-01-02; the other suites' GPU goldens are unswept."
metadata:
  area: browser-tests
  category: ready
  order: 4
  first_move: "run `node browser-tests/runner.ts --backend=webgl` from `products/jbrowse-web`, and compare each capture that fails with the canvas2d golden of the same name"
---

# Browser goldens that may hide regressions

No CI runs the goldens. The canvas2d sweep of 2027-01-02 passes all 249 tests
after 71 goldens were retaken, each difference traced to a change made on
purpose. The alignments suites and `Long Reads and Inversions` were then retaken
on webgl and webgpu, where 16 of 31 webgpu tests had failed, and every new
capture was compared with its canvas2d golden.

What is left is **every other suite on webgl and webgpu**, not run since the app
moved on. Expect most of them to be stale the same way.

- webgpu shoots in a headed Firefox Nightly on the laptop's display, which needs
  Colin's OK.
- Alignments differ from canvas2d by up to 10% on dense zoomed-out views, hard
  bar tops and read ends, by design (ADR-283).
- A full-page golden passes at 10%, so a green run can keep an old toolbar:
  `-u` and read what it writes.
