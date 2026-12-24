---
title: When a deletion call is not a deletion (Dog10K)
sidebar_label: Dog10K (SVs)
description:
  Compare a real deletion in NHEJ1 with two FGF4 intron deletions that are the
  footprint of a gene copied elsewhere in the genome
guide_category: Tutorials
tutorial_category: Cohorts and populations
tutorial_subcategory: Dog10K
---

A short-read caller reports a deletion where reads skip a stretch of the
reference. Usually the stretch is gone. But when a gene's spliced mRNA has been
copied back into the genome somewhere else, reads from the intronless copy skip
the introns of the original, which is still whole. In the Dog10K callset we look
at one deletion of each kind: one in _NHEJ1_ tied to an eye disease of Collies,
and two in _FGF4_ that come from the copies behind short legs.

<Figure caption="The two copies of FGF4 aligned to the original gene (top and bottom), and the deletion calls between them. The copies skip both introns, and each call spans one intron." src="/img/dog10k-fgf4-retrogene-synteny.png" />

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
opens by path and JBrowse Web opens through **File → Open track...**.

## The data

Two structural-variant callsets over the same 1,879 dogs and wolves, read
directly over HTTP, plus supporting UCSC and OMIA tracks and two sequenced
retrocopies from GenBank:

- the Paragraph callset of Schall & Kidd
  ([2025](https://doi.org/10.1093/gbe/evaf173))
- the Dog10K Consortium's earlier Manta callset

The tracks below read local files that the
[build script](#reproduce-it-end-to-end) writes from these, so run it first, or
slice any tabix-indexed SV VCF of your own the same way.

| What it is                                                                                                                                                                                                                                 | File                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The Zenodo Paragraph callset, 5.9 GB, with the _NHEJ1_ deletion                                                                                                                                                                            | [content](https://zenodo.org/api/records/14968874/files/Dog10k_manta_paragraph.vcf.gz/content)                                                                  |
| The Dog10K Consortium's Manta callset, 1.08 GB, with the _FGF4_ intron records                                                                                                                                                             | [SV-genotype-v2.merge.agg_only.08032022.vcf.gz](https://kiddlabshare.med.umich.edu/dog10K/Manta-SV_2022-03-28/SV-genotype-v2.merge.agg_only.08032022.vcf.gz)    |
| The sample table, breed and category per animal, behind every figure on this page                                                                                                                                                          | [dog10K-alignment-sample-table.2022-02-23-v7.txt](https://kiddlabshare.med.umich.edu/dog10K/sample-information/dog10K-alignment-sample-table.2022-02-23-v7.txt) |
| OMIA's database dump, with the Collie eye anomaly record OMIA curates independently of either callset                                                                                                                                      | [omia.sql.gz](https://omia.org/static/omia.sql.gz)                                                                                                              |
| The canFam3-to-canFam4 chain that lifts OMIA's coordinates                                                                                                                                                                                 | [canFam3ToCanFam4.over.chain.gz](https://hgdownload.soe.ucsc.edu/goldenPath/canFam3/liftOver/canFam3ToCanFam4.over.chain.gz)                                    |
| The `UU_Cfam_GSD_1.0` gene annotation from [genomes.jbrowse.org's canFam4](https://genomes.jbrowse.org/ucsc/canFam4/), used to check the _FGF4_ records against the gene's introns and to draw the parent-gene track in the synteny figure | [ncbiRefSeq.gff.gz](https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz)                                                                                         |
| The CFA18 retrocopy, MF040222, fetched from GenBank                                                                                                                                                                                        | [efetch.fcgi](https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=MF040222&rettype=fasta&retmode=text)                                      |
| The CFA12 retrocopy, MF040221, fetched from GenBank                                                                                                                                                                                        | [efetch.fcgi](https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=MF040221&rettype=fasta&retmode=text)                                      |
| The _FGF4_ parent-locus sequence the two retrocopies are aligned against, over UCSC's canFam4 REST API                                                                                                                                     | [sequence](https://api.genome.ucsc.edu/getData/sequence?genome=canFam4;chrom=chr18;start=48865000;end=48876000)                                                 |
| The published CRAMs of fifteen Dog10K dogs, two of which the build script slices at _FGF4_                                                                                                                                                 | [cram-share/](https://kiddlabshare.med.umich.edu/dog10K/cram-share/)                                                                                            |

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

Schall and Kidd took structural variants found in long and short reads,
genotyped them across the Dog10K collection with Illumina's Paragraph, and
flagged those whose allele frequencies track breed clades (groups of related
breeds). One is a 7.8 kb deletion in an intron of _NHEJ1_, the variant
[Parker et al. (2007)](https://doi.org/10.1101/gr.6772807) tied to Collie eye
anomaly.

The Paragraph callset is a large VCF across dogs and wolves, published on
[Zenodo](https://doi.org/10.5281/zenodo.14968873) with a tabix index, so
`bcftools` fetches only the locus. Zenodo serves the data and index from
separate URLs, so the index is named explicitly:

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
- three Australian Shepherds, a breed where Collie eye anomaly is reported too,
  though none of these three has the deletion
- German Shepherds and Labrador Retrievers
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
        "loc": "chr37:25,560,000-25,592,000",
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
# liftOver is UCSC's binary, which the build script downloads; canFam3.bed
# holds OMIA's CanFam3.1 records, which the script writes from omia.sql.gz
curl -fO https://hgdownload.soe.ucsc.edu/goldenPath/canFam3/liftOver/canFam3ToCanFam4.over.chain.gz
./liftOver canFam3.bed canFam3ToCanFam4.over.chain.gz lifted.bed unmapped.bed
grep -vc "^#" unmapped.bed   # records the chain could not place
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

## Recognize a retrogene in FGF4's intron deletions

[Parker et al. (2009)](https://doi.org/10.1126/science.1173275) tied
breed-defining short legs to an expressed _FGF4_ retrogene, a copy of the
spliced _FGF4_ mRNA reinserted elsewhere in the genome. The copy has no introns,
so short reads from it map to the parent gene's exons and stop at each splice
site, and a short-read caller reports each intron as a deletion. The callset
therefore lists the retrogene as intron deletions that look like real ones.

### Slice the two FGF4 intron records

The _NHEJ1_ and OMIA tracks hold one locus each, so close them before moving on.

The _FGF4_ records come from the Dog10K Consortium's Manta callset, which has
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

Dogs have at least six _FGF4_ retrocopies. All of them leave the same records at
the parent gene, so a genotype here is identical whichever copy an animal has.
Two are common and tied to a trait:

- one, tied to short legs by Parker et al.
- a second, on a different chromosome, tied to chondrodystrophy and
  intervertebral disc disease by
  [Brown et al. (2017)](https://doi.org/10.1073/pnas.1709082114), which is why
  breeds of ordinary proportions have a copy too

[Batcher et al. (2020)](https://doi.org/10.3390/genes11080839) found four more,
each in a few breeds, among them the Nova Scotia Duck Tolling Retriever and the
Norwich Terrier.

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
CFA12 one. Download each and index it. This is the CFA12 copy; for the CFA18 one
use `MF040222` and `FGF4retro-CFA18`:

```bash
# sed names the sequence after the element, in place of its GenBank title
curl -fsS 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=MF040221&rettype=fasta&retmode=text' |
  sed '1s/.*/>FGF4retro-CFA12/' > FGF4retro-CFA12.fa
samtools faidx FGF4retro-CFA12.fa
```

Align each against the parent locus, fetched as a separate FASTA from UCSC's
REST API:

<!-- from: scripts/build_dog10k_fgf4_synteny.sh -->

```bash
# the REST call returns the window's bases as JSON; wrap them as a FASTA
curl -fsS 'https://api.genome.ucsc.edu/getData/sequence?genome=canFam4;chrom=chr18;start=48865000;end=48876000' |
  python3 -c "import json,sys; print('>window\n' + json.load(sys.stdin)['dna'])" > parent.fa
# -x splice aligns across the parent's introns; -c writes the base-level CIGAR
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

- choose **Add → Linear synteny view**, switch to **Manual**, and click **Add
  row**, since the form opens with two
- set the rows to `FGF4retro-CFA18`, `UU_Cfam_GSD_1.0` and `FGF4retro-CFA12`,
  top to bottom
- give the upper pair the CFA18 alignment and the lower pair the CFA12 one, then
  click **Launch**
- type `chr18:48,869,100-48,872,900` into the middle row's location box
- from the button at the view's top left, which lists each row's track selector,
  turn on the RefSeq genes and **Dog10K structural variants at FGF4 (named
  breeds)** in the middle row, and each retrocopy's GenBank annotation in the
  other two

Each indel is a see-through gap. That is the figure at the top of the page.
Every short-legged and spaniel dog there has both calls, and no Labrador, German
Shepherd or wolf does.

### See a retrocopy's reads at the parent gene

Two of the dogs with published CRAMs, both Chihuahuas, carry the two intron
records, and a Greenland Dog has neither. The build script slices both dogs'
reads over _FGF4_ into small BAMs, which are also hosted on jbrowse.org:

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

The non-carrier's track is the same config with `dog10k_fgf4_GREE000003.bam`. In
a linear genome view, turn off the genotype track, which would push the reads
down. Open `chr18:48,869,000-48,871,300` with the genes and both read tracks,
and group the carrier's reads with **Group by → Split reads**:

<Figure caption="Reads at FGF4 from a retrogene carrier (top) and a non-carrier (bottom). The carrier's reads split at the exon ends and jump the introns, as reads from an intronless copy must; the non-carrier's run straight through the gene." src="/img/dog10k-fgf4-reads.png" />

The reads show the retrogene only at its parent gene. The
[dog pangenome page](https://genomes.jbrowse.org/pangenomes/dog/) shows each
insertion at its own site, chr18:20.72 Mb and chr12:33.93 Mb, in the long-read
assemblies that carry it: a Cairn terrier and a mixed-breed dog on chromosome
18, and a beagle on chromosome 12.

## On your own files

A deletion call is probably a retrogene when all of these hold:

- it matches an annotated intron to within a base or two
- the same samples have a deletion call at the gene's other introns
- the depth over the intron stays level with the sequence around the gene, and
  the exons rise above it
- the reads split at the exon ends and continue in the next exon

A real deletion shows the opposite: breakpoints that ignore the gene's
structure, and a drop in depth. To see the copy itself, open a long-read
assembly of the sample.

## Reproduce it end to end

These scripts build the tracks in the figures, and each writes a `*_build/`
directory. The tools are under [Prerequisites](#prerequisites). The scripts:

- `build_dog10k_nhej1_sv.sh` slices the _NHEJ1_ deletion from Schall and Kidd's
  genotype VCF for the Collie-clade breeds, unaffected breeds and gray wolves.
- `build_omia_dog_variants.sh` reads OMIA's nightly mysqldump, since OMIA has no
  coordinate API.
- `build_dog10k_fgf4_retrogene.sh` slices the two _FGF4_ intron records, and
  also writes `dog10k_fgf4_cohort_svs`, the same records over every canid in the
  callset.
- `build_dog10k_fgf4_synteny.sh` aligns the two _FGF4_ retrocopies to their
  parent gene. It exits non-zero unless every gap in both alignments is in an
  annotated _FGF4_ intron and each deposited CDS is a single interval.
- `build_dog10k_sv_reads.sh` slices two published CRAMs over _FGF4_ into small
  BAMs, after checking the reference it decodes them with against the CRAM
  header. It also slices _AMY2B_ and _CYP1A2_, which are not used here.

```bash
BASE=https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts
curl -fO $BASE/build_dog10k_nhej1_sv.sh
curl -fO $BASE/build_omia_dog_variants.sh
curl -fO $BASE/build_dog10k_fgf4_retrogene.sh
curl -fO $BASE/build_dog10k_fgf4_synteny.sh
curl -fO $BASE/build_dog10k_sv_reads.sh
bash build_dog10k_nhej1_sv.sh
bash build_omia_dog_variants.sh
bash build_dog10k_fgf4_retrogene.sh
bash build_dog10k_fgf4_synteny.sh
bash build_dog10k_sv_reads.sh
```

## See also

- [](/docs/tutorials/pangenome_dog)
- [](/docs/tutorials/dog10k_selection)
- [](/docs/tutorials/local_ancestry)
- [](/docs/tutorials/sv_multisamples)
- [](/docs/user_guides/multivariant_track)
- [](/docs/config_guides/variant_track)
- [](/docs/user_guides/sv_visualization)
- [](/docs/user_guides/linear_synteny_view)

## External links

- [Dog pangenome](https://genomes.jbrowse.org/pangenomes/dog/)

## Citations

- Schall & Kidd (2025).
  [Integrative genotyping and analysis of canine structural variation using long-read and short-read data](https://doi.org/10.1093/gbe/evaf173)
- Parker et al. (2007).
  [Breed relationships facilitate fine-mapping studies: a 7.8-kb deletion cosegregates with Collie eye anomaly across multiple dog breeds](https://doi.org/10.1101/gr.6772807)
- Parker et al. (2009).
  [An expressed fgf4 retrogene is associated with breed-defining chondrodysplasia in domestic dogs](https://doi.org/10.1126/science.1173275)
- Batcher et al. (2020).
  [Multiple FGF4 Retrocopies Recently Derived within Canids](https://doi.org/10.3390/genes11080839)
- Brown et al. (2017).
  [FGF4 retrogene on CFA12 is responsible for chondrodystrophy and intervertebral disc disease in dogs](https://doi.org/10.1073/pnas.1709082114)
- Meadows et al. (2023).
  [Genome sequencing of 2000 canids by the Dog10K consortium advances the understanding of demography, genome function and architecture](https://doi.org/10.1186/s13059-023-03023-7)
