---
title: Structural variants (Dog10K)
sidebar_label: Dog10K (SVs)
description:
  Read a deletion, a duplication, an insertion and a retrogene footprint across
  dog breeds, one row per animal under the gene each variant sits in
guide_category: Tutorials
tutorial_category: Population genomics
tutorial_subcategory: Dog10K
---

Dog breeds differ by large structural variants, some of them tied to a breed's
traits, such as a deletion in _NHEJ1_ behind Collie eye anomaly, a duplication
of the amylase gene _AMY2B_, a SINE insertion in _RNASE1_, and the footprint an
_FGF4_ retrogene leaves at its parent gene. We:

- load the _NHEJ1_ slice of a Dog10K SV callset as a variant track, facet its
  rows by clade from a sample sheet, and filter it to the deletion record
- add OMIA's curated record of the same deletion as a feature track
- load the _AMY2B_ and _RNASE1_ slices with the same animals in the same row
  order, colored by group
- load the _FGF4_ intron records, then open a linear synteny view with the two
  retrocopies aligned to their parent gene

## Prerequisites

- the `UU_Cfam_GSD_1.0` dog assembly (UCSC calls it canFam4), loaded below; the
  [assemblies guide](/docs/config_guides/assemblies) shows how to build one
- `bcftools` built with libcurl
- `curl`
- `python3`
- htslib (`tabix`)
- `minimap2` and `samtools`, for the
  [FGF4 alignments](#align-the-retrocopies-to-fgf4)
- the UCSC `liftOver` binary for the OMIA track, which the build script fetches
  itself

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,bcftools,htslib,minimap2,twoBitToFa -->

```bash
# Debian/Ubuntu
sudo apt install samtools bcftools tabix minimap2
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools bcftools htslib minimap2 \
  ucsc-twobittofa
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/twoBitToFa
chmod +x ~/.local/bin/twoBitToFa
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,bcftools,htslib,minimap2,twoBitToFa -->

The scripts write local files, which [JBrowse Desktop](/docs/quickstart_desktop)
opens by path and JBrowse Web takes through **Add track**.

## The data

Two Dog10K structural-variant callsets from Schall & Kidd
([2025](https://doi.org/10.1093/gbe/evaf173)), read directly over HTTP, plus
supporting UCSC and OMIA tracks and two sequenced retrocopies from GenBank.

The tracks below read local files that the
[build script](#reproduce-it-end-to-end) writes from these, so run it first, or
slice any tabix-indexed SV VCF of your own the same way.

| What it is                                                                                                                                                                                                                                 | File                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The Zenodo Paragraph callset, 5.9 GB, with the _NHEJ1_ deletion and the _RNASE1_ insertion                                                                                                                                                 | [content](https://zenodo.org/api/records/14968874/files/Dog10k_manta_paragraph.vcf.gz/content)                                                                  |
| The Michigan Manta aggregate callset, 1.08 GB, with the _AMY2B_ duplication and the _FGF4_ intron records                                                                                                                                  | [SV-genotype-v2.merge.agg_only.08032022.vcf.gz](https://kiddlabshare.med.umich.edu/dog10K/Manta-SV_2022-03-28/SV-genotype-v2.merge.agg_only.08032022.vcf.gz)    |
| The sample table, breed and category per animal, behind every figure on this page                                                                                                                                                          | [dog10K-alignment-sample-table.2022-02-23-v7.txt](https://kiddlabshare.med.umich.edu/dog10K/sample-information/dog10K-alignment-sample-table.2022-02-23-v7.txt) |
| OMIA's database dump, with the Collie eye anomaly record OMIA curates independently of either callset                                                                                                                                      | [omia.sql.gz](https://omia.org/static/omia.sql.gz)                                                                                                              |
| The canFam3-to-canFam4 chain that lifts OMIA's coordinates                                                                                                                                                                                 | [canFam3ToCanFam4.over.chain.gz](https://hgdownload.soe.ucsc.edu/goldenPath/canFam3/liftOver/canFam3ToCanFam4.over.chain.gz)                                    |
| The `UU_Cfam_GSD_1.0` gene annotation from [genomes.jbrowse.org's canFam4](https://genomes.jbrowse.org/ucsc/canFam4/), used to check the _FGF4_ records against the gene's introns and to draw the parent-gene track in the synteny figure | [ncbiRefSeq.gff.gz](https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz)                                                                                         |
| The CFA18 retrocopy, MF040222, fetched from GenBank                                                                                                                                                                                        | [efetch.fcgi](https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=MF040222&rettype=fasta&retmode=text)                                      |
| The CFA12 retrocopy, MF040221, fetched from GenBank                                                                                                                                                                                        | [efetch.fcgi](https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=MF040221&rettype=fasta&retmode=text)                                      |
| The _FGF4_ parent-locus sequence the two retrocopies are aligned against, over UCSC's canFam4 REST API                                                                                                                                     | [sequence](https://api.genome.ucsc.edu/getData/sequence?genome=canFam4;chrom=chr18;start=48865000;end=48876000)                                                 |
| The published CRAMs of fifteen Dog10K dogs, from which the build script slices reads at _FGF4_ and _AMY2B_ into small BAMs on jbrowse.org                                                                                                  | [cram-share/](https://kiddlabshare.med.umich.edu/dog10K/cram-share/)                                                                                            |

## Load the UU_Cfam_GSD_1.0 dog assembly

The tracks name `UU_Cfam_GSD_1.0`, the Dog10K reference that UCSC calls canFam4.
We load it from UCSC's 2bit, with the alias file that maps the `chr` names to
GenBank accessions:

```json addassembly
{
  "name": "UU_Cfam_GSD_1.0",
  "aliases": ["canFam4"],
  "sequence": {
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/canFam4/bigZips/canFam4.2bit"
    }
  },
  "refNameAliases": {
    "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/canFam4/bigZips/canFam4.chromAlias.txt"
  }
}
```

The figures also show NCBI's RefSeq genes as a track:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "canFam4_ncbi_refseq",
  "name": "NCBI RefSeq genes (canFam4)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "gffGzLocation": {
      "uri": "https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz"
    },
    "index": {
      "indexType": "CSI",
      "location": {
        "uri": "https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz.csi"
      }
    }
  }
}
```

