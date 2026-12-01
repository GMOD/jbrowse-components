---
name: bench-tool-handoff
description: What JBrowse owes a molecular biologist between picking a locus and ordering oligos — a multi-tool tutorial as the deliverable, and the GenBank export gaps that block writing it.
---

# The handoff from a locus to a construct

JBrowse owns where (transcript, variant under the primer, repeat); Primer3,
SnapGene and Benchling own the molecule. Primer design, Tm and off-target
scoring are out (ADR-137, ADR-140); moving a region between the two is in. The
deliverable is one tutorial:

> a locus → JBrowse → export the region with flanks as GenBank → SnapGene /
> Benchling / Primer3Plus → back to JBrowse for in-silico PCR → order

Write it against `main` first; each awkward step is the build list. Demand is
one discussion and zero issues, which is ground for a tutorial and not a build.

## What blocks it

`stringifyGBK` (`saveTrackFileTypes/genbank.ts`, a track's **Save track data**)
is the only export of sequence and features together:

- A CRISPR guide's `cutSite` is an absolute position dumped into a record whose
  coordinates start at 1; the exporter cannot know which attributes are
  coordinates.
- No region-with-flanks control, and the flanks are where primers go.
- It is per track, and `VariantTrack` offers VCF only and
  `ReferenceSequenceTrack` FASTA only; the workflow wants one record of every
  track on screen.
- Feature color is `/note` in SnapGene and `/ApEinfo_fwdcolor` in ApE, reported
  and unverified.

CRISPR guide mode is the one tool that hands the user off mid-air: no off-target
answer. Reframe it in the docs as triage, scored in CRISPOR.

## In-silico PCR's dead parameter (GMOD/jbrowse-plugin-blat)

`ispcrQuery.ts` sends `wp_perfect: '15', wp_good: '15'`; in kent's `gfPcrLib.c`
`goodSize = minGood - minPerfect` is then zero, so the forward primer's 5′ bases
are never examined while the reverse's are. Exposing `wp_good` gives a mismatch
control.

## Declined

- **Re-implementing CRISPOR**: free, hosted, annotates off-targets.
- **An NCBI BLAST client**: Primer-BLAST has no API, and a 1 kb megablast against
  GRCh38 through the URL API ran 32 minutes without completing. A prefilled
  link-out costs a URL.
