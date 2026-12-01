---
name: tutorial-ideas-audit
description: Unwritten tutorial ideas, many built on hosted tracks no page names yet, from sequence tools, GWAS fine-mapping and GenArk to somatic review and two missing build-your-own examples. The four priority tutorials have their own files in ready/.
---

# Tutorial ideas

Colin's four first picks have their own files:
[serving your lab's data](../ready/tutorial-serving-your-labs-data.md),
[variant interpretation](../ready/tutorial-variant-interpretation.md),
[notebooks](../ready/tutorial-notebooks-python-and-r.md) and
[exporting figures](../ready/tutorial-exporting-figures.md). Check
`website/docs/tutorials/` before writing to any of these.

**Hosted tracks no page names**: 196 of `config_demo.json`'s 262 on 2026-08-06.
On hg38 reach for the hub first (`jbrowse.org/ucsc/hg38/config.json`,
`jb2export --genome hg38 --track hg38-<id>`; `mappability_qc.md` is the worked
example). A `demos/<name>/config.json` is for a set the hub does not assemble.

## Pages with hosted data and no tutorial

- **BLAT, in-silico PCR, sequence search, CRISPR guides.** GMOD/jbrowse-plugin-blat
  and `plugins/sequence` (`CrisprGuideAdapter`, `SequenceSearchAdapter`); drive
  the real UI. Say up front that the UCSC-backed tools are Desktop-first (CORS,
  Turnstile) and that guides carry triage metrics, not an off-target score.
- **GWAS to a fine-mapped locus**: `GWASTrack` with `PlinkLDAdapter`, r²
  coloring and re-anchoring. Distinct from `ld_human.md`.
- **Long-read transcriptome**: the unused NA12878 direct-RNA BAM with a StringTie
  or FLAIR GTF against Gencode.
- **A GenArk page**: the long tail, a genome nobody has a config for with the
  annotation as the only track, through `&hubURL=`. Not the name-index caveat
  (`GCF_` hubs carry search, `GCA_` generally not), which pages already say.
- **Mobile element insertions**: the `MEI_Callset_*` and `Ortho_MEI_*` tracks and
  the NA12878 ALU / LINE1 / SVA callsets.
- **HGSVC 2024**: SNV, indel, inversion, VNTR and PanGenie callsets, for "one
  sample, five callsets, which do you believe". Overlaps `sv_multisamples.md`.
- **Somatic SNV and indel review**: COLO829 ONT R10 on hg38, as `cancer_sv.md`,
  not the hg19 MinION pair. COLO829 has widespread LOH, so choose loci
  empirically.
- **Session sharing and highlight-driven review** as one curation workflow.

## The site itself

- Index the tutorials by feature, generated, so a reader can find
  `LinearMultiRowFeatureDisplay` without knowing it lives in four pages.
- The FAQ answer "more categories in the faceted track selector" is a workflow
  for the serving tutorial.
- Two bring-your-own examples nobody has written: linked views and base-level
  sequence ([lightweight-toolkit](../waiting-on-a-call/lightweight-toolkit.md)
  on what each page's ceremony costs).
