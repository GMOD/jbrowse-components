---
name: pag-workshop-trait-modules
description: The PAG JBrowse 2 workshop rebuilt around trait loci (soybean Rhg1, cattle POLLED, rice GW5, tomato fw3.2); five spikes reviewed, unlanded. Waits on Colin's calls (module order, cuts, the POLLED reframe, a multi-strip rowAttributesOf), then popgen layers and figure polish.
---

# PAG workshop: trait modules for breeders and animal geneticists

Colin, 2026-12-11: the team runs a JBrowse 2 workshop at the Plant and Animal
Genome conference every year (next likely January 2027, San Diego), and so far
it has shown a basic genome viewer. The aim is to reach biologists, plant
breeders and animal geneticists through the tasks they do, with high-density
many-sample figures, modern results beside classical ones, and views that stay
interpretable (straight lanes, counts and sorted sample rows, not graph
hairballs). Every figure reproduces a named paper's result, stated first.

## The spine every module follows

- Start from the trait and end at the structural allele: an association peak
  or known gene, then the panel's genotypes, then lanes and reads as the payoff
- Steps before the payoff use files attendees already have (a GWAS table, a
  VCF, a GFF, a sample sheet), so they can repeat them on Monday
- Every remote-data step gets a screenshot fallback (conference wifi, unknown
  laptop GPUs)
- Close with attendees loading their own files and leaving with a shareable
  URL (`ideas/ready/tutorial-serving-your-labs-data.md`)

## Proposed two hours

- 0-10 min: framing talk
- 10-45 min: rice, hands-on (every step reads a GWAS table, a VCF or a
  sample sheet; no lanes needed)
- 45-70 min: soybean, a shared session attendees sort and recolour
- 70-80 min: tomato, demo: copy number, then its rise from wild to modern
  tomato (below)
- 80-100 min: POLLED, demo (Nanopore over conference wifi is a risk)
- 100-115 min: own files, leave with a shareable URL
- 115-120 min: questions; old markers as a link

## Where the work is

Each spike's build script sits on an unlanded commit; data is under
`s3://jbrowse.org/demos/pag_spikes/<module>/` (uploaded, unlinked) and ada
`~/work/pag-spikes/`. The round-two figures, specs and reviews were copied
from the session scratchpad to ada `~/work/pag-spikes/round2-scratch/`.

| Module | Tip commit | Script on that commit, under scripts/ |
| --- | --- | --- |
| Soybean Rhg1 | `87678109a0` | build_soybean_cn_locus.sh |
| POLLED, short and long reads | `1d3b25ee28` | build_bovine_polled_reads.sh |
| POLLED, every assembly (Celtic loop) | `403edc5f18` | build_bovine_polled_panel.sh |
| Rice grain width | `2e226ff489` | build_rice_gwas.sh |
| Tomato fw3.2 | `47d6d868ff` | build_tomato_fw32_depth.sh, build_tomato_fw32_expression.sh |
| Old cattle markers | `6c78761b50` | build_cattle_old_markers.sh |

## Modules, strongest first

### Soybean _Rhg1_ (lead module)

Shows Jack (3 of ~11 copies assembled), Peking (3 copies, each with the RAC
retrotransposon) and Williams 82 (1 copy) as lanes over a read-depth heatmap of
123 SRA runs (about 115 lines) sorted by copy number, each typed Peking or PI 88788 from RAC
reads and alpha-SNAP alleles, with GRIN's SCN race 3 rating.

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

From this review:

- The sample sheet already gives a slide-ready table. Of 42 single-copy lines
  with a GRIN rating, 31 are Susceptible and none Resistant. By distinct line,
  12 of 19 rated PI 88788-type and 12 of 17 rated Peking-type lines are
  Resistant (by run, 15 of 22 and 17 of 22)
- Don't cite Cook 2014 for Jack's copy number; nothing found gives one. Use
  the spike's own depth call (11.1) and say so
- Lee 2015 compares _G. max_ and _G. soja_; it never says "landrace"

Additions, ranked:

