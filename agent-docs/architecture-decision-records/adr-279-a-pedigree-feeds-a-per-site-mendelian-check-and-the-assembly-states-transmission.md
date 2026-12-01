---
status: Accepted
summary: "A VCF adapter's `pedigreeLocation` gives samples family, parent, sex and relationship attributes, which label and band rows; the in-app Mendelian check and the assembly's `transmission` slot it read were removed before release, and bcftools `+mendelian2`'s `INFO/MERR` is colored and filtered as any INFO field"
---

# ADR-279: A pedigree gives samples family attributes, and bcftools' Mendelian check reads as any INFO field

## Status

Accepted (2026-11-20). Colin asked that the genetics hold across taxa, and then
that JBrowse stay a visualizer: "i dont really want jbrowse to be an 'analysis
program'". An in-app Mendelian check and an assembly `transmission` slot were
built and removed before any release.

## Context

The variant display had no pedigree, so a trio VCF showed three unrelated rows.

## Decision

- **An adapter slot, `pedigreeLocation`** (`plugins/variants/src/shared/pedigree.ts`),
  on the VCF adapters. It merges `family`, `father`, `mother`, `sex` and
  `phenotype` into the sources; a `samplesTsvLocation` column of the same name
  wins unless it holds a missing code.
- **The format is detected from the columns**, never the extension: a first row
  naming `SampleID` or `IID` is a header, else the file is headerless PLINK.
  1000 Genomes' ped file loads verbatim.
- **Codes.** `0`, `-9`, `NA`, `unknown` or empty is no value; a parent so spelled
  that names a VCF sample stays. Sex `1` is male, `2` female, anything else
  `other`. An IID matching no sample is tried as `FID_IID`. A sample naming
  itself as parent loses that parent with a warning; father equal to mother is a
  selfed line.
- **The pedigree never narrows the samples**, and sets no facet, sort or color:
  a data-resolved default could not be switched off across a reload.
- **`relationship`** is derived beside the merge (`withRelationships`): `son`,
  `daughter` or `child`, and `father`, `mother` or `parent`, joined child first.
- **`rows.subtitle`** names a row attribute drawn after the label; `VariantRows`
  declares `relationship`, and `''` written there survives a reload.
- **The Mendelian check is bcftools'.** `+mendelian2 -m a` writes `INFO/MERR`,
  which a `threshold` scale colors and a `filter` entry selects, through no
  MERR-specific code. On the KHV trio over chr1:190-200 Mb it flags the same 173
  sites the in-app check did.

## Rejected alternatives

- **An in-app check beside MERR.** Two answers to one question, and the genetics
  (ploidy, haplodiploidy, ZW, organelles, PARs) is analysis JBrowse would have to
  keep right. A diploid XY truth table is wrong for most of those.
- **A MERR preset or menu item.** A threshold on an INFO field is existing
  config.
- **Name-matched chromosome defaults.** sacCer3's `chrX` is an autosome.
- **The pedigree through `samplesTsv`.** It narrows the samples and throws on no
  match, and a PLINK `.fam` has no header.
- **A single-valued `role`.** It cannot hold a sample that is child and parent.
- **Parent-of-origin coloring per haplotype cell.** On trio-phased data HP1 is
  paternal by construction (82,679 vs 1,030 sites), so it shows no crossovers.
- **`rows.subtitle: { field }`.** Nothing else would sit in the object.
- **`detail`, `caption`, `suffix`, `rows.axis.subtitle` or `labels.field`** for
  it. Each names another thing in its own grammar.
- **A text kind of annotation.** `rows.annotations` entries are color columns
  with keys.
- **A label suppressing the subtitle.** A rule coupling two members the reader
  sets separately.
