---
title: Alignments track
description: Learn how to show BAM and CRAM files
guide_category: Track types
---

An alignments track shows BAM/CRAM reads as a coverage histogram on top (read
depth at each position) and a pileup below (one box per read). The track menu's
options change how reads are sorted, colored, grouped, sized, or filtered.

<Figure caption="An alignments track: coverage on top, pileup below. Mismatches show as colored ticks in the pileup and colored segments in the coverage bars." src="/img/volvox_alignments.png" />

A coverage bar that is part red means that fraction of reads have a mismatch
there. The track menu's **Show → Show coverage** and **Show → Show pileup**
toggles turn either panel off independently:

- **Pileup only** gives the reads the vertical space.
- **Coverage only** fills the track's height with the coverage band, split
  evenly between the sections when the reads are grouped, so it never scrolls.
- **Height:** a track configured with its pileup hidden opens at 100 px rather
  than 250; the toggles keep whatever height the track has. Drag the track's
  bottom edge to resize it.
- **Strips:** a read-connections or aggregate arcs strip drawn above or below
  the coverage keeps a fixed height, and the coverage takes the rest; drag the
  edge the strip shares with the coverage to resize it.

## Sorting reads

**Right-click a mismatch in the pileup** and choose **SNP/Mismatch → Sort by
base at position**. Reads group by the nucleotide they have there, so
haplotype-correlated SNPs line up.

<Figure caption="Sort by base groups reads by the nucleotide they have at the sorted position." src="/img/alignments_sort_by_base.png" />

The track menu's **Sort by** groups reads the same way against the _center line_
(a 1bp indicator at the middle of the view), and also sorts by strand,
first-of-pair strand, mapping quality, pair orientation, or any BAM tag. These
order the whole layout instead:

- **Sort by → Longest reads first** puts the widest reads at the top.
- **Sort by → Spliced reads first** puts the reads with a reference skip (`N`)
  in the CIGAR there.
- **Sort by → Split reads first** puts the reads aligned in pieces there, the
  ones with an `SA` tag.
- **Sort by → SV evidence first** puts the split reads on top, then the reads
  with an insertion or deletion of 50 bp or more, then the pairs the aligner did
  not call concordant: at a breakpoint those are the reads crossing it.[^placed]

## Color by

The track menu's **Color by** offers several schemes.

### Strand

<!-- BEGIN GENERATED COLOR_TABLE alignments-strand -->

<!-- prettier-ignore -->
| Color | Name | Value | Description |
| --- | --- | --- | --- |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#EC8B8B;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#EC8B8B"></span> | Forward strand | `#EC8B8B` | Read maps to the forward strand |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#8F8FD8;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#8F8FD8"></span> | Reverse strand | `#8F8FD8` | Read maps to the reverse strand |

<!-- END GENERATED COLOR_TABLE alignments-strand -->

### Read quality and bases

