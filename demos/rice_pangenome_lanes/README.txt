Rice pangenome lanes (AGIS-1.0, IR64, Kasalath, PI653432), for JBrowse 2
========================================================================

The lanes the rice pangenome tutorial opens at Pup1
(https://jbrowse.org/jb2/docs/tutorials/pangenome_rice/), built by the lanes
stage of scripts/build_rice_pangenome.sh in GMOD/jbrowse-components, run with
LANES="Nipponbare IR64 Kasalath PI653432". The assemblies are the NCBI records
listed in ../rice_pangenome/README.txt.

Files
-----

  rice-agis1-minigraph.primary.lanes.pif.gz (+ .csi)
      Chromosome-to-chromosome alignments, `minimap2 -cx asm20 --eqx
      --secondary=no`, of each lane's assembly to AGIS-1.0 (PanSN name
      Nipponbare), which places the lane under the window, and to the assembly
      in the lane above, which gives the ribbons between them:
      Nipponbare-IR64, Nipponbare-Kasalath, IR64-Kasalath,
      Nipponbare-PI653432 and Kasalath-PI653432. Indexed with
      `jbrowse make-pif --csi`. Sequence names are PanSN, <name>#1#chr<N>.

  rice-agis1-minigraph.lanes.pif.gz (+ .csi)
      The same run without --secondary=no: 916 of its 31,970 records are
      minimap2's second-best matches, which draw as extra ribbons. The file
      above is this one without them. Sessions saved before 2027-01-01 read it.

  rice-agis1-minigraph.<name>.genes.gff3.gz (+ .csi), for IR64, Kasalath and
  PI653432
      AGIS-1.0's NCBI RefSeq genes (GCF_034140825.1) lifted onto the assembly
      by Liftoff, chromosome to the same chromosome (-chroms), plus Kasalath's
      PSTOL1 protein (GenBank BAK26566.1, OsPupK46-2 in AB458444) placed by
      miniprot --outs=0.8, keeping placements 90% identical or more, filed
      under a gene named PSTOL1.

  rice-agis1-minigraph.<name>.chrom.sizes
      The assembly's twelve chromosomes, renamed chr1 to chr12 from its NCBI
      sequence report.

PSTOL1 placements (miniprot, BAK26566.1 against each assembly's chr12)
-----------------------------------------------------------------------

  Every one of the 18 panel assemblies with an insertion at the Pup1 record
  (chr12:15,866,609 on AGIS-1.0) has a full-length placement at 94% identity
  or more; AGIS-1.0, IR64 and Balilla, without the insertion, have none above
  40% (a kinase at chr12:1.49 Mb). Kasalath's own copy reads 99.7% identical
  with one frameshift; SL022, SL120 and SL121 carry a premature stop.
