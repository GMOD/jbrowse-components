---
name: browser-goldens-that-may-hide-regressions
description: Failing canvas2d browser tests whose new capture looks like a regression rather than a stale golden, plus failing asserts. Each needs its owner to rule on the new picture before anyone runs -u.
---

# Browser goldens that may hide regressions

A `node browser-tests/runner.ts --backend=canvas2d` sweep at 2de7afca18 and
9e24a41973 failed the same 37 tests; 20 plain improvements were reshot. Each below
needs its owner's ruling on the new picture before `-u`. Goldens run on no CI, so
re-run first.

Pictures that look wrong:

- `BAM track screenshot`, `color by mapping quality`: reads go to bright yellow.
- `inversion paired BAM coverage-only`, `inversion pbsim coverage-only`: reads
  draw under the coverage.
- `structural variant VCF track renders`: breakend ALT labels gone.
- `assembly aliases VCF track`: variant labels gone.
- `color by identity shows viridis ramp + dismissible legend`: blue-grey with a
  red-to-blue key.
- `MultiBigWig grouped rows, density`: rows lose their colors.
- `SARS-CoV2 demo screenshot`: layout, 100 to 280 px.
- `GFF3 track rendering`: expanded, no labels.
- `can add Linear genome view from menu`: the workspace tab bar is gone.
- `volvox inversion breakpoint split view`: 30% against 10%, not looked at.

Asserts that fail:

- `interchromosomal arcs (both feet displayed)`: `drawnAcross` 0, expected 9.
- `a squeezed fit drops the subfeature labels it shrank`: draws `EDEN.1`.
- `exports SVG with gene track (peptide labels)`, and across an alias: no
  monospace font-family; the alias case misses `originalRefName`.
