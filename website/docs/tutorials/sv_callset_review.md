---
title: Reviewing a whole SV callset
sidebar_label: SV callset review
description:
  Decide which calls in a somatic structural-variant VCF are real, from tumor
  and normal reads, one call at a time and then as a queue of images
guide_category: Tutorials
tutorial_category: Reviewing variant calls
---

Some of the records in a somatic structural-variant VCF are not somatic, or not
real. A real somatic call has split reads at the breakpoint, or an insertion or
deletion inside the reads, in the tumor and not in the matched normal.

We review the calls from the COLO829 melanoma cell line, one by hand and then
the whole file as a queue of images.

<Figure caption="Two cards of the finished review page. Reads join chr7 to chr15 in the tumor alone (top). At the chr1 to chr19 call, the normal's reads split in the same place (bottom)." src="/img/sv_callset_review/two_cards.png" />

## Prerequisites

- a JBrowse to open the calls in ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop))
- [`@jbrowse/img`](/docs/jbrowse-img), which puts `jb2export` on your PATH, and
  `rsvg-convert`, which it writes PNGs with
- [variant-review-portal](https://github.com/cmdcolin/variant-review-portal),
  which builds the review page and needs Node.js 23.6 or later and
  [pnpm](https://pnpm.io/installation)

<!-- BEGIN GENERATED TUTORIAL_INSTALL jbrowse-img,librsvg -->

```bash
# Debian/Ubuntu
sudo apt install librsvg2-bin
# or conda, which has every tool above
conda install -c bioconda -c conda-forge librsvg
# any platform
npm install -g @jbrowse/img@next
```

<!-- END GENERATED TUTORIAL_INSTALL jbrowse-img,librsvg -->

```bash
git clone https://github.com/cmdcolin/variant-review-portal
(cd variant-review-portal && pnpm install)
```

## The data

The calls and the reads come from Oxford Nanopore's open-data release of COLO829
and COLO829BL, the normal cell line from the same person.

| What it is                                  | File                                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| The somatic SV callset, made with nanomonsv | [COLO829.somatic-sv.vcf.gz](https://jbrowse.org/demos/cancer_sv/COLO829.somatic-sv.vcf.gz) |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                     | File                                                                                                                                                            |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The tumor reads, track `COLO829_tumor_ont`     | [COLO829_tumor.ht.cram](https://ont-open-data.s3.amazonaws.com/colo829_2024.03/wf_somatic_variation/sup/COLO829_tumor.ht.cram)                                  |
| The normal reads, track `COLO829BL_normal_ont` | [PAU59807.d052sup4305mCG_5hmCGvHg38.bam](https://ont-open-data.s3.amazonaws.com/colo829_2024.03/basecalls/colo829bl/sup/PAU59807.d052sup4305mCG_5hmCGvHg38.bam) |

</details>

## Sort the callset in the SV inspector

The
[COLO829 demo](https://jbrowse.org/code/jb2/main/?config=https://jbrowse.org/demos/cancer_sv/config.json)
has the callset and both samples' reads. Open it, choose **Add → SV inspector**
and paste the VCF's URL:

```text
https://jbrowse.org/demos/cancer_sv/COLO829.somatic-sv.vcf.gz
```

Each row is a record, and each curve on the circle joins the two ends of a call.
Type `PASS` into **Search rows** to keep the calls that passed the caller's
filters. Click a column heading to sort by it.

<Figure caption="The SV inspector on the COLO829 callset, with the rows narrowed to PASS. The circle draws the same rows." src="/img/sv_callset_review/inspector.png" />

## Check one call in the tumor and normal reads

The call `r_56_1` joins chr7 to chr15.

1. Search the table for `r_56_1` and click its row. A linear genome view opens
   on both ends of the call, with 500 bases on either side of each:

   ```text
   chr7:151,049,070-151,050,070 chr15:84,141,473-84,142,473
   ```

2. Turn on **COLO829 somatic SVs (nanomonsv)** and the tumor and normal reads.
3. In each reads track's menu, tick **Read connections → View as pairs/link
   supplementary alignments**. The pieces of one read then share a row, with the
   split reads at the top.

<Figure caption="The two ends of r_56_1 side by side. Tumor reads (top) stop at one breakpoint and continue at the other. Normal reads (bottom) run straight through both." src="/img/sv_callset_review/call_reads.png" />

<Tour name="sv_callset_review/link_split_reads" caption="Link the tumor reads yourself. The normal reads are already linked." />

This call is somatic. About half of the tumor's reads cross from chr7 to chr15
and its depth steps at both ends. The normal has neither.

Click another row, or press the up and down arrow keys in the table, and the
view moves to that call with the same tracks open. For wider windows, or for a
[breakpoint split view](/docs/user_guides/sv_visualization#breakpoint-split-view)
with one end above the other, click the arrow at the start of a row and choose
**Show both breakends**.

## Render every call as an image

`jb2export batch` draws the same view for every call, tumor and normal in one
image:

```bash
curl -fO https://jbrowse.org/demos/cancer_sv/COLO829.somatic-sv.vcf.gz
# --track: a track id, then display settings; unit=chain links a read's pieces
# --flank: bases drawn either side of each breakpoint
# --manifest: writes manifest.tsv beside the images, which the review page reads
jb2export batch --sites COLO829.somatic-sv.vcf.gz \
  --config https://jbrowse.org/demos/cancer_sv/config.json --assembly hg38 \
  --track COLO829_tumor_ont unit=chain height=240 \
  --track COLO829BL_normal_ont unit=chain height=240 \
  --outDir reads --flank 600 --width 1100 --manifest
```

The run takes a few minutes, and the two breakend records of one call share an
image. Add `--limit 10` to try the first ten calls.

## Work through the calls as a queue

Build a review page with a card for each image:

```bash
# --images: the samples in each image, the one under review first
# --support: the FORMAT keys that count supporting reads, in the same order
node variant-review-portal/bin/make-portal.mjs \
  --vcf COLO829.somatic-sv.vcf.gz \
  --images tumor,normal=reads --support AD,NAD \
  --jbrowse https://jbrowse.org/code/jb2/main/ \
  --config https://jbrowse.org/demos/cancer_sv/config.json \
  --out portal
npx serve portal
```

The [hosted COLO829 review page](https://jbrowse.org/demos/colo829_review/) was
built this way, with the genes and repeats drawn as well. On either page:

- press <kbd>1</kbd>, <kbd>2</kbd> or <kbd>3</kbd> to mark a card real, needing
  a look, or an artifact
- press <kbd>j</kbd> and <kbd>k</kbd> to move between cards
- change **Any support** to **Support in a control too** to see only the calls
  most likely to be germline or noise
- click **Export** for a TSV of the verdicts

A card counts the split reads joining a call's two ends and, for a short
insertion or deletion, the reads that hold it whole.

## Open a doubtful call in JBrowse

The caller counted four tumor reads for the chr1 to chr19 call, `r_2_0`, and
filtered it as `Too_low_VAF`. Search the review page for `r_2_0`, or open its
two ends in JBrowse:

```text
chr1:168,054,850-168,055,850 chr19:23,849,882-23,850,882
```

Both samples show the same three things:

- on chr19, every read that crosses the breakpoint has an insertion of about
  1,150 bases, the purple triangle above the coverage
- on chr1, almost every read has a deletion of about 1,170 bases, so the
  coverage falls away to the right of the breakpoint
- a few reads end at the chr19 breakpoint, and the aligner placed the rest of
  them on chr1

The inserted sequence resembles the stretch missing from chr1, which holds the
pseudogene _GCSHP5_, so the aligner sent those read ends there. The person
inherited both the insertion and the deletion, and there is no translocation.

**Open in JBrowse** on a card opens the same windows with every track of the
demo available.

These patterns cover most doubtful calls:

| In the reads                                                    | Verdict                                           |
| --------------------------------------------------------------- | ------------------------------------------------- |
| Splits, or the insertion or deletion itself, in the tumor alone | Somatic                                           |
| The same event in both                                          | Inherited, or an artifact of the reference        |
| Neither splits nor the event in either sample                   | Not real, or a wider `--flank` is needed          |
| Splits scattered over a repeat, at low `MAPQ`                   | [Misplaced reads](/docs/tutorials/mappability_qc) |

## On your own files

`jb2export batch` reads the VCF of any caller that writes breakends or symbolic
SVs, such as Severus, Sniffles, cuteSV, Delly, Manta and GRIDSS. Point
`--config` at a JBrowse config with your assembly and a track for each sample:

```bash
# --passOnly: drop the records the caller filtered out
# --dryRun: list the images without rendering them
jb2export batch --sites calls.vcf.gz \
  --config your/config.json --assembly <assemblyName> \
  --track <tumorTrackId> unit=chain --track <normalTrackId> unit=chain \
  --outDir reads --manifest --passOnly --dryRun
```

- `--support` takes the names your caller uses for its read counts. With none in
  the VCF, `--support jb2export` groups the queue by the splits counted in each
  image
- junctions the caller groups under VCF 4.4's `EVENT` key also get a card
  together when they join more than two loci. [](/docs/tutorials/cancer_sv)
  follows one such chain

## See also

- [](/docs/tutorials/cancer_sv)
- [](/docs/tutorials/sv_visualization_cgiab)
- [](/docs/tutorials/mappability_qc)
- [](/docs/jbrowse-img)
- [](/docs/user_guides/sv_inspector_view)
- [](/docs/user_guides/sv_visualization)

## Citations

- Valle-Inclán et al. (2022).
  [A multi-platform reference for somatic structural variation detection](https://doi.org/10.1016/j.xgen.2022.100139)
