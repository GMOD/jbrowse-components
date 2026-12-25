---
name: name-a-piece-lane-by-the-line-it-lies-on
description: A multi-way piece lane loses its color, label and sort place on a reload, and hiding one piece can hide another of its contig. Look a saved name up by where it lies against the anchor, and never rename the lanes.
---

# Look a piece lane up by the line it lies on

A piece lane is `{genome}contig[first base]`, and the fetch decides the first
base (`fileUnderPieces`, `copyLane.ts`). Two bugs follow:

- **A reload can name the piece anew**, and `rows.sort`, `rows.colors` and
  `rows.labels` match a name exactly, so the lane loses all three.
- **Hiding or pinning a piece can move to another one.** Those two fall back to
  the piece of the contig with the nearest first base (`nearestPiece`), at any
  distance.

## What the next try has to keep

Each of these works today, and four designs in December 2026 each broke some:

- A hidden lane stays hidden on a zoom in to part of it, and on a jump along the
  chromosome.
- Undo, and "Show all rows" after a clade pick, bring a hidden lane's state back
  after a jump.
- The tables export hides and flips a lane named by a base outside its window.
- A session saved with no more than names hides what it hid.

The four: the nearest piece for every setting, which moved colors as well; a name
within one window of its base, lost after a zoom in and a reload; the stretch a
piece last drew, lost on a jump; and a saved point whose line names the pieces as
they are filed, which finds them on a reload and a jump and broke the zoom, undo,
clade pick and export above.

## The design

All four changed the names the lanes are filed under. Leave those alone and
change the lookup:

1. Save beside each setting that names a piece one base of it and the anchor base
   across from it, written with `amendStep`, so it is no undo step.
2. A saved name stands for the lane of that name, else the lane on the line
   through its point, else nothing.
3. Hidden lanes and pins with no point keep `nearestPiece`. So an old session and
   the export behave as today, and only a point can say the nearest piece is
   another one.
4. One view answers this for the sort, colors, labels, hidden lanes and pins, and
   a color picked for a lane replaces the entry that stood for it.

The tolerance is one window plus 10% of the distance on the anchor. Over hg38's
chains to hs1, 9,600 jumps a distance, the median drift is 0.1% of a 1 Mb jump
and nine in ten are under 3.5%; 7 to 10% of jumps from 100 kb to 50 Mb drift past
10%, most landing in sequence one genome lacks. Compare distances without
strand, or a small inversion turns the line around.
