---
name: two-color-methylation-composites-by-draw-order-at-wide-zoom
description: At wide zoom a read's two-color methylation calls share pixel columns and composite in draw order, so a column shows the last call painted rather than the read's methylation. Read before binning modification calls or changing their alpha.
audience: internal
---

# Two-color methylation composites by draw order at wide zoom

Calls sharing a pixel column composite src-over in position order at alpha
`min(1, p² + 0.1)` (`buildModificationArrays`), so a column shows the last
confident call painted. On `200x.longread.mod.bam`
(`benches/modPixelCollisions.probe.ts`) the columns mixing two colors are 1.4% at
5 bp/px, 9.1% at 20, 21% at 50 and 36.6% at 100; 20 bp/px is a 40 kb view. The
by-type view mixes none.

**Proposal**: bin each read's calls into `perBaseBinBp` windows in the worker, one
cell per bin carrying mean P(mod), painted on the blue-to-red ramp (by-type in its
color at that alpha).
[per-base-wall-at-wide-zoom](per-base-wall-at-wide-zoom.md)'s objection (four hues
average to mud) does not carry: P(mod) is a scalar whose mean is the read's
methylation fraction.

Deciding it: modifications would join the `perBaseBinBp` fetch key, a refetch per
octave ([PER_BASE_SUBPIXEL_BIN](../../reference/PER_BASE_SUBPIXEL_BIN.md));
`hitTestModification` reports count, mean and span; mod coverage stays per column;
below about 10 bp/px binning loses detail for nothing.
