---
title: Check a trio's variant calls (1000 Genomes)
sidebar_label: Trio calls (1000 Genomes)
description:
  Mark the sites where a child's genotype cannot come from its parents, tell a
  missed call from a deletion in the reads, then paint which parental copy the
  child inherited
guide_category: Tutorials
tutorial_category: Reviewing variant calls
---

A child gets one allele at each site from each parent. Where its genotype cannot
be made from theirs, at least one of the three calls is wrong, or something
unusual happened there. We mark those sites on one 1000 Genomes trio's
chromosome 1, then check the reads.

<Figure caption="The trio's calls around CFHR3 and CFHR1, over the child's and the father's reads. Pink cells break Mendel's rules, and the boxes mark a deletion the father and child share." src="/img/trio-merr.png"/>

## Prerequisites

- a JBrowse to open them in: [Desktop](/docs/quickstart_desktop) takes a local
  file by path, [Web](/docs/quickstart_web) through **File → Open track...**
- the `hg38` assembly set up in JBrowse
  ([assemblies guide](/docs/config_guides/assemblies))
- Java 8+, for hap-ibd
- `python3`, `wget`, `curl` and `unzip`
- `node`, for the [JBrowse CLI](/docs/cli)
- htslib (`bgzip`, `tabix`)
- bcftools, whose `+mendelian2` plugin marks the Mendelian errors

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,bcftools,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install tabix bcftools nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib bcftools nodejs
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,bcftools,node,jbrowse-cli -->

On Debian/Ubuntu, `apt install default-jre python3 wget curl unzip` covers the
rest.

## The data

