---
name: review-the-mark-display-fixes
description: "What is left of the checks on the mark display fixes of 2026-12-24: the quantitative display still cuts points and lines at its axis ends."
metadata:
  area: mark-display
  category: ready
  order: 5
  first_move: "read ADR-227, then inset a line's and a point's band in `wiggleCommon.slang` and its Canvas2D twin"
---

# Review the mark display fixes

The commits are `7868256472..428e9cc4df`. Delete each part as it is ruled on.

## Points and lines cut at the quantitative display's axis ends

The mark display had the same fault. ADR-227 keeps the quantitative display's
shapes apart, so read that first.
