---
name: open-genome-makes-a-feature-track-from-a-genbank
description: "A GenBank dropped beside a FASTA on the open-genome form is read as that genome's annotation but adds no feature track; one opened alone brings its track on Web and Desktop."
---

# Open genome makes a feature track from a GenBank

A GenBank opened alone brings its feature track: `genbankTracks`
(`packages/core/src/util/assemblyConfigUtils.ts`) derives it from the assembly
conf, whose `GenbankSequenceAdapter` already holds the location.

**A GenBank beside a FASTA** is read as annotation with a notice to drop it on a
view (`partitionSequences`, `FileNotices` in `AddGenomePane.tsx`). Its location
never reaches the conf, so `FormState` has to carry it. Beside an unindexed
.fna.gz the GenBank stays the genome.
