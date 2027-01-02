---
name: open-genome-makes-a-feature-track-from-a-genbank
description: "JBrowse Web's add-genome form reads a GenBank as a genome but adds no feature track, where Desktop adds one; neither adds a track for a GenBank dropped beside a FASTA, which the form knows is annotation."
---

# Open genome makes a feature track from a GenBank

Desktop adds the track, from the start screen and from **Open genome...**:
`genbankTracks` (`products/jbrowse-desktop/src/genbankTracks.ts`) derives it from
the assembly conf, whose `GenbankSequenceAdapter` already holds the location.

- **The web manager**: `AssemblyAddForm.tsx` calls `session.addAssembly(conf)`
  alone. It can derive the track the same way once the helper moves to core;
  decide whether an admin's goes to the config or the session.
- **A GenBank beside a FASTA** is read as annotation with a notice to drop it on a
  view (`partitionSequences`, `FileNotices` in `AddGenomePane.tsx`), on both
  products. Its location never reaches the conf, so `FormState` has to carry it.
  Beside an unindexed .fna.gz the GenBank stays the genome.
