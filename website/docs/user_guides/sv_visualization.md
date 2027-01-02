---
title: SV visualization
description: Reading structural variant evidence off the reads
guide_category: Analysis
search_tags: structural variant translocation inversion
---

A deletion, an inversion, a duplication and a translocation each leave a
different pattern in the reads at their breakpoints. With a callset, triage the
candidates in the [SV inspector](/docs/user_guides/sv_inspector_view) first,
then open the [alignments](/docs/user_guides/alignments_track) at each
breakpoint.

- **Walkthroughs on real data:** [](/docs/tutorials/sv_visualization_cgiab),
  [](/docs/tutorials/cancer_sv), [](/docs/tutorials/sv_multisamples)
- **What each control does:** the
  [alignments track guide](/docs/user_guides/alignments_track)
- **How SAM encodes SV evidence** (split alignments, the `SA` tag, pair
  orientation, `TLEN`, clipping):
  [Structural variants and the SAM format](https://cmdcolin.github.io/posts/2022-02-06-sv-sam/)

## SV evidence in an alignments track

A structural variant leaves three kinds of mark in an alignments track:

- **Coverage.** A deletion drops it between the breakpoints and a duplication
  raises it. An inversion or a balanced translocation leaves it alone.
- **Clipped reads.** A read crossing a breakpoint ends there, and its overhang
  is soft-clipped. The
  [insertion and clipping indicators](/docs/user_guides/alignments_track#insertion-and-clipping-indicators)
  flag a cluster of them above the coverage row, and
  [soft clipping](/docs/user_guides/alignments_track#soft-clipping) draws the
  clipped bases.
- **Reads whose two halves land apart.** In short reads, a pair with an
  unexpected insert size or orientation. In long reads, one read split into a
  primary and a supplementary alignment, joined by the `SA` tag.

<Figure caption="Soft-clipped reads at a breakpoint, their clipped overhang drawn as colored bases." src="/img/alignments_soft_clipped.png" />

## Signatures by SV type

To see these colors, set **Color by → Insert size and orientation** on
paired-end reads, and **Read connections → View as pairs/link supplementary
alignments** on long reads.

| SV type            | Read pairs                        | Split reads                  | Coverage                              |
| ------------------ | --------------------------------- | ---------------------------- | ------------------------------------- |
| Deletion           | red: mates too far apart          | gold arc                     | drops between the breakpoints         |
| Insertion          | pink: mates too close             | purple mark inside each read | unchanged                             |
| Inversion          | green LL and navy RR at the ends  | one green arc, one navy arc  | unchanged                             |
| Tandem duplication | teal RL: mates point outward      | pale teal arc, looping back  | rises over the duplicated segment     |
| Translocation      | brown: mate on another chromosome | brown arc                    | unchanged, or a step where unbalanced |

Each of these has artifacts that mimic it, and segmental duplications and
repeats produce all of them, so look for several together before calling.

### Deletion

- **Short reads:** red pairs and long red arcs across the gap, with clipped
  reads at both edges.
- **Long reads:** split reads joined by a gold arc. A deletion shorter than the
  reads draws as [a gap inside each read](#deletions-inside-a-read) instead.

<Figure caption="Per-read arcs over a deletion in a trio, with the SV call on top. Red arcs are pairs with a larger-than-expected insert." src="/img/multi-sv-trio.png" />

**Watch for:**

- A pair turns red only when its insert is at least twice the library's median,
  so a deletion shorter than about one fragment leaves its pairs grey.
- Coverage reaches zero only where every copy has the deletion. In a diploid it
  halves for a heterozygote, as in the father above.

### Insertion

- **Short reads:** pink pairs, and clipped reads on both sides of one site.
- **Long reads:** a purple box in each read, with the inserted length on it.

<Figure caption="An insertion in PacBio reads, a purple box with its length in each. Below, one of the reads laid against the reference." src="/img/read_vs_ref_insertion.png" />

**Watch for:**

- Once the insertion is longer than the fragment, mates that fall inside it do
  not map, and their partners turn black.
- An aligner may split a long read at an insertion instead of writing it in the
  CIGAR. The two pieces are then joined by a pink arc, with no aggregate arc.

### Inversion

- **Short reads:** a green LL bundle and a navy RR bundle across the same
  stretch, with clipped reads at both breakpoints.
- **Long reads:** a read that spans the inversion splits into three pieces, the
  middle one on the opposite strand, joined by one green arc and one navy arc. A
  read that crosses only one junction splits in two, with that junction's arc
  alone.

<Figure caption="A 2.4 kb inversion in HG008-T, in PacBio reads and then Illumina: a green and a navy arc or bundle over the same stretch." src="/img/paper/sv_read_evidence_inversion.png" />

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
<figcaption>Why the pairs change color. The end of a pair that fell inside the inverted segment maps to the mirrored position on the opposite strand, so a pair across the left junction lands as LL and one across the right junction as RR. A pair wholly inside the segment maps as an ordinary LR pair.</figcaption>
</figure>

**Watch for:** coverage is unchanged and the reads wholly inside the segment
look normal, so look at the two breakpoints. The clipped bases there often have
the short homology the junction formed on.

### Tandem duplication

- **Short reads:** teal RL pairs, whose mates point away from each other, under
  raised coverage.
- **Long reads:** a pale teal arc that jumps back upstream, and a yellow bar
  where the read maps again over sequence it already covered.

<Figure caption="A duplication beside a deletion in HG008-T, in PacBio reads and then Illumina. Teal arcs join the duplication's ends; gold and red arcs join the deletion's." src="/img/paper/sv_read_evidence.png" />

**Watch for:** one extra copy raises a diploid's coverage by only half, and a
polyploid's by less, which uneven coverage can hide. The teal arcs mark the two
ends either way.

### Translocation

- **Short reads:** a cluster of brown reads at one position. While the other
  chromosome is off screen, each arc is a vertical brown line.
- **Long reads:** split reads that end at the breakpoint and continue on the
  other chromosome, joined by a brown arc.

<Figure caption="Both ends of a chr7-chr15 junction side by side in COLO829. Brown arcs join the tumor's split reads; the matched normal's reads run straight through." src="/img/sv_callset_review/call_reads.png" />

**Watch for:** in short reads, some mates map to another chromosome at every
locus. Look for many reads whose partners land in one place, by opening
[both breakends](#opening-both-breakends).

### Inverted duplication

The pairs look like an inversion's, and the extra copy shows only as raised
coverage, here at the right-hand end. The call's `INFO.CPX_INTERVALS` lists the
inverted and the duplicated interval.

<Figure caption="An inverted duplication in paired-end reads, with the SV call above and its INFO fields open." src="/img/inverted_duplication.png" />

## Paired-end reads

### Pair orientation

Pair orientation is the strand of each of a pair's two mates, read left to
right. **Color by → Insert size and orientation**, the usual first setting to
try, gives each abnormal orientation its own color, whatever the insert.

- The classes are
  [IGV's](https://igv.org/doc/desktop/#UserGuide/tracks/alignments/paired_end_alignments/),
  but some colors differ: IGV paints RL green, LL teal and a short insert blue.
- They assume a standard `fr` (Illumina) library. SOLiD-style orientations are
  not supported.

<!-- BEGIN GENERATED COLOR_TABLE alignments-pair-orientation -->

<!-- prettier-ignore -->
| Color | Name | Value | Description |
| --- | --- | --- | --- |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#d3d3d3;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#d3d3d3"></span> | LR (→ ←) | `#d3d3d3` | Normal proper pair |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#0099bb;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#0099bb"></span> | RL (← →) | `#0099bb` | Mates point away from each other |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#4d9a4d;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#4d9a4d"></span> | LL (→ →) | `#4d9a4d` | Both mates on the forward strand |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#5555bb;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#5555bb"></span> | RR (← ←) | `#5555bb` | Both mates on the reverse strand |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#8f3a0e;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#8f3a0e"></span> | Inter-chromosomal | `#8f3a0e` | Mate on another chromosome |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#000000;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#000000"></span> | Mate unmapped | `#000000` | Mate aligned nowhere |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#9b30b0;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#9b30b0"></span> | Split read (inverted) | `#9b30b0` | Supplementary segment on the opposite strand to its primary |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#2e2e2e;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#2e2e2e"></span> | Split read (skips parts out of view) | `#2e2e2e` | A connector joining two parts of a split read whose other parts, between them, align outside the view, so it is no junction of the read; its hover names the skipped parts and states how its two ends relate |

<!-- END GENERATED COLOR_TABLE alignments-pair-orientation -->

With **View as pairs/link supplementary alignments** on, a split read of a pair
takes a paler tint of its junction's color: green, navy, teal or brown. At a
deletion it is gold, as its arc is.

### Insert size

A pair in normal orientation takes the color of its insert size: red for larger
than expected, pink for smaller, light grey for normal. The expected range is a
band around the library's median, and always reaches from half to twice the
median.[^mad]

<!-- BEGIN GENERATED COLOR_TABLE alignments-insert-size -->

<!-- prettier-ignore -->
| Color | Name | Value | Description |
| --- | --- | --- | --- |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#8f3a0e;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#8f3a0e"></span> | Inter-chromosomal | `#8f3a0e` | Mate on another chromosome |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#ff0000;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#ff0000"></span> | Insert larger than expected | `#ff0000` | Deletion between the mates |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#f582c0;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#f582c0"></span> | Insert smaller than expected | `#f582c0` | Insertion between the mates |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#000000;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#000000"></span> | Mate unmapped | `#000000` | Mate aligned nowhere |

<!-- END GENERATED COLOR_TABLE alignments-insert-size -->

To plot insert size as a height, with one point per pair, use
[a mark display over the BAM](/docs/config_guides/mark_display_examples#plots-over-reads).

### Per-read arcs

[**Read connections → Per-read arcs**](/docs/user_guides/alignments_track#per-read-arcs)
draws one arc between the two ends of a read pair or split read. Reads whose
arcs land on exactly the same two bases share an arc, drawn thicker the more
reads it has. [](/docs/tutorials/k562_fusions) counts a fusion's support that
way.

Hover an arc for its classification. A grey read can have a colored arc: its
pair is normal, but the read itself splits at the breakpoint, and the arc takes
the junction's color.

### SV channels

**Presets → SV channels** takes one pileup apart into a band per kind of SV
evidence, each with a coverage curve, its evidence reads and their per-read
arcs, and turns the aggregate arcs off. The band that fills identifies the
rearrangement.

A call can have support that no band shows. A clipped read with no `SA` tag, a
read at mapping quality 0 and a pair the aligner called proper fill no SV band,
so check the clipping indicators before you reject a call that has none.

<Figure caption="HG008-T tumor reads at CDKN2A in SV channels, PacBio HiFi above Illumina. Both draw the deletion in the deletion-type band." src="/img/sv_channels_long_reads.png" />

What you need for your own sample: a BAM or CRAM with its index, from an aligner
that writes split reads with the `SA` tag, such as minimap2 or BWA-MEM.

<Tour name="user_guides/sv_channels" caption="Apply SV channels to the PacBio reads yourself, with each menu pointed out in JBrowse." />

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
<figcaption>Which band each SV type fills. Split reads across a junction fill the same band as its pairs.</figcaption>
</figure>

A band appears only when some read in the window has that kind of evidence, and
a read, its mate and its split pieces stay in one band:

- **Deletion-type, duplication-type, inversion:** filed by pair orientation, by
  a split read's junction, or, for a deletion, by a gap inside the read.
- **Insertion:** an SV-size insertion, a pair closer together than the library's
  fragments, or a read split around the inserted bases.[^insertion-split]
- **Partner on another chromosome or unmapped:** never empty on short reads,
  since some mates map elsewhere at every locus, and an insertion longer than
  the fragment adds mates that do not map.
- **No SV evidence:** every other read, drawn as coverage only, the depth the
  other bands are read against. A read clipped with no `SA` tag files here, and
  its clip still counts in the indicators above that band's coverage.

SV evidence is a split read whose pieces join, an insertion or deletion of 50 bp
or more, or a discordant pair, with both ends placed.[^placed] **Filter by** and
**Sort by** use the same test.

- **Filter by → SV evidence → All reads** draws the reads the preset hides. The
  coverage curves count every read either way.
- **Group by → SV kind** makes the same bands without the preset's other
  settings.
- **Tools → Undo** (Ctrl+Z) returns the track to how it was.

<Figure caption="The INVdup call's reads, one band per kind of SV evidence. Reads whose mate is on another chromosome draw as inter-chromosomal ticks." src="/img/sv_channels.png" />

### Read cloud

The [read cloud](/docs/user_guides/alignments_track#read-cloud) sets each pair
at a height by the distance between its mates, so the pairs of one deletion line
up as a countable group. A bar in the junction's color joins a split read's
pieces.

<Figure caption="Read cloud colored by insert size, reads stratified by log distance between mates." src="/img/alignments/read_cloud.png" />

## Long reads

### Split reads

With **View as pairs/link supplementary alignments** on, a split read's segments
chain onto one row, and an arc joins each pair of segments across a junction.

Each segment is colored by its mapping strand, light red forward and blue
reverse, unless another field colors the reads. So the middle of an inversion is
blue on a read that maps forward and light red on one that maps reverse.

**Group by → Split reads** puts the reads with a supplementary alignment in one
section and the rest in another, which shows whether some copies lack the
variant without relying on the caller's `GT` field. In a diploid, a locus where
some reads split at the breakpoints and others run straight through them is
heterozygous.

<Figure caption="Nanopore reads grouped by split read over an inversion call. The split reads above break into three pieces, the middle one reversed." src="/img/inversion_long_read.png" />

Three layouts to recognize:

- **One arc where an inversion should have two:** both junctions join the same
  two bases, so one arc covers the other. The aggregate arc's feet run both ways
  in the two colors, and **Show → Show aggregate arc counts** prints a count for
  each.
- **A read on two rows joined by elbows:** a fold-back, whose segments map over
  each other on opposite strands by 50 bp or more. A segment that maps back on
  the same strand, as in a tandem duplication, stays on its row under the yellow
  **Split segments overlap here** bar.
- **A dark grey connector, Split read (skips parts out of view):** the read has
  parts aligned outside the view between these two, so this is no junction of
  the read. Its hover lists the skipped loci and how the two ends relate.

### Deletions inside a read

A deletion much shorter than the reads leaves no split. Each read that has it
aligns across the whole locus with a gap, drawn dark in the pileup, and a gold
aggregate arc stands over the reads that agree on it. To stack those reads
together:

1. Center the view on the gap. **Show → Show center line** in the view menu
   marks the middle.
2. Choose **Sort by → Base** in the track menu.

<Figure caption="Tumor reads sorted at a 1.8 kb deletion in CUZD1. The reads with the gap stack above reads that run straight through, so some copies lack the deletion." src="/img/sv_cgiab/deletion_linear_view.png" />

### One read against the reference

The order in which a read's segments align gives the structure of the
rearrangement. Right-click a read and choose **Launch → Linear read vs ref...**
or **Launch → Dotplot of read vs ref...** to lay that out, as in the lower half
of the [insertion figure](#insertion). See
[one read against the reference](/docs/user_guides/alignments_track#one-read-against-the-reference).

### Rebuilding a derivative allele

Where long reads cross every junction of a rearrangement, an assembler such as
Flye, Shasta or hifiasm can build the rearranged allele as a sequence. Load that
contig as a separate assembly, with the reads realigned to it, and view it
against the reference as a synteny view. [](/docs/tutorials/cancer_sv) does this
with COLO829's der(3).

## Breakpoint split view

The breakpoint split view stacks one panel per breakpoint, each panned and
zoomed separately. Splines join the reads that span the junction, and a thick
green line is the variant call, with feet over the side each end keeps.

<Figure caption="Breakpoint split view for a translocation. Splines join reads spanning the junction, and the green line with feet is the variant call." src="/img/breakpoint_split_view.png" />

- Splines take the colors the arcs take in an alignments track. The header lists
  the ones on screen, and so does an SVG export.
- Hovering a read that has splines, or one of its splines, shades the read's
  segments in every panel, thickens its splines and fades the track's others.
- **Link views** in the view menu pans and zooms the panels together. The header
  takes a location for each.
- A call short enough to fit whole in both panels crosses between them only
  while they are centered nearer its opposite ends, as they open. Otherwise it
  stays in the first panel.
- Within one panel, a call whose glyph spans both of its ends gets no line, and
  the reads of a track with **View as pairs/link supplementary alignments** on
  get no splines.

### Opening both breakends

- **From the SV inspector:** click a chord in the circle, or use the triangle
  dropdown on a table row. See the
  [SV inspector guide](/docs/user_guides/sv_inspector_view).
- **From a variant track:** right-click a call and pick **Show both breakends**,
  or use the link in its feature details. A deletion, duplication or inversion
  has it from 10 kb long, and any other call that names another end always does.
- **From a read whose mate or supplementary alignment is elsewhere:**
  right-click it and look under **View mate** or **View split alignments**, or
  use the link in its feature details. A read split over more than two loci
  offers **Show all breakends**.
- **From the circular view:** click a chord and use **Show both breakends** in
  its feature details.

<Figure caption="Feature details for a TRA variant, with the Show both breakends link." src="/img/link_to_split_view.png" />

### One row or stacked panels

Each of these opens a dialog that offers two shapes and remembers the one you
picked last.

- **One row**, the first default, puts the loci side by side in one linear
  genome view. It is only as tall as one panel, however many loci it holds, and
  its outer sides pan on to the ends of their chromosomes.
- **Stacked panels** opens the breakpoint split view. Each locus gets the full
  width and its own coverage scale, for reading the bases at two breakends at
  once.

<Figure caption="A COLO829 chain through chr3, chr10 and chr12 in one row: an arc per call, and under them the tumor's split reads, with an arc per junction and each read's pieces joined." src="/img/cancer_sv/one_row_chain.png" />

In one row, the callset draws as links wherever its own glyphs leave a join
undrawn. **Link each read's pieces and mates**, on by default, also shows a
junction that no single read is split across. It turns on **View as pairs/link
supplementary alignments** for the track, wherever that track is open.

### Multi-hop events

A read with several supplementary alignments aligns to more than two loci, and
the view adds a panel per locus. The COLO829 tutorial
[opens this view from a callset record](/docs/tutorials/cancer_sv#following-the-chain-across-panels).

<Figure caption="A COLO829 chain through chr3, chr10 and chr12, one panel per locus. Splines join the same molecules from panel to panel." src="/img/cancer_sv/multihop_split_view.png" />

### Following a chain of breakends

A BND record names one partner, so by itself it opens two loci. With **Follow
further breakends at each end** ticked, JBrowse looks in the callset at each end
for another junction leaving from within a kilobase, and adds its locus, up to
four in all.

<Figure caption="The breakend's right-click menu, then the dialog with Stacked panels picked and Follow further breakends ticked; the three panels it opens are the figure above." src="/img/cancer_sv/split_view_from_breakend.png" />

- It treats two junctions leaving one locus as one molecule, which the caller
  does not assert. So it stops where that would be a guess: two open
  continuations, or one leading back to a locus already on screen.
- A call the caller's `FILTER` rejected is not followed.
- The option is offered from a variant track's right-click menu, a chord or
  table row in the SV inspector, and the **Breakends** section of the feature
  details. The **Launch views** section a symbolic SV has instead lacks it.
- Where the caller grouped the junctions itself, under an `EVENT`, a chord or
  row in the SV inspector
  [opens every locus of the event](/docs/user_guides/sv_inspector_view#opening-a-calls-breakends).

## Phasing heterozygous SVs

Supporting reads that all come from one haplotype are strong evidence for a
heterozygous SV. Where the BAM or CRAM has been haplotagged (WhatsHap, HiPhase),
its reads have an `HP` tag, and
[grouping](/docs/user_guides/alignments_track#grouping-reads) by it gives each
haplotype its own section, and untagged reads one more. The
[phased trio tutorial](/docs/tutorials/analyze_trio) covers phased haplotypes
end to end.

To reproduce the figure below:

1. Open the
   [hg19 demo](https://jbrowse.org/code/jb2/main/?config=test_data/config_demo.json&assembly=hg19)
   at `1:63,005,000-63,008,000`.
2. Open **HG002 BAM ultralong nanopore+whatshap** and **HG002 GIAB consensus SV
   (VCF)**.
3. Pick **Group by → Tag...** in the reads' track menu and enter `HP`.

<Figure caption="A heterozygous deletion in GIAB HG002 nanopore reads grouped by HP tag. Only haplotype 2's reads have the gap." src="/img/smalldel.png" />

## Working with large SVs

The pileup, per-read arcs and read cloud load only once the view is zoomed in
far enough, so a very large SV does not fit in one pileup. For large or
inter-chromosomal SVs:

- Survey the region with a BigWig coverage track, or a
  [multi-quantitative track](/docs/user_guides/quantitative_track) for tumor
  against normal. It loads at any scale.
- Load the callset as a variant track, and click a call for its details.
- Open the [breakpoints themselves](#opening-both-breakends). Each panel is a
  local window, so the distance between them does not matter.
- Triage the whole genome in the SV inspector.

<Figure caption="Tumor (red) and normal (blue) whole-genome coverage as a multi-quantitative track." src="/img/cnv.png" />

## Whole-genome assembly comparison

With a de novo assembly of the sample, align it to the reference with
[minimap2](https://github.com/lh3/minimap2) and load the PAF as a
[synteny track](/docs/tutorials/synteny_visualization). Rearrangements appear as
off-diagonal blocks in the [dotplot view](/docs/user_guides/dotplot_view), and
dragging over one opens a base-level
[linear synteny view](/docs/user_guides/linear_synteny_view). The
[C-GIAB tutorial](/docs/tutorials/sv_visualization_cgiab) does this with the
HG008 phased tumor assembly.

## Summary

| Display / setting                    | How to enable                   | Best for                                           |
| ------------------------------------ | ------------------------------- | -------------------------------------------------- |
| Pileup (default)                     | Default lower panel             | Base-level detail, individual reads                |
| Color by insert size and orientation | Color by in track menu          | Long, short and abnormally oriented pairs          |
| Per-read arcs                        | Read connections in track menu  | Overview of long-range connections                 |
| SV channels                          | Presets in track menu           | One band per kind of SV evidence, with arcs        |
| Read cloud                           | Read connections in track menu  | Counting discordant pairs, orientation per read    |
| Linear read vs ref...                | Launch in a read's click menu   | Complex alignment of a single long read            |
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
    The band is `median ± 3·1.4826·MAD`, widened where needed to reach half and
    twice the median. `mean ± 3σ` would fail here: the long right tail of large
    inserts inflates the standard deviation and pushes the lower bound below
    zero, where no short insert is ever flagged.

[^insertion-split]:
    When 50 or more read bases lie between its two pieces and the pieces overlap
    on the reference, or leave a gap there, by at most half that many bases.

[^placed]:
    An end is placed at mapping quality above 0. A split read counts when two
    pieces next to each other along the read are placed and join. A discordant
    read counts unless its `MQ` tag puts the mate at 0; an unmapped mate counts.
