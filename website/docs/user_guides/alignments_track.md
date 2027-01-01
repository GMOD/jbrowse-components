---
title: Alignments track
description: Learn how to show BAM and CRAM files
guide_category: Track types
search_tags: bam cram reads pileup coverage sort group by splice sashimi phased
---

An alignments track shows BAM/CRAM reads as a coverage histogram on top (read
depth at each position) and a pileup below (one box per read).

<Figure caption="An alignments track: coverage on top, pileup below. Mismatches show as colored ticks in the pileup and colored segments in the coverage bars." src="/img/volvox_alignments.png" />

To open your own file, see [](/docs/user_guides/basic_usage#opening-tracks).

- **To show one panel alone,** untick **Show → Show coverage** or **Show → Show
  pileup** in the track menu, or click the × on the panel's chip.
- **To resize the track** or a strip of arcs, drag its bottom edge. A track
  whose config hides the pileup opens at 100 px tall instead of 250.

## Reading a pileup

**Show → Show legend** in the track menu lists the colors on screen. The marks
drawn on a read:

| Mark                            | Meaning                                        |
| ------------------------------- | ---------------------------------------------- |
| Pointed end                     | The direction the read aligned in              |
| Green, blue, orange or red box  | A mismatch: the read has A, C, G or T there    |
| Grey box, with a length         | A deletion                                     |
| Purple `I`                      | An insertion under 10 bp                       |
| Purple box, with a length       | An insertion of 10 bp or more                  |
| Teal line                       | A skip (`N` in the CIGAR), as over an intron   |
| Blue or red bar at a read's end | A [soft or hard clip](#soft-clipping)          |
| Pale blue-grey read             | A [secondary alignment](#secondary-alignments) |

A coverage bar that is part red means that fraction of the reads have a T there.
**Advanced → Coverage mismatch threshold** leaves out the bases that few reads
have.

A mark can draw faint for two reasons:

- **Low base quality:** a mismatch fades with its Phred score, unless **Show →
  Show low-quality mismatches faded** is off.
- **Few reads agree:** zoomed out past one base per pixel, a mark draws solid
  where at least 2 reads and a quarter of the depth have it, and faint
  elsewhere.

### Insertion and clipping indicators

The coverage row has an upside-down histogram of insertions and clips along its
top. A colored triangle marks a position where enough of the reads have one
([`filter`](/docs/config/coverageinterbase/#slot-filter)); hover it for the
counts. The share is of the reads at that base, so a triangle can stand over
coverage too shallow to see beside a deep exon.

<!-- BEGIN GENERATED COLOR_TABLE alignments-indicators -->

<!-- prettier-ignore -->
| Color | Name | Value | Description |
| --- | --- | --- | --- |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#800080;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#800080"></span> | Insertion | `#800080` | Reads with an insertion relative to the reference |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#00f;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#00f"></span> | Soft clip | `#00f` | Reads are soft-clipped (clipped bases retained in the read) |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#f00;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#f00"></span> | Hard clip | `#f00` | Reads are hard-clipped (clipped bases removed from the read) |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#f2e66b;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#f2e66b"></span> | Split segments overlap | `#f2e66b` | Two segments of one molecule, at least one of them a split or supplementary alignment, both align here — so the breakpoint between them is this span rather than a point |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#b4b4b4;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#b4b4b4"></span> | Mates overlap | `#b4b4b4` | The two reads of a pair both align here: the fragment is shorter than two reads, and these bases are read twice from one molecule |

<!-- END GENERATED COLOR_TABLE alignments-indicators -->

<Figure caption="A soft clip indicator, the blue triangle over the base where the reads stop aligning. The blue bars below it are the clipped read ends." src="/img/alignment_clipping_indicators.png" />

A long read can span an insertion and draw it as a purple box. A short read ends
at the insertion's edge, and its unaligned bases are soft-clipped there:

<Figure caption="One insertion in GIAB HG002 reads: purple boxes in the nanopore and PacBio reads, and soft-clipped bases in the Illumina reads. hg19 1:55,705,770-55,706,090." src="/img/insertion.png" />

### Soft clipping

Bases at a read's end that don't align are **soft-clipped** (kept in the read)
or **hard-clipped** (dropped). **Show → Show soft clipping** draws the kept
bases, which are hidden by default. A cluster of them often marks a
structural-variant breakpoint.

A read with no `SEQ` field, some secondary alignments among them, has no clipped
bases to draw. It keeps the blue bar and, zoomed in to the bases, the clip's
length as `(S30)`.

<Figure caption="The Show soft clipping menu item (top), and reads ending at a deletion breakpoint showing their unaligned bases (bottom)." src="/img/alignments_soft_clipped_menu.png" />

### Secondary alignments

A secondary alignment (FLAG `0x100`) is another placement of a read that also
has a primary one. minimap2 writes them for reads in repeats. The pileup stacks
them below the other reads, in a pale blue-grey unless **Color by** gives them
another color, and hovering one says "Secondary alignment".

<Figure caption="GIAB HG002 nanopore reads at RHD. The secondary alignments are the pale rows below the primary and supplementary reads." src="/img/alignments/secondary.png" />

- **They count toward coverage.** Hover a coverage bar for the **Secondary**
  row, their count of the total. `samtools depth` leaves them out by default, so
  its number is the total minus that row.
- **To drop them** from the pileup and the coverage, open **Filter by → More
  filters...**, expand **SAM flags** and tick Exclude on "not primary
  alignment".

## Color by

The track menu's **Color by** holds two choices. One fills each read:

| Color by                                                             | What the color shows                                                                                               |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Default**                                                          | Every read grey                                                                                                    |
| **Solid color...**                                                   | Every read in one color you pick                                                                                   |
| [**Strand**](#strand)                                                | Forward or reverse                                                                                                 |
| [**Mapping quality**](#read-quality-and-bases)                       | How confidently the read is placed                                                                                 |
| [**Tag...**](#a-read-tag)                                            | The value of a BAM tag                                                                                             |
| [**Insert size and orientation**](#pair-orientation-and-insert-size) | Discordant pairs                                                                                                   |
| **First-of-pair strand**                                             | The strand of the pair's first mate, which is the transcript strand in a stranded RNA-seq library, or its opposite |
| **Mate chromosome**                                                  | The chromosome the read's mate is on                                                                               |

The other, under **Per-base coloring**, draws over that fill, and **None** turns
it off: [**Base quality** and **Base letters**](#read-quality-and-bases),
[**Modifications**](#modifications-and-methylation) and
[**Bisulfite / EM-seq**](#bisulfite-and-em-seq).

### Strand

<!-- BEGIN GENERATED COLOR_TABLE alignments-strand -->

<!-- prettier-ignore -->
| Color | Name | Value | Description |
| --- | --- | --- | --- |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#EC8B8B;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#EC8B8B"></span> | Forward strand | `#EC8B8B` | Read maps to the forward strand |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#8F8FD8;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#8F8FD8"></span> | Reverse strand | `#8F8FD8` | Read maps to the reverse strand |

<!-- END GENERATED COLOR_TABLE alignments-strand -->

### Read quality and bases

- **Mapping quality** has four colors: dark blue at MAPQ 0, then 1-9, 10-29, and
  yellow at 30 and above. A MAPQ 0 read is one the aligner could not place
  uniquely, so reads in repeats come out dark; the
  [mappability QC tutorial](/docs/tutorials/mappability_qc) works a locus where
  they cover a whole gene. Grey is 255, which means the aligner reported none.
- **Base quality** runs from dark blue at Phred 0 to yellow at 40 and above,
  which tells a variant from a run of low-confidence calls. A CRAM read stored
  without quality scores draws its bases in the plain read color.
- **Base letters** draws every aligned base in its nucleotide color, matching
  bases included.

### A read tag

**Color by → Tag...** asks for a tag name and how to color it:

- **A color per value**, for a tag like `HP` (haplotype) or `RG` (read group).
- **A gradient over numbers**, for a numeric tag like `NM` (edit distance).

For phased reads, [grouping](#grouping-reads) by `HP` usually reads more clearly
than color alone; see the [phased trio tutorial](/docs/tutorials/analyze_trio).

### Modifications and methylation

**Color by → Modifications** paints the MM/ML modification calls of nanopore and
PacBio reads, with forward reads in grey and reverse reads in pale green under
the marks.

- **By type**, the default, marks only the bases the MM tag reports as modified,
  so an unmethylated region looks empty. The Modifications section of **Filter
  by → More filters...** raises the probability cutoff and picks types, such as
  5mC alone.
- **Color by → Show unmethylated in blue** (IGV's "2-color") also paints
  unmethylated cytosines, including ones the basecaller left implicit. It
  applies no probability cutoff, and draws other types, such as 6mA, as it does
  by type. **Color by → Cytosine context** picks CpG (the default), CHG, CHH,
  both non-CpG contexts or all cytosines.

<Figure caption="Nanopore reads over a CpG island colored by type (top) and 2-color (bottom)." src="/img/alignments/modifications2.png" />

Two kinds of read draw differently:

- **A read with an MM tag and no ML:** its calls have no probability, so each
  draws as modified at full strength, passes any cutoff and reads 100% in its
  details.
- **A hard-clipped read with no MN tag** shows no marks, since its MM tag may
  count bases the clip removed. `minimap2 -y` writes supplementary alignments
  this way; add `-Y` to soft-clip them instead, and their marks are drawn.

Every modification type in the MM tag is painted. In fiber-seq, where an enzyme
adds N6-methyladenine (`A+a`) to accessible DNA, the density of calls shows
chromatin accessibility:

<Figure caption="Fiber-seq reads at the GAPDH promoter in modifications mode, purple marking 6mA calls. Treated sample above, no-enzyme control below." src="/img/methylation/chromatin_accessibility_6ma.png" />

The [methylation tutorial](/docs/tutorials/methylation) is an end-to-end
modified-base workflow.

### Bisulfite and EM-seq

Bisulfite (WGBS) and EM-seq reads have no MM/ML tags. **Color by → Bisulfite /
EM-seq** reads methylation off the C→T conversion against the reference, so a
plain BAM from a bisulfite-aware aligner colors without a methylation caller.

- Methylated cytosines are red, and **Color by → Show unmethylated in blue**
  paints the converted ones too.
- **Color by → Cytosine context** picks which cytosines are scored, CpG by
  default. Plant genomes also methylate CHG and CHH, and neurons CpH.

The [bisulfite tutorial](/docs/tutorials/bisulfite) runs it on _Arabidopsis_
data.

### Pair orientation and insert size

**Color by → Insert size and orientation** highlights discordant pairs, the main
way to scan paired-end reads for structural variants. An unexpectedly large
insert is red and a small one pink. An abnormal orientation has its own color,
whatever the insert.

<Figure caption="The same reads in the default color and by insert size and orientation, with the legend shown." src="/img/config_guides/alignments_insert_size_color.png" />

The
[SV visualization guide](/docs/user_guides/sv_visualization#pair-orientation)
has the color tables, the expected-insert threshold, and what each pattern means
at a breakpoint.

[**View as pairs/link supplementary alignments**](#read-connections) colors the
reads this way unless you picked another color. There, each segment of an
unpaired split read is colored by its strand, light red forward and blue
reverse.

## Sorting reads

**Right-click a mismatch in the pileup** and choose **SNP/Mismatch → Sort by
base at position**. Reads group by the nucleotide they have there, so SNPs on
one haplotype line up. On a coverage bar the row is under **Coverage**, and on a
read's matching bases **Sort by → Base** does the same.

<Figure caption="Right-clicking a mismatch, and the reads sorted by the base they have there." src="/img/alignments_sort_by_base.png" />

**Sort by** in the track menu has the same sorts, by base, strand, first-of-pair
strand, mapping quality, pair orientation or a tag, at the _center line_ (a 1bp
indicator at the middle of the view). These order the whole pileup instead:

| Sort by                 | Reads at the top                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Longest reads first** | The widest                                                                                                                       |
| **Spliced reads first** | Those with a skip (`N` in the CIGAR)                                                                                             |
| **Split reads first**   | Those aligned in pieces (an `SA` tag)                                                                                            |
| **SV evidence first**   | Split reads, then reads with an insertion or deletion of 50 bp or more, then pairs the aligner did not call concordant.[^placed] |

## Grouping reads

The track menu's **Group by** splits the track into sections, each with a
coverage histogram and a pileup of its own.

<Figure caption="GIAB HG002 nanopore reads grouped and colored by the HP tag, one tinted section per haplotype." src="/img/alignments/haplotype.png" />

- **Tag...** asks for the tag name and lists the values it finds in view.
- **Split reads** separates the reads crossing a breakpoint from those spanning
  it intact.
- **SV kind** makes one section per kind of SV the reads give evidence for, as
  [SV channels](/docs/user_guides/sv_visualization#sv-channels) draws it. That
  preset, at **Presets → SV channels**, also hides the other reads and draws
  per-read arcs.
- **The other rows** are strand, first-of-pair strand, pair orientation, pair
  status, spliced reads and mapping quality. **View as pairs/link supplementary
  alignments** removes strand and mapping quality, since the mates of one pair
  can differ in them.

<Figure caption="Group by → Tag... over GIAB HG002 nanopore reads opens a dialog for the tag name, which reports the values it finds in view." src="/img/alignments/haplotype_groupby.png" />

Sections share one coverage scale. Reads without the tag collect in a last
"none" section. A track draws up to 40 sections and merges the rest into one,
and the tag dialog refuses a tag that would pass that.

### Arranging the sections

- **Reorder:** drag a section's chip onto another. **Reset section order** in
  the track menu undoes it.
- **Collapse to coverage:** click the chevron on the chip.
- **Hide:** click the × on the chip. The section's reads leave the shared
  coverage scale, the legend and the arcs. **Sections...** in the track menu
  lists every section with a box each, and **Show → Show N hidden groups**
  brings them all back.<!-- menu-path-ok -->
- **See every read:** **Show all reads** appears beside the chip when the
  section has more reads than fit, and **Fit to view** goes back.
- **Resize:** drag the boundary below a section.
- **Fit many groups:** **Show → Show groups as one row** draws each section as a
  single row, darker where reads overlap. The button beside a chip expands that
  one section.

A session or a shared link keeps the order and which sections are collapsed or
hidden, but not their heights. Grouping by something else clears the collapsed
and hidden sections and the heights.

To open a track already grouped, set `facet` in its config. `sort` stacks the
listed values first, and the rest follow in sorted order:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "hg002_ont_phased",
  "name": "HG002 ONT, phased",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BamAdapter",
    "bamLocation": { "uri": "https://example.com/HG002.phased.bam" },
    "index": {
      "location": { "uri": "https://example.com/HG002.phased.bam.bai" }
    }
  },
  "displayDefaults": {
    "facet": { "field": "tags.HP", "sort": ["2", "1"] }
  }
}
```

The [`facet`](/docs/config/linearalignmentsdisplay/#slot-facet) slot lists the
other fields.

### What a split coverage shows

Each section's coverage counts only its own reads. Turn off **Show → Show
pileup** to compare the histograms alone.

**Is a variant on one haplotype?** Group by `HP`, and see
[phasing heterozygous SVs](/docs/user_guides/sv_visualization#phasing-heterozygous-svs).
A phasing tool numbers haplotypes within a phase set (the `PS` tag), so `HP:1`
on either side of a phase break can be different haplotypes. A section whose
reads span several says so, as **HP: 1 (2 phase sets)**.

**Is a mismatch real?** Group by **Strand**. A position colored in one strand's
coverage and not the other is the signature of a basecalling error, and a real
variant normally shows in both.

<Figure caption="GIAB HG002 nanopore reads grouped by strand, each band's coverage from that strand's reads alone. The left box disagrees in the reverse band only, the right box in both." src="/img/alignments/strand_split_coverage.png" />

What you need for your own reads: a BAM or CRAM with its index. Every aligned
read records its strand, so no extra tags are needed.

<Tour name="user_guides/coverage_by_strand" caption="Split the coverage by strand yourself, with each menu pointed out in JBrowse." />

**How much of the depth is placed uniquely?** Group by **Mapping quality**, as
the [mappability tutorial](/docs/tutorials/mappability_qc) does at _SMN1_.

**Which gene do overlapping transcripts come from?** Long-read cDNA reads are
oriented to the transcript, so group by **Strand**:

<Figure caption="HSV-1 cDNA reads over two neighbouring genes, grouped and colored by strand." src="/img/alignments/strand_split_depth.png" />

On a strand-specific paired-end library group by **First-of-pair strand**. Which
section holds a plus-strand gene's reads depends on the library:

| Library  | Mate that runs along the transcript | A plus-strand gene's reads |
| -------- | ----------------------------------- | -------------------------- |
| dUTP     | Second                              | **First-of-pair reverse**  |
| Ligation | First                               | **First-of-pair forward**  |

<Figure caption="NELFE and SKIV2L grouped by first-of-pair strand: the reads of SKIV2L, on the plus strand, fill the forward section, and those of NELFE, on the minus, the reverse." src="/img/rnaseq/strand_split_coverage.png" />

## Filtering reads

**Filter by** in the track menu has two kinds of filter. They differ in what
they do to the coverage:

| Filters                                                                        | Pileup      | Coverage                |
| ------------------------------------------------------------------------------ | ----------- | ----------------------- |
| Mapping quality, tags, SAM flags                                               | Hides reads | Counts what is left     |
| SV evidence, split reads, spliced reads, read name, reads with no mate in view | Hides reads | Still counts every read |

To see the depth of one category in the second row, [group](#grouping-reads) by
it. The insert-size colors and aggregate arcs follow the first row, as the
coverage does.

- **Mapping quality** hides reads under a minimum MAPQ, as `samtools view -q`
  does. Reads with no reported MAPQ (255) pass.
- **Spliced reads → Only spliced reads** leaves the RNA-seq reads that cross a
  junction, those with a skip (`N` in the CIGAR), and **Hide spliced reads** the
  rest.
- **More filters...** has the tags, SAM flags, read name, reads with no mate in
  view, and an exact MAPQ. For a tag, type its value, or leave the value empty
  to keep every read with the tag.
- **By default** unmapped, QC-failed and duplicate reads are hidden
  ([`filter`](/docs/config/baselinearalignmentsdisplay/#slot-filter)).

<Figure caption="The More filters dialog with HP typed as the tag and no value, which keeps every read with the tag." src="/img/alignments/filter_dialog.png" />

Right-click a read for the **Filter** submenu, which takes the value from that
read: _Filter for this read_, _Filter for this haplotype (HP:n)_ and _Filter for
this read group (RG:x)_. They combine, and **Clear read/tag filters** undoes
them.

## Read height and track sizing

The track menu's **Read height** sets how tall each read is drawn. A pileup
taller than the track scrolls, unless you pick one of these:

- **Read height → Fit to track height** shrinks the reads, down to 1 px, until
  the pileup fits, and re-fits as you drag the track taller or shorter. A deep
  enough pileup still overflows.
- **Advanced → Track height → Grow the track** makes the track taller instead,
  up to
  [`growMaxHeight`](/docs/config/linearalignmentsdisplay#slot-growmaxheight).
  Real sequencing depth passes that quickly, so raise the slot to keep growing.

<Figure caption="The same reads at a compact feature height." src="/img/alignments/compact.png" />

<Figure src="/img/alignments/height_mode_fit.png" caption="The Read height submenu with Fit to track height selected." />

## Aggregate arcs

An aggregate arc stands for every read with the same exact junction, and is
thicker the more reads it has. On RNA-seq and Iso-Seq this layer is the sashimi
plot, and it draws with no setup.

<Figure caption="Aggregate arcs over B2M RNA-seq with read-support labels on and coverage on a log scale." src="/img/alignments_track_arcs.png" />

| Junction                                                        | Arc                                                                     |
| --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Splice (`N` in the CIGAR)                                       | Light red forward, light blue reverse, grey where the strand is unknown |
| Deletion of 50 bp or more inside a read (`D` in the CIGAR)      | Gold                                                                    |
| Split read, deletion-type                                       | Gold, its feet pointing away from each other                            |
| Split read, duplication-type (a circular RNA's back-splice too) | Pale teal, its feet pointing toward each other                          |
| Split read, inversion                                           | Green or navy, its feet pointing the same way                           |
| Split read between two chromosomes in view                      | Brown, once both breakends have loaded                                  |

The **feet** are the short lines at a split read's breakends. Each runs along
the stretch of genome the read keeps.

The [RNA-seq tutorial](/docs/tutorials/rnaseq) compares two tissues by these
arcs, and the [circular RNA tutorial](/docs/tutorials/circular_rna) finds a
back-splice.

### Choosing which arcs draw

- **Show → Show aggregate arcs** turns them on and off, and **Show → Show
  aggregate arc counts** prints the read count on each.
- **Filter by → Non-canonical junctions → Hide non-canonical junctions** drops
  splices whose motif is not GT-AG, GC-AG or AT-AC. Most thin arcs on deep
  RNA-seq are these, so try it first. **Only non-canonical junctions** checks an
  aligner's output.
- **Filter by → More filters...** has **Min reads at a junction**, and shows,
  hides or keeps only the **Split-read junctions**.
- A split-read junction also needs a share of the depth at its feet, so the
  chimeric reads of a deeply covered gene draw no arcs. The
  `junction.splitFraction` entry of the display's
  [`filter`](/docs/config/linearalignmentsdisplay/#slot-filter) sets the share,
  and an entry with no test removes it. Hovering an arc shows its share.
- **Advanced → Aggregate arc placement**
  ([`junctions.placement`](/docs/config/junctions/#slot-placement)) puts the
  arcs above the coverage (the default), below it or over it. **Auto (minimize
  overlap)** keeps them over the coverage and sends one below where it would
  cross another. With the coverage hidden they always have a separate strip.
- **Advanced → Coverage axis... → Scale → Log** keeps shallow exons visible
  beside a deep one.

### What an arc's hover says

- **Strand**, for a splice, comes from the reads' `XS`, `TS` or `ts` tag. Where
  reads disagree or some have no tag, the counts follow, as in `+ (4 +, 1 -)`.
  An equal count on each strand is unknown.
- **Strand with no tags,** as in STAR output without `--outSAMstrandField`, is
  the one the motif implies, written `+ (from the splice motif)`.
- **Motif** is read from the reference, so it needs a sequence on the assembly.
  Where it is on the opposite strand to the reads' tags the hover says so, as in
  `GT-AG on the - strand (canonical); reads tagged +`.
- **MAPQ 0**, followed by a position, counts the reads whose piece at that end
  could have been placed as well somewhere else. The other end can still be
  sound.
- **Read bases aligned in both pieces** is the microhomology at a split read's
  join, and **Read bases between the two pieces** the bases inserted there. Each
  is what most of the reads have, and is left out where no two agree.

Right-click an arc for its details or, for any arc but a splice,
[both breakends](/docs/user_guides/sv_visualization#one-row-or-stacked-panels)
in a new view.

Two shapes can mislead:

- **Several arcs over one deletion:** in a repeat, reads can place the same gap
  at different positions, and only reads that agree to the base share an arc.
  The coverage dip under them shows one deletion.
- **A flat-topped arc running off the edge:** its other end is far outside the
  view, and past about one and a half view widths the shape no longer shows how
  far. Hover it for both ends.

### Long RNA reads

A short RNA-seq read crosses one or two junctions, so its arcs do not show which
exons sit together in one transcript. A long read (PacBio Iso-Seq, nanopore)
often covers a whole transcript, so one row of the pileup shows the exons of one
molecule:

```json addtrack loc=chr7:5,566,500-5,570,500
{
  "trackId": "alzheimers_isoseq",
  "name": "IsoSeq high-quality isoforms",
  "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/hg19/alzheimers_isoseq/hq_isoforms.fasta.bam",
  "assemblyNames": ["hg19"]
}
```

<Figure caption="IsoSeq reads over ACTB: each read runs the gene end to end, with a teal skip across every intron, so one molecule joins all six exons." src="/img/rnaseq/longread_isoseq.png" />

A read that crosses one junction several times counts there each time. A
nanopore read of a circular RNA copied by rolling-circle amplification does so,
and the count on its back-splice is then higher than the number of reads.

### Junction tables

A junction table from an RNA-seq pipeline has counts for the whole library. It
loads as a feature track with one arc per junction, once an `awk` command has
turned it into BED. The
[RNA-seq tutorial](/docs/tutorials/rnaseq#load-a-junction-table-from-star-or-regtools)
has the command for STAR and for regtools, and the track config. For
**portcullis**, whose header names the columns:

```bash
awk -F'\t' -v OFS='\t' '
  # portcullis ends the file with an empty line
  NF == 0 { next }
  NR == 1 { for (i = 1; i <= NF; i++) c[$i] = i; next }
  {
    # start is 0-based and end is inclusive, so end moves forward one
    print $c["refname"], $c["start"], $c["end"] + 1, "junc_" $c["index"],
      $c["nb_raw_aln"], $c["consensus-strand"], $c["canonical_ss"]
  }
' 3-filt/portcullis_filtered.pass.junctions.tab > junctions.bed
```

Sort, index and load the file as the tutorial does. The seventh column is
portcullis's verdict on the splice motif: `C` for canonical, `S` for
semi-canonical and `N` for neither.

## Read connections

The track menu's **Read connections** joins the two mates of a pair, or the
pieces of a split read:

- **View as pairs/link supplementary alignments** puts them on one pileup row.
- [**Pileup connectors**](#pileup-connectors) draws lines between their rows.
- [**Per-read arcs**](#per-read-arcs) and the [**Read cloud**](#read-cloud) draw
  them in a separate band.

### Per-read arcs

**Read connections → Per-read arcs** draws a curve joining the two ends of each
pair or split read, in the colors of
[**Insert size and orientation**](#pair-orientation-and-insert-size).
[Per-read arcs](/docs/user_guides/sv_visualization#per-read-arcs) on the SV page
explains what each pattern means.

<Figure caption="Choosing Per-read arcs from the Read connections submenu." src="/img/alignments/select_arc_display.png" />

- **Thickness:** reads whose ends land on the same two bases share one arc,
  thicker on a log scale by how many there are.
- **Mate not loaded:** a large semicircle reaching toward it.
- **Mate on another chromosome:** an arc when that chromosome is on screen, and
  a vertical line at the breakpoint when it is not, both in one color.
- **Two regions:** an arc whose ends are in different displayed regions spans
  them, so a region either side of a breakpoint shows the join as one curve.
- **Hover:** the location, the distance between the ends, the read count and
  what the color means. A split read with an insertion shows no distance, since
  its ends mark where its two pieces overlap or miss on the reference.

These settings apply to the read cloud too:

- **Read connections → Ordinary pairs** shows or hides the pairs of normal
  orientation and insert size. The arcs draw them in grey, and the read cloud
  leaves them out until you turn it on.
- The Read connections section of **Filter by → More filters...** hides
  off-screen partner or inter-chromosomal connections.
- **Advanced → Read connections placement**
  ([`readConnections.placement`](/docs/config/readconnections/#slot-placement))
  puts the band below the coverage (the default), above it or over it.

### Read cloud

**Read connections → Read cloud** places each pair by the log of the distance
between its mates. Two grey lines mark the normal insert range, so a bar outside
them is a pair too close together or too far apart.

<Figure caption="Read cloud on a synthetic SV dataset, reads stratified by log distance between mates." src="/img/alignments/read_cloud.png" />

### Pileup connectors

**Read connections → Pileup connectors** draws a line over the pileup rows from
each read to its mate or split segment, in the colors the arcs use. It is
straight for a normal pair or split within one displayed region, and curved
otherwise. **View as pairs/link supplementary alignments** always draws them.

## Going to a read's mate

Right-click a read and open **View mate**, or **View split alignments** for a
split read:

- **Split current view to show mate**, or **to show split alignments**, replaces
  the displayed regions with the loci of the read's mate or pieces, side by
  side, and joins them with **View as pairs/link supplementary alignments**. The
  message that appears has an **Undo**.
- **Show both breakends**, or **Show all breakends** for more than two pieces,
  opens the loci in a new view,
  [in one row or stacked](/docs/user_guides/sv_visualization#one-row-or-stacked-panels).
  For a pair it is offered when the aligner did not call it concordant, or the
  mate is on another chromosome.

## One read against the reference

A long read crossing a structural variant aligns in pieces, a primary alignment
and a supplementary one per additional locus, which draw as separate rows.

Right-click any of them and choose **Launch → Linear read vs ref...** to put
them back together. The reference is one row and the read the other, and a
ribbon joins each aligned segment. Dragging over the read row extracts that
sequence.

<Figure caption="Linear read vs ref for a PacBio read: the pileup above and the read drawn against the reference below. Each white gap that widens toward the read is inserted sequence." src="/img/read_vs_ref_insertion.png" />

`Dotplot of read vs ref...` plots the same alignment as a dotplot, clearer when
a read aligns to one locus several times. The
[COLO829 tutorial](/docs/tutorials/cancer_sv#following-the-chain-across-panels)
follows a read across a three-chromosome chain this way.

## See also

- [](/docs/user_guides/consensus_sequence)
- [Structural variant visualization](/docs/user_guides/sv_visualization)
- [SV inspector](/docs/user_guides/sv_inspector_view)
- [](/docs/user_guides/variant_track)
- [Alignments track configuration](/docs/config_guides/alignments_track)
- [LinearAlignmentsDisplay config schema](/docs/config/linearalignmentsdisplay)

[^placed]:
    A read counts only when both ends are placed at mapping quality above 0: a
    split read whose other pieces all sit at mapping quality 0, such as the
    clipped tail of an Alu, stays put.
