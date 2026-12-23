---
name: per-base-wall-at-wide-zoom
description: The sub-pixel bin turned `perBaseLetter` into vivid stripes at wide zoom and left one octave of headroom, so a fast zoom-in stripes the wall until the refetch lands. Read before changing `subPixelBinBp`, `pileupCellX` or `pileupCellWidth`.
audience: internal
---

# What a per-base wall should look like at wide zoom

Background and numbers:
[CROSS_BACKEND_GATE](../../reference/CROSS_BACKEND_GATE.md). Two calls,
nothing built.

## Lettering over-states confidence

The sub-pixel bin leaves `perBaseQuality` visually equivalent at every zoom
captured and turns `perBaseLetter` from muddy olive into vivid stripes, nearly
doubling the saturated share.

- **Ship as is.** The status quo.
- **Bin `baseQuality` only** (`paintsEveryBase`). Lettering then has no bound,
  and a force-load runs out of memory.
- **Stop painting lettering above a zoom threshold**, back to the read body.
  Bounds the heap absolutely; the cost is a mode that visibly switches off. The
  declined histogram's numbers are its argument.
- **Declined 2026-09-17: a per-window base histogram blended in a shader.** Mean
  window purity is 0.32-0.43 and under 0.3% of windows pass 0.9, so an honest
  blend is one mud color everywhere; at k = 4 sub-samples the top base is wrong
  57-70% of the time and ΔRGB under 10 needs the full visit. It closes none of
  the 16.39% cross-backend disagreement
  ([CROSS_BACKEND_GATE](../../reference/CROSS_BACKEND_GATE.md)), which is
  geometry.

One gap: the anchored sample can land in a deletion and the window gets no cell,
3.97% of windows at binBp 512.

## The 1 bp cell leaves one octave of headroom

Both backends floor a cell to a hairline (`hairlinePx`, 1 CSS px at dpr 1 and 2,
0.8 at 1.25) and samples sit `binBp` apart, with `binBp <= coarseBpPerPx / 2`. A
multi-octave zoom-in draws stripes for the debounce plus one RPC.

- **A per-instance span, the bin wide, in both cell shaders.** Cells abut at
  every zoom, for quality too. The span is the bin the held data was sampled at,
  not `subPixelBinBp(live bpPerPx)`, so it rides on the upload payload; it widens
  from the anchor `pileupCellX` snaps to, or the mismatch layer drifts off it;
  the Canvas2D `cell` pivot and the hit test's `basePos === startBp` change too.
- **`binBp <= bpPerPx / 4`.** One line, a second octave, half the win.
- **Accept it.**
- Not live `bpPerPx`: each throttled fetch would take the bin of a zoom the
  gesture is passing through.

Gating the per-base modes cross-backend was built and declined: it carried an
18% override.
