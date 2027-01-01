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
is an 80 kb duplication, and recombination removed it from the chromosome the
calf inherited.

<Figure caption="Nanopore reads of the hornless sire and his horned calf, on one coverage axis. The shading marks the stretch duplicated in the Friesian allele of POLLED, and the arc joins its two ends in the sire's split reads." src="/img/pangenome/bovine_polled_sire_calf.png" />

First we look at variants that show in assembled genomes, then at these reads.
The assemblies come from the bovine super-pangenome
([Leonard et al. 2023](https://doi.org/10.1186/s13059-023-02969-y)), one graph
of taurine and indicine cattle, yak, bison and gaur assemblies. Its reference is
ARS-UCD1.2, a Hereford. We:

- open a whole chromosome of the graph
- open _HSPA1A_, a repeat upstream of _KIT_ and a deletion of _TAS2R46_, with
  assemblies aligned as lanes under the graph
- compare a cattle panel's phased haplotypes at the POLLED locus
- read the Friesian duplication from a trio's Nanopore reads
- load the graph, callset and lanes in your own JBrowse, and build them

The graph steps start from the graph's page on
[genomes.jbrowse.org](https://genomes.jbrowse.org/pangenomes/bovine), which
loads the graph, bubble and callset tracks with RefSeq genes. It launches the
JBrowse 5 development build until JBrowse 5 ships.

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- the GraphGenomeView plugin, for the `GraphTrack` below. The
  [portal page](https://genomes.jbrowse.org/pangenomes/bovine) loads it; in your
  own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store)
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
  [phase the panel](#phase-the-panels-haplotypes-around-polled). Its build
  script also needs `unzip` and Python's `scipy`

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,vg,vcfbub,gfatools,gfa-to-tabix@6.9.0+,minimap2,samtools,liftoff,agc,bcftools,beagle,pigz,unzip,scipy -->

```bash
# Debian/Ubuntu
sudo apt install tabix minimap2 samtools bcftools pigz unzip python3-scipy
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib vg vcfbub gfatools minimap2 \
  samtools liftoff agc bcftools beagle pigz unzip scipy
# any platform
# gfa-to-tabix 6.9.0 or later
cargo install gfa-to-tabix
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,vg,vcfbub,gfatools,gfa-to-tabix@6.9.0+,minimap2,samtools,liftoff,agc,bcftools,beagle,pigz,unzip,scipy -->

## The data

The tracks read hosted files by URL, so following the page needs no download.
The build scripts start from:

| What it is                                                                                                                       | File                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The published graphs the build starts from, 12 GB                                                                                | [Zenodo 7737904](https://doi.org/10.5281/zenodo.7737904)                                                                                                                                                                                                                                                                                                                                                                                              |
| The gaur assembly the lanes align, among the archive's assemblies, 1.4 GB                                                        | [Zenodo 5906579](https://doi.org/10.5281/zenodo.5906579)                                                                                                                                                                                                                                                                                                                                                                                              |
| The Angus, Simmental, Highland, bison and yak assemblies the lanes align, from NCBI                                              | [UOA_Angus_1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_003369685.2/), [ARS_Simm1.0](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_018282465.1/), [ARS_UNL_Btau-highland_paternal_1.0_alt](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_009493655.1/), [ARS-UCSC_bison1.0](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_018282365.1/), [ARS_UNL_BGru_maternal_1.0_p](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_009493645.1/) |
| The bosTau9 (ARS-UCD1.2) reference the POLLED reads are called against, 0.8 GB                                                   | [bosTau9.fa.gz](https://genome-browser.s3.amazonaws.com/goldenPath/bosTau9/bigZips/bosTau9.fa.gz)                                                                                                                                                                                                                                                                                                                                                     |
| The Swiss Comparative Bovine Resequencing panels' short reads, one BAM per animal, of which only the POLLED window is range-read | [PRJEB18113](https://www.ebi.ac.uk/ena/browser/view/PRJEB18113), [PRJEB83441](https://www.ebi.ac.uk/ena/browser/view/PRJEB83441)                                                                                                                                                                                                                                                                                                                      |
| The BovineSNP50 v3 manifest, which places the chip's markers by probe sequence                                                   | [bovinesnp50-v3-a2-manifest-file-csv.zip](https://support.illumina.com/content/dam/illumina-support/documents/downloads/productfiles/bovinesnp50/v3/bovinesnp50-v3-a2-manifest-file-csv.zip)                                                                                                                                                                                                                                                          |
| Upadhyay et al.'s Nanopore reads of two trios, streamed and never downloaded                                                     | [PRJEB98370](https://www.ebi.ac.uk/ena/browser/view/PRJEB98370)                                                                                                                                                                                                                                                                                                                                                                                       |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                        | File                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Each assembly's walk through the graph, filed by its place on bosTau9                             | [bovine-arsucd12-minigraph.bosTau9.walks.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bosTau9.walks.gz)                                 |
| Each assembly's walk without its changes under 1,000 bp, for wide views                           | [bovine-arsucd12-minigraph.bosTau9.walks.gz.paths.events.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bosTau9.walks.gz.paths.events.gz) |
| The bubble index, where assemblies' paths split and rejoin                                        | [bovine-arsucd12-minigraph.bubbles.bed.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bubbles.bed.gz)                                     |
| The overview a tube map uses when zoomed out, with variants under 10 kb folded into the reference | [bovine-arsucd12-minigraph.joined.fold10000.graph.bed.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.joined.fold10000.graph.bed.gz)       |
| The deconstructed callset, a genotype column for each assembly but the reference                  | [bovine-arsucd12-minigraph.vcf.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.vcf.gz)                                                     |
| The callset's sample table, each assembly's breed and lineage                                     | [bovine-arsucd12-minigraph.samples.tsv](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.samples.tsv)                                           |
| Each locus's assemblies, each aligned to the next                                                 | [bovine_lanes.kit.paf](https://jbrowse.org/demos/bovine_lanes/bovine_lanes.kit.paf), and `hspa1a` and `tas2r46` beside it                                           |
| Each assembly's genes at the three loci, placed by Liftoff                                        | [ANG.gff3.gz](https://jbrowse.org/demos/bovine_lanes/genes/ANG.gff3.gz), and the other assemblies' beside it                                                        |
| OMIA's causal variants, with both POLLED alleles                                                  | [omia-variants.gff3](https://jbrowse.org/pangenome/bovine-arsucd12/omia-variants.gff3)                                                                              |
| The POLLED panel's phased haplotypes at the chip's markers                                        | [bovine_polled_haplotypes.snp50.vcf.gz](https://jbrowse.org/demos/cattle/bovine_polled_haplotypes.snp50.vcf.gz)                                                     |
| The same haplotypes at every SNP                                                                  | [bovine_polled_haplotypes.wgs.vcf.gz](https://jbrowse.org/demos/cattle/bovine_polled_haplotypes.wgs.vcf.gz)                                                         |
| The haplotypes' samples table: allele, animal, breed and horns                                    | [bovine_polled_haplotypes.samples.tsv](https://jbrowse.org/demos/cattle/bovine_polled_haplotypes.samples.tsv)                                                       |
| The Holstein-Friesian trio's reads at POLLED                                                      | [HF964.bam](https://jbrowse.org/demos/cattle/HF964.bam), and `HF963.bam` and `HF962.bam` beside it                                                                  |

</details>

## Find where the assemblies differ most on chr23 {#overview-of-chr23-with-one-node-per-variant-region}

Zoomed out, the graph track draws each assembly's route without its smaller
changes, and the key says how small. Over a whole chromosome that hides changes
under about 500 kb. No assembly has a larger one on chr23, so the graph is a
plain bar there, and a curve shows where to zoom in.

- Open
  [chr23 on the portal page](https://genomes.jbrowse.org/pangenomes/bovine/?region=chr23)
  and press **Open in JBrowse**. It opens at `chr23:1-52,498,615`.
- Turn on **Bovine super-pangenome: variability (segments per bubble)** in the
  track selector, a curve of where the assemblies differ most.
- Enter `chr23:25,500,000-27,000,000` in the location box, at the curve's
  highest peak. The graph now draws changes of about 16 kb or more.

<Figure caption="Top: segments per bubble along chromosome 23, highest at BoLA, the cattle MHC. Bottom: 1.5 Mb of BoLA in the graph. An arch over the bar skips sequence the reference has, and a dark line under it is sequence the reference lacks." src="/img/pangenome/bovine_whole_chromosome.png" />

## Open HSPA1A with the assemblies as lanes

ARS-UCD1.2 lacks an 11 kb segment beside the heat shock gene _HSPA1A_. The
segment holds _HSPA1B_, a near-identical copy of the gene (Leonard et al. 2022).

- On the portal page, type `chr23:27,508,000-27,536,000` into the region box and
  press **Open in JBrowse**. The graph draws the segment as a loop off the
  reference, with the callset below.
- For the lanes, here and at the loci below, use the link under each figure, or
  [load them as a track](#align-the-assemblies-as-lanes).

Each lane is an assembly aligned to the lane above it, with bosTau9's RefSeq
genes placed on it. Here they are Angus, gaur, bison and yak, whose stretch is
on an unplaced contig.

The ribbons on either side of Angus are blue because its chromosome is stored in
the other direction, not because of an inversion.

The callset gives yak the reference's allele here, though its lane has the
segment: the graph was built one chromosome at a time, and this contig is not
placed on yak's chromosome 23.

<Figure caption="HSPA1A with the graph over four assemblies as lanes. The graph's loop is the 11 kb segment ARS-UCD1.2 lacks. Each lane has it, and its header counts an 11 kb insertion. Liftoff places the reference's one HSPA1A once, so a lane's second copy has no gene drawn on it." src="/img/pangenome/bovine_bola.png" />

## Open published variants

Each locus below is a structural variant a paper reported in one of these breeds
or species. The assemblies without it are the control.

### Open the repeat upstream of KIT

Simmental and Hereford cattle have white heads. Milia et al. (2025) tied the
trait to a variable number of tandem 14.3 kb repeats upstream of _KIT_. The
color-headed assemblies they built have only part of one copy.

On the portal page, open `chr6:70,050,000-70,260,000`. The lanes are Simmental
and Angus.

<Figure caption="Upstream of KIT with the graph over Simmental and Angus as lanes. Simmental has one 14.3 kb repeat copy more than ARS-UCD1.2, a loop in the graph. Angus lacks 21 kb, which the arc skips. A white wedge is sequence that one of two lanes lacks." src="/img/pangenome/bovine_kit.png" />

### Open the TAS2R46 deletion in gaur

_TAS2R46_ encodes a bitter taste receptor. Leonard et al. (2022) found a 17 kb
deletion in gaur that removes it. On the portal page, open
`chr5:98,575,000-98,615,000`. The lanes are Highland, Angus and gaur.

<Figure caption="TAS2R46 with the graph, the callset and three assemblies as lanes. Only gaur has the 17 kb deletion allele (red), and its lane skips TAS2R46 and LOC782957. Blue rows have the record's other allele, a 955 bp insertion." src="/img/pangenome/bovine_tas2r46.png" />

## Follow POLLED from chip haplotypes to Nanopore reads

Cattle without horns are called polled. Two dominant alleles at the POLLED
locus, near the start of chromosome 1, account for nearly all polled European
cattle:

- the Celtic allele (Pc), a 212 bp duplication over a 10 bp deletion
- the Friesian allele (Pf), an 80,128 bp tandem duplication

The horned allele is p. A collapsed assembly folds the Friesian duplication's
two near-identical copies into one, so we look for it in reads instead of lanes.

The figures repeat two published results:

- [Medugorac et al. 2012](https://doi.org/10.1371/journal.pone.0039477) (Fig.
  1b) found one haplotype of the BovineSNP50 genotyping chip in nearly all
  polled animals, and in horned sires. We look for it in 306 Swiss animals.
- [Upadhyay et al. 2025](https://doi.org/10.1186/s12711-025-01009-6) (Fig. 3d)
  showed the split reads of the bull above. We add the dam and the calf.

### Phase the panel's haplotypes around POLLED

The panel is 306 animals from the Swiss Comparative Bovine Resequencing panels:
every Pc or Pf carrier, and up to ten non-carriers per breed. Call SNPs jointly
over the 2 Mb around the locus:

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

Add each animal's Pc and Pf genotypes to the VCF as two more sites, from any
assay. The build script calls them from short reads that cross each allele's
junctions. Beagle then phases the whole set, and every haplotype comes out with
Pc, Pf or neither:

<!-- from: scripts/build_bovine_polled_reads.sh -->

```bash
# seed=1: Beagle samples at random, so runs differ unless the seed is pinned
beagle gt=snps_with_alleles.vcf out=phased seed=1
```

The build script turns Beagle's output into:

- a VCF at the chip's markers and one at every SNP, each with one haploid column
  per haplotype, `<animal> a` and `<animal> b`
- a samples table with the allele of each haplotype

```text
name	haplotype	animal_alleles	breed	breed_horns
Holstein RM5804 b	Pf	Pf/p	Holstein	both
```

Compress and index each VCF:

```bash
bgzip haplotypes.snp50.vcf
tabix -C haplotypes.snp50.vcf.gz
```

### Load the haplotypes at the chip's markers

In the portal's session, or any with bosTau9, add OMIA's causal variants, which
mark where the two alleles sit:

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

Then add the haplotypes at the chip's 53 markers. The track config:

- reads the samples table through `samplesTsvLocation`
- facets the rows by `haplotype`, Pf first, and colors their label bars by it
- draws the markers as equal columns (`variantLayout: "columns"`), since they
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

Open `chr1:2,380,001-2,780,000`. Its eleven markers are Medugorac et al.'s nine
core markers, `chr1:2,482,685-2,703,664`, and one either side. Grey is the
reference genome's base and blue the other.

<Figure caption="One row per haplotype, one column per chip marker, rows grouped by POLLED allele. At the nine middle markers the Pf and Pc rows are nearly all grey, as are most p rows." src="/img/pangenome/bovine_polled_chip.png" />

Over the core, nearly every Pf and Pc haplotype and most p haplotypes have the
reference's alleles:

| Haplotypes | With Medugorac et al.'s AGACAAGGA over the core |
| ---------- | ----------------------------------------------- |
| Pf         | 40 of 41                                        |
| Pc         | 141 of 152                                      |
| p          | 268 of 418                                      |

So the chip haplotype does not tell a polled chromosome from a horned one.

### Load the same haplotypes at every SNP

The chip's markers are sparse, so load the same rows at every SNP. The config is
the chip track's with `wgs` in place of `snp50`, the default genomic layout, and
the records band hidden:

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

Open `chr1:2,400,001-2,790,000`, the core and its flanks:

<Figure caption="The same rows at every SNP, grey where a haplotype matches the reference. The Pf and Pc rows are mostly grey until just past the Friesian duplication, where the Pf rows turn blue. Two blocks of p rows, at the top and bottom of p, differ throughout." src="/img/pangenome/bovine_polled_wgs.png" />

Over the core's 2,616 SNPs, the median Pf or Pc haplotype differs from the
reference at eight or nine. From 2.74 Mb the Pf haplotypes part from the Pc
ones.[^beagle]

### Align a trio's Nanopore reads to the locus

The rest follows one Holstein-Friesian trio from Upadhyay et al.:

- the sire HF964, Pf/Pf by genotype
- the dam HF963, p/p
- their horned calf HF962

A Pf/Pf animal has the 80,128 bp segment four times and its flanks twice, so its
depth should be about twice as high over the segment.

Align each animal's reads to the whole genome, so that a read from elsewhere
cannot pile onto the locus. ENA has these runs only as whole-genome FASTQ, so
the build script streams them and first keeps the reads that hit 700 kb around
the locus.

<!-- from: scripts/build_bovine_polled_reads.sh -->

```bash
# -Y soft-clips a split read's supplementary parts, keeping its sequence;
# --MD writes the tag the pileup reads mismatches from
minimap2 -a -Y --MD -x map-ont bosTau9.fa.gz reads.fq.gz |
  samtools sort -o reads.bam -
```

Index it. The track below reads a CSI index:

<!-- from: scripts/build_bovine_polled_reads.sh -->

```bash
samtools index -c reads.bam
```

### Load the trio's reads as coverage over the duplication

Each animal's reads load as an `AlignmentsTrack`. The config:

- fixes the coverage axis at 0 to 60, so that the three animals compare
- sorts split reads to the top and leaves mismatches out of the pileup
- draws split reads as arcs over the coverage, with their counts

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

Add the dam and the calf the same way, with their IDs in place of `HF964` in the
`trackId`, `name` and `uri`:

- `bovine_polled_ont_HF963`, with `(dam, p/p)` in the `name`
- `bovine_polled_ont_HF962`, with `(horned calf, p/p)`

Then open `chr1:2,590,001-2,750,000` with the OMIA track above them:

<Figure caption="The sire, dam and calf across the Friesian duplication, coverage over reads. The sire's depth about doubles across the segment, and an arc joins its two ends. The dam's and calf's depth stays flat. The dam has about half the sire's depth over the flanks." src="/img/pangenome/bovine_polled_trio.png" />

The sire's depth fits a duplication on both his chromosomes. The calf's flat
depth shows that the chromosome the sire passed on lacks it.[^hf963]

### Open the duplication's two ends side by side

The arc joins the segment's end back to its start, the junction a tandem
duplication makes. To see both sides of it, type the two windows into the
location box, end first:

```text
chr1:2,707,501-2,710,500 chr1:2,627,801-2,630,800
```

In the sire's track menu, pick **Group by → Split reads** to put his split reads
in a separate band:

<Figure caption="The segment's end, left, beside its start, right. The sire's split reads stop at the end and restart at the start, with the arc joining them. The dam's and calf's reads run straight across both." src="/img/pangenome/bovine_polled_joins.png" />

<Tour name="pangenome_cattle/duplication_joins" caption="Go from the whole segment to its two ends in JBrowse, one step at a time." />

## Load the graph in your own JBrowse {#load-the-graph}

The portal loads these tracks for you. In your own JBrowse, load the reference,
then the graph track. In its adapter:

- `walksUri` is the full address, without `.walks.gz`, of the
  [walk file](#make-the-walk-file), which lists each assembly's route through
  the graph. For a file beside `config.json`, replace it with
  `"walksLocation": { "uri": "bovine-arsucd12-minigraph.bosTau9.walks.gz" }` and
  `"walksIndex": { "uri": "bovine-arsucd12-minigraph.bosTau9.walks.gz.idx" }`
- `eventsLocation` names a file made [from the walk file](#make-the-walk-file):
  each assembly's route without its changes under 1,000 bp. The track draws a
  view wider than 5 Mb from it, up to a whole chromosome. Yours is
  `bovine-arsucd12-minigraph.bosTau9.walks.gz.events.gz`
- `coarse` is the prefix of the
  [overview folded at 10 kb](#make-the-bubbles-and-the-coarse-tier), which a
  drawing with no routes in it, such as a tube map, takes when zoomed out
- `assemblyNameToPanSN` maps the assembly to the walk file's reference names,
  such as `bosTau9#0#chr23`

The URLs are our hosted copy. For your own build, swap all three.

```json addassembly genome=bosTau9
{
  "name": "bosTau9",
  "aliases": ["ARS-UCD1.2"],
  "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/bosTau9/bigZips/bosTau9.2bit",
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
    "eventsLocation": {
      "uri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bosTau9.walks.gz.paths.events.gz"
    },
    "coarse": {
      "uri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.joined.fold10000",
      "format": 2,
      "aboveBpPerPx": 1000
    },
    "assemblyNameToPanSN": { "bosTau9": "bosTau9#0" }
  }
}
```

Add the RefSeq genes, and the number of segments in each bubble as a curve. The
graph track also outlines each exon in gold along the reference's path.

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

The callset has one record per bubble, with a genotype for each assembly but the
reference. Its samples are the three-letter codes on the graph's paths, which
the first column of the sample table has to match:

```text
name	breed	lineage
ANG	Angus	taurine
BIS	Bison	bison
```

JBrowse leaves out a sample the table doesn't list, with a warning on the track,
and draws no rows if none match.

In the display config:

- `rows.field: "haplotype"` draws one row per assembly. Blue is a site's
  commonest alternate allele and red any other; with a single multiallelic site
  in view, each allele gets a color.
- `rows.sort` lists the cattle breeds above the wild species, and `rows.labels`
  writes each breed beside its row
- `rows.color` colors each row's label bar by the sample table's `lineage`
  column, with a
  [grammar-of-graphics color scale](/docs/config_guides/mark_display)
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

Each lane is an assembly the graph was built from, and the band above it is its
pairwise alignment to the lane above.

Most of the assemblies are FASTA files at NCBI. The gaur is the `G_hifiasm`
sample of an AGC archive. We take the graph's `GAU` path to be that sample,
since Leonard et al. (2023) built the graph from the hifiasm assemblies.

```bash
# getset writes one sample's sequences as FASTA; listset names the samples
agc getset assemblies.agc G_hifiasm > gaur.fa
```

For each locus,
[`build_bovine_lanes.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_bovine_lanes.sh)
cuts out the stretch of each assembly that the bosTau9 window aligns to. Then it
aligns each stretch to the one above it:

<!-- from: scripts/build_bovine_lanes.sh -->

```bash
# -c writes the CIGAR the lanes draw indels from, --eqx splits its matches
#   from its mismatches
# --secondary=no keeps the primary chain of each pair, so a tandem copy
#   aligns once and the extra copies are insertions
minimap2 -c --eqx -x asm20 --secondary=no lower.fa upper.fa > pair.paf
```

The script also aligns each stretch to the bosTau9 window, because the display
places each lane by that alignment. Every sequence name is PanSN,
`<assembly>#0#<contig>`, so one PAF holds every pair at a locus.

Liftoff places the window's RefSeq genes on each stretch:

<!-- from: scripts/build_bovine_lanes.sh omits: -u -->

```bash
# -a 0.9: a gene whose exons align over less than 90% of their length is
#   marked partial_mapping=True
# -s 0.9: one whose exons align below 90% identity is marked low_identity=True
liftoff -g window.genes.gff -o stretch.liftoff.gff3 -a 0.9 -s 0.9 \
  stretch.fa window.fa
```

The script then shifts the PAF and the genes back onto each assembly's contigs,
and filters the genes:

- `low_identity=True` genes are dropped, so that a gene the assembly lacks is
  not drawn on a paralog. Gaur's _TAS2R46_ otherwise lands on another bitter
  taste receptor at 81% identity.
- `partial_mapping=True` genes stay. They match at 90% identity or more over
  part of their length, as when a deletion takes out some of the exons.

Each lane needs an assembly, which can be just a chromosome sizes file, and a
gene track. These are Angus's; the other lanes' differ in the code in place of
`ANG`:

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

Each locus's PAF is one synteny track. The multi-way synteny display draws
bosTau9 on top and a lane per assembly below, in `rows.sort` order, and finds
each lane's gene track by its assembly:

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

The other two loci take the same form:

| Track                                                             | File                       | Lanes                      |
| ----------------------------------------------------------------- | -------------------------- | -------------------------- |
| Bovine assemblies at HSPA1A, each aligned to the next (minimap2)  | `bovine_lanes.hspa1a.paf`  | `ANG`, `GAU`, `BIS`, `YAK` |
| Bovine assemblies at TAS2R46, each aligned to the next (minimap2) | `bovine_lanes.tas2r46.paf` | `HIG`, `ANG`, `GAU`        |

## Build the bovine graph

The Zenodo archive (Leonard et al. 2023) holds one
[minigraph](https://github.com/lh3/minigraph) graph (Li et al. 2020) per
autosome, with every assembly's path as a P line. Each graph numbers its
segments from 1, so the build script renumbers them before joining the 29
graphs.

### Make the walk file

The build script names each P line in PanSN, such as `ANG#0#chr23`, with the
Hereford path renamed `bosTau9`, and writes the joined graph as `walks.gfa.gz`.
Then:

<!-- from: scripts/build_bovine_pangenome.sh -->

```bash
# --walks: write bovine-arsucd12-minigraph.bosTau9.walks.gz and its index, in
#   bosTau9's coordinates
gfa-to-tabix walks.gfa.gz --walks --refs bosTau9 -o bovine-arsucd12-minigraph
# events: write bovine-arsucd12-minigraph.bosTau9.walks.gz.events.gz and its index, each
#   assembly's route without its changes under 1,000 bp, for wide views
gfa-to-tabix events bovine-arsucd12-minigraph.bosTau9.walks.gz
```

### Make the bubbles and the coarse tier

The bubbles and the coarse tier are made from an rGFA, whose tags give each
segment's contig, offset and rank.
[`gfa_paths_to_rgfa.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/gfa_paths_to_rgfa.py)
recovers those tags from the P lines and writes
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

`vg deconstruct` runs once per chromosome. It writes a record per bubble at
every level of nesting, so a nested bubble repeats its parent's alleles, and
`vcfbub` keeps the outer record:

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

For a graph of your own:

- `vg deconstruct` reads each assembly's path from a P line. A minigraph rGFA
  has none, so use `minigraph --call`, which maps each assembly back through the
  graph and writes its allele at every bubble.
- The VCF's CHROM column is the `-p` path name, which has to equal the
  assembly's refName.

## Reproduce it end to end

[`build_bovine_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_bovine_pangenome.sh)
builds the graph's files. It needs GNU tools, so run it on Linux. It downloads
the 12 GB Zenodo archive, then:

- joins the autosomes' graphs and recovers their rGFA tags, and stops if the
  reference path's chromosome lengths differ from bosTau9's
- writes the walk file, the bubbles and the coarse tier
- deconstructs the callset, one chromosome at a time

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_bovine_pangenome.sh
bash build_bovine_pangenome.sh
```

[`build_bovine_lanes.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_bovine_lanes.sh)
builds the lanes. It downloads bosTau9 and the six assemblies, then:

- finds the stretch of each assembly that each bosTau9 window aligns to
- aligns each stretch to the one above it
- places bosTau9's RefSeq genes on each stretch with Liftoff
- lifts the alignments and genes onto each assembly's contigs

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_bovine_lanes.sh
bash build_bovine_lanes.sh
```

[`build_bovine_polled_reads.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_bovine_polled_reads.sh)
builds the POLLED files. It:

- range-reads each panel animal's POLLED window from ENA, with no whole BAM
  download
- calls Pc and Pf per animal from junction reads and depth
- phases the panel with Beagle, and writes the haplotypes at the chip's markers
  and at every SNP
- streams two Nanopore trios, realigns the reads that hit the locus, and prints
  each animal's depth over the segment

The trio step streams whole Nanopore runs and takes hours. Its settings:

- `STEPS=long` runs that step alone
- `SAMPLES="HF964 HF962"` picks animals
- `LONG_PARTIAL=1` keeps the reads before a stream's error, as HF963's
  needs;[^hf963] without it the build stops there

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
    HF963's ENA stream ended in a compression error, so its track holds the
    reads up to the error: 9.4× over the flanks, against the 9.68× the paper
    reports genome-wide. Upadhyay et al. give her genotype and not her horn
    status.
