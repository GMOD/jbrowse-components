---
name: maf-mismatches-in-the-codon-view
description: Drawing a MAF track's mismatches, insertions and deletion counts under the codon layer was built, captured and declined as a default, since amino-acid and DNA letters in one view read oddly; if it comes back it is its own setting, off by default.
---

# MAF mismatches in the codon view

With `alignments.bases` on `codon`, the mismatches, insertion markers and
deletion counts do not draw. An intron, a UTR and an untranslated codon are plain
grey there, so a stretch with many differences looks like one with none.

Drawing them wherever the codon layer paints no change was built and captured on
the ce11 26-way (2026-12-22). Colin's call: amino-acid and DNA letters mixed in
one view are odd, so it does not become the default. If it is wanted, it gets a
dedicated setting.

What the build settled, for whoever adds that setting:

- `alignments.mismatches.show` cannot be the setting as it stands: it defaults to
  true and the codon view ignores it, so honoring it there changes every codon
  view.
- The bases under a changed codon take the reference's, so the codon's own color
  and letter stand alone.
- An insertion's `(N)` lands on amino-acid letters. A small insertion keeps its
  bar and drops the count there, and a letter under a long insertion's box does
  not draw. The overlap test must skip insertions outside the block: over 141,000
  of them it took label drawing from 15 ms to 116 ms, and 4 ms with the skip.
- Below 10 px a base there are no letters, the base colors are stronger than the
  codon colors, and a G mismatch is close to the nonsynonymous orange. The key
  lists only the codon colors.

Insertion bars and deletion lengths alone put no DNA letters in the view. That
was not captured.
