---
name: sv-figures-left-unpublished
description: Alignments figures that lag the app after the SV drawing changes, each held for a stated reason, such as a defect seen in the reshoot. Re-shoot, look, and publish the ones whose reason is gone.
---

# SV figures left unpublished

Reasons as of the 2026-12-02 reshoots. Re-shoot each before trusting its reason.

## The reshoot showed a defect

- `gene_track_collapse_introns`: three isoforms draw under a "One isoform" chip,
  and the axis's "800" sits under the chip.
- `cancer_sv/k562_fusion_inspector_all` and `_pair`: 12 css px clipped below the
  fold after an SV inspector restyle.
- `alignment_clipping_indicators`: the bottom pileup rows are cut.

## Other

- `pangenome/hprc_lpa_kiv2` (2026-12-23): the graph plugin's new stress layout
  puts the "kringle copies" arrow over a size label; re-place the callout.
- Browser goldens with an interchromosomal tick predate the 30 px stem
  (ADR-170).
- `embed_linear_genome_view/final` was not shot: ada has no embedded UMD build.
- `paper/drosophila_blocks`, `paper/ecoli_synteny` and `paper/synteny_views`
  stay as published, since the submitted paper syncs from `figures.lock`.
