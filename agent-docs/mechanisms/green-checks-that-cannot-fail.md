---
name: green-checks-that-cannot-fail
description: Eight checks in this repo passed for structural reasons rather than real ones, each caught by sabotaging the code it names. Read before trusting a green check as an oracle.
---

# Green checks that could not have failed

In each case something between the assertion and the code supplied the property
being asserted. Reading the check found none of them; sabotaging the code it
names and watching for red found all eight.

- **A compiler stood in for the memoization.** React Compiler runs in the test
  build and not in `build:esm`, so deleting a `memo` stays green. `NO_RC=1` or
  `pnpm test-ci-no-react-compiler` sees it.
- **A census looked only while the page was quiet.** The bring-your-own site's
  `smoke.mjs` counted Material UI elements at rest, so a progress bar that
  exists only during a fetch was never counted. It samples from before the
  page's own scripts, at rest, and after a hover sweep.
- **Fourteen identical copies, all wrong.** A drift check over copied example
  blocks verifies agreement, never correctness. `check-duplication.mjs` also
  asks whether a copy omits half of a contract the library publishes.
- **A branch every page rendered and none could reach.** Every example passed an
  initial location, so the "nothing has navigated the view" arm had no demo.
  Grep for an input that produces a case before calling it demonstrated.
- **A geometry sweep modelled the ideal shape.** `syntenyFillPad.test.ts` swept
  the ribbon while the shader emits rows a pixel past it, and the outer
  antialiasing was lost. Build a geometry check from the vertex expressions.
- **An oracle named by filename.** The `derivedRegionTooLarge.test.ts` files
  read as tests of the property they name; with `regionHasData` sabotaged to `true`,
  MAF's file stayed green across 763 tests. A filename is a lead until a
  sabotage reddens it.
- **A parity test sampled where both sides agree.** `bpAtPx` and
  `basePaintedAt` differ only where x is whole, so a broad sweep of cell
  interiors sees nothing. Sample the discontinuity, and check both sides can
  reach it.
- **A runtime swallowed the exception.** MobX reports a throwing reaction
  through `console.error`. The contract gate fails on it, and turning that on
  found reactions throwing twelve hundred times a run, all from one mock that
  resolved `undefined`.
