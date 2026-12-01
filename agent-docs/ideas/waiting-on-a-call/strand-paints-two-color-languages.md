---
name: strand-paints-two-color-languages
description: Strand is tomato/cornflowerblue on features, marks and synteny but #EC8B8B/#8F8FD8 on reads; one hue pair in palette.ts, at a fill weight and a mark weight, would make a forward strand one color everywhere. Waits on which hues, judged on captures.
---

# Strand paints two color languages

Forward and reverse are `tomato` / `cornflowerblue` on features, marks and synteny
(`UNIVERSAL_FIELD_PRESETS.strand`) and `#EC8B8B` / `#8F8FD8` on reads and splice
junctions (`colorFwdStrand`, `colorRevStrand`), so a gene track and the reads
under it disagree.

One hue pair in `palette.ts` at two weights, a pale fill for read bodies and a
saturated mark weight. The call: which hues (the read pair's, the preset's, or the
synteny tools' forward blue and inversion orange), a default change, on captures
of a feature track over a pileup, a strand-colored ribbon and the multi-row
display.
