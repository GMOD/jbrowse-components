---
title: JBrowse desktop quick start
description:
  Install JBrowse Desktop, open a small sample genome with genes, reads and
  variants, then put a file of your own on the human genome
search_tags: install setup download local file
---

JBrowse Desktop is a genome browser that runs on your own computer and opens
files straight from your disk. In about ten minutes you will open a small sample
genome with genes, sequencing reads and variants, then put a file of your own on
the human genome.

<Figure src="/img/desktop-quickstart.png" caption="The finished view: genes, sequencing reads and variants along the same stretch of the sample genome." />

To put a browser on a website instead, see the
[web quick start](/docs/quickstart_web).

## Install JBrowse Desktop

Download the installer for your computer from the [download page](/download/).

- **Windows:** run the `.exe` installer.
- **macOS:** open the `.dmg` and drag JBrowse to Applications.
- **Linux:** in your file manager, open the `.AppImage` file's Properties, turn
  on **Allow executing file as program** under Permissions, then double-click
  it.

JBrowse opens on its start screen:

<Figure src="/img/desktop-landing.png" caption="The start screen. The left side opens a genome, and the right side lists sessions you have saved." />

## Download the sample files

Download
[volvox-sample.zip](https://jbrowse.org/code/jb2/main/test_data/volvox_quickstart/volvox-sample.zip)
and unzip it. It holds a made-up genome and four files to put on it:

| File            | What it is                                               |
| --------------- | -------------------------------------------------------- |
| `genome.fa`     | The genome itself, one 50 kb and one 6 kb sequence       |
| `genes.gff3`    | Where the genes are                                      |
| `reads.bam`     | Sequencing reads, aligned to the genome                  |
| `reads.bam.bai` | The index that lets JBrowse jump to any place in the BAM |
| `variants.vcf`  | Places where the reads differ from the genome            |

## Open the sample genome

The genome comes first, because every other file is drawn along one.

- Click **Open your own genome** on the start screen.
- Drag `genome.fa` onto the dialog, or click the drop area to browse for it.
- Type `volvox` as the **Genome name** and click **Open**.
- JBrowse asks which view to launch. Click **Launch view**, then **Open**.

<Figure src="/img/desktop-open-genome-steps.png" caption="Open your own genome (1), then the drop area for the sequence file (2)." />

You now have an empty view of the genome's first sequence, `ctgA`. It has to be
open before you add files to it.

## Add genes, reads and variants

- Select the other four files in your file manager and drag them onto the empty
  view together. The **Add a track** panel opens on the right with the files
  listed, and pairs `reads.bam` with its index.
- Click **Add 3 tracks**.
- Type `ctgA:1-20,000` into the location box at the top and press Enter.

You now have the view from the top of this page. A drawn file is called a
**track**.

- **Genes** are boxes joined by lines. Gold is the part that codes for protein,
  teal is the untranslated ends, and the lines are introns.
- **Reads** are grey bars, with a graph of how many cover each base above them.
  A colored mark is a base that differs from the genome.
- **Variants** line up under the colored columns in the reads they were called
  from.

## Move around and find a gene

- **Move and zoom:** drag left or right to move, and use the magnifying glass
  buttons to zoom.
- **See details:** click a gene, a read or a variant.
- **Turn tracks on and off:** click the track selector button at the top left of
  the view.
- **Find a gene:** open the menu (⋮) on the `genes.gff3` track and choose
  **Track actions → Index track**. When it finishes, type `EDEN` into the
  location box and pick it from the list.

[](/docs/user_guides/basic_usage) covers the rest of the controls.

## Open the human genome and add your own file

Choose **File → Return to start screen**, then click **Human hg38 (GRCh38)**
under **Favorite genomes**. It opens over the internet with its genes and
hundreds of other tracks in the track selector. **Browse hosted genomes** has
thousands of other species.

Drag your file onto the view, with its index if it needs one
([table below](#if-your-file-needs-an-index)), and click **Add 1 track**.

With no file at hand, use these RNA-seq reads from a lung cancer cell line.
Choose **File → Open track...**, paste this address as the **Main file** and
click **Add**:

```text
https://jbrowse.org/demos/metex14/NCI-H596_RNA.bam
```

Then type `chr7:116,771,000-116,775,500` into the location box, where the reads
are.

If your track stays empty, first check that your file was made against hg38. A
file made against hg19 draws in the wrong place, or nowhere: open **Human hg19
(GRCh37)** for it. [](/docs/troubleshooting) has the other causes.

## If your file needs an index

An index lets JBrowse read one part of a large file at a time. It is a second,
small file, and it goes in the same folder with the same name plus an ending.
Whoever made your data often sends it along.

| Your file                                     | Its index                         | To make one                                                       |
| --------------------------------------------- | --------------------------------- | ----------------------------------------------------------------- |
| `.bw`, `.bb`, `.hic`                          | none needed                       |                                                                   |
| `.fa`                                         | JBrowse makes it when you open it |                                                                   |
| `.gff3`, `.gtf`, `.vcf`, `.bed`, small        | none needed                       |                                                                   |
| `.bam`                                        | `.bam.bai`                        | `samtools index reads.bam`                                        |
| `.cram`                                       | `.cram.crai`                      | `samtools index reads.cram`                                       |
| `.gff3`, `.gtf`, `.vcf`, `.bed`, genome-sized | `.gz` and `.gz.tbi`               | [sort, compress and index it](/docs/quickstart_web#adding-tracks) |

## Save your session and send it to someone

JBrowse saves as you go, and the start screen lists your work under **Recently
opened sessions**. To keep a copy under a name, choose **File → Session → Save
session as...**, which writes a `.jbrowse` file.

The file records where your data is, and leaves the data where it is. Someone
else can open it when your tracks come from web addresses. For files on your
disk, send the data too, and they add it on their computer.

## See also

- [](/docs/user_guides/desktop)
- [](/docs/user_guides/basic_usage)
- [](/docs/quickstart_web)
- [](/docs/tutorials/new_genome)
- [Tutorials](/docs/tutorials)
- [](/docs/faq)