## Slice the NHEJ1 locus out of the Paragraph callset

Schall and Kidd genotyped long-read-discovered structural variants across the
Dog10K collection and flagged those whose allele frequencies track breed clades
(groups of related breeds). One is a 7.8 kb deletion in an intron of _NHEJ1_,
the variant [Parker et al. (2007)](https://doi.org/10.1101/gr.6772807) tied to
Collie eye anomaly.

The Paragraph callset (Manta's structural variant calls, genotyped in every
sample with Illumina's Paragraph) is a large VCF across dogs and wolves,
published on [Zenodo](https://doi.org/10.5281/zenodo.14968873) with a tabix
index, so `bcftools` fetches only the locus. Zenodo serves the data and index
from separate URLs, so the index is named explicitly:

<!-- from: scripts/build_dog10k_nhej1_sv.sh -->

```bash
Z=https://zenodo.org/api/records/14968874/files
SV=$Z/Dog10k_manta_paragraph.vcf.gz/content
SVI=$Z/Dog10k_manta_paragraph.vcf.gz.tbi/content
# --force-samples: skip names in sv.samples that the VCF lacks
bcftools view -r chr37:25500000-25620000 -S sv.samples --force-samples \
  -Oz -o dog10k_nhej1_svs.vcf.gz "$SV##idx##$SVI"
tabix -C -p vcf dog10k_nhej1_svs.vcf.gz
```

`sv.samples` comes from the Dog10K sample table and lists:

- every Collie, Shetland Sheepdog and Silken Windhound in the analysis set
- four Lancashire Heelers, a breed where Collie eye anomaly is reported
- Australian Shepherds, German Shepherds and Labrador Retrievers, breeds with no
  reported association
- four Greek gray wolves, the outgroup

## Load the NHEJ1 slice with breed labels

An SV VCF loads as an ordinary `VariantTrack`. The variant display draws one row
per sample across the variant's genomic span, so a 7.8 kb deletion is a 7.8 kb
block. The track below also:

- reads the build script's `dog10k_nhej1_samples.tsv`, whose `clade` column
  `facet` splits the rows on, one section per clade
- filters the window's records to the 7.8 kb deletion. A second deletion within
  its span is a no-call in the dogs homozygous for the larger one, which have no
  reads there to genotype it from, and would stripe their rows yellow

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "dog10k_nhej1_svs",
  "name": "Dog10K structural variants at NHEJ1",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "dog10k_nhej1_svs.vcf.gz",
    "csi": true,
    "samplesTsvLocation": { "uri": "dog10k_nhej1_samples.tsv" }
  },
  "displayDefaults": {
    "facet": {
      "field": "clade",
      "sort": ["Collie clade", "Other breeds", "Gray wolf"]
    },
    "filter": ["jexl:feature.start == 25574004"]
  }
}
```

The VCF names each sample by its Dog10K ID. In
[grammar-of-graphics](/docs/config_guides/mark_display) terms, `rows` orders the
sample rows, names them, and pins a color on each row's label bar. The session
below sets all three for two animals, and every row in the figure is named the
same way. **Edit colors/arrangement...** in the track menu writes them as you
rename and recolor rows by hand.

```json session config=test_data/dog10k/config.json
{
  "defaultSession": {
    "name": "NHEJ1 deletion",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "UU_Cfam_GSD_1.0",
        "loc": "chr37:25,570,000-25,580,000",
        "tracks": [
          {
            "trackId": "dog10k_nhej1_svs",
            "type": "LinearVariantDisplay",
            "rows": {
              "sort": ["COLL000001", "CLUPGR000001"],
              "labels": { "COLL000001": "Collie 1", "CLUPGR000001": "Wolf 1" },
              "colors": { "COLL000001": "#0072B2", "CLUPGR000001": "#E69F00" }
            }
          }
        ]
      }
    ]
  }
}
```

## Add OMIA's record of the NHEJ1 deletion

[OMIA](https://omia.org), Online Mendelian Inheritance in Animals, curates the
published causal variants of Mendelian traits. Its Collie eye anomaly record
(OMIA 000218-9615) is this deletion. OMIA gives the span on CanFam3.1, and the
build script lifts it to canFam4 with the UCSC chain:

<!-- from: scripts/build_omia_dog_variants.sh -->

```bash
# liftOver is UCSC's binary, which the build script downloads; omia_canFam3.bed
# holds OMIA's CanFam3.1 records, which the script writes from omia.sql.gz
curl -fO https://hgdownload.soe.ucsc.edu/goldenPath/canFam3/liftOver/canFam3ToCanFam4.over.chain.gz
./liftOver omia_canFam3.bed canFam3ToCanFam4.over.chain.gz lifted.bed unmapped.bed
wc -l < unmapped.bed   # records the chain could not place
```

```json addtrack
{
  "trackId": "omia_dog_variants",
  "name": "OMIA causal variants (dog)",
  "uri": "omia_dog_variants.gff3.gz",
  "csi": true,
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "displayDefaults": {
    "labels": { "description": "jexl:feature.inheritance" }
  }
}
```

The label under the bar shows the mode of inheritance, and clicking the bar
opens the rest of the record, including whether the build lifted it from
CanFam3.1.

Add the OMIA track and the assembly's gene annotation to the session above to
see where the deletion falls in _NHEJ1_:

<Figure caption="The 7.8 kb deletion in an NHEJ1 intron that OMIA records as Collie eye anomaly. Only Collie-clade dogs carry it: pale blue rows carry one copy, and the four dark rows, all Collies, carry two." src="/img/dog10k-nhej1-cea-deletion.png" />

No reads are hosted for this deletion: none of the fifteen dogs whose CRAMs the
Dog10K share publishes is a Collie-clade dog.

## Load AMY2B and RNASE1 slices with matching row order

A 14.9 kb duplication (`DUP`) at chr6:47,375,677 in the Michigan Manta callset
spans the pancreatic amylase gene _AMY2B_ end to end. Extra copies help dogs
digest starch, a change
[Axelsson et al. (2013)](https://doi.org/10.1038/nature11837) tied to
domestication. The
[dog pangenome page](https://genomes.jbrowse.org/pangenomes/dog/) opens the same
locus in whole dog and wolf assemblies, where each extra copy lengthens a
haplotype by about 15 kb.

A 223 bp SINE (short interspersed nuclear element) insertion in pancreatic
ribonuclease (_RNASE1_) sits at chr15:18,164,072 in the Zenodo Paragraph set.
[`build_dog10k_amy2b_sv.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dog10k_amy2b_sv.sh)
prints both records' genotypes tallied by population.

