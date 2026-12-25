---
title: Sequence track
description: Reference sequence display
guide_category: Track types
---

Every assembly has a sequence track, **Reference sequence** in the track
selector. Zoomed in, it shows both strands' bases and a six-frame translation,
three frames per strand. The amino acids get letters first, and the bases closer
in.

<Figure caption="The sequence track at single-base resolution: both strands' bases in the middle, with the forward strand's three translation frames above them and the reverse strand's three below." src="/img/sequence_track.png" />

- **Genetic code:** the standard code (NCBI table 1), or the one the assembly
  config maps a reference sequence to, such as a mitochondrial contig's. See
  [Configuring alternative genetic codes](/docs/config_guides/assemblies/#configuring-alternative-genetic-codes-translation-tables).
- **Flipped view:** in a horizontally flipped view the sequence is
  reverse-complemented, and the forward and reverse strand rows swap places.
- **No sequence:** an assembly loaded from chromosome sizes alone has none to
  draw, and the track says so.

To find a pattern, CRISPR guide or restriction site in the reference, see
[](/docs/user_guides/sequence_search).

## Getting the sequence out

The track menu's **Launch → Get sequence (visible region)...** opens the
sequence in view as FASTA, to copy or download, with a menu for its reverse
complement, reverse or complement. For a narrower span, make a
[rubberband selection](/docs/user_guides/basic_usage#rubberband-selection) and
choose **Get sequence...**. For the sequence under a feature, see
[](/docs/user_guides/feature_sequence).

## See also

- [](/docs/user_guides/gene_track)
- [](/docs/user_guides/feature_sequence)
- [Assembly configuration](/docs/config_guides/assemblies)
- [](/docs/user_guides/gc_content_track)
- [](/docs/user_guides/sequence_search)