1000 Genomes Project phased low-coverage calls
([1000 Genomes Project Consortium 2015](https://doi.org/10.1038/nature15393)),
the Kinh-Vietnamese trio HG02024 (daughter), HG02026 (father) and HG02025
(mother), chr1 only.

Download the trio's VCF, the hap-ibd program and its GRCh38 genetic map:

```bash
wget -c https://jbrowse.org/demos/kgp-trio/HG02024_VN049_KHVTrio.chr1.vcf.gz # 7 MB
wget -c https://faculty.washington.edu/browning/hap-ibd.jar # 270 KB
wget -c https://bochet.gcc.biostat.washington.edu/beagle/genetic_maps/plink.GRCh38.map.zip # 47 MB
```

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                           | File                                                                                                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| The 1000 Genomes pedigree, which names each sample's parents         | [20130606_g1k_3202_samples_ped_population.txt](https://jbrowse.org/demos/kgp-trio/20130606_g1k_3202_samples_ped_population.txt) |
| The child's (HG02024) high-coverage reads around _CFHR3_ and _CFHR1_ | [HG02024.chr1_CFHR.cram](https://jbrowse.org/demos/kgp-trio/HG02024.chr1_CFHR.cram)                                             |
| The mother's (HG02025), same region                                  | [HG02025.chr1_CFHR.cram](https://jbrowse.org/demos/kgp-trio/HG02025.chr1_CFHR.cram)                                             |
| The father's (HG02026), same region                                  | [HG02026.chr1_CFHR.cram](https://jbrowse.org/demos/kgp-trio/HG02026.chr1_CFHR.cram)                                             |

</details>

## Load the hg38 assembly

The trio's calls are on GRCh38, which UCSC calls hg38:

```json addassembly genome=hg38
{
  "name": "hg38",
  "uri": "https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz",
  "refNameAliases": {
    "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/hg38_aliases.txt"
  },
  "cytobands": "https://jbrowse.org/genomes/GRCh38/cytoBand.txt"
}
```

The figures also show NCBI's RefSeq genes as a track:

```json addtrack
{
  "trackId": "ncbi_refseq_109_hg38_latest",
  "name": "NCBI RefSeq (GFF3Tabix)",
  "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/ncbi_refseq/GRCh38_latest_genomic.sort.gff.gz",
  "assemblyNames": ["hg38"]
}
```

## Mark Mendelian errors with bcftools

The `+mendelian2` plugin tests each site and writes the answer into the VCF's
INFO fields:

```bash
# -p names the trio as child,father,mother sample IDs. For a son, write 1X: before
#   his ID, so chrX is tested as a single copy from the mother
# -m a adds INFO/MERR, the number of trios with a Mendelian error at the site,
#   beside MGOOD, MMISS and MNORULE (consistent, missing and rule-less trios)
# --rules GRCh38 applies the X, Y, pseudoautosomal and mitochondrial rules
bcftools +mendelian2 HG02024_VN049_KHVTrio.chr1.vcf.gz \
  -p HG02024,HG02026,HG02025 --rules GRCh38 -m a \
  -Oz -o HG02024_VN049_KHVTrio.chr1.merr.vcf.gz
tabix -p vcf HG02024_VN049_KHVTrio.chr1.merr.vcf.gz
```

MERR counts two kinds of error the same way:

- the child has an allele neither parent was called with
- the parents have the alleles, but no pair of them gives the child's genotype,
  such as a hom-alt child of a hom-ref parent

## Load the trio's phased VCF

The track reads our hosted copy of the annotated VCF
([variant track guide](/docs/config_guides/variant_track)). For your own trio,
change:

- `uri`, to a bgzipped VCF with its `.tbi` beside it
- `pedigreeLocation`, to your pedigree file, which can be a PLINK `.fam`

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "khv_trio_vcf",
  "name": "KHV trio phased calls (chr1)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/kgp-trio/HG02024_VN049_KHVTrio.chr1.merr.vcf.gz",
    "pedigreeLocation": {
      "uri": "https://jbrowse.org/demos/kgp-trio/20130606_g1k_3202_samples_ped_population.txt"
    }
  }
}
```

The pedigree's line `VN049 HG02024 HG02026 HG02025` lists the child, father and
mother. JBrowse adds each relationship to the row labels: `HG02024 (daughter)`,
`HG02025 (mother)` and `HG02026 (father)`. **File → Open track...** also opens
the VCF by URL, but sets no pedigree.

## Color the trio's calls by Mendelian errors {#coloring-the-trios-calls-by-mendelian-errors}

Choose **Advanced → Edit plot...** in the variant track's menu, and replace the
text there with this, which gives sites with an error a second color:

```json
{
  "encoding": {
    "color": {
      "field": "INFO.MERR",
      "scale": {
        "type": "threshold",
        "domain": [1],
        "range": ["#90a4ae", "#c2185b"],
        "names": ["No Mendelian error", "Mendelian error"]
      },
      "legend": { "title": "MERR" }
    }
  }
}
```

Type `chr1:196,720,000-196,890,000` in the location box to go to _CFHR3_ and
_CFHR1_, where both kinds of error show.

- **Filter:** to keep only the sites with an error, add
  `"filter": [{ "field": "INFO.MERR", "gte": 1 }]` beside `encoding` in the same
  text.
- **Click:** a cell's feature details list MERR and each sample's genotype.

The reads show which call is wrong. This track is a slice of the child's 30x
CRAM, cut by
[`build_cnv_trio_1000g_slices.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_cnv_trio_1000g_slices.sh):

```json addtrack loc=chr1:196,762,950-196,763,030
{
  "type": "AlignmentsTrack",
  "trackId": "hg02024_cram",
  "name": "HG02024 high coverage",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/kgp-trio/HG02024.chr1_CFHR.cram"
}
```

Load the parents' slices the same way:

- **HG02025 high coverage** (mother):
  `https://jbrowse.org/demos/kgp-trio/HG02025.chr1_CFHR.cram`
- **HG02026 high coverage** (father):
  `https://jbrowse.org/demos/kgp-trio/HG02026.chr1_CFHR.cram`

