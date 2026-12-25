---
title: Gene fusion calls and the DNA behind them
sidebar_label: SVs (gene fusion calls)
description:
  Triage a fusion caller's short-read calls against long RNA reads from the same
  cells, then find the DNA breaks in the introns beside the transcript junctions
guide_category: Tutorials
tutorial_category: Reviewing variant calls
---

A fusion caller finds genes joined in the RNA. The chromosome itself broke in
the introns around that joint, so the DNA break has different coordinates. We
check short-read fusion calls from the K562 leukemia cell line against long RNA
reads, then find the DNA breaks behind _BCR_-_ABL1_, which drives the disease.

<Figure caption="The fusion calls, the DNA breakpoints and the copy number from ABL1 to past NUP214. Shaded bands mark the three DNA breaks. The copy number steps up at the first and back down at the last." src="/img/cancer_sv/k562_amplicon_dna.png" />

## Prerequisites

- a JBrowse to open them in: [Desktop](/docs/quickstart_desktop) takes a local
  file by path, [Web](/docs/quickstart_web) through **File → Open track...**
- [](/docs/cli)
- [samtools](http://www.htslib.org/), to sort and merge the four Iso-Seq runs
- `bedGraphToBigWig` and `liftOver`, both from the
  [UCSC utilities](https://hgdownload.soe.ucsc.edu/admin/exe/)
- `python3`, for `depmap_to_jbrowse.py` and `lift_bnd_vcf.py`

Each python helper is a single file:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/depmap_to_jbrowse.py
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/lift_bnd_vcf.py
```

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,jbrowse-cli,bedGraphToBigWig,liftOver,node -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib \
  ucsc-bedgraphtobigwig ucsc-liftover nodejs
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://genome-browser.s3.amazonaws.com/admin/exe/linux.x86_64/bedGraphToBigWig \
  https://genome-browser.s3.amazonaws.com/admin/exe/linux.x86_64/liftOver
chmod +x ~/.local/bin/bedGraphToBigWig ~/.local/bin/liftOver
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,jbrowse-cli,bedGraphToBigWig,liftOver,node -->

## The data

Four PacBio Iso-Seq runs from [ENCODE](https://www.encodeproject.org/), two
tables out of [DepMap](https://depmap.org/portal/)'s 24Q4 release, and the DNA
breakpoints on hg19.

The [build script](#reproduce-it-end-to-end) downloads these and writes every
file the tracks below load. To run the commands by hand instead:

- save the four BAMs (5.2 GB in total) as `run1.bam` to `run4.bam`
- save `ENCFF863MPP.vcf.gz` as `calls.hg19.vcf.gz`

| What it is                                                                                             | File                                                                                                                  |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| K562 PacBio Iso-Seq, ENCODE `ENCFF433YKW`                                                              | [ENCFF433YKW.bam](https://www.encodeproject.org/files/ENCFF433YKW/@@download/ENCFF433YKW.bam)                         |
| K562 PacBio Iso-Seq, ENCODE `ENCFF092NLB`                                                              | [ENCFF092NLB.bam](https://www.encodeproject.org/files/ENCFF092NLB/@@download/ENCFF092NLB.bam)                         |
| K562 PacBio Iso-Seq, ENCODE `ENCFF515YRZ`                                                              | [ENCFF515YRZ.bam](https://www.encodeproject.org/files/ENCFF515YRZ/@@download/ENCFF515YRZ.bam)                         |
| K562 PacBio Iso-Seq, ENCODE `ENCFF475XQX`                                                              | [ENCFF475XQX.bam](https://www.encodeproject.org/files/ENCFF475XQX/@@download/ENCFF475XQX.bam)                         |
| K562 STAR-Fusion calls (DepMap 24Q4)                                                                   | [OmicsFusionFiltered.csv](https://ndownloader.figshare.com/files/51065693)                                            |
| K562 copy-number segments (DepMap 24Q4 WGS)                                                            | [OmicsCNSegmentsProfile.csv](https://ndownloader.figshare.com/files/51065333)                                         |
| K562 DNA breakpoints (ENCODE 10X linked-read large-SV calls, hg19, lifted to hg38 by the build script) | [ENCFF863MPP.vcf.gz](https://www.encodeproject.org/files/ENCFF863MPP/@@download/ENCFF863MPP.vcf.gz)                   |
| The hg19-to-hg38 chain the lift uses                                                                   | [hg19ToHg38.over.chain.gz](https://genome-browser.s3.amazonaws.com/goldenPath/hg19/liftOver/hg19ToHg38.over.chain.gz) |

## Cut K562 from DepMap and lift its breakpoints

K562 is a chronic myeloid leukemia line with the Philadelphia chromosome, the
t(9;22) translocation between chr9 and chr22 that fuses _BCR_ to _ABL1_.

Both DepMap tables cover every cell line in the release. `depmap_to_jbrowse.py`
keeps one line's rows, as a STAR-Fusion TSV and a copy-number bedGraph. K562 is
model `ACH-000551`, and its WGS copy-number profile is `PR-aheaZL`; swap in the
IDs of any other DepMap line:

<!-- from: scripts/build_cancer_sv_demo.sh -->

```bash
curl -O https://jbrowse.org/ucsc/hg38/hg38.chrom.sizes
python3 depmap_to_jbrowse.py fusions OmicsFusionFiltered.csv ACH-000551 K562.star-fusion.tsv
python3 depmap_to_jbrowse.py segments OmicsCNSegmentsProfile.csv PR-aheaZL K562_cn.bedGraph
sort -k1,1 -k2,2n K562_cn.bedGraph |
  awk 'NR==FNR{ok[$1];next} ($1 in ok)' hg38.chrom.sizes - > K562_cn.sorted.bedGraph
bedGraphToBigWig K562_cn.sorted.bedGraph hg38.chrom.sizes K562_cn.bw
```

The DNA breakpoints are on hg19. A breakend record also holds its partner's
coordinate, inside the `ALT` string, which a plain `liftOver` of the `POS`
column misses.
[`lift_bnd_vcf.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/lift_bnd_vcf.py)
lifts both:

<!-- from: scripts/build_cancer_sv_demo.sh -->

```bash
python3 lift_bnd_vcf.py calls.hg19.vcf.gz hg19ToHg38.over.chain.gz \
  liftOver K562.10x-large-sv.vcf liftwork
bgzip -f K562.10x-large-sv.vcf
tabix -f -C -p vcf K562.10x-large-sv.vcf.gz
```

## Load hg38 and the merged Iso-Seq reads

Every track here is on hg38, so load that assembly first:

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

ENCODE releases each Iso-Seq alignment unsorted. Sort each run, merge them into
one BAM and index it:

<!-- from: scripts/build_cancer_sv_demo.sh -->

```bash
samtools sort -o s_run1.bam run1.bam
samtools sort -o s_run2.bam run2.bam
samtools sort -o s_run3.bam run3.bam
samtools sort -o s_run4.bam run4.bam
samtools merge -f K562_isoseq.bam s_run1.bam s_run2.bam s_run3.bam s_run4.bam
samtools index K562_isoseq.bam
```

The merged BAM loads as one read track. For your own long RNA reads, swap `uri`
for a BAM aligned to the same assembly, with its `.bai` beside it:

```json addtrack
{
  "trackId": "K562_isoseq",
  "name": "K562 PacBio Iso-Seq (ENCODE)",
  "uri": "K562_isoseq.bam",
  "assemblyNames": ["hg38"]
}
```

## Triage the STAR-Fusion calls in the SV inspector

Choose **Add → SV inspector** and open `K562.star-fusion.tsv`. The calls appear
as a table beside a circular view, one chord per row. If the form does not
detect the **File Type**, pick **STAR-Fusion**.

Type into the search box to filter the table and the circular view together:

- `chrM` keeps the rows that pair a gene with a mitochondrial transcript, the
  usual chimeric-read artifacts.
- `Mitelman` keeps the fusions annotated as listed in the Mitelman database.
- `chr9` keeps the rows with a junction on chr9: `BCR--ABL1` and `NUP214--XKR3`.

Click the `NUP214--XKR3` row to open its two breakpoints side by side in one
linear genome view:

1. Zoom out, or enter the figure's location:
   `chr9:131,194,515-131,199,515 chr22:16,803,583-16,808,583[rev]`. The `[rev]`
   draws chr22 reversed, because _XKR3_ is on the minus strand, so the fusion
   reads left to right.
2. Open the Iso-Seq track from the track selector.
3. In its track menu, choose **Read connections → View as pairs/link
   supplementary alignments** to put each molecule's two alignments on one row.

The figure keeps only the split reads with alignments on both chr9 and chr22.
The `filter` below, added to the Iso-Seq track, does that:

```json addtrack
{
  "trackId": "K562_isoseq",
  "name": "K562 PacBio Iso-Seq (ENCODE)",
  "uri": "K562_isoseq.bam",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "filter": [
      { "field": "split", "equal": true },
      { "field": "alignedRefNames", "equal": "chr9" },
      { "field": "alignedRefNames", "equal": "chr22" }
    ]
  }
}
```

<Figure caption="Iso-Seq molecules that read from NUP214 into XKR3, each on one row linked across the junction." src="/img/cancer_sv/k562_fusion_inspector_reads.png" links="Import form=cancer_sv/k562_fusion_inspector_form,All 44 calls=cancer_sv/k562_fusion_inspector_all,Searched for chr9=cancer_sv/k562_fusion_inspector_pair,Linked reads=cancer_sv/k562_fusion_inspector_reads" />

Load the STAR-Fusion TSV as a track:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "K562_star_fusion",
  "name": "K562 STAR-Fusion calls (DepMap 24Q4)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "StarFusionAdapter",
    "starFusionLocation": { "uri": "K562.star-fusion.tsv" }
  }
}
```

## Open BCR-ABL1's split reads across three regions

The transcript reaches _ABL1_ at more than one place, so the view needs three
regions: _BCR_, where the transcript starts, and two windows in _ABL1_. Type all
three into the location box, separated by spaces:
`chr22:23,286,000-23,293,000 chr9:130,778,000-130,785,000 chr9:130,851,000-130,858,000`.

A read that crosses the junction has one alignment on chr22 and a supplementary
alignment, the second piece of the split read, on chr9. In the track menu:

- **Read connections → View as pairs/link supplementary alignments** joins the
  two on one row.
- **Filter by → Split reads → Only split reads** draws only the reads aligned in
  more than one piece. The coverage still counts every read.
- **Group by → Split reads** gives the split reads their own coverage. Hide the
  "Not split" band with the button on its label chip.
- **Read connections → Per-read arcs** draws an arc for each split read. Reads
  that share a junction share one arc, thicker the more reads it has.
- **Show → Show aggregate arcs** is off in the figure.

An arc needs both ends in view. A vertical line at _BCR_ marks reads whose other
piece is outside both _ABL1_ windows.

The figure also adds `{ "field": "connection.interchrom", "equal": true }` to
the track's `filter`, which leaves only the arcs between chromosomes.

To see one read alone, right-click it and choose **View split alignments → Split
current view to show split alignments**, which opens a region for each of its
pieces.

<Figure caption="BCR's split reads join ABL1 in two places: exon 2, and a stretch of intron 1 with no ABL1 exon. Each arc and the coverage count split reads only." src="/img/cancer_sv/k562_bcr_abl_split.png" />

<Tour name="k562_fusions/link_split_reads" caption="Link and filter the reads yourself, with each menu pointed out in JBrowse." />

## Load the DNA breakpoints and copy number

Fusion calls sit on exon edges, where the transcript is spliced. Two DNA assays
of K562 show where the chromosome broke and how much of it is amplified:

- **10X Chromium linked reads** from ENCODE (ENCSR053AXS,
  [Zhou et al. 2019](https://doi.org/10.1101/gr.234948.118)) give the breakends,
  the two ends of each junction.
- **DepMap WGS segmentation** gives the copy number.

Load the lifted breakends and the copy number as tracks:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "K562_10x_sv",
  "name": "K562 DNA breakpoints (10X linked reads, lifted to hg38)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "vcfGzLocation": { "uri": "K562.10x-large-sv.vcf.gz" },
    "index": {
      "location": { "uri": "K562.10x-large-sv.vcf.gz.csi" },
      "indexType": "CSI"
    }
  }
}
```

