---
name: pag-workshop-trait-modules
description: The PAG JBrowse 2 workshop rebuilt around trait loci; soybean Rhg1, cattle POLLED, rice GW5 and tomato fw3.2 spikes are reviewed, unlanded, with slide figures. Order kept, display fixes landed, the own-files close dry-run; waits on the rice 12 kb deletion checks, then a tutorial page per module.
---

# PAG workshop: trait modules for breeders and animal geneticists

Colin, 2026-12-11: the team runs a JBrowse 2 workshop at the Plant and Animal
Genome conference every year (next likely January 2027, San Diego), and so far
it has shown a basic genome viewer. The aim is to reach biologists, plant
breeders and animal geneticists through the tasks they do, with high-density
many-sample figures, modern results beside classical ones, and views that stay
interpretable (straight lanes, counts and sorted sample rows, not graph
hairballs). Every figure reproduces a named paper's result, stated first, and
says plainly where it does not.

## The spine every module follows

- Start from the trait and end at the structural allele: an association peak
  or known gene, then the panel's genotypes, then lanes and reads as the payoff
- Steps before the payoff use files attendees already have (a GWAS table, a
  VCF, a GFF, a samples table), so they can repeat them on Monday
- Every remote-data step gets a screenshot fallback (conference wifi, unknown
  laptop GPUs)
- Close with attendees loading their own files and leaving with a shareable
  URL (`ideas/ready/tutorial-serving-your-labs-data.md`)

## Proposed two hours

- 0-10 min: framing talk
- 10-45 min: rice, hands-on (every step reads a GWAS table, a VCF or a
  samples table; no lanes needed)
- 45-70 min: soybean, a shared session attendees sort and recolour
- 70-80 min: tomato, demo: copy number, then its rise from wild to modern
  tomato beside the classical M9 SNP
- 80-100 min: POLLED, demo (Nanopore over conference wifi is a risk)
- 100-115 min: own files, leave with a shareable URL
- 115-120 min: questions; old markers as a link

## Where the work is

Each module's build scripts sit on an unlanded commit, reviewed by an Opus
subagent and fixed after review in round three (2026-12-12). Data is on ada
under `~/work/pag-spikes/<module>/round3/` and on
`s3://jbrowse.org/demos/pag_spikes/<module>/` (uploaded, unlinked). Slide
figures are on ada at `~/work/pag-spikes/round3-figures/`; round-two figures
and reviews at `~/work/pag-spikes/round2-scratch/`.

| Module | Tip commit | Scripts on that commit, under scripts/ | Hosted config |
| --- | --- | --- | --- |
| Soybean Rhg1/Rhg4 | `b907b7d708` | build_soybean_cn_locus.sh, build_soybean_rhg1_chip.sh, build_soybean_rhg4.sh | `demos/pag_spikes/cnloci/r3/config.json` |
| POLLED | `4c36919e22` | build_bovine_polled_reads.sh, .json | `demos/pag_spikes/cattle_polled2/config.json` |
| Rice grain width | `79d6d85d7b` | build_rice_gwas.sh, build_rice_gse5_haplotypes.sh, plot_rice_gse5_shares.py, rice_gwas.environment.yml | `demos/pag_spikes/rice/` |
| Tomato fw3.2 | `5b3e8ecb49` | build_tomato_fw32_depth.sh, build_tomato_fw32_expression.sh, tomato_fw32_expression_chart.py | `demos/pag_spikes/tomato/fw32_round3/config.json` |
| Old cattle markers | `6c78761b50` | build_cattle_old_markers.sh | (round two) |

Landed on main for these figures: BED adapters take a samples table
(`samplesTsvLocation`, `167c5e2cb9`, ADR-189 amended) so a mark or multi-row
display draws several `rows.annotations` strips; strip and row-color legends
list `scale.domain` order, then natural order (`187cdda32c`, `05325db901`).

## Modules, strongest first

### Soybean _Rhg1_ (lead module)

Three slides (`soy3/cap5/` in the figures folder):

- Structure: Jack (3 of ~11 copies assembled), Peking (3 copies, each with
  RAC) and Williams 82 lanes, Shi 2015's KASP markers placed by their
  primers, and the read-depth heatmap of 123 runs (about 115 lines, 59
  single-copy rows hidden) with Type and GRIN race 3 strips from a samples
  table