At `chr1:196,762,950-196,763,030`, the site 196,762,987 is called `0|1` in the
child and `0|0` in both parents, which makes it a de novo candidate. The child's
reads show the G allele, so that call stands. The mother's reads show it too, so
the low-coverage calls missed the mother's het.

Go back to `chr1:196,720,000-196,890,000`. Over _CFHR3_ and _CFHR1_ the father's
and the child's reads run at about half the depth of the flanks, because both
lack one copy of the two genes. A genotype called on one copy reads as
homozygous, so the calls break Mendel's rules with no new mutation.

To read an error in your own trio:

- **One site alone, with the allele in the child's reads:** look for it in the
  parents' reads. If it is there, a parent's call was missed. If not, the site
  is a de novo candidate.
- **A run of errors at half depth:** a deletion.

## See which parental copy the child has {#showing-the-trio-vcf-as-a-genotype-matrix}

A phased genotype is written `0|1` or `1|0`, which says which of a person's two
chromosomes has which allele. Unphased calls (`0/1`) need a phasing program such
as SHAPEIT first.

1. Close the read tracks, which cover _CFHR3_ and _CFHR1_ alone.
2. In the VCF's track menu, choose **Color by → Genotype** to undo the error
   colors.
3. Check **Layout → Genotype matrix**.
4. Choose **Rows → Per haplotype**.
5. Go to `chr1:53,997,000-54,022,500`.

<Figure caption="One row per haplotype, ordered so each of the child's two sits beside the parent's it matches. The framed pairs agree at every column." src="/img/trio-matrix-phased-clean.png"/>

<Video src="/media/variants/trio_phased_matrix.mp4" caption="Layout → Genotype matrix switched on, then Rows → Per haplotype splitting each trio member into its two haplotype rows." />

The figure renames and orders the rows with `rows.labels` and `rows.sort`, in
**Advanced → Edit plot...**.

## Paint the inherited copies along the chromosome

