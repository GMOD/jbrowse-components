---
name: the-lane-words-fold-into-one-layer-list
description: After v5, fold MultiWaySyntenyDisplay's `laneGeneTracks` into the first entry of `laneTracks` at ADR-180's stage 2, and decide then whether the folded slot nests or renames. Read before respelling either lane word or starting stage 2.
---

# The lane words fold into one list of lane tracks

After v5, at ADR-180's stage 2 (gene glyphs and boxes onto `encodeFeatures`, whose
measurement is taken), `laneGeneTracks` lifts through `retired` into the first
`laneTracks` entry. Before stage 2 a gene entry has no annotation fallback, gene
adapter or label row. `laneTracks` (`laneLayers` in the betas) is the current name
and the fold's target; whether the folded slot keeps that word, nests or renames is
stage 2's call. `layers` alone was declined and `rows` is the lanes. Whether stage 2
lands is Colin's.
