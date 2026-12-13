---
name: a-karyotype-view-stacks-the-chromosomes-with-tracks
description: A karyotype view draws each chromosome as a banded row with linear tracks along it, a second coordinate stage beside the circular view, and lends its ideogram to the LGV import form; waits on splitting the strip past the 8192 px backing store.
---

# A karyotype view stacks the chromosomes, with tracks

Every assembled molecule as a banded row with linear tracks along it
(karyoploteR `plot.type = 1`); a click or drag opens an LGV, and the LGV import
form shows the same ideogram as a picker. The picker alone was the first version,
but the data on it (GWAS, CNV, density across chromosomes) is the reason.

- Rows are `assembly.wholeGenomeRegions` where sequence roles name molecules, so
  a 3,000-scaffold assembly keeps today's form. Bands are the assembly's
  cytobands, already loaded; they also open as a feature track colored by
  `gieStain` (`cytobandTrack.ts`), so a row's bands can be that track rather
  than a painter lifted out of `Cytobands.tsx`.
- Tracks: a `RegionHost` with a block per chromosome, as the circular view's strip
  (ADR-119), each stretch translated to its row; pointer maps as `ringHit` does.

**The number**: the strip spans every row end to end, 12.4 rows on hg38, so a 1200
px row needs ~15,000 CSS px against `MAX_CANVAS_DIM_PX` 8192, half resolution at
dpr 1. Spike whether one display's strip splits across canvases unseen; if not,
measure how wiggle and density read blurred. Open: compact track heights; vertical
chromosomes need a rotation.
