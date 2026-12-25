---
title: Complex rearrangements and derivative alleles
sidebar_label: SVs (complex rearrangements)
description:
  Follow a three-chromosome rearrangement across a breakpoint split view, then
  align the derivative allele assembled from its reads to the reference
guide_category: Tutorials
tutorial_category: Reviewing variant calls
---

A cancer genome can join several distant pieces into one new chromosome. Long
reads that cross every join can be assembled into that chromosome. We follow one
such chain through chr3, chr10 and chr12 in the COLO829 melanoma cell line, then
check the rebuilt chromosome against the reads.

<Figure caption="Tumor reads on hg38 (top) and on the rebuilt chromosome (bottom). They stop at each junction above and run straight through below. Ribbons join each piece to its source." src="/img/cancer_sv/derivative_inserts.png" />

## Prerequisites

- JBrowse: [Desktop](/docs/quickstart_desktop) takes a local file by path,
  [Web](/docs/quickstart_web) through **File → Open track...**
- [](/docs/cli)
- [samtools](http://www.htslib.org/) (v1.21 or later)
- [minimap2](https://github.com/lh3/minimap2)
- `bedGraphToBigWig` from the
  [UCSC utilities](https://hgdownload.soe.ucsc.edu/admin/exe/)
- `python3`
- a GRCh38 FASTA, from [the table below](#the-data)
- roughly 40 GB of free disk if you run the
  [build script](#reproduce-it-end-to-end)

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,minimap2,node,jbrowse-cli,bedGraphToBigWig -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix minimap2 nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib minimap2 nodejs \
  ucsc-bedgraphtobigwig
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://genome-browser.s3.amazonaws.com/admin/exe/linux.x86_64/bedGraphToBigWig
chmod +x ~/.local/bin/bedGraphToBigWig
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,minimap2,node,jbrowse-cli,bedGraphToBigWig -->

## The data

All but the last file come from the ONT COLO829 open-data release and its
`wf-somatic-variation` run; the last is the multi-platform truth set
([Valle-Inclán et al. 2022](https://doi.org/10.1016/j.xgen.2022.100139)), from
[Zenodo](https://zenodo.org/records/4716169).

The tracks below read copies and slices of these files on jbrowse.org. The only
large download is the GRCh38 FASTA (3.1 GB), which `minimap2` aligns to.

| What it is                                                                                           | File                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| COLO829 tumor reads (ONT R10, haplotagged), streamed and never downloaded                            | [COLO829_tumor.ht.cram](https://ont-open-data.s3.amazonaws.com/colo829_2024.03/wf_somatic_variation/sup/COLO829_tumor.ht.cram)                                                         |
| COLO829BL matched normal reads, streamed and never downloaded                                        | [PAU59807.d052sup4305mCG_5hmCGvHg38.bam](https://ont-open-data.s3.amazonaws.com/colo829_2024.03/basecalls/colo829bl/sup/PAU59807.d052sup4305mCG_5hmCGvHg38.bam)                        |
| The somatic SV calls this page works from                                                            | [COLO829.wf-somatic-sv.vcf.gz](https://ont-open-data.s3.amazonaws.com/colo829_2024.03/wf_somatic_variation/sup/COLO829.wf-somatic-sv.vcf.gz)                                           |
| Mosdepth coverage regions, tumor                                                                     | [COLO829_tumor.regions.bed.gz](https://ont-open-data.s3.amazonaws.com/colo829_2024.03/wf_somatic_variation/sup/COLO829/qc/coverage/COLO829_tumor.regions.bed.gz)                       |
| Mosdepth coverage regions, normal                                                                    | [COLO829_normal.regions.bed.gz](https://ont-open-data.s3.amazonaws.com/colo829_2024.03/wf_somatic_variation/sup/COLO829/qc/coverage/COLO829_normal.regions.bed.gz)                     |
| The GRCh38 build the CRAM decodes against, and the der(3) (derivative chromosome 3) contig aligns to | [GCA_000001405.15_GRCh38_no_alt_analysis_set.fasta](https://ont-open-data.s3.amazonaws.com/colo829_2024.03/wf_somatic_variation/sup/GCA_000001405.15_GRCh38_no_alt_analysis_set.fasta) |
| The COLO829 somatic SV truth set, lifted to GRCh38                                                   | [truthset_somaticSVs_COLO829_hg38lifted.vcf](https://jbrowse.org/demos/cancer_sv/truthset_somaticSVs_COLO829_hg38lifted.vcf)                                                           |

## Load tumor and normal reads at the chr3 breakpoints

The chain is COLO829's der(3), a derivative chromosome 3 with three
junctions[^chain]:

```text
chr3:25,359,111  <-> chr12:72,273,112
chr3:25,359,568  <-> chr10:58,717,464
chr10:58,717,662 <-> chr12:72,273,294
```

The junctions fall in _RARB_ (a tumor suppressor) on chr3, _BICC1_ on chr10 and
_TRHDE_ on chr12.

Load GRCh38 and the two read tracks, which hold the reads around the three
junctions, cut from the full files by
[`build_colo829_ont_slices.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_colo829_ont_slices.sh).
For your own sample, swap the `uri` and keep each read file's index beside it:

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

```json addtrack loc=chr3:25,357,600-25,361,000
{
  "trackId": "COLO829_tumor_ont",
  "name": "COLO829 tumor (ONT R10)",
  "uri": "https://jbrowse.org/demos/cancer_sv/COLO829_tumor.ht.multihop.bam",
  "assemblyNames": ["hg38"]
}
```

```json addtrack loc=chr3:25,357,600-25,361,000
{
  "trackId": "COLO829BL_normal_ont",
  "name": "COLO829BL matched normal (ONT R10)",
  "uri": "https://jbrowse.org/demos/cancer_sv/COLO829BL_normal.multihop.bam",
  "assemblyNames": ["hg38"]
}
```

Add the run's somatic SV calls, which need their `.tbi` beside them:

```json addtrack loc=chr3:25,357,600-25,361,000
{
  "trackId": "COLO829_somatic_sv",
  "name": "COLO829 somatic SVs (nanomonsv)",
  "uri": "https://jbrowse.org/demos/cancer_sv/COLO829.somatic-sv.vcf.gz",
  "assemblyNames": ["hg38"]
}
```

Open all three tracks at `chr3:25,357,600-25,361,000`. Tumor reads from the
rearranged copy continue on another chromosome, so the aligner leaves their ends
here unaligned (soft clipping). Reads from the intact copies run through. In
each read track's menu:

- **Show → Show soft clipping** draws the clipped ends.
- **Group by → Split reads** puts the reads that continue on another chromosome
  in a section above the rest.

If a track says there is too much data to show, click **Force load**.

<Figure caption="COLO829 tumor above its matched normal at chr3's two breakpoints, 457 bp apart. The tumor's split reads stop at each, their clipped ends drawn in base colors; the normal's reads run straight through." src="/img/cancer_sv/multihop_tumour_vs_normal.png" />

## Follow the chain across split view panels {#following-the-chain-across-panels}

A breakpoint split view stacks the loci a rearrangement visits, one panel per
locus, and draws the reads that leave one panel and arrive in another. To open
it from a call:

1. Right-click the chr3 record in the variant track and choose **Show both
   breakends**.
2. Pick **Stacked panels**. **One row** lays the same loci side by side in one
   linear view instead.
3. Leave **Follow further breakends at each end** ticked, and click **Open**. A
   breakend (BND) record names one partner, and this option finds the
   [rest of the chain](/docs/user_guides/sv_visualization#following-a-chain-of-breakends).

If you already know the loci, **Add → Breakpoint split view** takes one per row.
From the chr3 record, JBrowse finds three panels:

<Figure caption="The chain the dialog opens, one panel each for chr3, chr10 and chr12. Curves join each tumor read's pieces from panel to panel, linking all three junctions." src="/img/cancer_sv/multihop_split_view.png" />

<Video src="/media/sv/breakend_chain.mp4" caption="From the chr3 call's right-click menu to a panel for each of the three loci." />

To follow a single read, right-click it and choose **Linear read vs ref...**.
JBrowse opens a synteny view with the read along the bottom and every locus it
touches along the top, the layout Ribbon
([Nattestad et al. 2021](https://doi.org/10.1093/bioinformatics/btaa680))
introduced.

## Assemble the der(3) allele and align it to GRCh38 {#the-derivative-allele}

The split view shows each read in pieces across three panels. Assembling the
reads that span all three loci gives the der(3) allele as one contig. The
[cancer SV demo config](https://jbrowse.org/demos/cancer_sv/config.json)
includes the published one.

A read that spans the rearrangement has a piece aligned at every locus in the
chain. These commands collect those reads:

```bash
BAM=https://jbrowse.org/demos/cancer_sv/COLO829_tumor.ht.multihop.bam
# the names of the reads aligned at each locus
samtools view "$BAM" chr3:25359000-25359700 | cut -f1 | sort -u > at_chr3
samtools view "$BAM" chr10:58717464-58717662 | cut -f1 | sort -u > at_chr10
samtools view "$BAM" chr12:72273112-72273294 | cut -f1 | sort -u > at_chr12
# the names in all three
comm -12 at_chr3 at_chr10 | comm -12 - at_chr12 > spanning.txt
# -F 0x900: primary records only, which hold each read whole
samtools view -u -F 0x900 -N spanning.txt "$BAM" |
  samtools fasta - > spanning_reads.fa
```

Assemble them into `contigs.fa` with
[Flye](https://github.com/mikolmogorov/Flye),
[Shasta](https://github.com/paoloshasta/shasta) or
[hifiasm](https://github.com/chhylp123/hifiasm). For COLO829, download the
published contig, which was assembled from these reads:

```bash
curl -fsSL https://jbrowse.org/demos/cancer_sv/der3_RARB.derivative.fa.gz |
  gzip -dc > contigs.fa
```

Align the contig to the GRCh38 FASTA, saved here as `GRCh38.fa`:

```bash
# asm5: same-species preset; -c: base-level CIGAR, to draw junctions at base scale
# -s 50: asm5 keeps only chains scoring 200 or more, which drops the 199 bp
# chr10 and 183 bp chr12 inserts
minimap2 -cx asm5 -s 50 GRCh38.fa contigs.fa > der3.vs_reference.paf
jbrowse make-pif der3.vs_reference.paf
```

The published contig aligns to the reference in these blocks:

```text
    derivative       0-32732   + -> chr3:25,326,821-25,359,568
    derivative   32732-32931   + -> chr10:58,717,463-58,717,662
    derivative   32932-33115   - -> chr12:72,273,111-72,273,294
    derivative   33126-39549   - -> chr3:25,352,683-25,359,111
```

Index the contig, then load it as an assembly and the alignment as a synteny
track:

```bash
samtools faidx contigs.fa
```

```json addassembly
{
  "name": "der3_RARB_BICC1_TRHDE",
  "uri": "contigs.fa"
}
```

In the adapter, `queryAssembly` is the contig and `targetAssembly` is GRCh38,
the reverse of the minimap2 arguments. If the view opens with no ribbons and a
warning icon in its header, the two are probably swapped.

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "der3_vs_hg38",
  "name": "der3 contig vs hg38",
  "assemblyNames": ["der3_RARB_BICC1_TRHDE", "hg38"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "der3.vs_reference.pif.gz",
    "queryAssembly": "der3_RARB_BICC1_TRHDE",
    "targetAssembly": "hg38"
  }
}
```

Add the multi-platform truth set:

```json addtrack config=https://jbrowse.org/demos/cancer_sv/config.json loc=chr3:25,320,000-25,365,000
{
  "type": "VariantTrack",
  "trackId": "COLO829_truth_set",
  "name": "COLO829 validated somatic SVs (Valle-Inclán 2022)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "VcfAdapter",
    "uri": "https://jbrowse.org/demos/cancer_sv/truthset_somaticSVs_COLO829_hg38lifted.vcf"
  }
}
```

Two more tracks sit on the contig. The first labels each segment with its
reference interval:

```json addtrack
{
  "trackId": "der3_segments",
  "name": "Where each segment came from",
  "uri": "https://jbrowse.org/demos/cancer_sv/der3_RARB.derivative_segments.bed.gz",
  "assemblyNames": ["der3_RARB_BICC1_TRHDE"]
}
```

The second is the reads the contig was assembled from, realigned to it:

```json addtrack
{
  "trackId": "reads_vs_der3",
  "name": "Spanning reads realigned to the derivative",
  "uri": "https://jbrowse.org/demos/cancer_sv/der3_RARB.reads_vs_derivative.bam",
  "assemblyNames": ["der3_RARB_BICC1_TRHDE"]
}
```

For your own contig, realign the spanning reads to it and point the track at the
result:

```bash
# map-ont: preset for ONT reads
minimap2 -ax map-ont contigs.fa spanning_reads.fa |
  samtools sort -o reads_vs_contig.bam
samtools index reads_vs_contig.bam
```

On the hg38 row, the figures show UCSC's RefSeq genes:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "ncbi_refseq_hg38",
  "name": "NCBI RefSeq genes",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "gffGzLocation": {
      "uri": "https://jbrowse.org/ucsc/hg38/ncbiRefSeq.gff.gz"
    },
    "index": {
      "indexType": "CSI",
      "location": {
        "uri": "https://jbrowse.org/ucsc/hg38/ncbiRefSeq.gff.gz.csi"
      }
    }
  }
}
```

To lay the contig under the reference:

1. Open **Add → Linear synteny view** with hg38 on the top row and
   `der3_RARB_BICC1_TRHDE` below, and pick **der3 contig vs hg38** as the
   synteny track.
2. Pick **Reference** under the palette button, which colors each ribbon by the
   chromosome its segment came from.
3. Open the genes, truth set and tumor reads on the hg38 row, and the segments
   and realigned reads on the contig's row.
4. In the tumor read track's menu, turn on **Read connections → View as
   pairs/link supplementary alignments** and **Read connections → Per-read
   arcs**.
5. Choose **Group by → Split reads** in the same menu, then click the × on the
   **Not split** chip, so the pileup and coverage hold split reads alone.

## Check the der(3) contig against reads and truth set

Zoom each row to the kilobase holding the junctions, by pasting these into the
location boxes:

```text
hg38         chr3:25,358,500-25,360,100 chr10:58,717,200-58,717,920 chr12:72,272,880-72,273,520
derivative   der3_RARB_BICC1_TRHDE:32,300-33,400
```

The view is now the figure at the top of the page:

- **On hg38**, the split reads stop at each junction, and the truth set has a
  validated call at each place they stop.
- **On the contig**, most of the same reads cross all three junctions in one
  alignment.
- **Arcs** join the two loci of each junction: one aggregate arc above the
  coverage, and one arc per read below it.
- **Each row of the hg38 pileup** is one molecule, colored by strand. A molecule
  that folds back over itself takes two rows, light red for its forward-strand
  arm and blue for its reverse-strand arm.

## Load the tumor's coverage of whole chromosomes

Read depth shows where the tumor gained and lost across a whole chromosome. The
run has `mosdepth` output in 50 kb windows, which packs into a bigWig:

<!-- from: scripts/build_cancer_sv_demo.sh -->

```bash
curl -O https://ont-open-data.s3.amazonaws.com/colo829_2024.03/wf_somatic_variation/sup/COLO829/qc/coverage/COLO829_tumor.regions.bed.gz
curl -O https://jbrowse.org/ucsc/hg38/hg38.chrom.sizes
# awk keeps the contigs in hg38.chrom.sizes; bedGraphToBigWig fails on any other
gzip -dc COLO829_tumor.regions.bed.gz | sort -k1,1 -k2,2n |
  awk 'NR==FNR{ok[$1];next} ($1 in ok)' hg38.chrom.sizes - > cov.bg
bedGraphToBigWig cov.bg hg38.chrom.sizes COLO829_tumor.coverage.bw
```

```json addtrack
{
  "trackId": "COLO829_tumor_coverage",
  "name": "COLO829 tumor coverage (50 kb bins)",
  "uri": "https://jbrowse.org/demos/cancer_sv/COLO829_tumor.coverage.bw",
  "assemblyNames": ["hg38"]
}
```

Open `chr3:20,000,000-30,000,000`. The der(3) junctions, at 25.36 Mb, are inside
a stretch of raised depth from about 24.5 to 26.6 Mb. The depth before that
stretch is about half the depth after it, so the tumor has also lost copies of
the end of this arm.

## Reproduce it end to end

[`scripts/build_cancer_sv_demo.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_cancer_sv_demo.sh)
builds the views above, apart from the truth-set VCF, into
`./cancer_sv_build/jbrowse2`. For COLO829 the script:

- converts the run's tumor and normal coverage to bigWig
- adds the tumor and normal reads as tracks streamed from ONT's bucket
- downloads the published der(3) contig with its alignment to GRCh38, its
  segment labels and the spanning reads realigned to it

It also builds the K562 tracks of [](/docs/tutorials/k562_fusions).

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_cancer_sv_demo.sh
bash build_cancer_sv_demo.sh
npx --yes serve cancer_sv_build/jbrowse2
```

## See also

- [](/docs/tutorials/k562_fusions)
- [](/docs/tutorials/sv_callset_review)
- [](/docs/tutorials/hic_structural_variants)
- [](/docs/user_guides/sv_visualization)
- [](/docs/user_guides/sv_inspector_view)
- [](/docs/user_guides/linear_synteny_view)
- [](/docs/tutorials/sv_visualization_cgiab)

## Citations

- Valle-Inclán et al. (2022).
  [A multi-platform reference for somatic structural variation detection](https://doi.org/10.1016/j.xgen.2022.100139)
- Nattestad et al. (2018).
  [Complex rearrangements and oncogene amplifications revealed by long-read DNA and RNA sequencing of a breast cancer cell line](https://doi.org/10.1101/gr.231100.117)
- Nattestad et al. (2021).
  [Ribbon: intuitive visualization for complex genomic variation](https://doi.org/10.1093/bioinformatics/btaa680)

[^chain]:
    A chain of junctions can also bring two genes together into a fusion, as in
    the KLHDC2-SNTB1 fusion of the SK-BR-3 breast cancer line
    ([Nattestad et al. 2018](https://doi.org/10.1101/gr.231100.117)).
