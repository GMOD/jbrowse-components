---
name: a-jump-loses-which-piece-lane-was-which
description: A multi-way jump loses a piece lane's color, label and sort place, and hiding one piece can hide another of its contig. Six rules for finding a piece by where it lies failed review. Read before touching nearestPiece or a piece lane's name.
---

# A jump loses which piece lane was which

A piece lane is `{genome}contig[first base]`, and the fetch decides the first
base. A refetch's pieces take the names of the pieces they overlap, and a reload
starts from those of each contig a setting names (`namedPieces`), so both keep every setting.
A jump overlaps nothing, and two bugs follow:

- `rows.sort`, `rows.colors` and `rows.labels` match a name exactly, so the lane
  loses all three until the name comes back.
- Hidden lanes and pins fall back to the contig's piece with the nearest first
  base (`nearestPiece`). A hidden piece stays hidden on a jump, and hides its
  neighbor once it leaves the view itself.

## Why a lane is not found by where it lies

Six designs in December 2026 looked for the piece as far from its last place on
the contig as on the anchor, or nearest it. The gap cannot tell an insertion
inside one piece from the space between two. Each of these was run against main:

- **Too strict, a hidden lane comes back.** One hidden in a 10 kb window did on a
  100 kb jump past a 25 kb insertion.
- **Too loose, a setting moves.** Of two pieces a 70 kb insertion parts in an
  80 kb window, the second took the first's color on a 30 kb pan, and picking a
  color there deleted the first's.
- **Zooming out** joins a small colored piece into a larger lane, which took its
  color, and lost it that color when recolored.
- **Two views of one track** share `rows` and not where each piece lay, so a
  color picked in one cleared it in the other.

Two pieces drawn as separate lanes need not be different pieces: one unbroken
alignment draws as two across two displayed regions.

## What is left to try

- **Keep the last names while nothing is filed.** A move past the data held, 2.5
  windows but not 1.2, files no piece for a moment and forgets every name. So
  does undoing one, which also drops the names the undo brought back.
- **For hiding, the call is which mistake is worse:** a hidden lane that comes
  back, or, as today, a lane that goes missing though nobody hid it.

`namedPieces.test.ts` holds the cases above that work today.
