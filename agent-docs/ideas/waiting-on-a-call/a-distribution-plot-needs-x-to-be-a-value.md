---
name: a-distribution-plot-needs-x-to-be-a-value
description: Nothing draws a distribution such as insert size, because every x in the tree is genomic bp; the gap is one coordinate host whose x is a value, and three distributions wait on it.
---

# A distribution plot needs x to be a value

Every x in the tree is genomic bp, so nothing draws a distribution. Colin asked
2026-09-25 whether the dotplot could take values on its axes. `encoding.y`
(ADR-142), the read cloud's |TLEN| y, the `bin` and `aggregate` steps and the
affine projection all exist. Missing is one coordinate host whose x is a value:

- **The x lane is genomic**: `encodeFeatures` packs `x`/`x2` as `Uint32Array` bp
  and `hitIndexOf` indexes them (`markEncoding.ts`).
- **A view's axis is a region list**: `RegionHost` derives ticks and fetch from
  regions, and a value axis has neither.

It would draw insert size first (the worker holds the sorted array), then a
wiggle's score distribution, then an SV callset's sizes
([sv-size-ring](sv-size-ring.md)). Each is small once a host exists; none
justifies it alone.

Dropped: a mode of the dotplot (assembly names, reorder, diagonalize and the
import form are meaningless on a value axis; Colin: the dotplot is obscure) and a
plot tab on the spreadsheet view (Colin: not interested).

**The call**: whether a distribution earns a host, and where it lives.