```json addtrack
{
  "trackId": "K562_cn",
  "name": "K562 copy-number segments (DepMap WGS)",
  "uri": "K562_cn.bw",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": {
      "y": {
        "scale": { "domainMin": 0, "domainMax": 8 },
        "axis": { "title": "copy ratio (DepMap)" }
      }
    }
  }
}
```

To see where the calls and the copy number change:

1. Go to `chr9:130,630,000-131,320,000`, from before _ABL1_ to past _NUP214_.
2. Open the fusion calls, the DNA breakpoints and the copy number.
3. In each call track's menu, choose **Display types → Custom marks display**.

Each call is then drawn as a [link](/docs/config_guides/mark_display#links) to
its partner. A call whose partner is on another chromosome gets a short stem at
its breakpoint. That is the figure at the top of the page:

- **BCR-ABL1:** the DNA breaks in the first intron of _ABL1_, about 122 kb
  before exon 2, where the fusion call is.
- **NUP214-XKR3:** the DNA breaks 183 bases past the _NUP214_ exon in the fusion
  call.
- **The break to chr13** has no fusion call.

## Reproduce it end to end

[`scripts/build_cancer_sv_demo.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_cancer_sv_demo.sh)
builds everything above from public sources, along with the tracks of
[](/docs/tutorials/cancer_sv). For K562 it:

- sorts the four Iso-Seq runs and merges them into one read track
- cuts K562's rows out of the DepMap tables, with the fusions ordered by FFPM
  (fusion fragments per million RNA-seq fragments), best supported first
- lifts the 10X breakends to hg38, and drops a junction when either end fails to
  lift or lands reversed, where its orientation would be wrong

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_cancer_sv_demo.sh
bash build_cancer_sv_demo.sh    # builds ./cancer_sv_build/jbrowse2
npx --yes serve cancer_sv_build/jbrowse2
```

## See also

- [](/docs/tutorials/cancer_sv)
- [](/docs/tutorials/hic_structural_variants)
- [](/docs/user_guides/sv_inspector_view)
- [](/docs/user_guides/sv_visualization)
- [](/docs/tutorials/sv_visualization_cgiab)

## Citations

- Zhou et al. (2019).
  [Comprehensive, integrated, and phased whole-genome analysis of the primary ENCODE cell line K562](https://doi.org/10.1101/gr.234948.118)
