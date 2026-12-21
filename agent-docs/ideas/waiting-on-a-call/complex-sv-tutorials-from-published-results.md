---
name: complex-sv-tutorials-from-published-results
description: Two public complex-SV datasets for tutorials now that JBrowse infers no alleles (ADR-137), a MECP2 DUP-TRP/INV-DUP with ONT reads and a 1KGP GATK-SV complex record, each teaching evidence read against a published structure, and a converter from GATK-SV's `<CPX>` to the spec's linked breakends.
---

# Complex-SV tutorials from published results

ADR-137 moved interpretation out of the app, so tutorials reproduce a published
structure. The SV corpus is crowded; decide with Colin whether either is a page or
a section.

- **MECP2 DUP-TRP/INV-DUP** (Grochowski et al. 2024, ONT at SRA PRJNA953021,
  arrays GEO GSE250451, hg19). Reads resolve the head-to-head junction (BAB14604
  153,188,684 ↔ 153,499,733, 11 reads; BAB14547 153,131,085 ↔ 153,520,843, 6
  reads); the tail-to-tail one sits in K1/K2 repeats where none does. Structure
  from the paper, copy number from the array, one junction from reads, shown
  against each other.
- **1KGP `HGSV_2721`**, a GATK-SV `INVdup` `<CPX>` record
  (`INV_chr1:39658980-39660275,DUP_chr1:39660047-39660275`), the route
  `A C′ B′ C D`. Smaller, no offline tool: read the structure off the record and
  check each junction. The consumer for
  [route-as-a-launch-input](../ready/route-as-a-launch-input.md).
- **`<CPX>` to linked breakends.** `CPX_INTERVALS` and `CPX_TYPE` are GATK-SV's
  and gnomAD-SV's own fields, where the VCF spec states a complex event as `BND`
  records sharing an `EVENT`. Colin (2026-12-21) prefers a tutorial that remaps
  such a file to the standard, and a published tool if it earns one, over the app
  drawing the private fields. It is a converter in
  [ADR-140](../../architecture-decision-records/adr-140-sv-analysis-is-not-ours-to-ship.md)'s
  sense. The intervals give no order, so each `CPX_TYPE` needs its junctions from
  GATK-SV's type table; test on `HGSV_2721`, and look for an existing converter
  first.
