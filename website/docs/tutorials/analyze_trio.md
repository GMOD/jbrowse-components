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

A child gets one allele at each site from each parent, so a trio checks its own
genotypes: where the child's cannot be made from the parents', at least one of
the three calls is wrong, or something unusual happened there. We mark those
sites on chromosome 1 of a 1000 Genomes trio and look at the reads to see which.

<Figure caption="The trio's calls around CFHR3 and CFHR1, over the child's and the father's reads. Pink cells break Mendel's rules, and the box marks a deletion the father and child share." src="/img/trio-merr.png"/>

## Prerequisites

- a JBrowse to open them in: [Desktop](/docs/quickstart_desktop) takes a local
  file by path, [Web](/docs/quickstart_web) through **Add track**
- the `hg38` assembly set up in JBrowse
  ([assemblies guide](/docs/config_guides/assemblies))
- Java 8+, for hap-ibd
- `python3`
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

On Debian/Ubuntu, `apt install default-jre` installs Java. `hap-ibd.jar` is a
single download from its
[releases page](https://github.com/browning-lab/hap-ibd/releases).

## The data

1000 Genomes Project phased low-coverage calls
([1000 Genomes Project Consortium 2015](https://doi.org/10.1038/nature15393)),
the Kinh-Vietnamese trio HG02024 (daughter), HG02026 (father) and HG02025
(mother), chr1 only.

The tracks below read local files that the
[build script](#reproduce-it-end-to-end) writes from these, so run it first, or
run the bcftools and hap-ibd steps on the phased VCF of a trio of your own. The
script fetches everything itself.

| What it is                                                                                                                                      | File                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| The phased trio VCF                                                                                                                             | [HG02024_VN049_KHVTrio.chr1.vcf.gz](https://jbrowse.org/demos/kgp-trio/HG02024_VN049_KHVTrio.chr1.vcf.gz)  |
| The GRCh38 PLINK genetic map hap-ibd needs, the `no_chr_in_chrom_field` variant, since the trio VCF calls its chromosome `1` rather than `chr1` | [plink.GRCh38.map.zip](https://bochet.gcc.biostat.washington.edu/beagle/genetic_maps/plink.GRCh38.map.zip) |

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

The trio calls are on GRCh38, and the hap-ibd blocks below use its chr1
coordinates, so we load that assembly first:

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

bcftools' `+mendelian2` plugin asks at each site whether the child's genotype
can be made of one allele from each parent's, and writes the answer into the VCF
as INFO fields, which JBrowse reads like any other:

```bash
# -p names the trio as child,father,mother sample IDs
# -m a adds INFO/MERR, the number of trios with a Mendelian error at the site,
#   beside MGOOD, MMISS and MNORULE (consistent, missing and rule-less trios)
# --rules GRCh38 applies the X, Y, pseudoautosomal and chrM inheritance rules
bcftools +mendelian2 HG02024_VN049_KHVTrio.chr1.vcf.gz \
  -p HG02024,HG02026,HG02025 --rules GRCh38 -m a \
  -Oz -o HG02024_VN049_KHVTrio.chr1.merr.vcf.gz
tabix -p vcf HG02024_VN049_KHVTrio.chr1.merr.vcf.gz
```

A site where the child has an allele neither parent was called with counts as an
error, as does one where no pair of parental alleles gives the child's genotype,
such as a hom-alt child of a hom-ref parent. MERR counts both kinds the same
way; the genotypes and the reads below separate them.

## Load the trio's phased VCF

In a phased VCF each genotype is written `0|1` or `1|0`, which assigns each
allele to a haplotype.

The VCF loads on `hg38` as an ordinary `VariantTrack`
([variant track guide](/docs/config_guides/variant_track)). For your own trio,
swap `uri` for a bgzipped VCF with its `.tbi` beside it and the same chromosome
naming as the assembly, and `pedigreeLocation` for your pedigree file. In
JBrowse Web you can instead paste the URL into **File → Open track...**, which
infers the adapter and the index but sets no pedigree.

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

`pedigreeLocation` points at the 1000 Genomes pedigree, whose line
`VN049 HG02024 HG02026 HG02025` names HG02026 as HG02024's father and HG02025 as
the mother. From it JBrowse gives each sample `family`, `father`, `mother` and
`sex` attributes, and a `relationship` the row labels show after the name:
`HG02024 (daughter)`, `HG02025 (mother)` and `HG02026 (father)`. A PLINK `.fam`
works the same way.

## Color the trio's calls by Mendelian errors {#coloring-the-trios-calls-by-mendelian-errors}

We'll check the calls before analyzing them by coloring the alt cells by
`INFO.MERR`. A `threshold` scale with one cut at 1 gives a site with no error
one color and a site with any error another. Choose **Advanced → Edit plot...**
in the variant track's menu, and put this in place of the text there:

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

A child's allele that neither parent was called with is a de novo candidate, and
the reads show which call is wrong.

- **Filter:** the display's `filter` entry `{ "field": "INFO.MERR", "gte": 1 }`
  keeps the sites with an error alone.
- **Click:** clicking a cell opens the feature details, which list MERR with the
  site's other INFO fields and each sample's genotype.

The child has a high-coverage CRAM from the 1000 Genomes 30x resequencing. The
track reads a slice of it around _CFHR3_ and _CFHR1_, cut by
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

At chr1:196,762,950-196,763,030 the callset has the child `0|1` and both parents
`0|0` at 196,762,987, a de novo candidate. The child's reads show the G allele
there, so the child's call stands. The mother's CRAM,
`https://jbrowse.org/demos/kgp-trio/HG02025.chr1_CFHR.cram`, loaded the same
way, also has reads with G, so the low-coverage calls missed the mother's het.

Load the father's slice the same way too, as **HG02026 high coverage**, from
`https://jbrowse.org/demos/kgp-trio/HG02026.chr1_CFHR.cram`, and go back to
`chr1:196,720,000-196,890,000`. Over _CFHR3_ and _CFHR1_ his reads and the
child's run at about half the depth of the flanks: both carry one copy of a
deletion of the two genes. A genotype called on one copy reads as homozygous, so
the trio's calls there break Mendel's rules with no new mutation. The figure at
the top of the page shows both kinds of error.

The rule for reading an error is therefore:

- one site alone, with the child's allele in the child's reads: look for the
  same allele in the parents' reads. If it is there, a parent's call was missed.
  If it is not, the site is a de novo candidate
- a run of errors with half the depth: a deletion

**Color by → Genotype** returns the cells to the genotype colors.

## See which parental copy the child has {#showing-the-trio-vcf-as-a-genotype-matrix}

In a phased VCF, each genotype also says which of a person's two chromosomes has
which allele. Close the read tracks, which hold _CFHR3_ and _CFHR1_ alone. In
the VCF's track menu, check **Layout → Genotype matrix**, then choose **Rows →
Per haplotype**, and go to `chr1:53,997,000-54,022,500`:

<Figure caption="One row per haplotype, ordered so each of the child's two sits beside the parent's it matches. The framed pairs agree at every column." src="/img/trio-matrix-phased-clean.png"/>

<Video src="/media/variants/trio_phased_matrix.mp4" caption="Layout → Genotype matrix switched on, then Rows → Per haplotype splitting each trio member into its two haplotype rows." />

The figure renames and orders the rows with `rows.labels` and `rows.sort`, in
**Advanced → Edit plot...**. Unphased calls (`0/1`) need a phasing program such
as SHAPEIT first.

## Paint the inherited copies along the chromosome

[hap-ibd](https://github.com/browning-lab/hap-ibd) takes a phased VCF and a
PLINK-format genetic map, and reports the matching stretches as "identical by
descent" (IBD) segments. The trio VCF calls its chromosome `1`, so the run uses
the `no_chr_in_chrom_field` variant of the GRCh38 map:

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

The output is `trio.ibd.gz`, one row per shared segment, with columns sample1,
hap1, sample2, hap2, chrom, start, end, cM-length. In a trio every segment pairs
the child with one parent.

hap-ibd's output has gaps and short spurious segments from the statistical
phasing, so
[`hapibd_to_bed.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/hapibd_to_bed.py)
merges them into clean blocks. Per child haplotype it:

- merges adjacent segments of the same parental copy into runs
- drops short interior runs, which are switch errors
- snaps each remaining boundary to the midpoint of the gap between runs so the
  blocks abut; a gap too wide to bridge stays blank

The script writes one BED9 line per block, with a `parenthap` label naming one
of the painted track's four rows (father copy 1 or 2, mother copy 1 or 2) and an
`itemRgb` of blue for the father's copies and red for the mother's. The commands
below run it with the child, father and mother sample IDs, then sort, compress
and index the output:

<!-- from: scripts/build_khv_trio_hapibd.sh -->

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/hapibd_to_bed.py
python3 hapibd_to_bed.py trio.ibd.gz HG02024 HG02026 HG02025 trio.hapibd.bed
jbrowse sort-bed trio.hapibd.bed | bgzip > trio.hapibd.bed.gz
tabix -f -C -p bed trio.hapibd.bed.gz
```

[`sort-bed`](/docs/cli#jbrowse-sort-bed) keeps the `#`-header line on top and
sorts the rest under `LC_ALL=C`, so the adapter reads the column names from the
header, needs no `columnNames`, and sees the same order in every locale.

Load `trio.hapibd.bed.gz` as a `FeatureTrack` with a
`LinearMultiRowFeatureDisplay`. In
[grammar-of-graphics](/docs/config_guides/mark_display) terms, `rows` assigns
one row per value of the `parenthap` field and `rows.sort` orders them, while
each block is colored by its BED `itemRgb`.
[`legend.show`](/docs/config/legend/#slot-show) is off because the row labels
already name the four categories:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "khv_trio_hapibd",
  "name": "KHV trio hap-ibd haplotype blocks (chr1)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "disableGeneHeuristic": true,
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

Turn off the VCF and the genes, which draw nothing readable across a whole
chromosome, and type `chr1` in the location box with the new track on:

<Figure caption="hap-ibd inheritance blocks along chr1, the father's two haplotypes in blue and the mother's in red. Each step from one of a parent's rows to the other is a candidate crossover." src="/img/trio-hapibd-painting.png"/>

Each of the child's chromosomes should follow one row at a time, and a step from
one of a parent's rows to the other is a candidate crossover. It is only a
candidate: where the phasing swaps a parent's two copies, the painting steps in
the same way. A father passes on chr1 with about two crossovers and a mother
with three or four, and this painting has more steps than that, so some are
phasing swaps. A second child of the same parents settles them, because a
crossover steps in one child and a phasing swap in both.

## On your own files

Any bgzipped and indexed trio VCF takes these steps, with the sample IDs and a
pedigree file of your own:

- The Mendelian check needs genotypes alone, phased or not
- Low-coverage calls miss heterozygous sites, as they did in the mother here, so
  expect fewer errors of that kind in a 30x callset
- The per-haplotype rows and hap-ibd need phased genotypes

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
