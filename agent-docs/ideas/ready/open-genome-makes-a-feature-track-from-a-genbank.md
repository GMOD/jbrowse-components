---
name: open-genome-makes-a-feature-track-from-a-genbank
description: "The open-genome form reads a GenBank as a genome or as annotation but opens no feature track from it, so a bacterial or viral genome arrives with no genes; the desktop start screen can add the track cheaply, the in-session form needs a companion-track contract."
---

# Open genome makes a feature track from a GenBank

The form opens no feature track: a lone GenBank is the `GenbankSequenceAdapter`
assembly alone, and one beside a FASTA is read as annotation with a notice to drop
it on a view (`partitionSequences`, `FileNotices` in `AddGenomePane.tsx`). Beside
an unindexed .fna.gz it stays the genome. A bacterial genome arrives with no
genes.

- **Desktop start screen first**: it builds the session's config with an empty
  `tracks` list (`StartScreenDialogs.tsx`), where a `GenbankAdapter` track can go.
- **In-session and the web manager** need the form to return a companion track:
  `FormState` carries annotation locations and `buildAssemblyConf`'s callers turn
  them into track confs.
