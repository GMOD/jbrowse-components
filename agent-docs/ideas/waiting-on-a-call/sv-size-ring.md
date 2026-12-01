---
name: sv-size-ring
description: The SV inspector's circle encodes only a record's two endpoints, so the local deletions and duplications that make up most of a callset have nowhere to be drawn.
---

# A size ring for the SV inspector's local events

A chord is right for a translocation and cannot draw a deletion, whose ends are
one point at genome scale. Of HG008-T's 210 PASS calls 184 are intrachromosomal
and 39 have ends 1 px apart; median DEL is 172 bp. The legend counts the rest and
nothing plots them.

An inner ring: a dot or tick at the event's own angle, radius by `log10(span)`,
colored by `svType` (the Circos idiom). A ribbon along the rim degenerates as the
chord did. Decide: where the band comes from (the chords own the interior;
`ring.spacingPx` and `effectivePaddingPx` bought some back), and whether it is a
second display or `ChordVariantDisplay` with a rename.