The build script slices the same animals from both callsets in the same order:

- two ordinary breeds
- the three Arctic breeds
- the English Springer Spaniels and Czechoslovakian Wolfdogs
- the Alaskan village dogs
- every gray wolf, labelled by country

It then joins the two slices into one VCF with `bcftools concat`, which needs
only that the samples match, so one track draws both records with one row per
animal. `variantLayout: "columns"` gives each record a column of the same width,
however far apart the two genes are, and `facet` splits the rows into breed
dogs, village dogs and wolves:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "dog10k_diet_svs",
  "name": "Dog10K SVs at AMY2B and RNASE1 (dogs and every wolf)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "dog10k_diet_svs.vcf.gz",
    "csi": true,
    "samplesTsvLocation": { "uri": "dog10k_amy2b_samples.tsv" }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "variantLayout": "columns",
      "rows": { "color": "group" },
      "facet": {
        "field": "group",
        "sort": ["Breed dog", "Village dog", "Gray wolf"]
      },
      "height": 860
    }
  ]
}
```

The row labels come from a samples TSV. Its first column is the sample name and
every other column is an attribute that `rows.color` and `facet` can name.

Type both genes into the location box, separated by a space, to open them side
by side: `chr6:47,370,000-47,395,000 chr15:18,160,000-18,169,000`.

<Figure caption="One row per animal, one column per record. The amylase duplication (left) is in 27 of 31 dogs and 5 of 55 wolves; the RNASE1 insertion (right) is in 26 wolves, each on one allele, and in no dog. Pale blue is one allele, dark blue both." src="/img/dog10k-diet-genes.png" />

A genotype marks whether an animal has the duplication, so an animal with four
copies and one with twenty are both `1/1`.

### See the duplication in a carrier's reads

The Dog10K share publishes CRAMs for fifteen dogs, and every one of them carries
the duplication, so there are no reads from a dog without it to compare.
[`build_dog10k_sv_reads.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dog10k_sv_reads.sh)
slices a few kilobases of those CRAMs into BAMs on jbrowse.org. A Greenland Dog
homozygous for the duplication loads as an alignments track:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "dog10k_amy2b_reads_gree",
  "name": "Greenland Dog GREE000003 reads at AMY2B (duplication carrier)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "BamAdapter",
    "uri": "https://jbrowse.org/demos/dog10k_sv_reads/dog10k_amy2b_GREE000003.bam"
  }
}
```

Open `chr6:47,370,000-47,396,000` with the genes and that track, and choose
**Group by → Split reads** in its track menu, which puts the reads with a
supplementary alignment in a band of their own. A second view at
`chr6:47,390,150-47,390,910` shows the right end at base scale:

<Figure caption="One Greenland Dog's reads over the amylase duplication (top) and its right end at base scale (bottom). Depth is about six times the flanks' across it (124 reads deep against 20), and reads split at both ends, where the copies join; at the right end every split read stops at the same base." src="/img/dog10k-amy2b-reads.png" />

## Find an FGF4 retrogene among the intron deletions

Each record so far is the variant its type names. A deletion record can also
mark an insertion somewhere else in the genome.
[Parker et al. (2009)](https://doi.org/10.1126/science.1173275) tied
breed-defining short legs to an expressed _FGF4_ retrogene, a copy of the
spliced _FGF4_ mRNA reinserted elsewhere in the genome. The copy has no introns,
so short reads from it map to the parent gene's exons and stop at each splice
site, and a short-read caller reports each intron as a deletion. The callset
therefore lists the retrogene as intron deletions that look like real ones.

### Slice the two FGF4 intron records

The _FGF4_ records come from the Michigan aggregate Manta callset, which has
`DUP` and `INV` records too. Select on `POS` to keep the two intron records:

<!-- from: scripts/build_dog10k_fgf4_retrogene.sh -->

```bash
SHARE=https://kiddlabshare.med.umich.edu/dog10K
SV=$SHARE/Manta-SV_2022-03-28/SV-genotype-v2.merge.agg_only.08032022.vcf.gz
# --force-samples: skip names in fgf4.samples that the VCF lacks
bcftools view -r chr18:48865000-48876000 -S fgf4.samples --force-samples \
  -i 'POS=48869782 || POS=48870417' \
  -Oz -o dog10k_fgf4_svs.vcf.gz "$SV"