[hap-ibd](https://github.com/browning-lab/hap-ibd) reports the stretches two
haplotypes share as "identical by descent" (IBD) segments. The trio VCF calls
its chromosome `1`, so the run uses the map without `chr` in its names:

<!-- from: scripts/build_khv_trio_hapibd.sh -->

```bash
unzip -o plink.GRCh38.map.zip 'no_chr_in_chrom_field/plink.chr1.GRCh38.map' -d maps
cp maps/no_chr_in_chrom_field/plink.chr1.GRCh38.map plink.chr1.GRCh38.map

# min-seed: shortest shared stretch (cM) hap-ibd starts a segment from
# min-output: shortest segment (cM) it writes
# both default to 2.0, so 1.0 also reports segments between 1 and 2 cM
java -jar hap-ibd.jar \
  gt=HG02024_VN049_KHVTrio.chr1.vcf.gz \
  map=plink.chr1.GRCh38.map \
  out=trio min-seed=1.0 min-output=1.0
```

`trio.ibd.gz` has one row per shared segment, with columns sample1, hap1,
sample2, hap2, chrom, start, end and cM length. In a trio every segment pairs
the child with one parent.

The segments have gaps, and phasing errors add short spurious ones.
[`hapibd_to_bed.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/hapibd_to_bed.py)
turns them into clean blocks. For each of the child's haplotypes it:

- merges adjacent segments of the same parental copy
- drops short interior runs, which are switch errors
- closes each gap at its midpoint, and leaves a gap too wide to bridge blank

It takes the child, father and mother IDs in that order, and writes one BED line
per block with the parental copy in a `parenthap` column:

<!-- from: scripts/build_khv_trio_hapibd.sh -->

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/hapibd_to_bed.py
python3 hapibd_to_bed.py trio.ibd.gz HG02024 HG02026 HG02025 trio.hapibd.bed
jbrowse sort-bed trio.hapibd.bed | bgzip > trio.hapibd.bed.gz
tabix -f -C -p bed trio.hapibd.bed.gz
```

[`sort-bed`](/docs/cli#jbrowse-sort-bed) keeps the `#` header line on top, and
JBrowse takes the column names from it.

The track draws one row per `parenthap` value, colored by the BED's `itemRgb`:
blue for the father's copies and red for the mother's. The row labels name the
four copies, so [`legend.show`](/docs/config/legend/#slot-show) is off:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "khv_trio_hapibd",
  "name": "KHV trio hap-ibd haplotype blocks (chr1)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "geneHeuristic": { "enabled": false },
    "uri": "trio.hapibd.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": {
        "field": "parenthap",
        "sort": ["Father hap1", "Father hap2", "Mother hap1", "Mother hap2"]
      },
      "legend": { "show": false }
    }
  ]
}
```

Turn off the VCF and the genes, which are unreadable across a whole chromosome,
and type `chr1` in the location box:

<Figure caption="hap-ibd inheritance blocks along chr1, the father's two haplotypes in blue and the mother's in red. Each step from one of a parent's rows to the other is a candidate crossover." src="/img/trio-hapibd-painting.png"/>

Each of the child's chromosomes should follow one row at a time. A step to the
parent's other row is only a candidate crossover, because the painting steps in
the same way where the phasing swaps a parent's two copies.

- **Count the steps.** A father passes on chr1 with about two crossovers and a
  mother with three or four. This painting has more, so some are phasing swaps.
- **Add a second child of the same parents.** A crossover steps in one child and
  a phasing swap in both.

## On your own files

Any bgzipped and indexed trio VCF takes these steps, with your own sample IDs
and pedigree file:

- The Mendelian check takes phased or unphased genotypes.
- `--rules GRCh38` holds the rules for human sex chromosomes and mitochondria.
  The mitochondrial rule matches a contig named `MT` or `chrMT`, not `chrM`. For
  another species, pass your own with `--rules-file`. Running the command with
  `--rules 'list?'` prints the human ones, which show the format.
- The per-haplotype rows and hap-ibd need phased genotypes.
- Low-coverage calls miss heterozygous sites, as in the mother here, so expect
  fewer errors of that kind in a 30x callset.

## Reproduce it end to end

[`build_khv_trio_hapibd.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_khv_trio_hapibd.sh)
runs the whole pipeline. It:

- downloads the trio VCF, hap-ibd and the genetic map
- marks the Mendelian errors with bcftools `+mendelian2`
- runs hap-ibd and paints the BED with
  [`hapibd_to_bed.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/hapibd_to_bed.py)
- downloads JBrowse
- writes `khv_trio_build/jbrowse2` with a `config.json` holding the hg38
  assembly, the annotated VCF with its pedigree, and the hap-ibd track

Serve the folder and open the URL `serve` prints:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_khv_trio_hapibd.sh
bash build_khv_trio_hapibd.sh
npx --yes serve khv_trio_build/jbrowse2
```

In JBrowse Desktop, **File → Session → Open config.json or .jbrowse file...**
opens `khv_trio_build/jbrowse2/config.json` directly.

## See also

- [](/docs/tutorials/local_ancestry)
- [](/docs/tutorials/bxd_qtl)
- [](/docs/tutorials/sv_multisamples)
- [](/docs/tutorials/ld_human)
- [](/docs/user_guides/multirow_feature_track)
- [](/docs/user_guides/multivariant_track)
- [](/docs/config_guides/variant_track)
- [KHV trio review portal](https://jbrowse.org/demos/khv_trio_review/)

## External links

- [variant-review-portal](https://github.com/cmdcolin/variant-review-portal)

## Citations

- Danecek et al. (2021).
  [Twelve years of SAMtools and BCFtools](https://doi.org/10.1093/gigascience/giab008)
- 1000 Genomes Project Consortium (2015).
  [A global reference for human genetic variation](https://doi.org/10.1038/nature15393)
- Zhou et al. (2020).
  [A fast and simple method for detecting identity-by-descent segments in large-scale data](https://doi.org/10.1016/j.ajhg.2020.02.010),
  hap-ibd
