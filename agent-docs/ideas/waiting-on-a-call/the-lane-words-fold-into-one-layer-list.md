---
name: the-lane-words-fold-into-one-layer-list
description: After v5, fold MultiWaySyntenyDisplay's `laneGeneTracks` into the first entry of `laneTracks` at ADR-180's stage 2. Read before respelling either lane word or starting stage 2.
---

# The lane words fold into one layer list

After v5, at ADR-180's stage 2 (gene glyphs and boxes onto `encodeFeatures`, whose
measurement is taken), `laneGeneTracks` lifts through `retired` into the first
`laneTracks` entry. Before stage 2 a gene entry has no annotation fallback, gene
adapter or label row. The slot's name is settled: `laneLayers` became `laneTracks`
at v5.0.0's freeze (ADR-180), so the fold keeps that word. Whether stage 2 lands is
Colin's.
