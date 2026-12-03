---
name: sv-figures-left-unpublished
description: Alignments figures that lag the app after the SV drawing changes, each held for a stated reason, such as a defect seen in the reshoot. Re-shoot, look, and publish the ones whose reason is gone.
---

# SV figures left unpublished

Reasons as of the 2026-12-02 reshoots. Re-shoot each before trusting its reason.

## The reshoot showed a defect

- `rnaseq/junction_track`: a feature-track count "21" prints under the 1161 arc.
- `gene_track_collapse_introns`: three isoforms draw under a "One isoform" chip,
  and the axis's "800" sits under the chip.
- `cancer_sv/k562_fusion_inspector_all` and `_pair`: 12 css px clipped below the
  fold after an SV inspector restyle.
- `alignment_clipping_indicators`: the bottom pileup rows are cut.

## The reshoot carried an earlier unpublished change

- `alignments_soft_clipped`
- `display_settings_url_snapshot`
- `pangenome_cactus/reads`
- `protein/ccr5_delta32` and its combo

## Other

- Figures and browser goldens with an interchromosomal tick predate the 30 px
  stem (ADR-170).
- `embed_linear_genome_view/final` was not shot: ada has no embedded UMD build.
- `paper/drosophila_blocks`, `paper/ecoli_synteny` and `paper/synteny_views`
  stay as published, since the submitted paper syncs from `figures.lock`.
