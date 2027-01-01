HPRC release 2 graph, indexed for JBrowse 2
===========================================

These files are a redistribution, not original data. They are tabix-indexed BED
projections of a graph published by the Human Pangenome Reference Consortium,
and walk files of its haplotypes' paths, built so that JBrowse can query a
locus without downloading the graph.

The hprc-v2.*-mc-grch38.* files below are that set, with
hprc-v2.1-mc-chm13.CHM13.walks.gz from the release's CHM13-referenced graph.
This prefix also serves two other demos' files, which have their own
provenance: hprc_cfhr_*.genes.gff3.gz is eight haplotypes' CAT annotation from
HPRC, which the walk lanes draw as each haplotype's gene row;
hprc_abca7_trgt.vcf.gz is PacBio's
TRGT genotypes at the ABCA7 VNTR (Zenodo 8329210) that
build_hprc_abca7_trgt.sh writes, hprc_curated_vntrs.bed is a hand-written
repeat track, hprc_kiv2_copies.vcf and hprc_kiv2_copies_all.vcf.gz its KIV-2
array's copies (all below), and hprc2_pclai_chr1.bed.gz is a chr1 slice
nothing in the repo reads any more.

Source
------

  https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/
    release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.sv.gfa.gz

  841,185,082 bytes. The SV-resolution projection of the release 2.1
  Minigraph-Cactus graph, 464 haplotypes on a GRCh38 backbone. It comes from
  the graph's minigraph stage, so every segment carries rGFA tags (SN/SO/SR),
  which is what makes these coordinate projections possible. Release 2.1 is
  the build whose gbz-base database HPRC also publishes, so the two describe
  the same assemblies at the same locus — but not with the same ids. The
  segment ids here are the minigraph stage's (sNNNNNN, 1..759,223); a cut from
  the gbz-base database carries the base-level graph's own integer node ids,
  which run to nine figures. Neither converts to the other.

  Everything JBrowse serves reads 2.1 as of 2026-09-16, the multiple
  alignment included. The release 2.0 projections were removed on 2026-10-04.

  HPRC data is released under CC0. See
  https://github.com/human-pangenomics/hpp_pangenome_resources for the release
  itself and its terms.

