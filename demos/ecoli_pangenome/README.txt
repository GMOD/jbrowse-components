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

Files in cactus/
----------------

One run of build_ecoli_pangenome_cactus.sh with cactus v4.0.0, 2026-12-22. They
belong together: the graph, its variants and its rows are of one build. The
ecoli_cactus* files beside config.json are of an earlier build.

  ecoli_cactus_ava.pif.gz (+ .csi)          halSynteny blocks of every pair
  ecoli_cactus.wave.vcf.gz (+ .csi)         variants on K12
  ecoli_cactus.K12.walks.gz (+ .idx)        each strain's route through the graph
  ecoli_cactus.fold50.graph.bed.gz (+ .tbi) the graph with variants under 50 bp
                                            folded, for zoomed-out views
  ecoli_cactus_depth.bw                     odgi depth in 500 bp windows of K12
  ecoli_cactus_kta004.bam (+ .bai)          150,000 read pairs of KTa004
                                            (DRR063408) mapped with vg giraffe
                                            and placed on K12

Tracks to remove
----------------

The 2026-12-22 config added tracks under new trackIds and changed none, so that
the website published before it kept working. Once the website with the rewritten
pangenome_cactus and pangenome_ecoli pages is deployed, remove from config.json:

  trackId                   replaced by
  ecoli_pggb_ava            ecoli_pggb_rows (the same file)
  ecoli_cactus_ava          ecoli_cactus_rows
  ecoli_cactus_variants     ecoli_cactus_variants_50bp
  ecoli_cactus_segments     ecoli_cactus_graph
  ecoli_cactus_depth        ecoli_strains_by_builder
  ecoli_cactus_pav          nothing
  ecoli_cactus_maf          nothing

and set defaultSession to a K12 view at chr:353,001-380,500 with
ecoli_cactus_rows.
