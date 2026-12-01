---
name: reference-aware-clipped-bases
description: Shown soft clips paint every base, so a tail matching the reference past a breakpoint looks as loud as one that does not. Giving the clip layer the mismatch layer's filter and opacity would quiet it; measure how much clipped sequence matches first.
---

# Reference-aware clipped bases

**Show soft clipping** paints every clipped base, so a tail matching the reference
(repeat, microhomology) is as loud as a novel junction. Give the softclips layer
the mismatch layer's filter and quality opacity (no per-mark `layers`, ADR-149),
replacing today's drawing.

- Bases stay in the softclip arrays, or they enter SNP coverage and the fade.
- `buildArrays.ts`'s clamp makes the reference needed exactly `region`.
- Matching bases need a body tint distinct from aligned body; hit testing uses the
  clip span.
- Tests: soft-masked reference, no reference (paint all), missing qualities.

**The number**: the share of clipped bases at real breakpoints matching the
reference where drawn, short and long reads. Near zero quiets nothing.