Files
-----

  hprc-v2.1-mc-grch38.anchored.graph.bed.gz{,.tbi}
                                             what the graph track reads, in
                                             gfa-to-tabix's format 2: nodes and
                                             links in one file, each filed under
                                             the reference interval its bubble
                                             hangs from, so one query cuts a
                                             region whole. gfa-to-tabix files
                                             the 22,501-node bubble at
                                             chr1:2.65 Mb on its own
                                             coordinates (--max-component,
                                             default 10,000).

  hprc-v2.1-mc-grch38.graph.bed.gz{,.tbi}    the contig layout of the same
                                             graph, which gfa-to-tabix alleles
                                             reads: 759,223 segments

  hprc-v2.1-mc-grch38.fold10000.graph.bed.gz{,.tbi}
                                             the graph with variants under 10 kb
                                             folded into the reference, anchored
                                             like the fine file: 24,928
                                             segments, 35,074 links

  hprc-v2.1-mc-grch38.joined.fold10000.graph.bed.gz (+ .tbi)
      the coarse tier the configs read since 2026-12-22, folded by
      gfa-to-tabix 6.4.1. It keeps a change of 10 kb or more that runs
      through several smaller alleles, which the .fold10000 file loses.
      hprc-v2.1-mc-grch38.joined.fold10000.README.txt beside it has the source,
      command and checksums

  The three .graph.bed.gz files replaced format 1 segs/links pairs on
  2026-10-28, built with gfa-to-tabix 2.0.0 by the commands below.

  hprc-v2.1-mc-grch38.bubbles.bed.gz{,.tbi}  gfatools bubble output,
                                             129,611 bubbles

  hprc-v2.1-mc-grch38.haplotype-index.f3.db
                                             the companion gbz-base index
                                             (5.09 GB, format 3) that names
                                             the walks read from HPRC's
                                             published hprc-v2.1-mc-grch38.gbz.db,
                                             which stores no map from a GBWT
                                             position back to a sample; built
                                             with gbz-haplotype-index 0.3.0,
                                             whose docs give the command.
                                             Its anchors sit every 131 kb along
                                             GRCh38 and CHM13, so a window for
                                             a chosen set of lanes walks those
                                             haplotypes from the anchor before
                                             it. Its 0.47 GB overview, which
                                             summarizes every haplotype per
                                             4 kb bin, is no longer drawn: the
                                             graph plugin retired it in 6.0.
                                             It replaces the format 2
                                             hprc-v2.1-mc-grch38.haplotype-index.anchored.db
                                             (7.87 GB), which @gmod/gbz-base 7
                                             no longer reads.

  hprc-v2.1-mc-grch38.kiv2.eight-haplotypes.gfa
                                             the KIV-2 bubble
                                             (chr6:160,616,002-160,646,753)
                                             cut from the gbz.db and the
                                             companion by gbz-base-query --keep
                                             for eight haplotypes: 15,808
                                             nodes, the
                                             GRCh38 walk and eight named W
                                             lines. The command is the one for
                                             hprc_kiv2_copies_all below, with
                                             --keep for each of HG00097#1,
                                             HG00099#1, HG00128#1, HG00133#1,
                                             HG01109#1, HG01123#1, HG01960#1
                                             and HG02055#1 in place of
                                             --haplotypes all

  hprc-v2.1-mc-grch38.summary.bed.gz{,.csi}  the MAF summary, by
                                             scripts/build_hprc_maf_summary.sh
                                             over the v2.1 MAF, in one
                                             streaming pass. 396,363 rows, 464
                                             haplotypes, all 195 contigs. This
                                             is the one this repo's
                                             test_data/hprc_maf_summary.json
                                             reads

  Stable names are PanSN (GRCh38#0#chr1), so a JBrowse track on an ordinary
  hg38 assembly needs assemblyNameToPanSN: { "hg38": "GRCh38" }, and one on
  T2T-CHM13 needs { "hs1": "CHM13" } beside it. That covers the graph files,
  the tier and bubbles. The alleles file is the exception: its rows
  carry the reference's own refNames (chr1), since gfa-to-tabix alleles drops
  the prefix, so its track takes a plain BedTabixAdapter with no mapping.

How they were built
-------------------

  wget <source URL above>

  # the anchored and contig layouts, via gfa-to-tabix
  # (https://github.com/GMOD/gfa-to-tabix)
  gfa-to-tabix hprc-v2.1-mc-grch38.sv.gfa.gz -o hprc-v2.1-mc-grch38.anchored
  gfa-to-tabix hprc-v2.1-mc-grch38.sv.gfa.gz --layout contig \
    -o hprc-v2.1-mc-grch38

  # bubbles
  gzip -dc hprc-v2.1-mc-grch38.sv.gfa.gz | gfatools bubble - \
    | sort -k1,1 -k2,2n | bgzip > hprc-v2.1-mc-grch38.bubbles.bed.gz
  tabix -p bed hprc-v2.1-mc-grch38.bubbles.bed.gz

  # the coarse tier
  gfa-to-tabix fold hprc-v2.1-mc-grch38.sv.gfa.gz --below 10000 \
    -o hprc-v2.1-mc-grch38.fold10000

  # alleles
  gfa-to-tabix alleles hprc-v2.1-mc-grch38

  gfatools: https://github.com/lh3/gfatools
  Built 2026-09-06 with gfatools 0.5-r296 from git HEAD.

  The allele file is derived from the two above and needs no graph: plain awk,
  20 seconds. Each row carries a CIGAR against the reference span it replaces,
  so an AlignmentsTrack reading the BED draws each insertion at its real size
  rather than as a 1 bp box. Read `firstSeenIn`/`discoveryRank` as the first
  haplotype to contribute an allele - minigraph collapses, so it is discovery
  order, never carriage. Walks that reach no link back to the backbone are
  dropped rather than guessed at.

Using them
----------

  https://jbrowse.org/jb2/docs/tutorials/pangenome_prepare_graph/

  GfaTabixAdapter takes the shared prefix (no suffix), with "format": 2 for
  the .graph.bed.gz file:
    https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38
  MinigraphBubbleAdapter takes the bubbles file directly:
    https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.bubbles.bed.gz

One gotcha worth recording: gfatools counts paths through a bubble
combinatorially and clamps the count at 2147483647 rather than overflowing. 414
of the 129,611 bubbles sit at that value, where it means "more than I can
count", not a measurement.


Haplotype walks
---------------

  hprc-v2.1-mc-grch38.gapmarks.GRCh38.walks.gz    1,581,612,664 bytes
  hprc-v2.1-mc-grch38.gapmarks.GRCh38.walks.gz.idx        15,977

  The GRCh38 walk file the jb2hubs pangenome configs and the walk tracks
  below read since 2026-12-25, by gfa-to-tabix 6.8.0 --walks --gaps. A run of
  N in an assembly is a gap, and Minigraph-Cactus keeps it as sequence. This
  file ends a walk at each run of 10 N or more, starts it again past the run
  and marks the break as a gap (nBp:i:), so a viewer doesn't draw the
  reference across it as deleted. A viewer from before 2026-12-25 ignores the
  mark and does. 19,934,361 pieces, 1,798,528 departure records in 3,814,568
  rows, 97,241,834 lines in 159,527 units; 1,698 paths visit no GRCh38 node
  and have no row; 1,963 steps on a run of N are left out, with 280,243 bp in
  them that are not N. verify7 passed. Built on lambda from HPRC's
  hprc-v2.1-mc-grch38.gfa.gz, with the runs of N listed from the unclipped
  hprc-v2.1-mc-grch38.full.gfa.gz, both in the release directory above:

    gfa-to-tabix gaps hprc-v2.1-mc-grch38.full.gfa.gz -o gaps.bed
    gfa-to-tabix hprc-v2.1-mc-grch38.gfa.gz --walks --refs GRCh38 \
      --gaps gaps.bed -o hprc-v2.1-mc-grch38.gapmarks
                                                     # 1:06:54, 7.4 GiB peak

  hprc-v2.1-mc-chm13.gapmarks.CHM13.walks.gz     1,785,709,268 bytes
  hprc-v2.1-mc-chm13.gapmarks.CHM13.walks.gz.idx         1,714

  The same for T2T-CHM13, from HPRC's CHM13-referenced graph, by gfa-to-tabix
  6.8.1: the walk file that the hs1 track of
  test_data/graphgenomeview/hprc.json reads. 20,238,852 pieces, 1,751,422
  departure records in 3,744,199 rows, 111,415,826 lines in 155,561 units;
  3,312 paths visit no CHM13 node and have no row; 2,461 steps on a run of N
  are left out, with 406,675 bp in them that are not N. verify7 passed. Every
  path takes the steps it takes in the -f8 file below, at the same places on
  its contig, except at the runs of N. Built on lambda from HPRC's
  hprc-v2.1-mc-chm13.gfa.gz, with the runs of N listed from the unclipped
  hprc-v2.1-mc-chm13.full.gfa.gz, both in the directory hprc-v2.1-mc-chm13
  beside the release directory above:

    gfa-to-tabix gaps hprc-v2.1-mc-chm13.full.gfa.gz -o gaps.bed
                                                     # 42:53, 2.8 GiB peak
    gfa-to-tabix hprc-v2.1-mc-chm13.gfa.gz --walks --refs CHM13 \
      --gaps gaps.bed -o hprc-v2.1-mc-chm13.gapmarks
                                                     # 1:52:01, 8.8 GiB peak,
                                                     #   beside another job

  hprc-v2.1-mc-chm13.gapmarks.CHM13.walks.gz.confirmed.paths.events.gz
                                                     32,767,542 bytes
  hprc-v2.1-mc-chm13.gapmarks.CHM13.walks.gz.confirmed.paths.events.gz.idx
                                                          1,531

  The path of every haplotype in the file above without its changes under
  1,000 bp, from which a viewer draws the haplotypes over a whole chromosome,
  and with them the largest changes that the raw VCF of the same graph
  (hprc-v2.1-mc-chm13.raw.vcf.gz) confirms by size: 924 of 5,462 candidate
  marks, 5,803 event rows. The VCF confirms the event rows only: the paths are
  as the walk file has them. Made on 2026-12-28 with gfa-to-tabix 6.9.0's
  `events` and the steps of GMOD/gfa-to-tabix
  docs/walks-container/checks/events-marks/confirm.sh.

  hprc-v2.1-mc-grch38.gapmarks.GRCh38.walks.gz.confirmed.events.gz
                                                        189,871 bytes
  hprc-v2.1-mc-grch38.gapmarks.GRCh38.walks.gz.confirmed.events.gz.idx
                                                         15,030

  The confirmed events the walk-event marks are drawn from, remade from the
  file above on 2026-12-25 (GMOD/gfa-to-tabix
  docs/walks-container/checks/events-marks/confirm.sh, against the raw VCF):
  645 of 2,068 candidate marks, 4,785 event rows. The list made from the -f8
  file held a 3.6 Mb deletion in NA18879#1 at chr16:30.31-33.91 Mb, which is a
  gap in that assembly; this one has no row for it.

  hprc-v2.1-mc-grch38.gapmarks.GRCh38.walks.gz.confirmed.paths.events.gz
                                                     22,700,652 bytes
  hprc-v2.1-mc-grch38.gapmarks.GRCh38.walks.gz.confirmed.paths.events.gz.idx
                                                         15,474

  The same confirmed events, 645 marks and 4,785 event rows, and with them the
  path of every haplotype without its changes under 1,000 bp. A viewer draws
  the haplotypes over a whole chromosome from it. The VCF confirms the event
  rows only: the paths are as the walk file has them. Made on 2026-12-28 from
  hprc-v2.1-mc-grch38.gapmarks.GRCh38.walks.gz with gfa-to-tabix 6.9.0's
  `events` and the steps of confirm.sh. GMOD/gfa-to-tabix
  docs/events-format.md describes the format.

  hprc-v2.1-mc-grch38.gapmarks.GRCh38.moved-copies.v1.bed.gz
                                                        199,806 bytes

  Stretches of GRCh38 that the graph has some haplotypes skip although their
  own contigs have them near by, turned round or further on, each with the
  names of those haplotypes: 67,188 names at 3,110 stretches. Read from the
  walks alone, each of them looks like a deletion. A viewer that reads this
  list beside the walk file above says that the haplotype skips the stretch.
  Haplotypes of which it can't be told, such as at a gap in the assembly, are
  named too. Made on 2026-12-27 from the walk file and HPRC's assemblies, with
  the scripts in GMOD/jb2hubs website/pangenome-config/movedCopies/.
  GMOD/gfa-to-tabix docs/moved-copies.md describes the format. The list has no
  index: a reader takes it whole.

  hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz           1,580,961,534 bytes
  hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz.idx               8,149
  hprc-v2.1-mc-chm13-f8.CHM13.walks.gz             1,784,716,865
  hprc-v2.1-mc-chm13-f8.CHM13.walks.gz.idx                   926

  The jb2hubs configs, the walk tracks below and hprc.json's hs1 track read
  these until 2026-12-25, when they moved to the files above. Every
  haplotype's path through a base-level v2.1 graph in walk format 8
  (gfa-to-tabix 5.0.0, docs/walks-format.md there), one file per reference
  with its directory in the .idx beside it, built and hosted on 2026-11-15.
  graph-walks' release check passed 28 of 28 windows on each hosted file, at
  7.0.0 and again at 8.0.1. The GRCh38 file comes from the GRCh38-referenced
  graph and the CHM13 file from HPRC's CHM13-referenced one
  (hprc-v2.1-mc-chm13, in the directory beside the release directory above),
  so each reference passes none of its graph's nodes twice and the header's
  revisited:i:0 holds: every position and departure in the file is the
  graph's own, not a placement choice.

  The names without -f8, hprc-v2.1-mc-grch38.GRCh38.walks.gz and
  hprc-v2.1-mc-chm13.CHM13.walks.gz with their .idx, have held the same
  bytes since 2026-11-19, so a config that names either reads format 8.
  The graph plugin reads format 8 from 10.0.0, and no other walk format.

  A file is a series of gzip units: a header, then per reference sequence a
  unit per 64 kb tile, its departure records in blocks of 64 kb to 32 Mb,
  each record in every block its stretch covers, and a table of the units'
  byte ranges; the .idx gives the byte range of the header and of each
  table. A tile holds the reference's path through it once, each distinct
  route a haplotype takes off that path once, and each haplotype's piece as
  the list of routes it takes. A departure record gives each place a path
  leaves the reference and rejoins it in another piece, with the bp of its
  own sequence between and the part of it the graph lacks. A graph track
  reads the directory, then the tiles and departure blocks over a window by
  range request, and decodes only the haplotypes it is asked for. Tiles too
  costly to read whole, mostly repeat arrays, keep a summary row per
  costliest haplotype, its outline in a blocks unit and its steps in a
  detail unit, which the graph track loads on request.

  The hprc_v2_1_walk_lanes track draws haplotype lanes from the GRCh38 file:
  it aligns each haplotype's walk to the reference's, and each lane to the
  next, on the nodes both visit, with no base compared. It reads no gbz.db
  and no haplotype index. Its walksUri names the file by its prefix,
  hprc-v2.1-mc-grch38.gapmarks.GRCh38, and the plugin resolves
  <prefix>.walks.gz and its .idx; defaultHaplotypes names the lanes it draws
  unless the haplotype menu says otherwise.

  GRCh38: 19,933,602 pieces, 1,797,769 departure records in 3,813,809 rows,
  97,238,772 lines in 159,499 units; 1,698 paths visit no GRCh38 node and
  have no row.
  CHM13: 20,237,742 pieces, 1,750,312 departure records in 3,743,089 rows,
  111,402,570 lines in 155,499 units; 3,312 paths have no row.

  Built on ada with gfa-to-tabix at commit 9e46a46, whose walk files the
  released 5.0.0 writes byte for byte, from the GFAs vg convert -f wrote
  from HPRC's hprc-v2.1-mc-grch38.gbz and hprc-v2.1-mc-chm13.gbz, so node
  ids match each GBZ, and the GRCh38 file's match the gbz.db:

    gfa-to-tabix grch38.gfa --walks --refs GRCh38 -o hprc-v2.1-mc-grch38
                                                     # 1:08:10, 7.3 GiB peak
    gfa-to-tabix chm13.gfa --walks --refs CHM13 -o hprc-v2.1-mc-chm13
                                                     # 1:05:10, 8.6 GiB peak

  The defaults --tile 65536 and --stay 311 apply.

  hprc-v2.1-mc-grch38-chr6-sequences-f8.GRCh38.walks.gz    145,319,431 bytes
  hprc-v2.1-mc-grch38-chr6-sequences-f8.GRCh38.walks.gz.idx        198

  The GRCh38 file's chr6 alone, with --sequences, so each node carries its
  bases: ggtubemap's README figures read it to print them. Walk format 8,
  hosted on 2026-11-15; the name without -f8 has held the same bytes since
  2026-11-20. 1,207 paths, 1,196,638 pieces, 105,024 departure records in
  212,158 rows, 6,783,531 lines in 7,362 units; verify7 passed, and the
  released gfa-to-tabix 5.0.0 binary writes the same bytes.

  Built on ada from the chr6 component of HPRC's hprc-v2.1-mc-grch38.gbz,
  so node ids match the GBZ and the genome-wide file:

    vg chunk -x hprc-v2.1-mc-grch38.gbz --gbz --contig chr6 -b chunk  # vg 1.76.1
    vg convert -f chunk_0_chr6.gbz > chr6.gfa
    gfa-to-tabix chr6.gfa --walks --sequences --refs GRCh38 \
      -o hprc-v2.1-mc-grch38-chr6-sequences-f8          # 3:26, 1.8 GiB peak

  hprc-v2.1-mc-grch38-f7.GRCh38.walks.gz           1,562,313,167 bytes
  hprc-v2.1-mc-grch38-f7.GRCh38.walks.gz.idx               8,109
  hprc-v2.1-mc-chm13-f7.CHM13.walks.gz             1,760,248,336
  hprc-v2.1-mc-chm13-f7.CHM13.walks.gz.idx                   886
  hprc-v2.1-mc-grch38-chr6-sequences-f7.GRCh38.walks.gz    143,825,614
  hprc-v2.1-mc-grch38-chr6-sequences-f7.GRCh38.walks.gz.idx        161

  Still hosted and read by no config: the walk format 7 set (gfa-to-tabix
  4.0.0) that the names without a suffix held from 2026-11-08 until the
  format 8 bytes replaced them. A graph plugin from 9.0.0 to before 10.0.0
  reads format 7 only, so a session that pins one of those reads these
  files by their -f7 names.

  hprc-v2.1-mc-grch38-f5s.GRCh38.walks.bed.gz      1,550,816,162 bytes
  hprc-v2.1-mc-grch38-f5s.GRCh38.walks.bed.gz.tbi    1,332,701
  hprc-v2.1-mc-grch38-f5s.CHM13.walks.bed.gz       1,463,176,959
  hprc-v2.1-mc-grch38-f5s.CHM13.walks.bed.gz.tbi     1,010,636

  Still hosted, read by no config since 2026-11-08, and slated for deletion:
  the walk format 5 set the configs read before the format 7 files, kept for
  sessions saved before the swap. These open only in a plugin before 9.0.0.
  Both files come from the GRCh38-referenced graph, bgzip + Tabix BED filed
  under 64 kb chunks, with skip rows, one per haplotype and chunk that its
  deletion jumps over (ADR 0006 in gfa-to-tabix): 24,795 on GRCh38 and 86,958
  on CHM13. Built 2026-10-28 with gfa-to-tabix 2.0.0 from
  hprc-v2.1-mc-grch38.gbz (2:25:03, 13.1 GB RSS):

    vg convert -f hprc-v2.1-mc-grch38.gbz | pigz > hprc-v2.1-mc-grch38.W.gfa.gz
                                                       # vg 1.76.1, 17 min, 90 GB
    gfa-to-tabix hprc-v2.1-mc-grch38.W.gfa.gz --walks --refs GRCh38,CHM13 \
      -o hprc-v2.1-mc-grch38-f5s

  The -f5 set was retired on 2026-10-30 (see Retired files below), and the
  -f3 set (gfa-to-tabix 1.1.0) is gone too. The format 1 and format 2 sets
  (gfa-to-tabix 0.4.0 to 1.0.0) were removed on 2026-10-16. The jb2bench
  traces that measured them keep their numbers.


Two haplotypes at C4, aligned two ways
--------------------------------------

  hprc_c4_walks.pif.gz{,.csi}
  hprc_c4_minimap2.pif.gz{,.csi}

  HG00235#2 and HG03050#2 against GRCh38 at chr6:31.94-32.09 Mb, built
  2027-01-01 by scripts/build_hprc_c4_rows.sh for pangenome_prepare_graph.md.
  The first is read from the release 2.1 graph's walks, which pair C4A and C4B
  with the wrong copies. The second is minimap2 2.24 (-c --eqx -x asm20
  --secondary=no) on the same stretch of HPRC's release 2 assemblies.


RepeatMasker alignments
-----------------------

  repeatmasker/assembly-repeats.json
  repeatmasker/<sample>_<haplotype>.rmsk.bed.gz{,.csi}

  HPRC release 2's own RepeatMasker alignments for eleven haplotypes:
  HG00097#1, HG00099#1, HG00128#2, HG00133#1, HG00642#2, HG01074#2,
  HG01109#1, HG01109#2, HG01123#1, HG03225#1 and HG03486#1. Each is a
  bgzipped BED4 with a CSI index, one row per alignment line of the
  assembly's RepeatMasker .out: contig, 0-based start, end, and the name as
  family#class (SVA_F#Retroposon/SVA), on the contigs as the walk files name
  them (HG00642#2#CM086618.1). The .out header lines, which recur through
  some files, are left out. assembly-repeats.json names each haplotype's
  assembly accession and its two files.

  The hprc_v2_1_walks track reads it as assemblyRepeatsLocation. With the
  graph plugin's "Repeat names" setting on (it is off by default), a
  collapsed site is named by the family whose alignments cover more than
  half of one carrier haplotype's own sequence there.

  Source: each assembly's RepeatMasker .out as HPRC's
  repeat_masker_out_hprc_r2_v1.0.index.csv lists it (from the
  hprc_intermediate_assembly repo, data_tables/annotation/repeat_masker/),
  under s3://human-pangenomics/working/HPRC/<sample>/assemblies/release2/
  annotation/repeat_masker/.
  A haplotype is listed only where the bases its walk states at a chr6
  departure equal its assembly's FASTA there and differ at planted shifts,
  and every walk contig its assembly names is in the .out at the
  assembly's length.
  Built on 2026-11-30 by the graph plugin's scripts/build-assembly-repeats.ts.

Retired files
-------------

  Nothing live read these, so on 2026-10-30 they moved to
  s3://jbrowse.org/archive/demos/hprc/ in the S3 Deep Archive storage class,
  where a restore takes hours.

  hprc-v2.1-mc-grch38{,.anchored,.fold10000}.{segs,links}.bed.gz{,.tbi}
                                             the format 1 pairs the
                                             .graph.bed.gz files replaced
  hprc-v2.1-mc-grch38.ref.{segs,links}.bed.gz{,.tbi}
                                             the contig pair's rows under
                                             GRCh38's sequences only, which no
                                             config read
  hprc-v2.1-mc-grch38-f5.{GRCh38,CHM13}.walks.bed.gz{,.tbi}
                                             the walk set -f5s replaced

Curated VNTRs
-------------

  hprc_curated_vntrs.bed (the copy in demos/hprc is the source) names tandem
  repeat arrays too long for TRF catalogues, which stop near a 2 kb period:
  chrom, start, end, name, unit. The graph plugin calls a bubble a repeat array
  only where the session's repeat track has one, and walk rows tile by the
  unit. One row so far: the LPA KIV-2 array, chr6:160,616,003-160,646,753 with a
  5,548 bp kringle unit, bounded by the flanks copycount.mjs maps.

  hprc_kiv2_copies.vcf states every copy of that array in GRCh38 and the eight
  haplotypes of hprc-v2.1-mc-grch38.kiv2.eight-haplotypes.gfa, as one VCF 4.5
  <CNV:TR> record: each allele's runs of one unit in RN/RUS/RUC/RB, each copy's
  length in RUB, and a phased GT per sample, GRCh38 a sample of its own.
  jbrowse-components' scripts/tandem-repeat-vcf.mjs wrote it from that GFA and
  the KIV-2 row above:

    node scripts/tandem-repeat-vcf.mjs \
      hprc-v2.1-mc-grch38.kiv2.eight-haplotypes.gfa \
      --bed hprc_curated_vntrs.bed --name KIV-2 --unit-names KIV-2A,KIV-2B \
      > hprc_kiv2_copies.vcf

  At its 1% divergence the 138 copies form two units about 2.3% apart. They
  are KIV-2A and KIV-2B: given one copy's exons, --sites finds them differing
  only at exon 1's positions 14, 41 and 86, the sites that define KIV-2B, and
  --unit-names writes those names into RUNAME, a non-spec field beside RUS.
  Clicking the record opens its Tandem repeat card in the feature details,
  which draws each copy in its unit's color.

  hprc_samples.tsv is the samplesTsvLocation of both KIV-2 tracks and of the
  walk-lane graph track, whose walk rows Group by… splits: one row per
  sample of the records (name, population, superpopulation, sex), from HPRC's
  release 2 sample table and the 1000 Genomes superpopulation codes, written
  by scripts/build_hprc_samples.sh, which also prints the KIV-2B counts by
  superpopulation.

  hprc_kiv2_copies_all.vcf.gz{,.tbi} is the same record over every haplotype,
  from a cut of all 465 walks through the array (21,721 nodes):

    node node_modules/@gmod/gbz-base/bin/query.js \
      https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.gbz.db \
      --haplotype-index https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.haplotype-index.anchored.db \
      --sample GRCh38 --contig chr6 --interval 160616002..160646753 \
      --context 1000 --snarls --haplotypes all --limit 100000 --resolve \
      --format gfa > kiv2_all.gfa
    node scripts/tandem-repeat-vcf.mjs kiv2_all.gfa \
      --bed hprc_curated_vntrs.bed --name KIV-2 --unit-names KIV-2A,KIV-2B \
      > hprc_kiv2_copies_all.vcf
    bgzip hprc_kiv2_copies_all.vcf && tabix hprc_kiv2_copies_all.vcf.gz

  The script leaves out NA18983#1, whose walk reaches one flank, so 464 arrays
  remain, holding 8,951 copies in two units. In seven, the array start had
  mutated at a copy boundary, and the script split those 11-17 kb stretches
  into 5.5 kb copies by probes from further into the unit.
