---
status: Accepted
summary: "A secondary alignment (flag 0x100) stays drawn and counted, and the pileup marks it: a pale blue-grey tint under the plain fill and rows below every primary and supplementary read. The coverage tooltip names the secondary share. No setting"
---

# ADR-291: A secondary alignment draws as one

## Status

Accepted (2026-11-29). Colin picked the tint and the row order from spike
renders at three loci on 2026-11-27, and a cap and line in the coverage band
with them. The coverage marks were cut at review for their size, and he
declined a smaller cap from renders on 2026-11-29. Answers the
call [ADR-288](adr-288-the-junctions-band-counts-a-deletion-the-reads-carry-as-a-gap.md)'s
Consequences left open.

## Context

- **The display drew and counted a secondary alignment exactly like a read's
  main placement.** The default `filter` drops unmapped, QC-failed and
  duplicate reads and keeps the rest, so a record with flag `0x100` took a
  pileup row and a unit of coverage.
- **Where a file has them, that misled.** HG002 ONT (minimap2):
  - chr17:43,250,000-43,266,000, the RNU2 tandem repeat: 972 of 1,292
    alignments are secondary. Coverage read about 800 where the primary and
    supplementary records give about 260, and the secondaries filled the
    visible rows, so the reads with the repeat's deletion lay out of view.
  - RHD, chr1:25,300,000-25,315,000: 24 of 142 are secondary, and every read
    showing the 88 bp and 650 bp insertions at the window's left edge is one.
- **How common.** Across twelve windows each: 18% of records in the HG002 ONT
  minimap2 file and 29% in an NA12878 direct-RNA minimap2 file; none in an
  HG002 HiFi pbmm2 file or an HG002 Illumina novoalign file. They are
  concentrated: most ONT windows are under 1%, two are over 40%, and about one
  10 kb stretch in eleven holds 10% or more on both minimap2 files.

## Decision

- **Keep plotting them, with no new setting.** A secondary alignment says the
  read also aligns here, which is information about the locus. A file with
  none draws and lays out exactly as before. Hiding them stays a read filter.
- **Reads.** A secondary alignment that would take the plain read fill takes
  `alignmentFill.secondary` (`#e1e6ef`, `#7c89a3` on the dark theme). A field
  that colors reads colors it as any read. It keeps the plain read's strand
  arrows and marks. The read key gains "Secondary alignment" when a visible
  region holds one, and the read hover says "Secondary alignment" under every
  color field.
- **Row order.** A lane lays out its primary and supplementary records first
  and its secondary alignments in rows below the last of them, each block in
  the order the layout already gives it: plain, a column sort, a group's lane,
  several regions, and chains, where each secondary is a chain of one
  (`chainGroupingKey`).
  - The row cap counts both blocks. The secondaries get the rows the
    primaries leave. Where the primaries fill the cap anywhere in a lane,
    every secondary in that lane goes to the overflow row, behind the "more
    rows below" line, including one far from the deep spot. A grouped lane,
    which gets a slice of the viewport, reaches that sooner than the
    ungrouped 6,000 px ceiling.
  - A single region with no secondary alignment takes the layout pass it
    always took, the interval-partitioning fast path included; one with them
    runs that same pass once per block. The multi-region and chain passes
    always split their order in two, to the same rows when one half is empty.
- **Coverage.** The bar still counts every record the filter keeps, secondary
  alignments included, and draws as before. The coverage tooltip gains a
  "Secondary" row, their count of the total, where it is above zero, and the
  `coverage` table a `secondary` column beside `forward` and `reverse`. The
  worker ships that depth as run-length arrays, empty for a file with none.
- **Unchanged:** junction counting (ADR-288 already leaves secondaries out),
  the read-connections band, feature details, the read filters, and what the
  SNP and modification colors count.

## Consequences

- A minimap2 ONT or direct-RNA view over a repeat changes by default: its
  first rows are the reads' main placements. A HiFi pbmm2 or short-read view
  measured here changes nothing.
- **The rows and the bar can disagree.** At a repeat the visible rows are
  primary reads while the bar still counts the secondaries below them, so a
  deletion in the primaries shows as a shallower dip in the bar than in the
  rows. The hover's "Secondary" row and the key are what say why.
  `samtools depth` skips secondary alignments by default, so its number is the
  bar's total minus that row.
- `AlignmentFill`, the alignments `ColorPalette` and `ReadColorCategory` gain
  required members (`reference/PLUGIN_ABI_STABILITY.md`).

## Rejected

| Option | Why |
| ------ | --- |
| Hiding secondary alignments by default (`flags.SECONDARY` `equal: false` in the default filter) | They are information about the locus: at RHD they are the only reads showing two insertions. Colin's ruling was to keep plotting them and make them obvious |
| A setting to turn the tint or the order off | The best default over a toggle. A file without secondaries is untouched, and the read filter already removes them |
| A cap over the secondaries' share of each coverage bar and a line at the depth without them, as built on `worktree-agent-abc861b22ee95ff88` | About 600 lines of source and 450 of tests for the half of the problem the rows did not cause: a worker-packed pyramid of runs, two shaders and passes, a level uniform every band layer computed per block, two theme colors, a flag on the shared band state, and edits to the MAF display, which has no secondaries. The same budget argument declined forward and reverse coverage plotted above and below one axis. |
| The cap alone, on the bar's own shader and binning: total-depth bars in the cap color under a second bar buffer of the depth without secondaries, with a "Coverage" key entry (about 130 lines, spiked 2026-11-29) | Colin declined it from renders at RNU2 and RHD: a second color in the coverage bar is likely distracting, and IGV draws no such mark. A reader shown the renders unlabelled preferred it, and read the line version as a threshold. The hover's "Secondary" row and the read key stay the cues |
| The line alone, with no cap | At the default coverage height the line read as an axis where it sat near the baseline, and the secondaries' share had no ink of its own |
| A line at the fraction of depth that is secondary | Colin's first idea. It needs a second scale on a band whose axis is depth |
| Leaving secondary alignments out of the coverage | The SNP, interbase and modification counts come from the same reads, so each would need the same cut, and the bar would then disagree with the rows a reader can scroll to |
| Placing a secondary in the first free row under the primaries it overlaps | It fills the cap better, and loses the one block a reader can scroll to and the fast path, which needs each block start-sorted |