- Population: the SoySNP50K matrix (1,500 of 19,280 accessions, all 103 of
  the 114 panel lines on the chip plus a seeded random draw, tree over Lee's
  S2-block SNPs, strip by each accession's computed haplotype), Fst between
  single- and multi-copy lines, r²
- Rhg4: Peking's two 35,705 bp units over Williams 82, the _GmSHMT08_ allele
  strip on the same rows, and a chart of Rhg1 type × Rhg4 allele × rating

Papers:

- [Cook et al. 2012, Science 338:1206](https://doi.org/10.1126/science.1228746):
  1 copy of the 31 kb segment in susceptible lines, 10 in an rhg1-b haplotype
- [Cook et al. 2014, Plant Physiol 165:630](https://doi.org/10.1104/pp.114.235952):
  PI 88788-type 7-10 copies, Peking and PI 437654 three
- [Lee et al. 2015, Mol Ecol 24:1774](https://doi.org/10.1111/mec.13138):
  Table S1 copy numbers (the spike matches 15 of 17 runs, about 10 lines);
  Fig. 4 diversity, Tajima's D and LD over 1.5 Mb around _Rhg1_ in 19,548
  accessions; argues for balancing selection, while allowing positive
  selection
- [Bayless et al. 2019, Plant Direct 3:e00164](https://doi.org/10.1002/pld3.164):
  RAC, an intact copia element in all three rhg1-a alpha-SNAP copies
- [Patil et al. 2019, Plant Biotechnol J 17:1595](https://doi.org/10.1111/pbi.13086):
  at least 5.6 PI 88788-type copies resist races 3 and 14 even with the
  susceptible _Rhg4_-b (their hypothesis); below that a Peking-type
  _GmSHMT08_ allele is needed. Same 106 Valliyodan lines (PRJNA289660)
  as 106 of the spike's 123 rows
- [Liu et al. 2012, Nature 492:256](https://doi.org/10.1038/nature11651):
  _Rhg4_ is _GmSHMT08_
- [Song et al. 2015, G3 5:1999](https://doi.org/10.1534/g3.115.019000):
  the SoySNP50K panel (19,648 accessions in the paper; 20,087 samples in the
  Wm82.a4 VCF on SoyBase)
- [Shi et al. 2015, BMC Genomics 16:314](https://doi.org/10.1186/s12864-015-1531-3):
  the KASP assays; its text swaps the exon labels of GSM381 and GSM383
  relative to its own primers

What holds, by review:

- GRIN ratings by distinct line: single copy 0 R / 6 MR / 5 MS / 31 S;
  PI 88788-type 12 R of 19 rated; Peking-type 12 R of 17 rated
- Peking-type lines with Rhg4-a: 10 of 10 Resistant; no PI 88788-type line
  carries Rhg4-a. Allele calls agree with Patil 2019 Table S4 in 75 of 75
  called runs. A co-occurrence in a panel chosen for nematode work, not a
  dose-response
- Bayless's RAC SNP (ss715606985) in 301 of 698 Lee cluster-1 accessions
  (43 %; Bayless 299 of 705)
- Fst between 103 read-depth-typed and 76 Lee Table S1 lines (100 single, 79
  multi-copy) peaks at Gm18:1,673,576 (0.736), 3rd of 40,467 SNPs; two Gm07
  SNPs are higher

What does not:

- Lee Fig. 4a (Tajima's D, π) is not reproduced, even with Lee's 10-SNP
  windows: Rhg1's best window ranks 1,089 of 8,214. The D track stays in the
  config under a name saying so, off the slides
- Lee Fig. 6 is recounted on the same chip data, so it is a consistency
  check, not a reproduction
- PI 597387 reads single copy where its chip haplotype and Patil say
  PI 88788-type: labelled discordant
- Rhg4 copy number reads low for multi-copy lines (Peking 1.6 to 1.8 against
  Patil's 2.3), a mapping artefact over part of the unit

Open: none blocking the slides.

### Cattle POLLED (demo)

Two slides (`polled3b/`): the HF trio, and chip density against full
sequence in 306 Swiss animals.

- HF trio: sire HF964 (Pf/Pf), dam HF963 (p/p), calf HF962 (horned) on one
  coverage axis; the sire's depth is 1.85× its flanks across the 80,128 bp
  segment and an arc aggregates 19 split reads joining its end to its start;
  dam (0.96) and calf (1.00) are flat. Extends Upadhyay 2025 Fig. 3d (sire's
  split reads). The story: a homozygous-polled bull with over 13,000
  registered offspring sired a horned calf
- Chip vs WGS: the same rows at 53 BovineSNP50 markers and at 29,110 SNPs,
  banded Pf / Pc / p. Medugorac 2012's common haplotype (AGACAAGGA over its
  nine core markers, in all but one polled case and in horned sires) is
  carried by 40/41 Pf, 141/152 Pc and 268/418 p haplotypes. That it equals
  the bosTau9 reference haplotype is our finding, not the paper's

Papers:

- [Medugorac et al. 2012, PLoS ONE 7:e39477](https://doi.org/10.1371/journal.pone.0039477):
  a common 50K-chip haplotype carried by nearly all polled animals and by
  horned ones too; sequencing found the Celtic allele (a 202 bp net
  insertion-deletion, 212 bp duplicated over 10 bp deleted) and the 80,128 bp
  Friesian duplication inside a 260 kb haplotype
- [Allais-Bonnet et al. 2013, PLoS ONE 8:e63512](https://doi.org/10.1371/journal.pone.0063512),
  [Rothammer et al. 2014, Genet Sel Evol 46:44](https://doi.org/10.1186/1297-9686-46-44)
  and [Wiedemar et al. 2014, PLoS ONE 9:e93435](https://doi.org/10.1371/journal.pone.0093435):
  narrowed the Friesian cause to that duplication
- [Upadhyay et al. 2025, Genet Sel Evol 57:65](https://doi.org/10.1186/s12711-025-01009-6)
  (PRJEB98370): the Nanopore trios; title "Recombination events restored the
  functional horned haplotypes in the offspring of polled parents"
- [Brenig 2025, Anim Genet 56:e13507](https://doi.org/10.1111/age.13507): a
  second horned calf from a homozygous-polled Holstein sire, its dam Pf/p
- [Medugorac et al. 2017, Nat Genet 49:470](https://doi.org/10.1038/ng.3775):
  the Mongolian allele, of Turano cattle origin, carried into yak
- [Utsunomiya et al. 2019, Anim Genet 50:187](https://doi.org/10.1111/age.12764):
  a 110 kb duplication in hornless Nellore (the "Guarani" allele)
- [OMIA 000483-9913](https://omia.org/OMIA000483/9913/)

What review settled:

- The HF event is an exact 80,128 bp deletion under the paper's H3 or H4;
  "lost one copy" holds only under H4. HF963 is p/p by genotype; the paper
  states no phenotype
- The FV crossover the paper places at 2,694,883, inside the segment ~14 kb
  before its distal end, rests on 1 read in 10 and was not validated by
  sequencing the PCR product. Our trio reads cannot place it (the dam's
  minor alleles cannot be assigned to her Pc copy rather than one Pf copy),
  so no figure claims a position; the FV trio stays as a plain depth view
  (dam 1.70× over the segment, ~1.5 expected for Pc/Pf)
- Cut: a founder-haplotype painting (circular, and its shared core was the
  reference haplotype) and the FV phased-trio figure
- Pc and Pf split at sequence density mainly in the flanks; the core is
  shared. Beagle ran without likelihoods or pedigree, and put the one Pc/Pf
  animal's alleles on one haplotype
- Friesian carriers 35 (7 Pf/Pf, 27 Pf/p, 1 Pc/Pf), Celtic 98; horn status
  is by breed standard only

Open: HF963's ENA run ends in a CRC error, so its reads are kept up to the
error (`LONG_PARTIAL=1`; 9.4× flank depth against the paper's 9.68×);
HF963's track cannot show band chips without an arc (`bandChipRows` in
`plugins/alignments/src/LinearAlignmentsDisplay/bandChips.ts`).

### Rice grain width, GWAS to _GW5_/_GSE5_ (hands-on)

Two pictures (`rice3b/`): the browser figure (indica seed-width scan and 44K
rows at 420 kb; GW5/GSE5, the 3K rows coloured by promoter haplotype and an
LD triangle at 22 kb) and a plain bar chart of haplotype shares per 3K
subgroup beside Duan 2017's bars.

Papers:

- [Zhao et al. 2011, Nat Commun 2:467](https://doi.org/10.1038/ncomms1467):
  the scan; the per-subpopulation (indica) scan is Supp. Fig. S21e, not S21d
- [Huang et al. 2010, Nat Genet 42:961](https://doi.org/10.1038/ng.695):
  14-trait GWAS in 517 landraces
- [Shomura et al. 2008, Nat Genet 40:1023](https://doi.org/10.1038/ng.169)
  and [Weng et al. 2008, Cell Res 18:1199](https://doi.org/10.1038/cr.2008.307):
  the 1,212 bp deletion and the ORF it disrupts, the first candidate
- [Liu et al. 2017, Nat Plants 3:17043](https://doi.org/10.1038/nplants.2017.43)
  and [Duan et al. 2017, Mol Plant 10:685](https://doi.org/10.1016/j.molp.2017.03.009):
  independently moved the causal gene ~5 kb downstream of the deletion to the
  same IQ-domain calmodulin-binding gene, _GW5_/_GSE5_. They differ on the
  alleles (Duan: DEL1, 950 bp plus a 367 bp insertion, in indica; DEL2, 1,212
  bp, in japonica) and the pathway (Liu: brassinosteroid signalling; Duan:
  cell proliferation)
- [Huang et al. 2012, Nature 490:497](https://doi.org/10.1038/nature11532):
  _qSW5_ among 55 domestication sweeps (π wild / π cultivated above 3)
- [Wang et al. 2018, Nature 557:43](https://doi.org/10.1038/s41586-018-0063-9):
  the 3K genomes and their subgroups
- [Yang et al. 2024, Rice 17:49](https://doi.org/10.1186/s12284-024-00728-6):
  GW5 promoter haplotypes; its Fig. 5A lists three presence/absence
  variants, none of them the 12 kb deletion below

What holds, by review:

- Haplotypes called in 2,918 of 3,017 sliced accessions (7 BAMs unindexed):
  1,463 GSE5, 867 DEL1+IN1, 411 DEL2, 73 DEL13k, 67 GSE5+IN1, 37 DEL1
  without IN1, 37 mixed, 62 no call. An independent junction-read check
  decides 2,687 deletion calls and 2,603 IN1 calls and disagrees with none
- Indica matches Duan (51.5 / 43.2 / 0.6 % against 48.2 / 46.1 / 5.7 %; the
  seven DEL2-in-indica calls are real by junction reads); temperate japonica
  matches (80.3 % DEL2 against 81.3 %); the 3K japonica as a whole does not,
  because tropical japonica is 57 % GSE5
- The 44K lead SNP tags IN1 (r² 0.87) better than DEL1 (0.73)
- GSE5+IN1 and DEL1 without IN1 are real pairings outside Duan's three

New: DEL13k, a 12,166 bp deletion (IRGSP chr05:5,352,308-5,364,473) from
7.8 kb before DEL1 to 298 bp before IN1, in 73 accessions (57 GJ-trp, 9
GJ-sbtrp, 3 GJ-adm, 2 GJ-tmp, 2 indica), 72 of them with IN1. Breakpoints
from 61 clipped reads and 386 bridging pairs; in none of the 47
`pangenome_rice` assemblies; not in Duan 2017 or Yang 2024.

Open:

- DEL13k is a claim no paper makes. Before a slide: a tropical japonica
  long-read assembly that carries or lacks it, and whether RDP1 accessions
  also in the 3K differ in seed width by it
- The domestication-sweep ratio (Huang 2012) needs wild genotypes from
  OryzaGenome2.1 by hand; not built

### Tomato fw3.2

Three pictures (`tomato3b/`): the M82 assembly lanes ("assembled copy i of
n"), the slide figure (BIG/PIM π ratio over 67 depth rows grouped SP / SLC /
SLL, each with an M9 column and its read counts), and an expression chart.

Papers:

- [Chakrabarti et al. 2013, PNAS 110:17125](https://doi.org/10.1073/pnas.1307313110):
  fw3.2 is _SlKLUH_ (CYP78A); the derived M9 promoter allele, 512 bp before
  the transcription start, is ~30 % in Ecuadorian and northern Peruvian SLC
  and near fixed in modern SLL (Fig. 3C); SLL/SP diversity is 0 % over the
  coding fragment, 3.9 % over the promoter
- [Alonge et al. 2020, Cell 182:145](https://doi.org/10.1016/j.cell.2020.05.021):
  the 50 kb tandem duplication (Fig. 5B), not M9, is causal (Fig. 5D, S5C-D,
  and CRISPR dosage in 5F-I); carriers express _SlKLUH_ ~2× non-carriers
  (Fig. 5C); M82 has two copies per haplotype; duplication and M9 are "highly,
  but not completely associated"
- [Lin et al. 2014, Nat Genet 46:1220](https://doi.org/10.1038/ng.3117): the
  360 accessions and their domestication and improvement sweeps
- [Benoit et al. 2025, Nature 640:135](https://doi.org/10.1038/s41586-025-08619-6):
  paralogues as contingencies in crop engineering across ~22 Solanum species;
  a second Lippman-lab locus could come from it (unchecked)
- [Li et al. 2022, Front Plant Sci 13:879642](https://doi.org/10.3389/fpls.2022.879642):
  LA1589's promoter sequence with M9 marked (Fig. 1C), which places M9 at
  SL4.0ch03:59,220,242 (R2 counted from the 5′ end; Chakrabarti's third
  repeat counted from the TSS)

What holds, by review:

- The duplication by group, M82 aside: absent in all 8 SP, present in 5 of
  21 SLC and 31 of 37 SLL. Every called carrier has derived M9; four
  one-copy lines also have derived M9 (BGV008189; Heinz 1706, the reference;
  EA00940; TR00019), and none has the duplication with ancestral M9
- Lin's 360 in Lin's groups shows the same rise as Chakrabarti Fig. 3C
  (derived M9: PIM 0.00-0.11, CER 0.10-0.45, BIG 0.79-0.97); not a redraw,
  since the groups differ
- SlKLUH sits in Lin's improvement sweep IS054 (Lin Table S8; SL2.40
  ch03:58.82-59.07 Mb, πCER/πBIG 10.3)
- Expression: carriers 475 cpm against non-carriers 284 (1.67×), control
  0.75×; TR00019 and EA00940 (derived M9, one copy) sit with the
  non-carriers
- M82: one pooled row reads 2.90 copies per haplotype against Alonge's 2;
  GCA_057925105.1 (unpublished, BioProject PRJNA1201608) assembles three

What does not: Chakrabarti's chromosome-3 SLL/SP diversity (56.9 %) against
Lin's data (14.0 %); his came from 10 accessions per group.

Open: the panel cannot draw a gap between groups; per-row offsets in place
of `index × rowHeight` (`wiggleComponentUtils.ts`, `SvgRowLabels.tsx`,
`RowSeparatorLines.tsx`) would.

### Old cattle markers (pointer or short demo)

Shows UMD3.1 chip markers beside ARS-UCD1.2 over UCSC's chain, classed by
how the chain splits them, opening on the chr6 block ARS-UCD1.2 moved.
[Rosen et al. 2020, GigaScience 9:giaa021](https://doi.org/10.1093/gigascience/giaa021)
is the assembly. Colin approved a count that differs from Hermisdorff's.

From this review:
[Hermisdorff et al. 2020, BMC Genomics 21:772](https://doi.org/10.1186/s12864-020-07184-8)
is an imputation paper, not a chip remap; its count is 2,874 BovineHD markers
on a different chromosome in ARS-UCD1.2, and 1,507 of 1,735 markers unmapped
on UMD3.1 newly placed on autosomes; it gives no "dropped" count. Compare
those two classes with it, nothing else.

Open: grey ribbons bury the moved block, the panels differ in scale, `chr1b`
shows "No tracks active".

## Candidate modules not yet spiked

- Holstein lethal haplotypes down to their structural alleles, for the
  livestock half of the room. The classical result is
  [VanRaden et al. 2011, J Dairy Sci](https://doi.org/10.3168/jds.2011-4624)
  (haplotypes never homozygous). The modern ones are HH5, a 138 kb deletion
  removing _TFB1M_
  ([Schütz et al. 2016, PLoS ONE](https://doi.org/10.1371/journal.pone.0154602)),
  and cholesterol deficiency, a 1.3 kb ERV insertion in _APOB_ (Schütz 2016;
  [Menzi et al. 2016, Anim Genet](https://doi.org/10.1111/age.12410)). It
  reuses the POLLED pipeline on the ~480 Swiss Holsteins (PRJEB18113,
  PRJEB83441): a depth heatmap for HH5, split and clipped reads for the
  insertion, and phased rows showing no homozygote. With
  20-60 carriers per locus and coordinates on UMD3.1, it ties to old markers
- Further copy-number loci, none checked for data:
  - wheat _Vrn-A1_ and _Ppd-B1_
    ([Díaz et al. 2012, PLoS ONE](https://doi.org/10.1371/journal.pone.0033234))
  - chicken pea comb, a _SOX5_ intron duplication
    ([Wright et al. 2009, PLoS Genet](https://doi.org/10.1371/journal.pgen.1000512))
  - pig Dominant White _KIT_ duplication
- Wheat shared haplotype blocks across cultivars
  ([Brinton et al. 2020, Commun Biol](https://doi.org/10.1038/s42003-020-01413-2)):
  optional; it follows the spine loosely and sits near
  `ideas/waiting-on-a-number/wheat-2nvs-introgression-tutorial.md`

## Declined, with the reason

- Presence/absence matrix: built in `pangenome_arabidopsis_genes.md`
- Chromosome painting, plant methylation, multi-way synteny: covered by
  `bxd_qtl`/`local_ancestry`, `bisulfite`, `multiway_synteny_*`
- _Rhg1_ methylation by copy number (Cook 2014): no public per-line bisulfite
  data
- Genome-wide runs of homozygosity in cattle: no public genome-wide VCF for
  the panel
- Cattle QTLdb or a chip polled GWAS as a layer: no public genotypes with
  phenotypes
- An LD triangle on 44K SNPs alone: one SNP per ~10 kb is too sparse
- Grouping lanes by phenotype: lanes take `rows.sort` and `rows.colors` but no
  groups (`laneRowsConfigSchema.ts`); write the order offline
- Marking 1:many synteny fans as WGD: inference, not visualization

## Colin's calls

- Module set and order: kept as above (2026-12-12)
- Cuts: the 985-row POLLED figure (306-row one kept), the Celtic
  every-assembly loop, old markers as a live module, the founder painting
  and FV crossover figure (done)
- Whether the rice DEL13k goes on a slide, after the two checks above
- Display fixes, landed: a matrix column no wider than one base at the
  deepest zoom, centred right of the row labels; `rows.annotations` and row
  color strips 12 px (ADR-260 amended)
- Display fixes declined as overbuilding, each kept on a branch: gaps
  between row groups (`worktree-agent-aee60776c0d66ab60`), a
  `rows.annotations` scale reusing a binned color scale
  (`worktree-agent-ad08fe7ac3de4bd53`), and a legend sorter for binned
  labels (`legend-bins-dropped`). The 44K seed-width bins name both bounds
  instead (`2.2-2.6 mm` to `3.4-4.0 mm`), so they sort in order with no
  `scale.domain`

## The own-files close, dry run

Run on 2026-12-12 against `jb2/main`, from the GenArk rice page, over an
emulated 1.5 Mbit/s link with 300 ms latency, with a bundle of a GWAS table
(`.txt.gz` + `.tbi`), a VCF, a samples table and a GFF3.

- Every step finishes in under 9 s after a 12 s app boot (868 KB)
- Searching `GW5` finds nothing on the GenArk hub; `LOC4338011` does. The
  slide gives a short link straight to GW5 instead of a search step
- The add-track form needed four fixes, landed with the display fixes:
  the GWAS fields showed nothing typed, a blank adapter hint let the graph
  plugin claim every indexed file (plugin fix `a21d27f9` pushed), the form
  had no samples-table field (it has one now for VCF, bedGraph, MultiWiggle
  and MAF), and the local-file error now reads true for sharer and recipient
- The share dialog names the local files a recipient will see empty; a
  hosted bundle is the route to a link that carries data

## Next

- Rerun the DEL13k checks
- JBrowse Desktop with local copies of every module as the wifi fallback
- Per kept module, a tutorial page; its data moves from
  `demos/pag_spikes/` to a permanent path then
- Optional: Holstein lethal haplotypes for the livestock half, reusing the
  POLLED pipeline
