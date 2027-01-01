Five Escherichia coli strains as two pangenome graphs, for JBrowse 2
====================================================================

K12, Sakai, CFT073, NCTC86 and IAI39, one chromosome each, as assemblies with
their RefSeq genes, and the tracks of two graphs of them. The same five
sequences went into both.

  pggb graph (ecoli_pggb*)      scripts/build_ecoli_pangenome_graph.sh
                                https://jbrowse.org/jb2/docs/tutorials/pangenome_ecoli
  Minigraph-Cactus graph        scripts/build_ecoli_pangenome_cactus.sh
  (ecoli_cactus*, cactus/)      https://jbrowse.org/jb2/docs/tutorials/pangenome_cactus

Both scripts are in https://github.com/GMOD/jbrowse-components and list the
accessions.

The minigraph track
-------------------

config.json's minigraph track reads ecoli_minigraph.parted.K12.walks.gz
(+ .idx), each strain's route through a minigraph graph of the same five
sequences, written by scripts/build_ecoli_pangenome_graph.sh with gfa-to-tabix
6.8.1. It states a break wherever one alignment of a strain ends and another
starts. ecoli_minigraph.K12.walks.gz is the same by 6.2.0, where two that touch
have no break between them. ecoli_minigraph.graph.bed.gz (+ .tbi) lists that
graph's nodes and links by their place on K12.

  ecoli_minigraph.parted.K12.walks.gz.paths.events.gz
      (+ .idx) 6,171 and 128 bytes. Each strain's path in
      ecoli_minigraph.parted.K12.walks.gz
      without its changes under 1,000 bp, by gfa-to-tabix 6.9.0 events, from
      which a viewer draws the paths over a whole chromosome. The single changes
      that events lists are left out, since nothing outside the graph confirms
      them, and nor does anything the paths. Made on 2026-12-28;
      GMOD/gfa-to-tabix docs/events-format.md describes it

The pggb graph's tracks
-----------------------

  ecoli_pggb.K12.walks.gz (+ .idx)          each strain's route through the graph
  ecoli_pggb.graph.bed.gz (+ .tbi)          its nodes and links by their place on
                                            K12
  ecoli_pggb.joined.fold50.graph.bed.gz (+ .tbi)
                                            the graph with variants under 50 bp
                                            folded, for zoomed-out views, by
                                            gfa-to-tabix fold --below 50
  ecoli_pggb.fold50.graph.bed.gz (+ .tbi)   the same by an earlier version, which
                                            no track in config.json reads

Files in cactus/
----------------

One run of build_ecoli_pangenome_cactus.sh with cactus v4.0.0, 2026-12-22. They
belong together: the graph, its variants and its rows are of one build. The
ecoli_cactus* files beside config.json are of an earlier build, which no track
in config.json opens; they stay for saved sessions that name them.

  ecoli_cactus_ava.pif.gz (+ .csi)          halSynteny blocks of every pair
  ecoli_cactus.split.vcf.gz (+ .csi)        variants on K12, one allele per
                                            record: the next file through
                                            bcftools norm -f K12.fa -m -any
  ecoli_cactus.wave.vcf.gz (+ .csi)         the same as cactus writes them
  ecoli_cactus.K12.walks.gz (+ .idx)        each strain's route through the graph
  ecoli_cactus.K12.walks.gz.paths.events.gz
      (+ .idx) 21,151 and 130 bytes. Each strain's path in
      ecoli_cactus.K12.walks.gz
      without its changes under 1,000 bp, by gfa-to-tabix 6.9.0 events, from
      which a viewer draws the paths over a whole chromosome. The single changes
      that events lists are left out, since nothing outside the graph confirms
      them, and nor does anything the paths. Made on 2026-12-28;
      GMOD/gfa-to-tabix docs/events-format.md describes it
  ecoli_cactus.fold1000.graph.bed.gz (+ .tbi)
                                            the graph with variants under 1,000 bp
                                            folded, for zoomed-out views
  ecoli_cactus.fold50.graph.bed.gz (+ .tbi) the same under 50 bp, which the
                                            2026-12-22 website still names
  ecoli_cactus_depth.bw                     odgi depth in 500 bp windows of K12
  ecoli_cactus_kta004.bam (+ .bai)          150,000 read pairs of KTa004
                                            (DRR063408) mapped with vg giraffe
                                            and placed on K12