- The SoySNP50K panel of the USDA collection
  ([Song et al. 2015, G3](https://doi.org/10.1534/g3.115.019000); 19,648
  accessions in the paper, 20,087 samples in the Wm82.a4 VCF on `data.soybase.org/Glycine/max/diversity/`,
  resolves, unindexed) sliced at _Rhg1_: a variant matrix of a few thousand
  rows clustered by genotype and coloured wild/cultivated from GRIN, with π,
  Tajima's D and a single- vs multi-copy Fst track above the depth heatmap.
  Reproduces Lee 2015 Figs. 4 and 6 (chip, 2015) beside read depth (now).
  Minutes of `bcftools` and `vcftools`. Copy-number labels for the Fst come
  from Lee's Fig. 6 clusters (Table S3), since name matching to the SRA panel
  reaches only ~100 rows. Chip signatures over-call rhg1-a: only ~42 % of
  USDA accessions with them carry RAC (Bayless 2019)
- _Rhg4_ on Gm08 in the same row order, from the same 123 runs: the
  _GmSHMT08_ allele from Liu 2012's two polymorphisms, plus a depth heatmap
  (copy number 1 to 4.3, noisy). Shows Patil 2019's interaction between
  _Rhg1_ copies and the _Rhg4_ allele; it does not settle a dose-response.
  Hours of streaming
- Cheap: the Rhg1 KASP markers breeders run
  ([Shi et al. 2015, BMC Genomics 16:314](https://doi.org/10.1186/s12864-015-1531-3))
  as a BED track on the lanes

Open: the heatmap fills a third of the width; about 60 single-copy rows are
noise at the bottom and could shrink to a few; one row-attribute strip only
(see Colin's calls).

### Cattle POLLED (demo)

Shows the Celtic and Friesian alleles called from short reads in 985 Swiss
animals (35 Friesian carriers by GC-corrected depth plus junction reads, 98
Celtic, one animal Pc/Pf in both), and a Nanopore trio's reads at the Friesian duplication.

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

From this review, the trio is the story and the spike frames it wrongly:

- Upadhyay 2025 is about horned calves born to a homozygous-polled parent.
  HF964 (sire, Pf/Pf) × HF963 (dam, horned) gave HF962, a horned calf, by a
  recombination in the sire that deleted one 80,128 bp copy (the paper reports
  an "indication of" non-allelic recombination and cannot separate two
  hypotheses); in the FV trio the dam (Pc/Pf) recombined allelically, about
  14 kb before the duplication (Fig. 2, Table S3). The spike draws "a polled sire against a horned
  calf", which a geneticist reads as a Mendelian error
- Checked on ada's locus BAMs, MAPQ 20, 10 kb bins: HF964 sits at ~2.0× the
  flanks across the duplication (32× against ~17×), HF962 is flat (~1.0×)
- Reframe the demo as "a guaranteed-polled bull sired a horned calf": the HF
  sire has over 13,000 registered offspring and this is the one examined calf
  declared horned. Show the sire's depth step and split-read arc against the
  calf's flat coverage. SNPs cannot show it: the sire is homozygous across the
  locus and the two copies differ by one SNP and one small deletion, so the
  calf's single copy matches the sire's sequence
- A haplotype switch a room can see is the FV dam's crossover. It needs
  FV2822's reads (and HF963's for phasing), which ada does not hold
- The parents were one homozygous-polled and one horned, not polled ×
  polled; expect the question, since the paper's title says "polled
  parents"
- Fig. 3d's legend shows the sire's split reads only; the coverage step is
  the spike's addition, not the paper's panel

Additions, ranked:

- Haplotypes around POLLED in the Swiss animals, rows clustered and coloured
  by the spike's calls, drawn twice: thinned to BovineSNP50 positions (the
  common haplotype, polled and horned animals alike, Medugorac 2012's chip
  result) and at full WGS density (Celtic and Friesian split). Widen the window to about ±1 Mb, call with
  `bcftools`, phase with Beagle; hours, ENA throttling the risk. Breed
  frequencies fall out of the same rows
- The Mongolian allele in yak as a local-ancestry painting: low priority, the
  yak data was not reached

Open: label the junction view's two regions and match its coverage axes; horn
status is by breed only.

### Rice grain width, GWAS to _GW5_/_qSW5_ (hands-on)

Shows Zhao 2011's seed-width scan, the indica lead 656 bp before _GW5_/_GSE5_
(LOC4338011, LOC_Os05g09520), the 44K panel by subpopulation sorted by seed width (within
indica 34 of 35 wide carry G, 0 of 10 narrow), and the 3K slice by subgroup,
lifted from IRGSP-1.0 to AGIS-1.0.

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

From this review: the 3K panel has no public grain phenotype (the sheet
`3kRG_PhenotypeData_v20170411.xlsx` was checked), so the 3K rows cannot wait
for one. They should carry the causal allele instead.

Additions, ranked:

- The three _GSE5_ promoter haplotypes (none, DEL1+IN1, DEL2) called in every
  3K accession from range requests on `s3://3kricegenome/Nipponbare/<id>.realigned.bam`
  (B001 resolves, 9.2 GB with index) and realignment to the three alleles from
  the `pangenome_rice` assemblies; rows by the nine subgroups
  (`Qmatrix-k9-3kRG.csv`), a per-subgroup frequency multi-wiggle, and an r²
  triangle with the deletion as a variant beside the 44K lead SNP. Reproduces
  Duan 2017 Fig. 6A-B (indica 48/46/6 %, japonica 11/8/81 %) at 13× its
  scale, and shows the lead SNP tags the deletion. Nipponbare carries DEL2,
  which only partly overlaps DEL1, so the other alleles read mostly as
  insertions against the reference: junction reads and realignment, with
  depth only for DEL1's own span
- A domestication-sweep ratio track (π wild / π cultivated, a line at 3) with
  π per subgroup and indica-japonica Fst, reproducing Huang 2012. The wild
  genotypes need a hand download from OryzaGenome2.1 (403 to scripts);
  without them this shrinks to indica-japonica differentiation, which is not
  Huang's result

Open: the one 44K SNP draws as a 16 kb band; the seed-width strip is too
thin; at 16 kb zoom each Manhattan track shows a single dot, so open the hands-on
at the peak's scale first.

### Tomato fw3.2

Shows four M82 assemblies as lanes (MAS2.0 and SollycM82 collapsed to one
copy, GCA_040143505.1 two on a sequence labelled chromosome 7, GCA_057925105.1
three) over short-read depth from 66 accessions and four M82 seed sources, sorted by called copies per
haplotype.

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

From this review:

- "Shi 2026" is no paper. GCA_057925105.1 is a GenBank assembly (Institute of
  Advanced Agricultural Sciences, Weifang; BioProject PRJNA1201608 "The
  pangenome empowers breeding stress resilient tomatoes"; released
  2026-06-04). Name it by accession, and say a three-copy M82 rests on that
  unpublished assembly plus the spike's depth (three M82 sources read 2.66 to
  2.92, TS-228 3.58) against Alonge's two
- Fig. 5C compares carriers with non-carriers, so "expression reproduces Fig.
  5C from one copy to two" is the fair claim; no copy-number series exists to
  reproduce
- The spike's calls already hold a domestication result. Leaving out the M82
  rows, the duplication is absent in all 8 SP and present in 5 of 21 SLC and
  31 of 37 SLL (ada `~/work/pag-spikes/tomato/depth2/calls.tsv`). That
  parallels Chakrabarti Fig. 3C's rise on the causal allele; the SLC rows'
  origins are not recorded, so don't equate their 24 % with his ~30 %. It argues against the review's
  "shrink the panel to ~15 rows", and against keeping tomato to one slide

Additions, ranked:

- An M9 genotype column beside the duplication call on the same rows, grouped
  SP / SLC / SLL: the classical SNP beside the modern structural allele, and
  the accessions where the two disagree are the payoff. Call M9 from the
  spike's own reads or take it from the Lin 2014 VCF; Alonge's 100
  per-accession VCFs
  (`solgenomics.net/ftp/genomes/tomato100/March_02_2020_sv_landscape/variants/`)
  are Sniffles SV calls with no SNPs, good only to cross-check the duplication
- An SLL/SP diversity-ratio bigWig over chromosome 3 from the Lin 2014 VCF
  (`tomato_360/360_merged_2.50.vcf.gz`, 1.07 GB, SL2.50, no index), lifted to
  SL4.0. Lin's sweep list was not checked for fw3.2, so don't claim it

Open: pool M82 to one row (TS-228 alone reads 4); commit the expression chart
script with a well-expressed control gene.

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

- Module set and order (above)
- Cuts:
  - the 985-row POLLED figure in favour of the 306-row one (agree)
  - the Celtic every-assembly loop and its lanes (agree)
  - old markers as a live module (agree)
  - the 3K rice rows: keep them if the _GSE5_ haplotype call (not yet built)
    lands, since it gives them a genotype
- The POLLED reframe around the horned calf of a Pf/Pf sire
- `rowAttributesOf` (`plugins/marks/src/LinearMarkDisplay/markPlot.ts`) gives
  `LinearMarkDisplay` one row strip, while the variant display already draws
  several (POLLED's allele, breed and horns). Taking any sample-sheet column
  would give soybean a copy-number strip beside the type strip. Recommended,
  as convergence of the two displays

## Next

- After the calls: the ranked additions above, top first: rice _GSE5_
  haplotypes across 3K (the surest), soybean chip panel (open: copy-number
  labels), POLLED reframe plus chip-vs-WGS
  haplotypes, soybean _Rhg4_, tomato M9 column
- Then a figure-polish round per kept module from its open items, and the
  session plan with fallback screenshots
