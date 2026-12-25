---
name: review-the-mark-display-fixes
description: "What is left of the checks on the mark display fixes of 2026-12-24: a link plot's axis on a pan has not been looked at, and the quantitative display still cuts points and lines at its axis ends."
metadata:
  area: mark-display
  category: ready
  order: 5
  first_move: "open a link track with a `y` on a Marks display, pan until one foot of its tallest link leaves the screen, and watch the axis"
---

# Review the mark display fixes

The commits are `7868256472..428e9cc4df`. Delete each part as it is ruled on.

## Look at a link plot with a `y` on a pan

The axis counts a link when either foot is on screen, so it can rescale on a pan
where it did not before.

## Points and lines cut at the quantitative display's axis ends

The mark display had the same fault. ADR-227 keeps the quantitative display's
shapes apart, so read that first.
