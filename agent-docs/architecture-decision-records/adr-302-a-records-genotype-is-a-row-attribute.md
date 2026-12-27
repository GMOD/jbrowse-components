---
status: Accepted
summary: "`rows.sites` names records by locus, and each sample's genotype at one becomes a row attribute that `facet`, `rows.color`, `rows.annotations` and `rows.filter` read; \"Group rows by genotype here\" writes one. `FORMAT/CN` stays unread"
---

# ADR-302: A record's genotype is a row attribute

## Status

Accepted (2026-12-21).

## Context

"Sort rows by genotype here" orders the rows and labels no group, so the RHD
figure needed callouts to say which rows were deleted on both copies. Bands by a
samples table column were labelled already.

## Decision

- **`rows.sites` is a list of `{ field, locus, ref?, alt? }`.** The genotype each
  sample has at the record fills the row attribute `field`, so every setting
  that names an attribute takes it with no code of its own.
- **The record is read by its own RPC**, `MultiSampleVariantGetSiteGenotypes`,
  wherever it sits against the view, so the bands hold on a pan and a reload.
  `adapterSamples` waits for it, so no `rows.filter` tests an attribute still
  loading.
- **The menu item fetches nothing**: the payload on screen holds the genotypes.
- **A record is the one starting at `locus`**, by ID where several do, among
  those `ref` and `alt` match; the menu item writes both where another record
  starts there or a filter may hide one. One spanning the locus never answers; a miss is a corner notice.
- **Values ignore phase** (`0|1` and `1|0` are `0/1`). A haplotype row takes its
  own allele, and `unphased` where the call does not say.

## Rejected alternatives

| Alternative | Why not |
| --- | --- |
| A facet read off the loaded window | The bands go as the record pans out |
| `rows.groups` entries naming the samples | A regex over 3,202 names, for what a locus says |
| The bands stored with the sort | Runs of row counts go stale as a sample is hidden or added |
| Cells painted by `FORMAT/CN` where a record states it | Callers disagree on what it means. In the 1000 Genomes SV callset it is a string, and `0/1` covers 0 to 5 copies. Colin: "it is so variable how CNV records even represent the absolute copy number" |

## Revisit if

A second track should follow these bands, such as a copy-number heatmap of the
same samples.
