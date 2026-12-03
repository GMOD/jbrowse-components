---
status: Accepted
summary: "A split-read junction draws in the junctions band only when its reads are at least 1% of the coverage at its feet (`junction.splitFraction`), so the chimeric reads of a deep RNA-seq gene draw no arcs. Splices and gap deletions carry no share. Amends ADR-288"
---

# ADR-296: A split junction draws on a share of the depth at its feet

## Status

Accepted (2026-11-29). Colin asked whether the split arcs over deep RNA-seq
mean anything ("the aggregate arcs blue/green arcs are confusing...are those
even meaningful for rna-seq......it could be questionable") and whether splice
and SV arcs belong in one band at all, saw captures of the floor off, at 1%
and at 2% at five loci, and left the value to judgment. A probing review ruled
ship. Amends
[ADR-288](adr-288-the-junctions-band-counts-a-deletion-the-reads-carry-as-a-gap.md),
whose Rejected row declined a default depth-relative floor.

Amended 2026-12-02 by
[ADR-297](adr-297-the-junctions-band-joins-split-reads-between-chromosomes.md):
a split read joining two references is a split junction too and takes the
floor over the deeper of its two feet, each region reading the foot it holds.

Amended 2026-12-02: a split junction counted with neither foot loaded keeps its
arc and count, and its tooltip says how the count was taken. Colin left the
call to judgment after seeing the eight-locus panel under Consequences.

## Context

- The junctions band drew any junction two or more reads agree on
  (`junction.reads`). At GAPDH in K562 Iso-Seq, 22,000 reads deep, two reads
  are 0.01% of the depth, and 53 split junctions drew among the splice arcs:
  52 inversion-type and one duplication-type, 2 to 32 reads each, the
  inversion-type feet a median of about 33 bp apart and all inside the gene.
  They are reads whose second piece maps back onto the same transcript on the
  other strand, which is what a cDNA chimera looks like.
- A splice arc's color is its transcript strand and a split arc's is its
  junction class, so the reverse-strand splices and the RR-type splits drew as
  two blues with unrelated meanings in one band.
- Each split junction's reads as a share of the read depth at its feet, at
  seven loci (`~/jb-sv-panel-2026-11-28/round7-widest/measure/arc-floor/`):

  | Kind | Share of depth |
  | --- | --- |
  | RNA chimeras, GAPDH (53) | median 0.016%, at most 0.175% |
  | RNA chimeras, GATA1 (13) | median 0.155%, at most 1.04% |
  | circRNA back-splices, RNase R and untreated | 21.9% to 72.1% |
  | The main junction at each of four DNA SV loci | 16.7% or more |
  | The smallest DNA junctions measured (two of 2 reads, HG008-T HiFi) | 1.37% |

- Read count does not separate them (a chimera reaches 32 reads and a real
  junction goes down to 2), nor does the distance between feet (chimeras reach
  4.5 kb, past the smallest DNA inversion).

## Decision

- **A split junction carries its reads' share of the depth at its feet**
  (`splitFraction` on `MergedJunction`, the filter field
  `junction.splitFraction`), and draws at 1% or more by default
  (`DEFAULT_MIN_SPLIT_FRACTION`, in `ALIGNMENTS_FILTER_DEFAULTS`). A written
  entry replaces the default and an entry naming the field alone removes it,
  as for every filter default.
- **The depth is the coverage band's own**, at the bases either side of the
  two breakpoints, the deepest of those a fetched region holds (`footDepth` in
  `features/junctions/compute.ts`, shipped as `junctionDepths`, the deepest
  across regions kept by `mergeJunctions`). It counts what the band counts:
  primary, supplementary and secondary alignments, with the default flag
  filter. Taking the deepest of the four bases means no code decides which
  side of a breakpoint a piece keeps.
- **A junction with no share passes.** A splice and a deletion carried inside
  a read (ADR-288) carry none, so a minor isoform at half a percent of a deep
  gene still draws, and so does a split junction whose feet no fetched region
  holds.
- **1%, not 2%.** ADR-288 declined a floor because it "would hide a
  low-fraction somatic deletion that only a few percent of reads carry"; at 1%
  an event a few percent of reads carry draws. 1% leaves one measured chimera
  (GATA1, 15 reads at a depth of 1,447) and hides no DNA junction measured; 2%
  clears that chimera and hides the two 2-read HiFi side junctions.
- **Splice and SV junctions stay in one band.** With the chimeras floored, a
  deep RNA-seq gene draws splice arcs and its key lists strand alone, so the
  two color languages meet only where a real back-splice or rearrangement is.
- The junction tooltip's read count gains the share.

## Consequences

- At GAPDH the band is splice arcs alone, and at GATA1 one chimera of 13 is
  left. The STK11, HG008-T short-read deletion and HG00151 inversion pictures
  are unchanged to the pixel, and so is the HG008-T HiFi inversion.
- A split junction of 2 reads is hidden once the depth at its feet passes 200,
  of 3 reads past 300: a subclonal rearrangement under 1% of a deep tumor
  sample draws only once its track lowers or removes the floor.
- Secondary alignments are in the depth and not in a junction's reads, so in
  a repeat that draws many of them the share runs low.
- At a foot on a coverage cliff, a deletion's edge, the deeper side is the
  denominator.
- In a thin window two reads are a large share, and the count floor is all
  that applies.
- Zoomed in between the feet of an inversion, duplication or back-splice, with
  neither foot in the fetched window, the junction carries no share and draws,
  and its count is only the reads whose pieces reach the fetched window, so it
  can be short. Its tooltip says it was counted without either breakpoint
  loaded. In the review's fixture a 0.5% junction was hidden in a window
  holding a foot and drawn in one between the feet; at GAPDH that is about six
  2- to 4-read arcs whose feet are 400 bp or more apart. On a panel of eight
  real loci (HG008-T HiFi, COLO829 ONT, HG02768 Illumina;
  https://claude.ai/artifact/WGZRQTm9G94nYUj7upMmwr), four junctions were
  counted with neither foot loaded: three were exact and one short, the HG008-T
  HiFi RR inversion at chr19:11,208,273-11,217,804 (fold19, 15 of 17).
- Each section of a faceted track takes its share against its own depth.
- The worker reads four depths per split or gap-deletion junction per region,
  about 1 ms for 5,000 junctions, and nothing per read.

## Rejected

| Option | Why |
| ------ | --- |
| No floor, as before | Splice arcs at a deep gene sit among dozens of chimera arcs in the colors of an inversion, and the band's two color languages collide |
| 2% | It clears the last measured chimera, and hides a 2-read junction at any depth over 100, which is closer to the case ADR-288 kept the floor out for |
| A larger `junction.reads` | A chimera reaches 32 reads at GAPDH and a real junction is drawn from 2 |
| A floor on the distance between feet | Chimeras reach 2.4 kb at GAPDH and 4.5 kb at GATA1, and a DNA fold-back's feet are as close as a chimera's |
| The floor on splices and gap deletions too | A minor isoform at 0.5% of GAPDH is 110 reads, and ADR-288 declined it for a deletion carried in the reads |
| Two bands, splices in one and split and gap-deletion junctions in the other | A second strip of height on an RNA track that has both, a back-splice drawn apart from the splices it relates to, and the chimeras still fill the second band without a floor |
| Leaving split junctions out of the band where the reads are spliced | The display would be guessing the library, and a circRNA back-splice is a split junction the RNA-seq tutorial reads there |
| Draw a split junction only once a fetched region holds a foot (exact counts) | It hid four arcs between the feet on the eight-locus panel, three of them exact (prototype `refs/archive/worktrees/proto-partial-A`) |
| Label a count taken with no foot loaded as `≥N` | It called three exact counts on the panel lower bounds (prototype `refs/archive/worktrees/proto-partial-B`) |
| The depth at the fetched base nearest a foot no region holds (from the review) | It stops the arcs that draw between a junction's feet, and a region far from both feet would then add a depth that is not the feet's to the deepest-across-regions merge, which can hide an arc the regions holding the feet draw |
| Grouping split junctions within 50 bp into the best supported one (`e57b13b61b`), so a count is less exact | On 222 truth junctions (COLO829 ONT R10 2024, HG008-T ONT R10, HG008-T HiFi) the largest exact junction holds a median 95 to 98% of the reads within 100 bp, and grouping would fold about 10% of arcs into a neighbor in repeats. The STK11 undercount is 2019 R9 chemistry |