tabix -C -p vcf dog10k_fgf4_svs.vcf.gz
```

`fgf4.samples` holds whole breeds: three breeds whose short legs are the trait
Parker et al. mapped, two spaniel breeds, two standard-proportioned breeds, and
the Greek gray wolves. The row labels come from a samples TSV, and `rows.color`
paints its `group` column, a breed's body proportions. `records.labels` hides
the record's name and description, as in the synteny figure below.

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "dog10k_fgf4_svs",
  "name": "Dog10K structural variants at FGF4 (named breeds)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "dog10k_fgf4_svs.vcf.gz",
    "csi": true,
    "samplesTsvLocation": { "uri": "dog10k_fgf4_samples.tsv" }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "rows": { "color": "group" },
      "records": {
        "labels": {
          "name": { "show": false },
          "description": { "show": false }
        }
      },
      "height": 690
    }
  ]
}
```

Dogs have two known _FGF4_ retrocopies. Both leave the same records at the
parent gene, so a genotype here is identical whichever copy an animal has:

- one, tied to short legs by Parker et al.
- a second, on a different chromosome, tied to chondrodystrophy and
  intervertebral disc disease by
  [Brown et al. (2017)](https://doi.org/10.1073/pnas.1709082114), which is why
  breeds of ordinary proportions have a copy too

### Check the records against the FGF4 introns

_FGF4_ has two introns, so a retrocopy should leave two records, each spanning
one intron end to end.
[`build_dog10k_fgf4_retrogene.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dog10k_fgf4_retrogene.sh)
derives the introns from the RefSeq annotation and checks each record against
them, with one base of slack at each breakpoint:

```text
FGF4 RefSeq exons:  48869443-48869782, 48870315-48870418, 48870953-48873311
FGF4 RefSeq introns: 48869783-48870314 (532 bp),  48870419-48870952 (534 bp)

intron 48869783-48870314: called as a DEL of 532 bp at 48869783-48870314
intron 48870419-48870952: called as a DEL of 534 bp at 48870418-48870951
```

### Align the retrocopies to FGF4

Brown et al. deposited Sanger sequences of both retrocopies:
[MF040222](https://www.ncbi.nlm.nih.gov/nuccore/MF040222) for the CFA18
insertion and [MF040221](https://www.ncbi.nlm.nih.gov/nuccore/MF040221) for the
CFA12 one. Align each against the parent locus, fetched as a separate FASTA from
UCSC's REST API:

<!-- from: scripts/build_dog10k_fgf4_synteny.sh -->

```bash
# the REST call returns the window's bases as JSON; wrap them as a FASTA
curl -fsS 'https://api.genome.ucsc.edu/getData/sequence?genome=canFam4;chrom=chr18;start=48865000;end=48876000' |
  python3 -c "import json,sys; print('>window\n' + json.load(sys.stdin)['dna'])" > parent.fa
# -x splice aligns across the parent's introns; -c writes the base-level CIGAR
samtools faidx parent.fa
minimap2 -x splice -c parent.fa FGF4retro-CFA12.fa > FGF4retro-CFA12.paf
```

Load each retrocopy as a one-contig assembly, from the indexed FASTA the build
script writes:

```json addassembly
{
  "name": "FGF4retro-CFA12",
  "uri": "FGF4retro-CFA12.fa"
}
```

```json addassembly
{
  "name": "FGF4retro-CFA18",
  "uri": "FGF4retro-CFA18.fa"
}
```

The build script also writes each retrocopy's GenBank feature table as an
annotation track on its assembly:

```json addtrack
{
  "trackId": "dog10k_fgf4_retro_cfa12_genes",
  "name": "FGF4 CFA12 retrocopy: GenBank annotation (MF040221)",
  "uri": "FGF4retro-CFA12.gff3.gz",
  "csi": true,
  "assemblyNames": ["FGF4retro-CFA12"]
}
```

```json addtrack
{
  "trackId": "dog10k_fgf4_retro_cfa18_genes",
  "name": "FGF4 CFA18 retrocopy: GenBank annotation (MF040222)",
  "uri": "FGF4retro-CFA18.gff3.gz",
  "csi": true,
  "assemblyNames": ["FGF4retro-CFA18"]
}
```

Each alignment is a `SyntenyTrack` between its retrocopy and the dog assembly:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "dog10k_fgf4_retro_cfa12",
  "name": "FGF4 CFA12 retrocopy (MF040221) vs its parent gene",
  "assemblyNames": ["FGF4retro-CFA12", "UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "dog10k_fgf4_retro_cfa12.paf",
    "queryAssembly": "FGF4retro-CFA12",
    "targetAssembly": "UU_Cfam_GSD_1.0"
  }
}
```

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "dog10k_fgf4_retro_cfa18",
  "name": "FGF4 CFA18 retrocopy (MF040222) vs its parent gene",
  "assemblyNames": ["FGF4retro-CFA18", "UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "dog10k_fgf4_retro_cfa18.paf",
    "queryAssembly": "FGF4retro-CFA18",
    "targetAssembly": "UU_Cfam_GSD_1.0"
  }
}
```

`assemblyNames` is ordered `[query, target]`, the reverse of minimap2's argument
order. The build script turns each `FGF4retro-*.paf` into the file the track
loads, `dog10k_fgf4_retro_cfa12.paf` and its CFA18 twin. For each file it:

- renames the target to `chr18` and shifts its coordinates by the window's start
- rewrites each CIGAR `N` to `D`, since those bases are absent from the
  retrocopy
- writes each GenBank feature table as GFF3 for the gene model, and checks that
  the CDS is a single interval (the parent's has three)

To put the parent gene between the two retrocopies:

- choose **Add → Linear synteny view**, switch to **Manual**, and set the rows
  to `FGF4retro-CFA18`, `UU_Cfam_GSD_1.0` and `FGF4retro-CFA12`, top to bottom
- give the upper pair the CFA18 alignment and the lower pair the CFA12 one, then
  click **Launch**

Each indel is a see-through gap.

<Figure caption="Both FGF4 retrocopies align to the parent gene's exons and skip its two introns (white wedges). Short reads from a retrocopy do the same, so Manta calls each intron as a deletion: every short-legged and spaniel dog here carries both calls (blue), and no Labrador, German Shepherd or wolf does." src="/img/dog10k-fgf4-retrogene-synteny.png" />

### See a retrocopy's reads at the parent gene

Two of the dogs with published CRAMs, both Chihuahuas, carry the two intron
records; the Greenland Dog above does not. The build script slices both dogs'
reads over _FGF4_, as `dog10k_fgf4_reads_chih` and `dog10k_fgf4_reads_gree`:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "dog10k_fgf4_reads_chih",
  "name": "Chihuahua CHIH000005 reads at FGF4 (retrogene carrier)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "BamAdapter",
    "uri": "https://jbrowse.org/demos/dog10k_sv_reads/dog10k_fgf4_CHIH000005.bam"
  }
}
```

The non-carrier's track is the same config with `dog10k_fgf4_GREE000003.bam`.
Open `chr18:48,869,000-48,871,300` with the genes and both read tracks, and
group the carrier's reads with **Group by → Split reads**:

<Figure caption="Reads at FGF4 from a retrogene carrier (top) and a non-carrier (bottom). The carrier's reads split at the exon ends and jump the introns, as reads from an intronless copy must; the non-carrier's run straight through the gene." src="/img/dog10k-fgf4-reads.png" />

The reads show the retrogene only at its parent gene. The
[dog pangenome page](https://genomes.jbrowse.org/pangenomes/dog/) shows each
insertion at its own site, chr18:20.72 Mb and chr12:33.93 Mb, in the long-read
assemblies that carry it: a Cairn terrier and a mixed-breed dog on chromosome
18, and a beagle on chromosome 12.

## Reproduce it end to end

These scripts build the tracks in the figures, and each writes a `*_build/`
directory. The tools are under [Prerequisites](#prerequisites). The scripts:

- `build_dog10k_nhej1_sv.sh` slices the _NHEJ1_ deletion from Schall and Kidd's
  genotype VCF for the Collie-clade breeds, unaffected breeds and gray wolves.
- `build_omia_dog_variants.sh` reads OMIA's nightly mysqldump, since OMIA has no
  coordinate API.
- `build_dog10k_amy2b_sv.sh` slices the _AMY2B_ duplication and _RNASE1_
  insertion records for one panel, in the same order, and joins them into one
  VCF.
- `build_dog10k_fgf4_retrogene.sh` slices the two _FGF4_ intron records, and
  also writes `dog10k_fgf4_cohort_svs`, the same records over every canid in the
  callset.
- `build_dog10k_fgf4_synteny.sh` aligns the two _FGF4_ retrocopies to their
  parent gene. It exits non-zero unless every gap in both alignments is in an
  annotated _FGF4_ intron and each deposited CDS is a single interval.
- `build_dog10k_sv_reads.sh` slices the published CRAMs over _FGF4_, _AMY2B_ and
  _CYP1A2_ into small BAMs, after checking the reference it decodes them with
  against the CRAM header.

```bash
BASE=https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts
curl -fO $BASE/build_dog10k_nhej1_sv.sh
curl -fO $BASE/build_omia_dog_variants.sh
curl -fO $BASE/build_dog10k_amy2b_sv.sh
curl -fO $BASE/build_dog10k_fgf4_retrogene.sh
curl -fO $BASE/build_dog10k_fgf4_synteny.sh
curl -fO $BASE/build_dog10k_sv_reads.sh
bash build_dog10k_nhej1_sv.sh
bash build_omia_dog_variants.sh
bash build_dog10k_amy2b_sv.sh
bash build_dog10k_fgf4_retrogene.sh
bash build_dog10k_fgf4_synteny.sh
bash build_dog10k_sv_reads.sh
```

Any clade-associated SV on Schall and Kidd's list slices and loads the same way.
Another retrogene shows up as a gene whose introns are all called deleted in
some animals, and each record should match an annotated intron to the base, as
the _FGF4_ check does.

## See also

- [](/docs/tutorials/pangenome_dog)
- [](/docs/tutorials/dog10k_lof)
- [](/docs/tutorials/dog10k_selection)
- [](/docs/tutorials/local_ancestry)
- [](/docs/tutorials/sv_multisamples)
- [](/docs/tutorials/population_cnv)
- [](/docs/user_guides/multivariant_track)
- [](/docs/config_guides/variant_track)
- [](/docs/user_guides/sv_visualization)
- [](/docs/user_guides/linear_synteny_view)

## External links

- [Dog pangenome](https://genomes.jbrowse.org/pangenomes/dog/)

## Citations

- Axelsson et al. (2013).
  [The genomic signature of dog domestication reveals adaptation to a starch-rich diet](https://doi.org/10.1038/nature11837)
- Schall & Kidd (2025).
  [Integrative genotyping and analysis of canine structural variation using long-read and short-read data](https://doi.org/10.1093/gbe/evaf173)
- Parker et al. (2007).
  [Breed relationships facilitate fine-mapping studies: a 7.8-kb deletion cosegregates with Collie eye anomaly across multiple dog breeds](https://doi.org/10.1101/gr.6772807)
- Parker et al. (2009).
  [An expressed fgf4 retrogene is associated with breed-defining chondrodysplasia in domestic dogs](https://doi.org/10.1126/science.1173275)
- Brown et al. (2017).
  [FGF4 retrogene on CFA12 is responsible for chondrodystrophy and intervertebral disc disease in dogs](https://doi.org/10.1073/pnas.1709082114)
- Meadows et al. (2023).
  [Genome sequencing of 2000 canids by the Dog10K consortium advances the understanding of demography, genome function and architecture](https://doi.org/10.1186/s13059-023-03023-7)
