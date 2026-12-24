---
title: SV visualization
description: Reading structural variant evidence off the reads
guide_category: Analysis
---

Triage structural variant (SV) candidates in the
[SV inspector](/docs/user_guides/sv_inspector_view), then open the
[alignments](/docs/user_guides/alignments_track) at each breakpoint for the
read-level evidence. The sections below describe what those read patterns mean:
which color scheme makes each pattern stand out in the pileup, what each SV type
looks like in short and long reads, and which view to open once a breakpoint is
found. The [alignments track guide](/docs/user_guides/alignments_track) covers
what each control does.

End-to-end walkthroughs: [](/docs/tutorials/sv_visualization_cgiab),
[](/docs/tutorials/cancer_sv), [](/docs/tutorials/sv_multisamples). How the SAM
format itself encodes SV evidence, in split alignments, the `SA` tag, pair
orientation, `TLEN` and clipping, is in
[Structural variants and the SAM format](https://cmdcolin.github.io/posts/2022-02-06-sv-sam/).

## SV evidence in an alignments track

A structural variant leaves three kinds of mark in an alignments track:

- **Coverage.** A deletion drops it between the breakpoints and a duplication
  raises it. An inversion or a translocation leaves it alone.
- **Clipped reads.** A read crossing a breakpoint ends there, and its overhang
  is soft-clipped. The
  [insertion and clipping indicators](/docs/user_guides/alignments_track#insertion-and-clipping-indicators)
  flag a cluster of them above the coverage row before you zoom to the pileup,
  and [soft clipping](/docs/user_guides/alignments_track#soft-clipping) draws
  the clipped bases.
- **Reads whose two halves land apart.** In a paired-end library that is a pair
  with an unexpected insert size or orientation. In a long-read library one read
  spans the breakpoint and splits into a primary and a supplementary alignment,
  joined by the `SA` tag.

<Figure caption="Soft-clipped reads at a breakpoint, their clipped overhang drawn as colored bases." src="/img/alignments_soft_clipped.png" />

The sections below cover the third kind, paired-end reads then long reads, then
the views that show both sides of a breakpoint at once.

## Paired-end reads

### Pair orientation

Pair orientation is the strands a read's two mates aligned to. **Color by →
Insert size and orientation** paints each abnormal orientation in a separate
color, and a normal one by its insert size, below. The colors follow
[IGV's](https://igv.org/doc/desktop/#UserGuide/tracks/alignments/paired_end_alignments/)
and assume a standard `fr` (Illumina) library. SOLiD-style orientations are not
supported.

<!-- BEGIN GENERATED COLOR_TABLE alignments-pair-orientation -->

<!-- prettier-ignore -->
| Color | Name | Value | Description |
| --- | --- | --- | --- |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#d3d3d3;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#d3d3d3"></span> | LR (→ ←) | `#d3d3d3` | Normal proper pair |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#0099bb;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#0099bb"></span> | RL (← →) | `#0099bb` | Mates point away from each other |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#4d9a4d;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#4d9a4d"></span> | LL (→ →) | `#4d9a4d` | Both mates on the forward strand |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#5555bb;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#5555bb"></span> | RR (← ←) | `#5555bb` | Both mates on the reverse strand |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#af4d19;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#af4d19"></span> | Inter-chromosomal | `#af4d19` | Mate on another chromosome |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#000000;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#000000"></span> | Mate unmapped | `#000000` | Mate aligned nowhere |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#9b30b0;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#9b30b0"></span> | Split read (inverted) | `#9b30b0` | Supplementary segment on the opposite strand to its primary |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#2e2e2e;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#2e2e2e"></span> | Split read (skips parts out of view) | `#2e2e2e` | A connector joining two parts of a split read whose other parts, between them, align outside the view, so it is no junction of the read; its hover names the skipped parts and states how its two ends relate |

<!-- END GENERATED COLOR_TABLE alignments-pair-orientation -->

Colored this way, an inversion is a green LL bundle and a navy RR bundle
spanning the same stretch, with split reads at the breakpoints in paler tints of
the same green and navy, in a pileup that is otherwise grey. With **View as
pairs/link supplementary alignments** on, the split reads of a tandem
duplication are likewise a paler teal, as are the arcs joining them, and those
of a translocation a paler rust; a deletion's are gold, as its arc is.

<Figure caption="An inverted duplication in paired-end reads, with the SV call above and its INFO fields open." src="/img/inverted_duplication.png" />

The green LL bundle and the navy RR bundle come from pairs that straddle a
junction. An inversion turns a stretch of sequence around, and every read inside
it with it, so a pair with one end inside the segment and one end outside has
one end reversed and one not: both point the same way, forward-forward across
the left junction and reverse-reverse across the right. The end inside the
segment also maps to the mirrored position, which is why each bundle reaches
across the segment. A pair wholly inside the segment, or wholly outside it, maps
as an ordinary LR pair.

<figure>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 340" style="max-width:100%;height:auto;display:block" width="900" font-family="system-ui, sans-serif" font-size="13" fill="#333" role="img" aria-label="How an inversion turns normal read pairs into LL and RR pairs on the reference">
<line x1="300" y1="42" x2="300" y2="212" stroke="#ddd"/>
<text x="300" y="34" text-anchor="middle" fill="#888" font-size="12">junction</text>
<line x1="600" y1="42" x2="600" y2="212" stroke="#ddd"/>
<text x="600" y="34" text-anchor="middle" fill="#888" font-size="12">junction</text>
<rect x="100" y="90" width="720" height="10" fill="#e4e4e4"/>
<rect x="300" y="88" width="300" height="14" fill="#dfe5f0"/>
<polyline points="344,91 336,95 344,99" fill="none" stroke="#7a8aa6" stroke-width="1.5"/><polyline points="404,91 396,95 404,99" fill="none" stroke="#7a8aa6" stroke-width="1.5"/><polyline points="464,91 456,95 464,99" fill="none" stroke="#7a8aa6" stroke-width="1.5"/><polyline points="524,91 516,95 524,99" fill="none" stroke="#7a8aa6" stroke-width="1.5"/><polyline points="584,91 576,95 584,99" fill="none" stroke="#7a8aa6" stroke-width="1.5"/>
<rect x="100" y="200" width="720" height="10" fill="#e4e4e4"/>
<rect x="300" y="198" width="300" height="14" fill="#dfe5f0"/>
<polyline points="336,201 344,205 336,209" fill="none" stroke="#7a8aa6" stroke-width="1.5"/><polyline points="396,201 404,205 396,209" fill="none" stroke="#7a8aa6" stroke-width="1.5"/><polyline points="456,201 464,205 456,209" fill="none" stroke="#7a8aa6" stroke-width="1.5"/><polyline points="516,201 524,205 516,209" fill="none" stroke="#7a8aa6" stroke-width="1.5"/><polyline points="576,201 584,205 576,209" fill="none" stroke="#7a8aa6" stroke-width="1.5"/>
<text x="20" y="99" font-weight="600">Sample</text>
<text x="20" y="209" font-weight="600">Reference</text>
<text x="450.0" y="118" text-anchor="middle" fill="#7a8aa6" font-size="12">inverted segment</text>
<polygon points="220,56 253,56 260,64.0 253,72 220,72" fill="#c8c8c8"/>
<polygon points="220,224 253,224 260,232.0 253,240 220,240" fill="#4d9a4d"/>
<polygon points="370,56 337,56 330,64.0 337,72 370,72" fill="#c8c8c8"/>
<polygon points="530,224 563,224 570,232.0 563,240 530,240" fill="#4d9a4d"/>
<path d="M240,56 Q295.0,23.0 350,56" fill="none" stroke="#aaa" stroke-width="1.5"/>
<path d="M240,240 Q395.0,333.0 550,240" fill="none" stroke="#4d9a4d" stroke-width="2"/>
<polygon points="420,56 453,56 460,64.0 453,72 420,72" fill="#c8c8c8"/>
<polygon points="480,224 447,224 440,232.0 447,240 480,240" fill="#c8c8c8"/>
<polygon points="520,56 487,56 480,64.0 487,72 520,72" fill="#c8c8c8"/>
<polygon points="380,224 413,224 420,232.0 413,240 380,240" fill="#c8c8c8"/>
<path d="M440,56 Q470.0,38.0 500,56" fill="none" stroke="#aaa" stroke-width="1.5"/>
<path d="M460,240 Q430.0,258.0 400,240" fill="none" stroke="#c8c8c8" stroke-width="2"/>
<polygon points="530,56 563,56 570,64.0 563,72 530,72" fill="#c8c8c8"/>
<polygon points="370,224 337,224 330,232.0 337,240 370,240" fill="#5555bb"/>
<polygon points="680,56 647,56 640,64.0 647,72 680,72" fill="#c8c8c8"/>
<polygon points="680,224 647,224 640,232.0 647,240 680,240" fill="#5555bb"/>
<path d="M550,56 Q605.0,23.0 660,56" fill="none" stroke="#aaa" stroke-width="1.5"/>
<path d="M350,240 Q505.0,333.0 660,240" fill="none" stroke="#5555bb" stroke-width="2"/>
<path d="M240,102 C240,145.0 240,145.0 240,196" fill="none" stroke="#4d9a4d" stroke-opacity="0.3"/>
<path d="M350,102 C350,145.0 550,145.0 550,196" fill="none" stroke="#4d9a4d" stroke-opacity="0.3"/>
<path d="M440,102 C440,145.0 460,145.0 460,196" fill="none" stroke="#c8c8c8" stroke-opacity="0.3"/>
<path d="M500,102 C500,145.0 400,145.0 400,196" fill="none" stroke="#c8c8c8" stroke-opacity="0.3"/>
<path d="M550,102 C550,145.0 350,145.0 350,196" fill="none" stroke="#5555bb" stroke-opacity="0.3"/>
<path d="M660,102 C660,145.0 660,145.0 660,196" fill="none" stroke="#5555bb" stroke-opacity="0.3"/>
<text x="395" y="300" text-anchor="middle" fill="#4d9a4d" font-weight="600">LL pair</text>
<text x="505" y="300" text-anchor="middle" fill="#5555bb" font-weight="600">RR pair</text>
<text x="430" y="268" text-anchor="middle" fill="#888" font-size="12">LR pair</text>
</svg>
<figcaption>A pair sequenced across a junction of an inverted segment. The end that fell inside the segment maps to the mirrored position on the opposite strand, so the pair lands as LL on the left junction and RR on the right, and the two reach across the same segment. A pair wholly inside the segment maps as an ordinary LR pair.</figcaption>
</figure>

The duplication half of an inverted duplication leaves no orientation signature
in the pairs. The call's `INFO.CPX_INTERVALS` gives where the second copy went.

### Insert size

Insert size colors a read by how far apart its mates aligned: red for larger
than expected, pink for smaller, light grey for normal. Expected is a band
around the median insert.[^mad]

<!-- BEGIN GENERATED COLOR_TABLE alignments-insert-size -->

<!-- prettier-ignore -->
| Color | Name | Value | Description |
| --- | --- | --- | --- |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#af4d19;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#af4d19"></span> | Inter-chromosomal | `#af4d19` | Mate on another chromosome |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#ff0000;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#ff0000"></span> | Insert larger than expected | `#ff0000` | Deletion between the mates |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#f582c0;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#f582c0"></span> | Insert smaller than expected | `#f582c0` | Insertion between the mates |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#000000;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#000000"></span> | Mate unmapped | `#000000` | Mate aligned nowhere |

<!-- END GENERATED COLOR_TABLE alignments-insert-size -->

**Color by → Insert size and orientation** combines both signals and is the
usual first setting to try: a pair of abnormal orientation takes its
orientation's color whatever its insert, and a pair of normal orientation takes
its insert's, red for the classic deletion and pink for an insertion.

To plot insert size as a height, with one point per pair, use
[a mark display over the BAM](/docs/config_guides/mark_display_examples#plots-over-reads).

### Per-read arcs

A per-read arc joins the two ends of one read pair or split read, and reads
whose arcs land on exactly the same two bases share one arc. With
[**Read connections → Per-read arcs**](/docs/user_guides/alignments_track#per-read-arcs)
on, concordant pairs make short local arcs, so a deletion reads as a bundle of
long red arcs standing on the same two breakpoints. A shared arc is thicker the
more reads it stands for, so the arcs show how much support a junction has as
well as where it is; [](/docs/tutorials/k562_fusions) counts a fusion's support
that way.

<Figure caption="Per-read arcs over a deletion in a trio, with the SV call on top. Red arcs are pairs with a larger-than-expected insert." src="/img/multi-sv-trio.png" />

Hover any arc for its classification. A read can have a grey LR fill and still
have a colored arc: the read itself crosses the breakpoint, splits into a
primary and a strand-flipped supplementary alignment, and the arc joining those
takes the color of the pair class that spans the same junction, green or navy at
an inversion, so the arc is evidence from one molecule.

### SV channels

Every scheme above paints one pileup, so an event's evidence is mixed into the
rows around it. **Presets → SV channels** takes the same reads apart into one
band per kind of SV evidence, each with a coverage curve, its evidence reads and
their arcs, and drops the aggregate arcs:

- **Bands:** deletion-type, duplication-type, inversion, a partner on another
  chromosome or unmapped, an SV-size insertion, and no SV evidence. A band
  appears only for a kind of evidence that some read in the window has.
- **Filing:** a discordant pair files by its orientation, an LR pair whose mates
  sit closer than the library's fragments as an insertion, and a split read by
  its junction,[^insertion-split] so short and long reads of one event fill the
  same band. **SV kind**, the **Group by** row the preset sets, bands a read,
  its mate and its split pieces together.
- **SV evidence:** a split read whose pieces join, an insertion or deletion of
  50 bp or more, or a discordant pair, with both ends placed.[^placed] **Filter
  by** and **Sort by** use the same test.
- **No SV evidence:** concordant pairs and every other read without SV evidence
  fill the last band, the depth the others are read against. A read that ends in
  a clip with no `SA` tag files here, and its clip still counts in the
  [clipping indicators](/docs/user_guides/alignments_track#insertion-and-clipping-indicators)
  over that band's coverage.
- **Filter:** the preset sets **Filter by → SV evidence → Only SV evidence**,
  which hides rows and leaves every band's coverage counting all its reads, so
  the last band draws its coverage alone and the others draw only their evidence
  reads. **Filter by → SV evidence → All reads** draws every read in the bands,
  with the color scheme untouched.
- **Reading the bands:** the band that fills identifies the rearrangement, and a
  band that stays empty under a call is a call with no read evidence behind it.
  The partner band is never empty on short reads: at every locus some mates map
  to another chromosome, and an insertion longer than the fragment adds mates
  that do not map.

<Figure caption="The INVdup call's reads, one band per kind of SV evidence. Reads whose mate is on another chromosome draw as inter-chromosomal ticks." src="/img/sv_channels.png" />

<figure>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 314" style="max-width:100%;height:auto;display:block" width="900" font-family="system-ui, sans-serif" font-size="13" fill="#333" role="img" aria-label="Which SV channels band each SV type fills">
<text x="280.0" y="32" text-anchor="middle" font-weight="600">Deletion</text>
<text x="530.0" y="32" text-anchor="middle" font-weight="600">Tandem duplication</text>
<text x="780.0" y="32" text-anchor="middle" font-weight="600">Inversion</text>
<rect x="144" y="46" width="6" height="78" fill="#d3d3d3"/>
<text x="134" y="83.0" text-anchor="end" font-weight="600">LR</text>
<text x="134" y="101.0" text-anchor="end" fill="#666">→ ←</text>
<rect x="170" y="46" width="220" height="78" fill="#fff" stroke="#e2e2e2"/>
<rect x="184" y="62" width="192" height="5" fill="#e4e4e4"/>
<rect x="252" y="60" width="56" height="9" fill="#666"/>
<path d="M235,70 Q277.0,116.2 319,70" fill="none" stroke="#d3d3d3" stroke-width="1.8"/>
<path d="M238,70 Q280.0,116.2 322,70" fill="none" stroke="#d3d3d3" stroke-width="1.8"/>
<path d="M241,70 Q283.0,116.2 325,70" fill="none" stroke="#d3d3d3" stroke-width="1.8"/>
<rect x="420" y="46" width="220" height="78" fill="#fff" stroke="#e2e2e2"/>
<rect x="434" y="62" width="192" height="5" fill="#e4e4e4"/>
<rect x="502" y="60" width="56" height="9" fill="#666"/>
<rect x="670" y="46" width="220" height="78" fill="#fff" stroke="#e2e2e2"/>
<rect x="684" y="62" width="192" height="5" fill="#e4e4e4"/>
<rect x="752" y="60" width="56" height="9" fill="#666"/>
<rect x="144" y="136" width="6" height="78" fill="#0099bb"/>
<text x="134" y="173.0" text-anchor="end" font-weight="600">RL</text>
<text x="134" y="191.0" text-anchor="end" fill="#666">← →</text>
<rect x="170" y="136" width="220" height="78" fill="#fff" stroke="#e2e2e2"/>
<rect x="184" y="152" width="192" height="5" fill="#e4e4e4"/>
<rect x="252" y="150" width="56" height="9" fill="#666"/>
<rect x="420" y="136" width="220" height="78" fill="#fff" stroke="#e2e2e2"/>
<rect x="434" y="152" width="192" height="5" fill="#e4e4e4"/>
<rect x="502" y="150" width="56" height="9" fill="#666"/>
<path d="M505,160 Q527.0,184.2 549,160" fill="none" stroke="#0099bb" stroke-width="1.8"/>
<path d="M508,160 Q530.0,184.2 552,160" fill="none" stroke="#0099bb" stroke-width="1.8"/>
<path d="M511,160 Q533.0,184.2 555,160" fill="none" stroke="#0099bb" stroke-width="1.8"/>
<rect x="670" y="136" width="220" height="78" fill="#fff" stroke="#e2e2e2"/>
<rect x="684" y="152" width="192" height="5" fill="#e4e4e4"/>
<rect x="752" y="150" width="56" height="9" fill="#666"/>
<rect x="144" y="226" width="6" height="39" fill="#4d9a4d"/>
<rect x="144" y="265" width="6" height="39" fill="#5555bb"/>
<text x="134" y="263.0" text-anchor="end" font-weight="600">LL · RR</text>
<text x="134" y="281.0" text-anchor="end" fill="#666">→ → · ← ←</text>
<rect x="170" y="226" width="220" height="78" fill="#fff" stroke="#e2e2e2"/>
<rect x="184" y="242" width="192" height="5" fill="#e4e4e4"/>
<rect x="252" y="240" width="56" height="9" fill="#666"/>
<rect x="420" y="226" width="220" height="78" fill="#fff" stroke="#e2e2e2"/>
<rect x="434" y="242" width="192" height="5" fill="#e4e4e4"/>
<rect x="502" y="240" width="56" height="9" fill="#666"/>
<rect x="670" y="226" width="220" height="78" fill="#fff" stroke="#e2e2e2"/>
<rect x="684" y="242" width="192" height="5" fill="#e4e4e4"/>
<rect x="752" y="240" width="56" height="9" fill="#666"/>
<path d="M733,250 Q764.0,284.1 795,250" fill="none" stroke="#4d9a4d" stroke-width="1.8"/>
<path d="M736,250 Q767.0,284.1 798,250" fill="none" stroke="#4d9a4d" stroke-width="1.8"/>
<path d="M739,250 Q770.0,284.1 801,250" fill="none" stroke="#4d9a4d" stroke-width="1.8"/>
<path d="M759,250 Q790.0,284.1 821,250" fill="none" stroke="#5555bb" stroke-width="1.8"/>
<path d="M762,250 Q793.0,284.1 824,250" fill="none" stroke="#5555bb" stroke-width="1.8"/>
<path d="M765,250 Q796.0,284.1 827,250" fill="none" stroke="#5555bb" stroke-width="1.8"/>
</svg>
<figcaption>Which band each SV type fills. A deletion is ordinary-facing pairs that are too far apart, a tandem duplication lights the outward-pointing band, and an inversion's two junctions share the same-strand band, LL pairs green and RR pairs blue. Split reads across each junction fill the same band as its pairs.</figcaption>
</figure>

<Figure caption="HG008-T tumor reads at CDKN2A in SV channels, PacBio HiFi above Illumina. Both draw the deletion in the deletion-type band." src="/img/sv_channels_long_reads.png" />

<Tour name="user_guides/sv_channels" caption="Apply SV channels to the PacBio reads yourself, with each menu pointed out in JBrowse." />

**Tools → Undo** (Ctrl+Z) returns the track to how it was before the preset.
Each setting the preset changes can also be changed from its usual menu.

### Read cloud

In the [read cloud](/docs/user_guides/alignments_track#read-cloud), the
insertion pairs lift clear of the background and how many reads span a
breakpoint is countable. A split read's pieces are joined by a bar in the color
of its junction type, and **Filter by** keeps or hides the SV evidence and the
reads without a mate.

<Figure caption="Read cloud colored by insert size, reads stratified by log distance between mates." src="/img/alignments/read_cloud.png" />

## Long reads

### Split reads

A long read spans the whole event, so it has what a short-read pair could only
infer. With **View as pairs/link supplementary alignments** on, a split read's
segments chain onto one row, and an arc joins each pair of segments across a
junction:

- **Deletion:** a gold arc.
- **Inversion:** the read splits into three alignments. Under **Color by →
  Insert size and orientation**, which the linked view uses while no other field
  colors the reads, each is colored by its mapping strand, light red forward and
  blue reverse, so the inverted middle is blue between light red flanks on a
  read that maps forward and light red between blue flanks on one that maps
  reverse. The arc is green at the junction LL pairs span and navy at the one RR
  pairs span. Where both junctions join the same two bases one arc covers the
  other, and the aggregate arc's feet, running both ways in the two colors, show
  the second; **Show → Show aggregate arc counts** prints a count for each,
  underlined in its arc's color.
- **Tandem duplication:** a pale teal arc, lighter than the RL pairs that span
  it, and a pale teal loop under the row where the read maps back over itself.
- **Fold-back:** segments of one read that map back over each other on opposite
  strands by 50 bp or more take two rows, one per strand, joined by elbows, so
  both arms show. A segment that maps back on the same strand, as in a tandem
  duplication, stays on its row under the yellow **Split segments overlap here**
  bar.
- **Insertion the aligner left out of the CIGAR:** a pink arc, the color of the
  pairs too close across it, and no junction arc.
- **Parts aligned outside the view:** a connector joining two segments across
  parts of the read that align outside the view is no junction of the read, so
  it draws grey, in the breakpoint split view too, keyed **Split read (skips
  parts out of view)**. Its hover lists the skipped parts' loci and how the two
  drawn ends relate, as in "ends relate as: inversion, LL-type".

**Group by → Split reads** splits the pileup into two sections: reads with a
supplementary alignment, and the rest. Together the two sections give the
genotype directly from the pileup, independent of the caller's `GT` field: a
locus where some reads invert and the rest run through unbroken is one inverted
copy and one uninverted.

<Figure caption="Nanopore reads grouped by split read over an inversion call. The split reads above break into three pieces, the middle one reversed." src="/img/inversion_long_read.png" />

### Deletions inside a read

A deletion much shorter than the reads leaves no split: each read that has it
aligns across the whole locus with a gap, drawn dark in the pileup. To put those
reads together, center the view on the gap (**Show → Show center line** in the
view menu marks the middle) and choose **Sort by → Base** in the track menu.

<Figure caption="Tumor reads sorted at a 1.8 kb deletion in CUZD1. The reads with the gap stack above reads that run straight through: a heterozygous deletion." src="/img/sv_cgiab/deletion_linear_view.png" />

### One read against the reference

On a read spanning a breakpoint, the order in which its segments align to the
loci it touches gives the structure of the rearrangement. Right-click it for
**Linear read vs ref...** or **Dotplot of read vs ref...** to lay that out; see
[one read against the reference](/docs/user_guides/alignments_track#one-read-against-the-reference).

<Figure caption="Linear read vs ref for a PacBio read: the pileup above and the read against the reference below." src="/img/read_vs_ref_insertion.png" />

### Rebuilding a derivative allele

Where long reads cross every junction of a rearrangement, the allele they have
can be assembled as a sequence and loaded as a separate assembly, with the reads
realigned to it. An assembler such as Flye, Shasta or hifiasm builds a local
assembly of this kind, and JBrowse shows the contig against the reference as a
synteny view. [](/docs/tutorials/cancer_sv) does that with COLO829's der(3).

## Signatures by SV type

| SV type            | Read pairs                            | Coverage                                                 | Clipping and arcs                                                                                                              |
| ------------------ | ------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Deletion           | red, insert larger than expected      | drops between the breakpoints, halves for a heterozygote | clipped reads at both edges, unusually long arcs, gold split-read arcs, a gold aggregate arc from reads that carry it as a gap |
| Insertion          | pink, insert smaller than expected    | unchanged                                                | clipped reads at one site, a purple insertion indicator, mates unmapped once the insertion outruns the fragment                |
| Inversion          | green LL and navy RR at the junctions | unchanged                                                | clipped reads at both breakpoints, green and navy split-read arcs                                                              |
| Tandem duplication | teal RL                               | elevated over the duplicated segment                     | pale teal split-read arcs jumping back upstream across the junction                                                            |
| Translocation      | rust, mate on another chromosome      | unchanged                                                | a cluster of rust reads at one end, vertical rust arcs at the breakpoint                                                       |

Any one column has artifacts that produce it, and in segmental duplications and
repeats all of them are common, so combine several before calling. Zoomed inside
an inverted segment the interior reads look concordant, so the junctions are
where to look. The clipped bases at an inversion breakpoint often have the short
homology the junction formed on. For a translocation, open the
[breakpoint split view](#breakpoint-split-view) to see both ends at once.

## Breakpoint split view

The breakpoint split view stacks one panel per breakpoint locus, each centered
on its locus and panned and zoomed separately; **Link views** in the view menu
moves them together. Splines connect the reads that span the junction across the
panels, and the variant call is drawn as a thick green line with feet over the
side each end keeps. The header bar accepts location searches in either panel.

A spline takes the color its arc takes in the alignments track. The right end of
the header, and the top of an SVG export, list the colors the view is drawing,
the variant call under **Calls** and the splines under **Reads**.

Each end is drawn from the panel that shows it. Where two panels both show all
of a short call, its connector crosses between them while they are centered
nearer its opposite ends, as they open. Otherwise, as with two panels on one
window, the call stays in the first panel.

Inside one panel, a call whose glyph already spans both of its ends gets no
curve, and neither do the reads of an alignments track with **View as pairs/link
supplementary alignments** on.

<Figure caption="Breakpoint split view for a translocation. Splines join reads spanning the junction, and the green line with feet is the variant call." src="/img/breakpoint_split_view.png" />

Hovering a spline shades the reads it joins, every segment of the read in every
panel where it aligns, and every other spline of the same read thickens
alongside it. Untick **Allow clicking connections** in the view menu to turn the
overlay, read splines and variant curves alike, back into a static picture.

### One row or stacked panels

Every launch below opens a dialog with two shapes, and opens on the one you
picked last:

- **One row**, the shape it starts on, opens the loci side by side in one linear
  genome view. The callset draws as links where its own glyphs leave a join
  undrawn, a curve per call with a foot over the side each end keeps and the
  call's name beside its ends where there is room, and each junction in the
  split reads is one arc over the coverage. A row is as tall as one panel
  however many loci it holds, and its outer sides pan on to the ends of their
  chromosomes. **Link each read's pieces and mates**, on unless unticked, draws
  a read's pieces and a pair's mates joined on one line, which shows a junction
  that no read is split across. It is the track's own
  [setting](/docs/user_guides/alignments_track#pileup-connectors), so it changes
  the track wherever it is open.
- **Stacked panels** opens the breakpoint split view, a panel per locus. Each
  locus gets the full width and a coverage scale to itself, for reading the
  bases at two breakends at once.

<Figure caption="A COLO829 chain through chr3, chr10 and chr12 in one row: an arc per call, and under them the tumor's split reads, with an arc per junction and each read's pieces joined." src="/img/cancer_sv/one_row_chain.png" />

### Opening both breakends

- **From the SV inspector**: click a feature in the circular overview, or the
  triangle dropdown on a table row. See the
  [SV inspector guide](/docs/user_guides/sv_inspector_view).
- **From variant feature details**: click a BND or TRA variant in a variant
  track, then **Show both breakends** in the feature details panel, which copies
  the view's open tracks. A breakend's right-click menu has the same item.
- **From a read**: right-click one whose mate or supplementary alignment is
  elsewhere, or use the link in its feature details. A read split over more than
  two loci offers **Show all breakends**.
- **From the circular genome view**: click a chord and use **Show both
  breakends** in its feature details.

<Figure caption="Feature details for a TRA variant, with the Show both breakends link." src="/img/link_to_split_view.png" />

### Multi-hop events

A read with several supplementary alignments aligns to more than two loci, and
the view adds a panel per locus. The COLO829 tutorial follows one such chain
across three chromosomes and
[opens this view from a callset record](/docs/tutorials/cancer_sv#following-the-chain-across-panels).

<Figure caption="A COLO829 chain through chr3, chr10 and chr12, one panel per locus. Splines join the same molecules from panel to panel." src="/img/cancer_sv/multihop_split_view.png" />

### Following a chain of breakends

A BND record names one partner, so a split view launched from one record opens
two loci, however many the rearrangement has. With **Follow further breakends at
each end** ticked, JBrowse reads the rest from the callset: at each end of the
chain it looks for another junction leaving from within a kilobase of the same
place, and takes it when there is exactly one, adding a locus per hop up to
four. A variant track's right-click menu, a chord in the SV inspector, a table
row and the **Breakends** section of the feature details offer it; the **Launch
views** section a symbolic SV has instead does not.

<Figure caption="The breakend's right-click menu, then the dialog with Stacked panels picked and Follow further breakends ticked; the three panels it opens are the figure above." src="/img/cancer_sv/split_view_from_breakend.png" />

The walk treats two junctions leaving one locus as one molecule, which the
caller does not assert, so it stops where that would be a guess: two open
continuations at a locus, or a continuation leading back to a locus already on
screen.

## Phasing heterozygous SVs

For a heterozygous SV, the supporting reads all coming from one haplotype is
strong evidence for the call. Where the BAM/CRAM has been haplotagged (WhatsHap,
HiPhase), reads have an `HP` tag, and sorting, coloring or
[grouping](/docs/user_guides/alignments_track#grouping-reads) by it from the
track menu clusters each haplotype. Grouped this way, each haplotype gets a
separate pileup section and untagged reads get one more, so unphased support
stays visible. The [phased trio tutorial](/docs/tutorials/analyze_trio) covers
phased haplotypes end to end.

The deletion below is at `1:63,005,000-63,008,000` in the
[hg19 demo](https://jbrowse.org/code/jb2/main/?config=test_data/config_demo.json&assembly=hg19):
open **HG002 BAM ultralong nanopore+whatshap** beside **HG002 GIAB consensus SV
(VCF)**, then pick **Group by → Tag...** in the reads' track menu and enter
`HP`.

<Figure caption="A heterozygous deletion in GIAB HG002 nanopore reads grouped by HP tag, the SNP coverage above." src="/img/smalldel.png" />

## Working with large SVs

The pileup, per-read arcs and read cloud only render once the view is zoomed in
far enough to load the reads, and a very large SV cannot be spanned in one
pileup. For large or inter-chromosomal SVs:

- Survey the region with a BigWig coverage track, or a
  [multi-quantitative track](/docs/user_guides/quantitative_track) for tumor vs
  normal. It loads at any scale and makes copy-number changes visible at
  chromosome scale.
- Load the call set as a variant track for a compact overview, where clicking a
  call opens its details.
- Open the breakpoint split view for the breakpoint loci themselves. Each panel
  is a local window around one end, so the distance between them does not
  matter.
- Use the SV inspector for whole-genome triage before drilling in.

<Figure caption="Tumor (red) and normal (blue) whole-genome coverage as a multi-quantitative track." src="/img/cnv.png" />

## Whole-genome assembly comparison

Where a de novo assembly of the sample is available, aligning it back to the
reference with [minimap2](https://github.com/lh3/minimap2) and loading the PAF
as a [synteny track](/docs/tutorials/synteny_visualization) gives a
chromosome-scale view of the rearrangements. Complex events appear as
off-diagonal blocks in the [dotplot view](/docs/user_guides/dotplot_view), and
dragging over one launches a base-level
[linear synteny view](/docs/user_guides/linear_synteny_view) on the same
alignment. The [C-GIAB tutorial](/docs/tutorials/sv_visualization_cgiab) walks
this through with the HG008 phased tumor assembly.

## Summary

| Display / setting                    | How to enable                   | Best for                                           |
| ------------------------------------ | ------------------------------- | -------------------------------------------------- |
| Pileup (default)                     | Default lower panel             | Base-level detail, individual reads                |
| Color by insert size and orientation | Color by in track menu          | Long, short and abnormally oriented pairs          |
| Per-read arcs                        | Read connections in track menu  | Overview of long-range connections                 |
| SV channels                          | Presets in track menu           | One band per kind of SV evidence, with arcs        |
| Read cloud                           | Read connections in track menu  | Counting discordant pairs, orientation per read    |
| Linear read vs ref...                | Right-click on any read         | Complex alignment of a single long read            |
| Breakpoint split view                | Feature details or SV inspector | Side-by-side inspection of both breakpoint loci    |
| Group by HP tag                      | Group by in track menu          | Confirming heterozygous SVs on one haplotype       |
| Dotplot view                         | Launch from the Add menu        | Chromosome-scale rearrangements (de novo assembly) |
| Linear synteny view                  | Add menu or dotplot selection   | Base-level alignment between two genomes           |

## See also

- [](/docs/user_guides/alignments_track)
- [SV inspector](/docs/user_guides/sv_inspector_view)
- [](/docs/user_guides/circular_view)
- [](/docs/user_guides/variant_track)
- [Alignments track configuration](/docs/config_guides/alignments_track)

[^mad]:
    The band is `median ± 3·1.4826·MAD` rather than `mean ± 3σ`, because the
    long right tail of large inserts inflates the standard deviation and pushes
    a `mean − 3σ` lower bound below zero, where no short insert is ever flagged.

[^insertion-split]:
    A long read split around an insertion files as an insertion when 50 or more
    read bases lie between its two pieces and the pieces overlap on the
    reference, or leave a gap there, by at most half that many bases.

[^placed]:
    An end is placed at mapping quality above 0: a split read counts when two
    pieces next to each other along the read are placed and join, and a
    discordant read unless its MQ tag puts the mate at 0. An unmapped mate has
    no placement to doubt and counts.