- **Mapping quality** colors each read by its MAPQ bin, the same four bins
  **Group by → Mapping quality** stacks: dark blue at 0, through 1-9 and 10-29,
  to yellow at 30 and above, so reads in repeats come out dark. A MAPQ of 255,
  which means the aligner reported none, is grey and passes the **Mapping
  quality** filter. A MAPQ 0 read is one the aligner could not place uniquely,
  as when its best score ties across positions. A **secondary** alignment (FLAG
  `0x100`) is a competing placement recorded as a separate record; the default
  [`filter`](/docs/config/baselinearalignmentsdisplay/#slot-filter) drops
  duplicate, QC-failed and unmapped reads, and keeps those
  ([Secondary alignments](#secondary-alignments)). The
  [mappability QC tutorial](/docs/tutorials/mappability_qc) works a locus where
  MAPQ 0 covers a whole gene.
- **Base quality** colors every base by Phred score on the same cividis ramp,
  dark blue at 0 to yellow at 40 and above, the quickest way to tell a variant
  from a run of low-confidence calls. A CRAM read stored without quality scores
  draws its bases in the plain read color.
- **Base letters** draws every aligned base in its nucleotide color, matching
  bases included.

### A read tag

**Color by → Tag...** asks for a tag name and how to color it: **A color per
value** for a tag like `HP` (haplotype) or `RG` (read group), or **A gradient
over numbers** for a numeric tag like `NM` (edit distance). A tag also sorts,
filters and [groups](#grouping-reads) reads; for the `HP` haplotype tag of
phased reads, grouping usually reads more clearly than coloring alone. See the
[phased trio tutorial](/docs/tutorials/analyze_trio).

### Modifications and methylation

For a BAM/CRAM with MM/ML modification calls (nanopore, PacBio), **Color by →
Modifications** paints them in two modes:

- **Modifications** marks only where the MM tag reports a modified base, so an
  unmethylated region looks empty. In **Filter by → More filters...**, the
  Modifications section raises the probability cutoff and restricts to one type
  such as 5mC
- **Color by → Show unmethylated in blue** (IGV's "2-color") paints unmethylated
  cytosines blue: every CpG in context, including ones the basecaller left
  implicit. It applies no probability cutoff. Other modification types, such as
  6mA, draw as they do by type. **Color by → Cytosine context** picks CpG, CHG,
  CHH, non-CpG (CHG and CHH together) or all cytosines

A file with MM calls and no ML tag gives them no probability, so each draws as
modified at full strength, passes any cutoff and reads 100% in its details.

A hard-clipped read with no MN tag shows no marks, since its MM tag may count
bases the clip removed. `minimap2 -y` writes supplementary alignments this way;
adding `-Y` soft-clips them, and their marks are drawn.

See the [methylation tutorial](/docs/tutorials/methylation) for an end-to-end
modified-base workflow.

<Figure caption="Nanopore reads over a CpG island colored by type (top) and 2-color (bottom)." src="/img/alignments/modifications2.png" />

JBrowse paints any modification type in the MM tag, so fiber-seq's
N6-methyladenine (`A+a`) draws like any other modification. The assay adds 6mA
to accessible DNA, so the call density is a chromatin-accessibility readout.

<Figure caption="Fiber-seq reads at the GAPDH promoter in modifications mode, purple marking 6mA calls. Treated sample above, no-enzyme control below." src="/img/methylation/chromatin_accessibility_6ma.png" />

### Bisulfite and EM-seq

Bisulfite (WGBS) and EM-seq reads have no MM/ML tags; methylation is in the C→T
conversion itself. **Color by → Bisulfite / EM-seq** reads it off the aligned
bases against the reference, so a plain BAM from a bisulfite-aware aligner
colors without a methylation caller. Methylated cytosines paint red, **Color by
→ Show unmethylated in blue** paints the converted sites too, and **Color by →
Cytosine context** picks which cytosines it scores: CpG, CHG, CHH, non-CpG (CHG
and CHH together) or all of them, since plant genomes methylate in all three and
neurons methylate CpH. The [bisulfite tutorial](/docs/tutorials/bisulfite) runs
it on _Arabidopsis_ data.

### Pair orientation and insert size

For paired-end data, **Color by → Insert size and orientation** highlights
discordant pairs, the main way to scan short reads for structural variants:
unexpectedly large inserts turn red, small ones pink, and an abnormal
orientation is colored by its orientation whatever the insert. **View as
pairs/link supplementary alignments** colors the reads this way unless another
field or a per-base coloring already colors them, and there each split segment
of an unpaired read is colored by its mapping strand, light red forward and blue
reverse. The
[SV visualization guide](/docs/user_guides/sv_visualization#pair-orientation)
has the color tables, the expected-insert threshold, and what each pattern means
at a breakpoint.

## Grouping reads

The track menu's **Group by** splits the pileup into one coverage+pileup section
per value of one dimension at a time:

- **Dimensions:** **Strand**, **First-of-pair strand**, **Pair orientation**,
  **Pair status**, **Split reads** (reads crossing a breakpoint apart from those
  spanning it intact), **Spliced reads**, **SV kind** (one section per kind of
  SV the read's evidence points at, as
  [SV channels](/docs/user_guides/sv_visualization#sv-channels) draws it),
  **Mapping quality**, and **Tag...**, which opens a dialog for the tag name
  (`HP` for haplotype, `RG` for read group, or any other).
- **Shared scale:** sections share one coverage scale, and reads missing the tag
  collect in a trailing "none" section.
- **Cap:** 40 sections; past that the tail merges into one "N merged values"
  section. The tag dialog reports how many distinct values it found in view and
  refuses a tag that would pass the cap.
- **Order:** drag a section's chip onto another section to move it there;
  **Reset section order** in the track menu returns them to the sorted order.

The `facet` setting pre-groups a track, spelled as on the feature tracks: a
dimension (`"strand"`, `"pairOrientation"`, ...), a tag as `"tags.HP"`, or any
other read field. The object form adds `sort`, the section order: the values
listed stack first, in that order, and the rest follow sorted. A chip drag
writes the same object:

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

<Figure caption="Group by → Tag... over GIAB HG002 nanopore reads opens a dialog for the tag name, which reports the values it finds in view." src="/img/alignments/haplotype_groupby.png" />

Each section has a label chip that controls the section's height:

- **Chevron:** collapses that section to its coverage band, and expands it
  again.
- **Show all reads:** appears when the section's reads were clipped to fit the
  shared height budget; it gives that one section the track's full row cap, and
  turns into **Fit to view** to hand it back.
- **Hide:** click the × on a chip to hide that section. Its reads leave the
  shared coverage scale, the legend and the arcs, so the rest of the stack reads
  without the section that dominates it. **Show → Show N hidden groups** puts
  them back.<!-- menu-path-ok -->
- **Pick:** **Sections...** in the track menu lists every section the track
  knows, with a box each; untick the ones to hide, then **Apply**
- **Resize:** dragging the boundary below a section resizes that section alone.

A session or a shared link keeps which sections are collapsed or hidden, as
`facet.coverageOnly` and `facet.hidden`, but not their heights. Grouping by
something else clears all three.

**Show → Show groups as one row** draws every section as a single row with
overlap depth as darker shading, the compact reading for a track with many
groups; expanding one section from its chip opts that one back out to a true
stack.

<Figure caption="GIAB HG002 nanopore reads grouped and colored by the HP tag, one tinted section per haplotype." src="/img/alignments/haplotype.png" />

Each section's coverage band counts only the reads grouped into that section,
which makes grouping a check on the reads:

- **Haplotype:** a phasing tool numbers haplotypes within a phase set, the `PS`
  tag, so `HP:1` on either side of a phase break can be different haplotypes. A
  lane whose loaded reads span several says so, as **HP: 1 (2 phase sets)**.
  Grouping by `HP` shows whether a heterozygous variant's supporting reads sit
  on one haplotype; see
  [phasing heterozygous SVs](/docs/user_guides/sv_visualization#phasing-heterozygous-svs).
- **Strand:** group by **Strand** and turn off **Show → Show pileup** for a
  forward and a reverse histogram on a shared scale, each colored by the
  mismatches in that strand's reads. A position colored in one band and not the
  other comes from one strand alone, the signature of a basecalling error; a
  position that disagrees in both bands is a real variant.
- **Mapping quality:** group by **Mapping quality** and turn off **Show → Show
  pileup** for one histogram per MAPQ bin on a shared scale, which shows how
  much of a region's depth is reads the aligner could not place uniquely; the
  [mappability tutorial](/docs/tutorials/mappability_qc) does this at _SMN1_.
- **Transcript strand:** long-read cDNA reads are oriented to the transcript, so
  **Strand** splits them by transcript strand. On a strand-specific paired-end
  library group by **First-of-pair strand** instead, since there the transcript
  strand is which mate the read is. In a dUTP library the second mate runs along
  the transcript, so a plus-strand gene's reads are **First-of-pair reverse**,
  and in a ligation library the first mate does, so they are **First-of-pair
  forward**.

<Figure caption="HSV-1 cDNA reads over two neighbouring genes, grouped and colored by strand." src="/img/alignments/strand_split_depth.png" />

<Figure caption="NELFE and SKIV2L grouped by first-of-pair strand: the reads of SKIV2L, on the plus strand, fill the forward section, and those of NELFE, on the minus, the reverse." src="/img/rnaseq/strand_split_coverage.png" />

<Figure caption="GIAB HG002 nanopore reads grouped by strand, each band's coverage from that strand's reads alone. The left box disagrees in the reverse band only, the right box in both." src="/img/alignments/strand_split_coverage.png" />

<Tour name="user_guides/coverage_by_strand" caption="Split the coverage by strand yourself, with each menu pointed out in JBrowse." />

**Presets → SV channels** in the track menu groups by **SV kind**, draws only
the evidence reads, and swaps the aggregate arcs for per-read arcs, so each kind
of SV evidence gets a separate coverage band, reads and arcs. See
[SV channels](/docs/user_guides/sv_visualization#sv-channels) for how to read
it.

## Read height and track sizing

The track menu's **Read height** submenu sets how tall each read is drawn:
Normal, Compact, Super-compact, or **Custom...** for an exact pixel height.

<Figure caption="The same reads at a compact feature height." src="/img/alignments/compact.png" />

A pileup taller than the track scrolls, unless one of these is on:

- **Read height → Fit to track height** derives the read height from the track
  height so the whole pileup fits, shrinking as coverage deepens and re-fitting
  as you drag the track taller or shorter. Reads stay between 1px and the Normal
  preset's height, so a deep enough pileup still overflows. With grouping, the
  expanded sections share what the coverage rows leave, so collapsing one gives
  the rest more height. Fit mode turns off when you pick a preset.
- **Advanced → Track height → Grow the track** grows the track to hold the
  reads, up to
  [growMaxHeight](/docs/config/linearalignmentsdisplay#slot-growmaxheight), past
  which it scrolls again. Real sequencing depth passes that ceiling quickly, so
  raise the slot to keep growing.

<Figure src="/img/alignments/height_mode_fit.png" caption="The Read height submenu with Fit to track height selected." />

## Insertion and clipping indicators

The coverage row shows an upside-down histogram of insertions and clips, with a
colored triangle where enough reads carry them and they are a large enough share
of a deep enough column
([`filter`](/docs/config/coverageinterbase/#slot-filter)). The share is of the
reads at that base, not of the tallest column in view, so beside a deep exon a
triangle can stand over coverage too shallow to see. Every triangle is the same
size; hover it for the counts.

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

JBrowse also draws a purple rectangle in the pileup for insertions of 10 bp or
more. A long read spanning the insertion shows the mark. A short read ends at
the insertion's edge, and [**Show → Show soft clipping**](#soft-clipping) draws
its unaligned bases past that edge, as on the Illumina track below (GIAB HG002
reads at `1:55,705,770-55,706,090` on hg19).

<Figure caption="One insertion in GIAB HG002 reads: purple boxes in the nanopore and PacBio reads, and soft-clipped bases in the Illumina reads." src="/img/insertion.png" />

## Soft clipping

Bases at a read's end that don't align are **soft-clipped** (kept in the read)
or **hard-clipped** (dropped). Soft-clipped bases are hidden by default; **Show
→ Show soft clipping** in the track menu reveals them. Clusters of them often
mark a structural-variant breakpoint.

A read with no `SEQ` field (secondary reads among them) has no clipped bases to
draw. It keeps the blue bar at its clipped end and, zoomed in to the bases, the
clip's length as `(S30)`.

<Figure caption="Enabling Soft clipping (top), and reads ending at a deletion breakpoint showing their unaligned bases (bottom)." src="/img/alignments_soft_clipped_menu.png" />

## Filtering reads

The track menu's **Filter by** has two kinds of filter.

- **Which reads count**: SAM flags (drop duplicates and secondaries, or keep
  only properly-paired reads), a tag value (`HP` with the value 1 for one
  haplotype, or with no value for any read with the tag), and **Mapping
  quality**, which hides reads under a minimum MAPQ as `samtools view -q` does.
  The coverage histogram, the aggregate arcs and the insert-size colors count
  only the reads these keep.
- **Which reads are drawn**: the read name, the splicing radios (only spliced
  reads, with a reference skip `N` in the CIGAR, or only unspliced ones), split
  reads, SV evidence, and reads with no mate in view. These hide rows and leave
  the coverage counting every read. To see one category's depth, group by it.

**Filter by → More filters...** has the ones the submenu leaves out, under those
two headings. On RNA-seq, **Filter by → Spliced reads → Only spliced reads**
leaves the reads that cross a junction, and **Hide spliced reads** leaves the
rest.

<Figure caption="The More filters dialog with HP typed as the tag and no value, which keeps every read with the tag." src="/img/alignments/filter_dialog.png" />

Right-click a read for the **Filter** submenu: _Filter for this read_, _Filter
for this haplotype (HP:n)_ and _Filter for this read group (RG:x)_ read their
value off that read. They combine, and **Clear read/tag filters** appears once
any is active.

## Secondary alignments

A secondary alignment (FLAG `0x100`) is another placement of a read that also
has a primary one. minimap2 writes them for reads in repeats. The pileup stacks
them in rows below the primary and supplementary reads, and where a read would
take the plain grey fill draws them in a pale blue-grey that the legend names
"Secondary alignment". The hover on one says "Secondary alignment" under any
coloring.

<Figure caption="GIAB HG002 nanopore reads at RHD. The secondary alignments are the pale rows below the primary and supplementary reads." src="/img/alignments/secondary.png" />

The coverage counts secondary alignments, as it counts every read the filter
keeps. Hover a coverage bar for the **Secondary** row, their count of the total.
`samtools depth` leaves them out by default, so its number is the total minus
that row. **Filter by** can drop them from the pileup and the coverage.

## Aggregate arcs

One aggregate arc stands for every read with the same exact junction: an RNA
splice, a deletion of 50 bp or more carried inside a read, or a split read's
join. The arcs draw automatically over spliced alignments (`N` in the CIGAR), so
RNA-seq and Iso-Seq junctions appear with no setup; on RNA-seq this layer is the
sashimi plot. The [RNA-seq tutorial](/docs/tutorials/rnaseq) compares two
tissues by them, and the [circular RNA tutorial](/docs/tutorials/circular_rna)
finds a back-splice. Each splice arc has a strand and a splice motif:

- **Strand:** from the aligner's strand tag. `XS` or `TS` give the transcript
  strand, and minimap2's `ts` is relative to the read and combined with the
  read's strand. A junction with no strand-tagged reads (default STAR output
  without `--outSAMstrandField`) takes the strand its splice motif implies,
  which the tooltip states as `+ (from the splice motif)`. Where reads disagree
  or some are untagged, the tooltip counts the reads tagged on each strand
  beside it, as in `+ (4 +, 1 -)` or `+ (1 +, 0 -, 9 untagged)`, and an equal
  count on each strand reads unknown.
- **Motif:** JBrowse reads the two bases at each end of every intron off the
  reference and classifies the splice motif as GT-AG, GC-AG or AT-AC on either
  strand, or non-canonical, shown in the arc's tooltip. This needs a sequence
  adapter on the assembly. Where the reads' strand is not the motif's, the
  tooltip names the motif on its own strand, as in
  `GT-AG on the - strand (canonical); reads tagged +`.

A deletion of 50 bp or more that reads carry as a gap inside one alignment (`D`
in the CIGAR) draws an arc too, gold as a deletion's split-read arc is and named
**Deletion (gapped reads)** in its tooltip. Its thickness follows the number of
reads carrying exactly that gap, so reads that agree to the base share one arc.
In a repeat the reads can place the gap at different positions, and several arcs
draw over one deletion; the coverage dip under them shows it as one.

A split read's arc ends in two short **feet**, one at each breakend, each
running along the stretch of genome the read keeps beyond it. Feet pointing away
from each other mark a deletion-type join, feet pointing toward each other a
duplication-type join, and feet pointing the same way an inversion. A split read
joining two chromosomes the view displays draws one arc between its two
breakends in the inter-chromosomal color, once both breakends have been loaded,
and its feet give its orientation.

**Show → Show aggregate arcs** turns them on and off, and **Show → Show
aggregate arc counts** prints each junction's supporting-read count on its arc.
While the arcs draw:

- **Filter by → Non-canonical junctions → Hide non-canonical junctions** drops
  junctions whose motif is none of the three canonical pairs. On deep RNA-seq
  the thin arcs are mostly these, so it is the filter to reach for first. **Only
  non-canonical junctions** keeps just those, for checking an aligner's output.
- The Aggregate arcs section of **Filter by → More filters...** shows, hides or
  keeps only the **Split-read junctions** that split alignments (SA tag) imply
  beside the arcs from gaps, the N-gap splices and gapped deletions, and **Min
  reads at a junction** drops the junctions with fewer reads.
- A split-read junction also needs a share of the read depth at its feet, so the
  chimeric reads of a deeply covered gene draw no arcs. The display's
  [`filter`](/docs/config/linearalignmentsdisplay/#slot-filter) sets the share
  with a `junction.splitFraction` entry, and an entry naming the field alone
  removes the floor. Hovering an arc shows its share.
- Hovering an arc also states how its reads support it. **MAPQ 0** followed by a
  position counts the reads whose piece at that end the aligner could have
  placed as well somewhere else, so the other end can be sound while the one
  named is a guess. **Read bases aligned in both pieces** is the overlap of a
  split read's two pieces, the microhomology at the join, and **Read bases
  between the two pieces** the bases that align to neither, as an insertion at
  the join leaves. Each is what most of the reads say, with their count, and is
  left out where no two reads agree.
- An arc whose other end is far outside the view climbs from its foot, levels
  off and leaves by the edge that end is past. Its shape stops saying how far
  that is once the arc is wider than about one and a half views; hovering it
  states both ends.
- Right-clicking an arc opens its details or, for any arc but a splice,
  [both breakends](/docs/user_guides/sv_visualization#one-row-or-stacked-panels)
  in a new view.
- **Advanced → Aggregate arc placement** sets where the arcs sit
  ([`junctions.placement`](/docs/config/junctions/#slot-placement)):
  - **Above coverage** (`above`, the default) and **Below coverage** (`below`)
    give them a separate strip, `junctions.height` px tall, so the histogram
    stays clear.
  - **Over coverage** (`overlay`) draws them on the coverage histogram.
  - **Auto (minimize overlap)** (`auto`) keeps the arcs over coverage and sends
    a junction below where it would cross another.

  With coverage hidden, the arcs always take a separate strip.

- **Advanced → Coverage axis... → Scale → Log** keeps the shallower junctions
  visible when one junction peak dominates the coverage histogram.

<Figure caption="Aggregate arcs over B2M RNA-seq with read-support labels on and coverage on a log scale." src="/img/alignments_track_arcs.png" />

### Long RNA reads

A short RNA-seq read crosses one or two junctions, so its arcs do not show which
exons sit together in one transcript. A long read (PacBio Iso-Seq, nanopore)
often covers a whole transcript, with one skip per intron, so one row of the
pileup shows the exons of one molecule:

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

The track menu's **Read connections** submenu connects paired or split reads,
the long-range relationships behind structural variants.

### Per-read arcs

A per-read arc joins the two ends of one read pair or split read, and reads
whose arcs land on exactly the same two bases share one arc, drawn thicker.
**Read connections → Per-read arcs** draws each as a curve, so long-range and
discordant pairs stand out from the short local arcs. The arcs and the read
cloud paint insert size and orientation, in the colors **Color by → Insert size
and orientation** gives the reads. See
[Per-read arcs](/docs/user_guides/sv_visualization#per-read-arcs) on the SV page
for what each pattern means.

- **Mate not loaded:** a large semicircle reaching toward it.
- **Mate on another chromosome:** an arc when that chromosome is on screen, and
  a vertical line at the breakpoint when it is not, in one color.
- **Filtering:** the Read connections section of **Filter by → More filters...**
  hides off-screen partner or inter-chromosomal connections.
- **Across regions:** an arc whose ends are in different displayed regions spans
  them, so a second region either side of a breakpoint shows the connection as
  one curve.
- **Thickness:** reads describing the same connection draw as one arc, thickened
  on a log scale by how many there are, so a thicker arc has more supporting
  reads. A single-read connection draws at
  [`readConnections.encoding.strokeWidth`](/docs/config/readconnectionsencoding/#slot-strokewidth).
- **Placement:** **Advanced → Read connections placement** puts the band **Below
  coverage** (the default) or **Above coverage**, in a separate strip, or **Over
  coverage**, on the histogram
  ([`readConnections.placement`](/docs/config/readconnections/#slot-placement):
  `below`, `above`, `overlay`). The read cloud follows the same setting.
- **Ordinary pairs:** **Read connections → Ordinary pairs**, offered while the
  arcs or the read cloud draw, shows or hides the pairs in normal orientation at
  a normal insert size. The arcs draw them in grey unless the row is turned off,
  and the read cloud leaves them out unless the row is turned on
  ([`readConnections.ordinaryPairs.show`](/docs/config/readconnectionsordinarypairs/#slot-show)).
- **Hover:** the location, the distance between the ends, the supporting read
  count and the color bucket; in read-cloud mode also the insert size. An
  insertion split arc leaves out the distance, since its ends mark where the
  read's two pieces overlap or miss on the reference.

<Figure caption="Choosing Per-read arcs from the Read connections submenu." src="/img/alignments/select_arc_display.png" />

### Read cloud

**Read connections → Read cloud** lays pairs out on the Y axis by the **log
distance between mates**, so the insert-size distribution is visible directly.
Two grey lines across the cloud mark the normal insert range, so a bar above the
upper line is a long pair and one below the lower line a short pair.

<Figure caption="Read cloud on a synthetic SV dataset, reads stratified by log distance between mates." src="/img/alignments/read_cloud.png" />

### Pileup connectors

**Read connections → Pileup connectors** draws a line over the pileup rows from
each read to its mate or split segment, in the colors the arcs use: straight for
a normal pair or split within one displayed region, curved otherwise
([`pileup.connectors.show`](/docs/config/pileupconnectors/#slot-show)). With
**View as pairs/link supplementary alignments** on, the connectors always draw
and the row is hidden.

## Going to a read's mate

Right-click a read and open the **View mate** submenu, present when the mate is
mapped:

- **Split current view to show mate** replaces the displayed regions with the
  read's locus and its mate's side by side, each padded by a read length, and
  turns on **View as pairs/link supplementary alignments** so the pair is drawn
  joined. A snackbar offers **Undo**, which restores both
- **Show both breakends** opens the two loci in a new view,
  [in one row or stacked](/docs/user_guides/sv_visualization#one-row-or-stacked-panels).
  It is offered for a pair the aligner did not call concordant, or one whose
  mate is on another chromosome

For a split read, the **View split alignments** submenu offers the same two:
**Split current view to show split alignments** lays out one region per segment
of its `SA` tag, in read order, and **Show both breakends**, or **Show all
breakends** past two segments, opens a new view with a window per locus the read
aligns to, each centred on its junction.

## One read against the reference

A long read crossing a structural variant aligns in pieces: a primary alignment
plus one supplementary per additional locus, the whole set recorded in each
record's `SA` tag, drawn as separate rows in the pileup.

Right-click any of them and choose **Launch → Linear read vs ref...** to put
them back together. The read becomes a separate assembly along one row, every
reference locus it touches lies along the other, and each alignment segment is a
ribbon between them in read order. An insertion shows as a white gap that widens
toward the read. Dragging over the read row extracts that sequence.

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
