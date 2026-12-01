---
name: a-variant-haplotype-is-a-lane
description: A frameshift's codons drawn on reference coordinates sit where they do not exist; building the variant's haplotype sequence as a multiway lane draws the gene on it, needing only a CDS re-derived on the alt sequence.
---

# A variant haplotype is a lane

A frameshift's codons drawn on reference coordinates sit where they do not exist
(`protein/ccr5_delta32`'s reading-frame track is honest only because the figure
claims no positions). Build the sequence the variant describes, align it, and
draw the gene on it: a multiway lane already cuts a transcript at a deletion.

Missing:

- **A haplotype sequence and CIGAR** from a VCF and phasing. `bcftools consensus
  -H 1` and `minimap2` write them
  ([the draft](ccr5-delta32-allele-tutorial-draft.md) is the spec in prose).
- **A CDS re-derived on it**, the only new logic: walk the transcript through the
  alignment, translate, end at the first stop. Without it the lane shows the hole
  and the reference CDS extent.

Two variants in cis are one sequence and compound heterozygosity two lanes, so
cis and trans are visible, where a per-variant consequence must decide first.

Open: built per region on demand or materialized; unphased input refused or drawn
as such, never guessed; whether the CDS is the lane's or a track of its own (the
second is testable without a view). HGVS text stays in a table.
