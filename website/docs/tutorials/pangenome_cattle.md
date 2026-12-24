---
title: 'Cattle pangenome: find why a calf grew horns'
sidebar_label: Pangenome (cattle)
description:
  Read published structural variants from a graph of cattle and their relatives,
  then follow the hornless allele from chip haplotypes to a trio's Nanopore
  reads
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

A bull with the hornless allele on both copies of chromosome 1 should have only
hornless calves. The Holstein-Friesian bull below had a horned one
([Upadhyay et al. 2025](https://doi.org/10.1186/s12711-025-01009-6)). His allele
is a duplication of 80 kb, and recombination removed it from the chromosome the
calf inherited. The bull's reads are twice as deep across the duplicated
stretch, and the calf's are not.

<Figure caption="Nanopore reads of the hornless sire and his horned calf, on one coverage axis. The shaded stretch is the one duplicated in the Friesian allele of POLLED, and the arc joins its two ends in the sire's split reads." src="/img/pangenome/bovine_polled_sire_calf.png" />

We come to these reads last, after variants that show in assembled genomes. The
bovine super-pangenome
([Leonard et al. 2023](https://doi.org/10.1186/s13059-023-02969-y)) is one graph
of assemblies of taurine and indicine cattle breeds, yak, bison and gaur, built
on the ARS-UCD1.2 cattle reference, a Hereford that is itself one of the
assemblies. Each assembly is a named path through the graph, and
`vg deconstruct` turns those paths into a VCF that lists which assemblies have
each allele. To compare the assemblies' own sequence at a locus, we align them
to each other there and stack them as lanes under the graph. We:

- open a whole chromosome of the graph, with small variants folded
- open _HSPA1A_ in the graph track, with assemblies as lanes, each aligned to
  the one above it
- open a repeat upstream of _KIT_ and a deletion of _TAS2R46_ the same way, with
  the callset at _TAS2R46_
- load a cattle panel's phased haplotypes at the POLLED locus as variant tracks
  faceted by allele, then a Holstein-Friesian trio's Nanopore reads as coverage
  over the Friesian duplication
- load the graph, the callset and the lanes in your own JBrowse, and build them
  from the published graphs and assemblies

The first three start from the graph's page on
[genomes.jbrowse.org](https://genomes.jbrowse.org/pangenomes/bovine), which
loads the graph, bubble and callset tracks with RefSeq genes, and launches the
JBrowse 5 development build until JBrowse 5 ships.

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- the GraphGenomeView plugin, for the `GraphTrack` below. In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store); the
  [portal page](https://genomes.jbrowse.org/pangenomes/bovine) already loads it
- [`vg`](https://github.com/vgteam/vg) and
  [`vcfbub`](https://github.com/pangenome/vcfbub), to
  [deconstruct](#deconstruct-the-callset) the graph into a callset
- [`gfatools`](https://github.com/lh3/gfatools) and
  [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix), to
  [index the graph](#build-the-bovine-graph)
- [`minimap2`](https://github.com/lh3/minimap2),
  [`samtools`](https://www.htslib.org/) and
  [`liftoff`](https://github.com/agshumate/Liftoff), to
  [align the assemblies as lanes](#align-the-assemblies-as-lanes), and
  [`agc`](https://github.com/refresh-bio/agc) to unpack the gaur assembly
- [`bcftools`](https://samtools.github.io/bcftools/) and
  [Beagle](https://faculty.washington.edu/browning/beagle/beagle.html), to
  [phase the panel](#phase-the-panels-haplotypes-around-polled)

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,vg,vcfbub,gfatools,gfa-to-tabix,minimap2,samtools,liftoff,agc,bcftools,beagle,pigz -->

```bash
# Debian/Ubuntu
sudo apt install tabix minimap2 samtools bcftools pigz
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib vg vcfbub gfatools minimap2 \
  samtools liftoff agc bcftools beagle pigz
# any platform
# gfa-to-tabix 5.3.0 or later
cargo install gfa-to-tabix
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,vg,vcfbub,gfatools,gfa-to-tabix,minimap2,samtools,liftoff,agc,bcftools,beagle,pigz -->

## The data

The tracks read the hosted files by URL, so you don't need these files to follow
the page. The build scripts start from them:

| What it is                                                                                                                       | File                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The published graphs the build starts from, 12 GB                                                                                | [Zenodo 7737904](https://doi.org/10.5281/zenodo.7737904)                                                                                                                                                                                                                                                                                                                                                                                              |
| The gaur assembly the lanes align, among the archive's assemblies, 1.4 GB                                                        | [Zenodo 5906579](https://doi.org/10.5281/zenodo.5906579)                                                                                                                                                                                                                                                                                                                                                                                              |
| The Angus, Simmental, Highland, bison and yak assemblies the lanes align, from NCBI                                              | [UOA_Angus_1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_003369685.2/), [ARS_Simm1.0](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_018282465.1/), [ARS_UNL_Btau-highland_paternal_1.0_alt](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_009493655.1/), [ARS-UCSC_bison1.0](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_018282365.1/), [ARS_UNL_BGru_maternal_1.0_p](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_009493645.1/) |
| The bosTau9 (ARS-UCD1.2) reference the POLLED reads are called against, 0.8 GB                                                   | [bosTau9.fa.gz](https://hgdownload.soe.ucsc.edu/goldenPath/bosTau9/bigZips/bosTau9.fa.gz)                                                                                                                                                                                                                                                                                                                                                             |
| The Swiss Comparative Bovine Resequencing panels' short reads, one BAM per animal, of which only the POLLED window is range-read | [PRJEB18113](https://www.ebi.ac.uk/ena/browser/view/PRJEB18113), [PRJEB83441](https://www.ebi.ac.uk/ena/browser/view/PRJEB83441)                                                                                                                                                                                                                                                                                                                      |
| The BovineSNP50 v3 manifest, which places the chip's markers by probe sequence                                                   | [bovinesnp50-v3-a2-manifest-file-csv.zip](https://support.illumina.com/content/dam/illumina-support/documents/downloads/productfiles/bovinesnp50/v3/bovinesnp50-v3-a2-manifest-file-csv.zip)                                                                                                                                                                                                                                                          |
| Upadhyay et al.'s Nanopore reads of two trios, streamed and never downloaded                                                     | [PRJEB98370](https://www.ebi.ac.uk/ena/browser/view/PRJEB98370)                                                                                                                                                                                                                                                                                                                                                                                       |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                   | File                                                                                                                                                          |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Each assembly's walk through the graph, filed by its place on bosTau9                        | [bovine-arsucd12-minigraph.bosTau9.walks.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bosTau9.walks.gz)                           |
| The bubble index, where assemblies' paths split and rejoin                                   | [bovine-arsucd12-minigraph.bubbles.bed.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bubbles.bed.gz)                               |
| The overview used for whole chromosomes, with variants under 10 kb folded into the reference | [bovine-arsucd12-minigraph.joined.fold10000.graph.bed.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.joined.fold10000.graph.bed.gz) |
| The deconstructed callset, a genotype column for each assembly but the reference             | [bovine-arsucd12-minigraph.vcf.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.vcf.gz)                                               |
| The callset's sample table, each assembly's breed and lineage                                | [bovine-arsucd12-minigraph.samples.tsv](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.samples.tsv)                                     |
| Each locus's assemblies, each aligned to the next                                            | [bovine_lanes.kit.paf](https://jbrowse.org/demos/bovine_lanes/bovine_lanes.kit.paf), and `hspa1a` and `tas2r46` beside it                                     |
| Each assembly's genes at the three loci, placed by Liftoff                                   | [ANG.gff3.gz](https://jbrowse.org/demos/bovine_lanes/genes/ANG.gff3.gz), and the other assemblies' beside it                                                  |
| OMIA's causal variants, with both POLLED alleles                                             | [omia-variants.gff3](https://jbrowse.org/pangenome/bovine-arsucd12/omia-variants.gff3)                                                                        |
| The POLLED panel's phased haplotypes at the chip's markers                                   | [bovine_polled_haplotypes.snp50.vcf.gz](https://jbrowse.org/demos/cattle/bovine_polled_haplotypes.snp50.vcf.gz)                                               |
| The same haplotypes at every SNP                                                             | [bovine_polled_haplotypes.wgs.vcf.gz](https://jbrowse.org/demos/cattle/bovine_polled_haplotypes.wgs.vcf.gz)                                                   |
| The haplotypes' samples table: allele, animal, breed and horns                               | [bovine_polled_haplotypes.samples.tsv](https://jbrowse.org/demos/cattle/bovine_polled_haplotypes.samples.tsv)                                                 |
| The Holstein-Friesian trio's reads at POLLED                                                 | [HF964.bam](https://jbrowse.org/demos/cattle/HF964.bam), and `HF963.bam` and `HF962.bam` beside it                                                            |

</details>

## Open chr23 with small variants folded {#overview-of-chr23-with-one-node-per-variant-region}

We'll start with a whole chromosome, where the graph track reads its coarse
tier, in which every variant under 10 kb is folded into the reference. Some of
the larger ones draw along chr23, bigger than their true length so that they can
be seen:

- Open
  [chr23 on the portal page](https://genomes.jbrowse.org/pangenomes/bovine/?region=chr23)
  and press **Open in JBrowse**.
- Turn on **Bovine super-pangenome: variability (segments per bubble)** in the
  track selector, a curve of where the assemblies differ most.

The link opens the whole chromosome, `chr23:1-52,498,615`.

<Figure caption="Chromosome 23 in the graph, below its RefSeq genes. An arch skips sequence the reference has, and a dark bar is sequence it lacks. The segments-per-bubble curve climbs highest in a cluster at BoLA, the cattle MHC, where the assemblies differ most." src="/img/pangenome/bovine_whole_chromosome.png" />

## Open HSPA1A with the assemblies as lanes

ARS-UCD1.2 lacks an 11 kb segment beside the heat shock gene _HSPA1A_, which
contains _HSPA1B_, its near-identical copy (Leonard et al. 2022). The graph
track draws the segment as a loop off the reference. On the portal page, type
`chr23:27,508,000-27,536,000` into the region box and press **Open in JBrowse**.

The lanes under the graph are Angus, gaur, bison and yak, each aligned to the
lane above it by minimap2, with bosTau9's RefSeq genes placed on each by
Liftoff. [Align the assemblies as lanes](#align-the-assemblies-as-lanes) builds
them and loads them as a track; the link under each figure opens them with the
graph.

<Figure caption="HSPA1A with the graph over four assemblies as lanes. The graph's loop is the 11 kb segment, holding HSPA1B, that ARS-UCD1.2 lacks; in every lane it pushes HSPA1A and HSPA1L apart, and each lane's header counts it as an 11 kb insertion. Yak's lane is an unplaced contig." src="/img/pangenome/bovine_bola.png" />

## Open published variants

Each locus below is a structural variant a paper reported in one of these breeds
or species. The assemblies without it are the control.

### Open the repeat upstream of KIT

Simmental and Hereford cattle have white heads. Milia et al. (2025) tied the
trait to a structural variant upstream of _KIT_ holding a variable number of
tandemly duplicated 14.3 kb repeats, of which the color-headed assemblies they
built have only part of one copy. On the portal page, type
`chr6:70,050,000-70,260,000` into the region box and press **Open in JBrowse**.
The lanes are Simmental and Angus.

<Figure caption="Upstream of KIT with the graph over Simmental and Angus as lanes, each aligned to the one above. The graph's 14.3 kb lobe is one repeat copy. The white wedge is the stretch of Simmental's repeat that Angus lacks; the lanes' headers count a 14 kb insertion in Simmental and a 21 kb deletion in Angus against ARS-UCD1.2." src="/img/pangenome/bovine_kit.png" />

### Open the TAS2R46 deletion in gaur

_TAS2R46_ encodes a bitter taste receptor. Leonard et al. (2022) found a 17 kb
deletion in gaur that removes it. On the portal page, type
`chr5:98,575,000-98,615,000` into the region box and press **Open in JBrowse**,
which opens the callset under the graph. The lanes are Highland, Angus and gaur.

<Figure caption="TAS2R46 with the graph, the callset and three assemblies as lanes. Only gaur has the callset's 17 kb deletion allele (red), and its lane skips TAS2R46 and LOC782957. The blue rows carry the same record's other allele, a 955 bp insertion." src="/img/pangenome/bovine_tas2r46.png" />

## Follow POLLED from chip haplotypes to Nanopore reads

Cattle without horns are called polled, and a dominant allele at the POLLED
locus near the start of chromosome 1 makes them so. Two alleles account for
nearly all polled European cattle: the Celtic allele (Pc), a 212 bp duplication
over a 10 bp deletion, and the Friesian allele (Pf), an 80,128 bp tandem
duplication. A collapsed assembly folds the duplication's two near-identical
copies into one, so reads, not lanes, show it. Breeders see the locus through
the BovineSNP50 genotyping chip, so we follow it from the chip's haplotype down
to a trio's reads.

The haplotype figures repeat
[Medugorac et al. 2012](https://doi.org/10.1371/journal.pone.0039477)'s common
haplotype (their Fig. 1b), found in nearly all polled animals and in horned
sires; we repeat it in 306 Swiss animals. The trio figures repeat the sire's
split reads of
[Upadhyay et al. 2025](https://doi.org/10.1186/s12711-025-01009-6) (their Fig.
3d), a homozygous-polled Holstein bull with a horned calf, and add the dam and
the calf on the same axis. Where each falls short is said in its step.

### Phase the panel's haplotypes around POLLED

The panel is 306 animals from the Swiss Comparative Bovine Resequencing panels:
every Pc or Pf carrier, and up to ten non-carriers per breed. Calling SNPs
jointly over the 2 Mb around the locus gives one multi-sample VCF:

<!-- from: scripts/build_bovine_polled_reads.sh -->

```bash
# bams.txt lists one BAM per animal; -q and -Q drop reads and bases under
# mapping and base quality 20; UCSC's FASTA is plain gzip, so recompress it
# with bgzip for samtools to index
gzip -dc bosTau9.fa.gz | bgzip >bosTau9.bgz.fa.gz
samtools faidx bosTau9.bgz.fa.gz
bcftools mpileup -Ou -f bosTau9.bgz.fa.gz -r chr1:1570001-3570000 -q 20 -Q 20 \
  --ignore-RG -b bams.txt | bcftools call -m -v -Ob -o calls.bcf
```

Then keep biallelic SNPs of quality 30 or more, called in at least 80 % of
animals:

<!-- from: scripts/build_bovine_polled_reads.sh -->

```bash
bcftools view -m2 -M2 -v snps -i 'QUAL >= 30 && F_MISSING < 0.2' -Ov \
  -o snps.vcf calls.bcf
```

Each animal's Pc and Pf genotype goes into the VCF as two more sites, so that
every phased haplotype comes out carrying Pc, Pf or neither. The build script
calls them from the short reads that cross each allele's junctions; genotypes
from any other assay go in the same way. Beagle then phases the whole set:

<!-- from: scripts/build_bovine_polled_reads.sh -->

```bash
# seed=1: Beagle samples at random, so runs differ unless the seed is pinned
beagle gt=snps_with_alleles.vcf out=phased seed=1
```

The build script writes Beagle's output with one haploid column per haplotype,
`<animal> a` and `<animal> b`, once at the chip's markers and once at every SNP,
and a samples table naming the allele each haplotype carries:

```text
name	haplotype	animal_alleles	breed	breed_horns
Holstein RM5804 b	Pf	Pf/p	Holstein	both
```

The figures facet on the haplotype column. Compress and index each VCF:

```bash
bgzip haplotypes.snp50.vcf
tabix -C -p vcf haplotypes.snp50.vcf.gz
```

### Load the haplotypes at the chip's markers

OMIA's causal-variant track marks where the two alleles sit on bosTau9. In the
portal's session, or any with bosTau9, add OMIA's variants:

```json addtrack loc=chr1:2,380,001-2,780,000
{
  "type": "FeatureTrack",
  "trackId": "bovine-omia-variants",
  "name": "OMIA causal variants",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "Gff3Adapter",
    "uri": "https://jbrowse.org/pangenome/bovine-arsucd12/omia-variants.gff3"
  }
}
```

The haplotypes at the chip's 53 markers in the window load as a `VariantTrack`.
The track config:

- reads the samples table through `samplesTsvLocation`
- facets the rows by `haplotype`, Pf first
- colors each row's label bar by its haplotype
- lays the markers out as equal columns (`variantLayout: "columns"`), since they
  sit tens of kilobases apart

```json addtrack loc=chr1:2,380,001-2,780,000
{
  "type": "VariantTrack",
  "trackId": "bovine_polled_haplotypes_snp50",
  "name": "POLLED haplotypes at BovineSNP50 markers",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/cattle/bovine_polled_haplotypes.snp50.vcf.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/cattle/bovine_polled_haplotypes.samples.tsv"
    }
  },
  "displayDefaults": {
    "height": 640,
    "variantLayout": "columns",
    "facet": { "field": "haplotype", "sort": ["Pf", "Pc", "Pc+Pf", "p"] },
    "rows": {
      "color": {
        "field": "haplotype",
        "scale": {
          "domain": ["Pf", "Pc", "Pc+Pf", "p"],
          "range": ["#542788", "#b35806", "#1b7837", "#e0e0e0"]
        }
      }
    }
  }
}
```

Open `chr1:2,380,001-2,780,000`, eleven markers: Medugorac et al.'s nine core
markers, `chr1:2,482,685-2,703,664`, and one either side. Grey is the reference
genome's base and blue the other, so a haplotype the reference carries draws
grey:

<Figure caption="One row per haplotype, one column per chip marker, rows grouped by the POLLED allele they carry. At the nine middle markers, the core, the Pf and Pc rows are grey: both alleles sit on the haplotype the reference carries. A block of p rows is not." src="/img/pangenome/bovine_polled_chip.png" />

Over the core, nearly every Pf and Pc haplotype and most p haplotypes carry the
same alleles, the reference's. Counted from the samples table and the VCF (the
build script prints them):

| Haplotypes | With Medugorac et al.'s AGACAAGGA over the core |
| ---------- | ----------------------------------------------- |
| Pf         | 40 of 41                                        |
| Pc         | 141 of 152                                      |
| p          | 268 of 418                                      |

### Load the same haplotypes at every SNP

The same rows at every SNP show what the chip's spacing leaves out. The track is
the chip track with `wgs` in place of `snp50`, genomic layout, and the records
band hidden:

```json addtrack loc=chr1:2,400,001-2,790,000
{
  "type": "VariantTrack",
  "trackId": "bovine_polled_haplotypes_wgs",
  "name": "POLLED haplotypes at every SNP",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/cattle/bovine_polled_haplotypes.wgs.vcf.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/cattle/bovine_polled_haplotypes.samples.tsv"
    }
  },
  "displayDefaults": {
    "height": 640,
    "records": { "show": false },
    "facet": { "field": "haplotype", "sort": ["Pf", "Pc", "Pc+Pf", "p"] },
    "rows": {
      "color": {
        "field": "haplotype",
        "scale": {
          "domain": ["Pf", "Pc", "Pc+Pf", "p"],
          "range": ["#542788", "#b35806", "#1b7837", "#e0e0e0"]
        }
      }
    }
  }
}
```

Open `chr1:2,400,001-2,790,000`, the core with the flanks where the alleles
part:

<Figure caption="The same rows at every SNP. The Pf and Pc rows stay grey, the reference's bases, across a stretch wider than the nine markers, while two blocks of p rows, at the top and bottom of p, differ from it throughout. Past the Friesian duplication's end, the Pf rows turn blue and most Pc rows stay grey." src="/img/pangenome/bovine_polled_wgs.png" />

Over the core's 2,616 SNPs, a Pf or Pc haplotype differs from the reference at
about nine. From 2.74 Mb the Pf haplotypes part from the Pc ones.[^beagle]

### Align a trio's Nanopore reads to the locus

The rest of the walk follows one Holstein-Friesian trio from Upadhyay et al.:
the sire HF964, Pf/Pf by genotype, the dam HF963, p/p, and their horned calf
HF962. A Pf/Pf animal has the 80,128 bp segment four times and its flanks twice,
so its depth over the segment should be about twice its flanks'. Align each
animal's reads to the whole genome, so that a read from elsewhere cannot pile
onto the locus. The build script streams each run's FASTQ and keeps reads that
hit the 700 kb around the locus, since ENA serves these runs as whole-genome
FASTQ only:

<!-- from: scripts/build_bovine_polled_reads.sh -->

```bash
# -Y soft-clips a split read's supplementary parts, keeping its sequence;
# --MD writes the tag the pileup reads mismatches from
minimap2 -a -Y --MD -x map-ont bosTau9.fa.gz reads.fq.gz |
  samtools sort -o reads.bam -
```

Index it; the hosted copies, like the track below, use a CSI index:

<!-- from: scripts/build_bovine_polled_reads.sh -->

```bash
samtools index -c reads.bam
```

### Load the trio's reads as coverage over the duplication

Each animal's reads load as an `AlignmentsTrack`: the coverage band on a fixed 0
to 60 axis, so that the three animals compare, over the reads themselves, with
split reads sorted to the top and mismatches left out. Split reads also draw as
arcs over the coverage, with their counts:

```json addtrack loc=chr1:2,590,001-2,750,000
{
  "type": "AlignmentsTrack",
  "trackId": "bovine_polled_ont_HF964",
  "name": "HF964 Nanopore reads (sire, Pf/Pf)",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "BamAdapter",
    "uri": "https://jbrowse.org/demos/cattle/HF964.bam",
    "csi": true
  },
  "displayDefaults": {
    "height": 260,
    "sort": "split",
    "pileup": { "mark": { "height": 3 }, "mismatches": { "show": false } },
    "coverage": {
      "height": 60,
      "interbase": { "show": false },
      "encoding": { "y": { "scale": { "domainMin": 0, "domainMax": 60 } } }
    },
    "junctions": { "placement": "overlay", "labels": { "show": true } }
  }
}
```

Add `bovine_polled_ont_HF963` (the dam, p/p) and `bovine_polled_ont_HF962` (the
horned calf) the same way, with their IDs in place of `HF964` in the `trackId`,
`name` and `uri`, and `(dam, p/p)` or `(horned calf, p/p)` in place of
`(sire, Pf/Pf)` in the `name`. Then open `chr1:2,590,001-2,750,000` with the
OMIA track above them:

<Figure caption="The sire, dam and calf across the Friesian duplication, coverage over reads. The sire's depth about doubles across the segment, with an arc joining its two ends; the dam's and calf's stay flat, their reads running straight through. The dam's run is partial, at about half the depth: 9.4× over the flanks against the sire's 17.9×. The next figure shows where his split reads join." src="/img/pangenome/bovine_polled_trio.png" />

The sire's depth steps up across the segment, as a duplication on both his
chromosomes predicts. The calf's is flat, with no arc: the chromosome its sire
passed it lacks the duplication.[^hf963]

### Open the duplication's two ends side by side

The arc joins the segment's end back to its start, the junction a tandem
duplication makes. Type both windows into the location box, end first, to put
them side by side:

```text
chr1:2,707,501-2,710,500 chr1:2,627,801-2,630,800
```

In the sire's track menu, pick **Group by → Split reads** to put his split reads
in a band of their own:

<Figure caption="The segment's end, left, beside its start, right. The sire's split reads stop at the end and restart at the start, the arc joining them, and his depth is higher inside the segment on both sides; the dam's and calf's reads run straight across both." src="/img/pangenome/bovine_polled_joins.png" />

<Tour name="pangenome_cattle/duplication_joins" caption="Go from the whole segment to its two ends yourself, with each step pointed out in JBrowse." />

This is Upadhyay et al.'s Fig. 3d, the sire's reads split across the
duplication's junction.

## Load the graph in your own JBrowse {#load-the-graph}

The portal's launches load these tracks for you. In your own JBrowse, we'll load
the reference the graph is anchored to, then the graph track. The graph track
reads the walk file, which lists each assembly's route through the graph, as
[Make the walk file](#make-the-walk-file) shows. `walksUri` is the file's
prefix, and `coarse` names the overview the build folds at 10 kb, which the
track draws when zoomed out to a whole chromosome. The walk file names the
reference's sequences `bosTau9#0#chr23`, so `assemblyNameToPanSN` maps the
assembly to that prefix. The URLs below are our hosted copy, so swap both
prefixes for your own build's.

```json addassembly genome=bosTau9
{
  "name": "bosTau9",
  "aliases": ["ARS-UCD1.2"],
  "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/bosTau9/bigZips/bosTau9.2bit",
  "refNameAliases": {
    "uri": "https://jbrowse.org/ucsc/bosTau9/bosTau9.chromAlias.txt"
  }
}
```

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "bovine_minigraph_walks",
  "name": "Bovine assemblies through the super-pangenome, read from the walk file",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bosTau9",
    "coarse": {
      "uri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.joined.fold10000",
      "format": 2,
      "aboveBpPerPx": 1000
    },
    "assemblyNameToPanSN": { "bosTau9": "bosTau9#0" }
  }
}
```

The RefSeq genes and the number of segments in each bubble, as a curve, go above
the graph. The graph track draws the genes too: it outlines each exon in gold
along the reference's path and pins each gene's name beside it.

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "bosTau9_ncbiRefSeq_ucsc",
  "name": "NCBI RefSeq genes (bosTau9)",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/ucsc/bosTau9/ncbiRefSeq.gff.gz",
    "csi": true
  }
}
```

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "bovine_bubble_score",
  "name": "Bovine super-pangenome: variability (segments per bubble)",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "MinigraphBubbleAdapter",
    "uri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bubbles.bed.gz",
    "csi": true
  }
}
```

### Load the callset

The callset has a genotype for each assembly but the reference, one record per
bubble ([Deconstruct the callset](#deconstruct-the-callset)). Its sample names
are the three-letter codes on each assembly's path, and the sample table's first
column has to match them. JBrowse leaves out a sample the table doesn't list,
with a warning on the track, and draws no rows if none match:

```text
name	breed	lineage
ANG	Angus	taurine
BIS	Bison	bison
```

The display config below gives each assembly a row, a color, a label and its
breed order:

- `rows.field: "haplotype"` draws one row per assembly: blue for a site's
  commonest alternate allele and red for any other, or a color per allele where
  one multiallelic site is the only one in view
- `rows.sort` lists the cattle breeds above the wild species, and `rows.labels`
  writes each breed beside its row
- `rows.color` is a
  [grammar-of-graphics color scale](/docs/config_guides/mark_display) on each
  row's label bar, mapping the sample table's `lineage` column through `domain`
  to `range`
- `records.labels.name.show: false` hides each record's ID, which names the
  bubble's end segments

```json addtrack loc=chr5:98,575,000-98,615,000
{
  "type": "VariantTrack",
  "trackId": "bovine_pangenome_vcf",
  "name": "Bovine super-pangenome variants",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.vcf.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.samples.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "rows": {
        "field": "haplotype",
        "sort": [
          "ANG",
          "BSW",
          "HIG",
          "OBV",
          "PIE",
          "SIM",
          "BRA",
          "NEL",
          "GAU",
          "BIS",
          "YAK"
        ],
        "labels": {
          "ANG": "Angus",
          "BSW": "Brown Swiss",
          "HIG": "Highland",
          "OBV": "Original Braunvieh",
          "PIE": "Piedmontese",
          "SIM": "Simmental",
          "BRA": "Brahman",
          "NEL": "Nellore",
          "GAU": "Gaur",
          "BIS": "Bison",
          "YAK": "Yak"
        },
        "color": {
          "field": "lineage",
          "scale": {
            "domain": ["taurine", "indicine", "gaur", "bison", "yak"],
            "range": ["#0072B2", "#E69F00", "#009E73", "#CC79A7", "#D55E00"]
          }
        }
      },
      "records": {
        "labels": {
          "name": { "show": false }
        }
      }
    }
  ]
}
```

## Align the assemblies as lanes

Each lane is an assembly the graph was built from, aligned to the lane above it,
so a band between two lanes is a real pairwise alignment of those two
assemblies. Most come from NCBI as FASTA. The gaur assembly is the `G_hifiasm`
sample in an AGC archive, which `agc` unpacks; we take the graph's `GAU` path to
be `G_hifiasm`, since Leonard et al. (2023) built the graph from the hifiasm
assemblies.

```bash
# getset writes one sample's sequences as FASTA; listset names the samples
agc getset assemblies.agc G_hifiasm > gaur.fa
```

For each locus,
[`build_bovine_lanes.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_bovine_lanes.sh)
finds the stretch of each assembly that the bosTau9 window aligns to and fetches
it. Then it aligns each stretch to the one stacked above it:

<!-- from: scripts/build_bovine_lanes.sh -->

```bash
# -c writes the CIGAR the lanes draw indels from, --eqx splits its matches
#   from its mismatches
# --secondary=no keeps the primary chain of each pair, so a tandem copy
#   aligns once and the extra copies are insertions
minimap2 -c --eqx -x asm20 --secondary=no lower.fa upper.fa > pair.paf
```

The script also aligns each stretch to the bosTau9 window the same way: the
display places each lane under the window by that alignment, and draws the bands
from the pair above. Each sequence name in the PAF is PanSN,
`<assembly>#0#<contig>`, so one file holds every pair at a locus. bosTau9's
RefSeq genes in the window go onto each stretch with Liftoff, and the script
shifts both the PAF and the genes back onto each assembly's own contig:

<!-- from: scripts/build_bovine_lanes.sh omits: -u -->

```bash
# -a 0.9: a gene whose exons align over less than 90% of their length is
#   marked partial_mapping=True
# -s 0.9: one whose exons align below 90% identity is marked low_identity=True
liftoff -g window.genes.gff -o stretch.liftoff.gff3 -a 0.9 -s 0.9 \
  stretch.fa window.fa
```

The script then drops every gene marked `low_identity=True`, with its
transcripts and exons, so a gene the assembly lacks is not drawn on a paralog:
gaur's _TAS2R46_ otherwise lands on another bitter taste receptor at 81%
identity. A gene marked only `partial_mapping=True` stays: it matches at 90%
identity or more over part of its length, as a gene does when the stretch ends
inside it or a deletion takes out some of its exons, and the lane draws that
part.

Each lane needs its assembly, which the track reads from a chromosome sizes
file, and the genes placed on it. Angus's are below, and every other lane's
follow the same form, with its code in place of `ANG`:

```json addassembly
{
  "name": "ANG",
  "displayName": "Angus (UOA_Angus_1)",
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "ANG-ReferenceSequenceTrack",
    "adapter": {
      "type": "ChromSizesAdapter",
      "uri": "https://jbrowse.org/demos/bovine_lanes/ANG.chrom.sizes"
    }
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "bovine_lanes_genes_ANG",
  "name": "Angus genes (bosTau9 RefSeq, placed by Liftoff)",
  "assemblyNames": ["ANG"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/bovine_lanes/genes/ANG.gff3.gz",
    "csi": true
  }
}
```

Each locus's PAF is one synteny track, which draws in a multi-way synteny
display with bosTau9 on top and a lane per assembly below, in `rows.sort` order.
The lanes draw each assembly's gene track, which they find by its assembly:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "bovine_lanes_kit",
  "name": "Bovine assemblies at KIT, each aligned to the next (minimap2)",
  "assemblyNames": ["bosTau9", "SIM", "ANG"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "https://jbrowse.org/demos/bovine_lanes/bovine_lanes.kit.paf",
    "assemblyNames": ["bosTau9", "SIM", "ANG"]
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "rows": { "sort": ["SIM", "ANG"] }
    }
  ]
}
```

**Bovine assemblies at HSPA1A, each aligned to the next (minimap2)** and
**Bovine assemblies at TAS2R46, each aligned to the next (minimap2)** take the
same form, with `bovine_lanes.hspa1a.paf` over `ANG`, `GAU`, `BIS` and `YAK`,
and `bovine_lanes.tas2r46.paf` over `HIG`, `ANG` and `GAU`.

## Build the bovine graph

The Zenodo archive (Leonard et al. 2023) holds one
[minigraph](https://github.com/lh3/minigraph) graph (Li et al. 2020) per
autosome, each holding every assembly's path as a P line. Each graph numbers its
segments from 1, so the build script renumbers them before joining the
autosomes.

### Make the walk file

The walk file comes straight from the P lines. The build script names each in
PanSN, `<assembly>#0#chr23` with the Hereford path renamed `bosTau9`, shifts
chromosome 23's segment ids up by 230,000,000, and joins the 29 graphs into
`walks.gfa.gz`. Then:

<!-- from: scripts/build_bovine_pangenome.sh -->

```bash
# --walks: write bovine-arsucd12-minigraph.bosTau9.walks.gz and its index, in
#   bosTau9's coordinates
gfa-to-tabix walks.gfa.gz --walks --refs bosTau9 -o bovine-arsucd12-minigraph
```

### Make the bubbles and the coarse tier

Both read an rGFA, whose `SN`/`SO`/`SR` tags give each segment's contig, offset
and rank.
[`gfa_paths_to_rgfa.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/gfa_paths_to_rgfa.py)
recovers those tags from the P lines and writes the joined graph as
`bovine-arsucd12-minigraph.rgfa.gz`.

<!-- from: scripts/build_bovine_pangenome.sh -->

```bash
# gfatools bubble writes the bubbles unsorted
gzip -dc bovine-arsucd12-minigraph.rgfa.gz | gfatools bubble - | sort -k1,1 -k2,2n |
  bgzip > bovine-arsucd12-minigraph.bubbles.bed.gz
tabix -f -C -p bed bovine-arsucd12-minigraph.bubbles.bed.gz
```

<!-- from: scripts/build_bovine_pangenome.sh -->

```bash
# --below: fold variants under 10 kb into the reference
# --layout anchored: each segment under the reference its bubble hangs from
# --drop-n-skips: leave out links that jump an assembly gap in the reference
gfa-to-tabix fold bovine-arsucd12-minigraph.rgfa.gz --below 10000 --layout anchored --drop-n-skips -o bovine-arsucd12-minigraph.fold10000
```

### Deconstruct the callset

`vg deconstruct` runs once per chromosome over the same graph, and writes a
record per bubble at every level of nesting, so a bubble inside a bubble repeats
its parent's alleles. `vcfbub` keeps the outer record:

<!-- from: scripts/build_bovine_pangenome.sh -->

```bash
# rename the reference path (HER, Hereford) to the assembly's refName, so
# deconstruct writes CHROM as chr1
awk -F'\t' -v OFS='\t' '$1 == "P" && $2 == "HER" { $2 = "chr1" } { print }' \
  1.gfa > chr1.gfa
# -p: vg's PackedGraph format, which deconstruct reads
vg convert -g chr1.gfa -p > chr1.vg
# -p: the reference path to decompose against
# -a: nested snarls too, each with its level (LV) and parent (PS)
vg deconstruct -p chr1 -a -t 8 chr1.vg > chr1.raw.vcf
# -l 0: keep only the top level of the snarl tree
# -r 100000: replace a site whose reference allele runs past 100 kb by the
#   sites nested in it, as cactus-pangenome does by default
vcfbub --input chr1.raw.vcf -l 0 -r 100000 > chr1.vcf
```

`vg deconstruct` reads each assembly's path from a P line, which these published
graphs hold. A minigraph rGFA has no P lines, so for one of your own,
`minigraph --call` maps each assembly back through the graph and writes its
allele at every bubble. The VCF's CHROM column is the `-p` path name, which has
to equal the assembly's refName.

## Reproduce it end to end

[`build_bovine_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_bovine_pangenome.sh)
builds the graph's files on Linux, since it needs GNU tools. It downloads the 12
GB Zenodo archive, then:

- joins the autosomes' graphs and recovers their rGFA tags, and stops if the
  reference path's chromosome lengths differ from bosTau9's
- writes the walk file, the bubbles and the coarse tier with the commands above
- deconstructs the callset with the `vg deconstruct` and `vcfbub` calls above,
  one chromosome at a time

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_bovine_pangenome.sh
bash build_bovine_pangenome.sh
```

[`build_bovine_lanes.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_bovine_lanes.sh)
builds the lanes. It downloads bosTau9 and the six assemblies, then:

- finds the stretch of each assembly that each bosTau9 window aligns to
- aligns each stretch to the one stacked above it, with the `minimap2` call
  above
- places bosTau9's RefSeq genes on each stretch with Liftoff
- lifts the alignments and the genes onto each assembly's own contigs

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_bovine_lanes.sh
bash build_bovine_lanes.sh
```

[`build_bovine_polled_reads.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_bovine_polled_reads.sh)
builds the POLLED files. It:

- range-reads each panel animal's POLLED window from ENA, so no whole BAM
  downloads
- calls Pc and Pf per animal from the reads crossing each allele's junctions,
  and copy number from depth
- phases the carriers and up to ten non-carriers per breed with Beagle, and
  writes the haplotypes at the chip's markers and at every SNP
- streams the two Nanopore trios past the locus, keeps the hits, realigns them
  and prints each animal's depth over the segment

The trio step streams whole Nanopore runs and takes hours. `STEPS` picks steps
(`STEPS=long`) and `SAMPLES` animals (`SAMPLES="HF964 HF962"`). `LONG_PARTIAL=1`
keeps the reads before a stream's error, as HF963's needs;[^hf963] without it
the build stops there.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_bovine_polled_reads.sh
LONG_PARTIAL=1 bash build_bovine_polled_reads.sh   # writes ./bovine_polled_reads
```

A [README.txt](https://jbrowse.org/demos/bovine_pangenome/README.txt) beside the
hosted graph files lists the source and every modification.

## See also

- [](/docs/tutorials/pangenome_mouse)
- [](/docs/tutorials/pangenome_rice)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_prepare_graph)
- [](/docs/user_guides/multiway_synteny_display)

## Citations

- Leonard et al. (2022).
  [Structural variant-based pangenome construction has low sensitivity to variability of haplotype-resolved bovine assemblies](https://doi.org/10.1038/s41467-022-30680-2)
- Leonard et al. (2023).
  [Graph construction method impacts variation representation and analyses in a bovine super-pangenome](https://doi.org/10.1186/s13059-023-02969-y),
  with its graphs on [Zenodo](https://doi.org/10.5281/zenodo.7737904)
- Medugorac et al. (2012).
  [Bovine polledness, an autosomal dominant trait with allelic heterogeneity](https://doi.org/10.1371/journal.pone.0039477)
- Upadhyay et al. (2025).
  [Recombination events restored the functional horned haplotypes in the offspring of polled parents](https://doi.org/10.1186/s12711-025-01009-6)
- Li et al. (2020).
  [The design and construction of reference pangenome graphs with minigraph](https://doi.org/10.1186/s13059-020-02168-z)
- Milia et al. (2025).
  [Taurine pangenome uncovers a segmental duplication upstream of KIT associated with depigmentation in white-headed cattle](https://doi.org/10.1101/gr.279064.124)

[^beagle]:
    Beagle phased without genotype likelihoods or a pedigree. It put the one
    Pc/Pf animal's two alleles on one haplotype, the `Pc+Pf` row.

[^hf963]:
    HF963's ENA run ends in a compression error, so its track holds the reads up
    to the error: 9.4× over the flanks, against the 9.68× the paper reports
    genome-wide. Upadhyay et al. give her genotype, p/p, and not her horn
    status.
