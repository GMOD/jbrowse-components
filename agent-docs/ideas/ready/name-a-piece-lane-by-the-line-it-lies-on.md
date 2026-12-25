---
name: name-a-piece-lane-by-the-line-it-lies-on
description: A piece lane is named by the first base its fetch gave it, so a reload drops its color, label and place in the sort, and hiding one piece hides another of its contig. Three ways to match the name up again each lost a case; matching on where the piece lies against the anchor should lose none.
---

# Name a piece lane by the line it lies on

A piece lane is `{genome}contig[first base]`, and the fetch decides the first
base (`fileUnderPieces`, `copyLane.ts`). Two bugs follow:

- **A reload can name the piece anew**, and `rows.sort`, `rows.colors` and
  `rows.labels` match a name exactly, so the lane loses all three.
- **Hiding or pinning a piece moves to another one.** Those two fall back to the
  piece of the contig with the nearest first base (`nearestPiece`), at any
  distance, so once the hidden piece leaves the view another one disappears.

What was tried in December 2026, each with a case it loses:

- **The nearest piece, for every setting**: colors and labels jump too, on a pan.
- **A saved name within one window of its base**: lost after a zoom in and a
  reload.
- **The stretch each named piece last drew, saved with the display**: a reader
  who hides a haplotype and searches for a gene further along the same alignment
  sees it again, where it stays hidden today.

A name needs to say which alignment it is on, and one base cannot. Save, for
each piece a setting names, the anchor position across from its base and its
strand. A block takes the name when it lies on that line: when its distance from
the base on the lane is about its distance on the anchor. A long jump along one
alignment stays on the line, and another piece of the contig is off it by the gap
that parts them. The line does not change as the reader pans, zooms or joins two
pieces, so nothing is rewritten as a view settles.

To settle first: how far indels pull a real haplotype off its line, over the
hosted walk windows in `test_data/hosted`, which sets the tolerance. The cases to
hold are a reload after a zoom in, a jump along one alignment, two pieces a zoom
out joins and a zoom in parts, and a second piece seen alone at a wide zoom.
Write the anchor positions with `amendStep`, so they are no undo step.
