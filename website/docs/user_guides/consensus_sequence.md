---
title: Consensus sequence
description:
  Call a consensus sequence from aligned reads, and export it as FASTA or VCF
guide_category: Sequence tools
---

The consensus sequence panel calls a base at each position from the reads in an
alignments track, so you get the sample's sequence over a region of interest.
Download it as FASTA, or as a VCF of the positions that differ from the
reference, which can also open directly as a variant track.

## Opening the panel

- **On the region in view:** choose **Advanced → Launch → Consensus sequence
  (visible region)...** in the alignments track's menu.
- **On a selection:** drag across the ruler, then choose **Launch → Consensus
  sequence** and the alignments track to call from. The track is listed even
  when only one is open.

The **Region** field can be edited in both. A region can be up to 500 kb; for a
larger one, the panel waits for you to type a smaller one.

## How a position is called

Every read covering a position votes for the base it has there, or for a gap
where it has a deletion:

- **Called:** the base with the most votes, if it reaches the minimum call
  fraction.
- **N:** no base reaches it, or too few reads cover the position.
- **A gap:** called whenever it has the most votes, even below the call
  fraction.
- **Partial votes:** a read with an ambiguity code splits its vote across the
  bases that code covers, and a read with N adds a small amount to all four.

## Settings

<Figure src="/img/consensus/iupac_panel.png" caption="The consensus panel over HG002 Illumina reads with its options shown and ambiguity codes on. The heterozygous A/G site is called R, and Download VCF counts no variant." />

Tick **Show options** to change how the sequence is called. Every setting is
remembered for the next consensus you run.

- **Min read depth** (default 1): a position with fewer reads is N, however well
  they agree, unless a deletion has the most votes.
- **Min call fraction** (default 0.75): the share of the weighted vote the call
  needs.
- **Report disagreeing positions as IUPAC ambiguity codes** (off by default):
  see [below](#ambiguity-codes). It adds **Min het fraction** (default 0.5).
- **Include insertions supported by the reads** (on by default): off, the output
  stays in the reference's coordinates.
- **Exclude secondary alignments** (on by default): off, secondary reads count
  even on a track whose own filter drops them.

Every other read filter comes from the track's
[**Filter by**](/docs/user_guides/alignments_track#filtering-reads), so the
consensus follows a track you have re-filtered. By default that leaves out
unmapped, QC-fail and duplicate reads. Reads stored without a sequence are
always skipped.

## Ambiguity codes

By default a position where the reads disagree is N, the same as one with no
reads. With ambiguity codes on, it is the standard code for the bases involved,
so a clean heterozygous A/G site reads as R.

A base joins the code when its support is at least the minimum het fraction of
the winning base's, so a lower value takes in weaker alleles. Two cases fall
outside the notation:

- **Base and deletion:** a position where both are well supported is a lowercase
  base, as samtools writes it.
- **Four alleles:** N is the IUPAC code for all four bases, so a tetraploid site
  with four real alleles reads the same as a position with no usable signal.

## Exporting

**Download VCF** and **Open as variant track** hold the positions where the
consensus differs from the reference. They leave out:

- **N and ambiguity codes:** a VCF alternate allele is a definite sequence, so a
  region can have fewer variants with ambiguity codes on than off.
- **A deletion at the first position:** its VCF record would start on the
  reference base in front of it, outside the selection. The FASTA still omits
  the deleted bases; extend the selection to the left to get the record.

## Relationship to samtools

The calls match `samtools consensus -a -m simple` at the same settings, and
ambiguity codes match its `--ambig` option, with one difference. samtools adds
at most one runner-up allele, which drops a real third or fourth allele in a
polyploid, pooled or mixed sample. Here every allele over the het fraction
joins, so such a site can read V, H, D or B.

Reads are counted without base quality scores or a genotype likelihood model.
For genotypes and confidence scores, use a dedicated caller.

## See also

- [](/docs/user_guides/alignments_track)
- [](/docs/user_guides/feature_sequence)
- [](/docs/user_guides/sequence_track)
- [](/docs/user_guides/variant_track)
