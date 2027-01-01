Caenorhabditis elegans pangenome (minigraph on ce11), indexed for JBrowse 2
=========================================================================

A graph built here from 39 long-read assemblies of wild C. elegans isolates
and the ce11 reference, a callset giving each strain's allele at every bubble,
and tabix-indexed BED projections of the graph, so that JBrowse can query a
locus without downloading the graph. See "How it was built".

Assemblies
----------

  40 sequence sets, all fetched from NCBI with the datasets CLI (datasets
  18.37.0) on 2026-12-02: ce11 as the reference backbone and one assembly per
  wild isotype (CaeNDR's grouping of strains that share a genome), the most
  contiguous where NCBI has several. N2-derived laboratory lines (CGC1, the
  ALT survivor lines, BY250, UA44) and assemblies with a contig N50 under 1 Mb
  are left out.

    name     accession          source
    ce11     GCF_000002985.6    N2, WBcel235 (RefSeq)
    CB4856   GCA_028201415.1    Hawaiian, telomere to telomere, PRJNA907379
    KR314    GCA_054661295.1    } Konan University, PacBio Revio and Sequel
    CB4858   GCA_054661335.1    } IIe HiFi, PRJDB18776 (Okahata et al. 2026,
    RC301    GCA_054661275.1    } PNAS). Its CB4855 is the CGC stock, which
    AB1      GCA_045866515.1    } CaeNDR puts in isotype CB4858, as it does
    CB4857   GCA_054661355.1    } AB3; both are left out. They differ from
    CB4853   GCA_054661395.1    } its CB4858 by 0.4 and 3.7 edits per kb,
    CB4932   GCA_054661315.1    } against 11 to 29 between distinct isotypes
    CB4852   GCA_054661415.1    }
    DL226    GCA_022984815.1    PacBio Sequel, PRJNA819174
    QX1794   GCA_016989095.1    } Lee et al. 2021, Nat Ecol Evol 5:794-807,
    MY2693   GCA_016989105.1    } doi:10.1038/s41559-021-01435-x,
    NIC526   GCA_016989115.1    } PRJNA692613: PacBio CLR, Canu. Its DL238
    XZ1516   GCA_016989125.1    } is replaced by the more contiguous Sanger
    NIC2     GCA_016989145.1    } assembly below
    MY2147   GCA_016989235.1    }
    JU2600   GCA_016989245.1    }
    JU310    GCA_016989275.1    }
    JU2526   GCA_016989285.1    }
    EG4725   GCA_016989295.1    }
    JU1400   GCA_016989365.1    }
    ECA396   GCA_016989385.1    }
    ECA36    GCA_016989455.1    }
    QX1791   GCA_963921135.1    } Wellcome Sanger Institute, PacBio Sequel,
    GXW1     GCA_963921055.1    } PRJEB26645: six chromosome-scale scaffolds
    DL238    GCA_963920975.1    } each. The BioSamples name the strains by
    DL200    GCA_963920995.1    } SX lab codes; the assembly names give the
    PB306    GCA_963921035.1    } strain. ECA248 is the UK stock of CB4855
    JU775    GCA_963921075.1    } and stands for that isotype
    LKC34    GCA_963921115.1    }
    QX1211   GCA_963921155.1    }
    PS2025   GCA_963921015.1    }
    JT11398  GCA_963921045.1    }
    JU751    GCA_963921065.1    }
    ECA248   GCA_963921085.1    }
    EG4946   GCA_963920985.1    }
    JU394    GCA_963920965.1    }
    MY23     GCA_963921095.1    }
    JU1395   GCA_013403715.1    Oxford Nanopore, PRJNA622250

  That order, the reference first, is the order the genomes were folded into
  the graph. ce11, CB4856 and DL226 have assembled molecules, kept and renamed
  <name>#1#chr<chrName> (PanSN; MT became chrM, UCSC's spelling); as in the
  fly and rice builds, such an assembly's unplaced scaffolds are left out
  (DL226's 15, 0.4 Mb) before the QC, so qc.dropped.tsv does not list them. The rest are
  contig or scaffold level with no molecule placed, and every sequence is kept
  as <name>#1#<GenBank accession>. sources.sha256.tsv beside this file holds
  the SHA-256 of every genomic.fna as NCBI served it.

Input QC
--------

  Nothing is masked: minigraph needs no masking, and Minigraph-Cactus ignores
  soft-masking and advises against hard-masking. Before the graph:

  - purge_dups (with get_seqs -e, trimming duplicates at contig ends only) on
    JU310 and QX1794, with each strain's own PacBio reads from Lee et al.
    (SRR13448199, SRR13448206). Before it, JU310 was 114 Mb and covered 8.4 Mb
    of ce11 twice, QX1794 4.2 Mb, where every other assembly covers 0.1 to
    0.9 Mb twice. purge_dups removed 171 haplotigs (9.2 Mb) from JU310 and 86
    (4.0 Mb) from QX1794. get_seqs names each piece it keeps
    <accession>_<n>.
  - every assembly was aligned to ce11 (minimap2 -cx asm20) and its contigs
    under 2 Mb to itself (-cx asm5), and three kinds of contig dropped, each
    listed with its reason in qc.dropped.tsv:
      lowgc      under 5% or over 95% GC: 18 homopolymer contigs of up to
                 80 kb in the Lee et al. assemblies (0.8 Mb)
      mito       most aligned bases on chrM: 19 contigs, one a 27 kb
                 concatemer, so the graph's chrM is ce11's alone (0.2 Mb)
      contained  90% inside a longer contig of the same assembly at 97%
                 identity: 94 contigs (1.8 Mb)
  - contigs that align nowhere and are not lowgc stay: minigraph places only
    what it can anchor. None looked like the E. coli OP50 food bacterium.

  Every assembly is then 102.6 to 105.5 Mb (CB4856 98.8 Mb).

  Sixteen strains, assembled independently by three groups, have a contig
  joining most of chrIV to 170 to 390 kb of ce11's chrX. Being shared, it is
  kept as a rearrangement relative to N2, not a misassembly.

Reference
---------

  UCSC ce11 == NCBI GCF_000002985.6 (WBcel235), whose RefSeq chromosomes were
  renamed to UCSC's names through the sequence report. The build refuses
  unless each of the seven has ce11.chrom.sizes' length.
  https://jbrowse.org/ucsc/ce11/config.json

How it was built
----------------

  minigraph 0.21-r606, whole genome, ce11 first and then the panel in the
  order above:

    minigraph -cxggs -t 16 ce11.pansn.fa CB4856.pansn.fa ... JU1395.pansn.fa

  It took 3,709 s on 16 threads. The graph has 202,739 segments and 287,578
  links, 156,290,896 bp in all; its rank-0 segments, ce11's seven sequences,
  sum to 100,286,401 bp. The build stops unless every SN tag is
  <name>#1#chr<I-V|X|M> or <name>#1#<accession>[_<piece>], every segment id is
  unique, and rank 0 is ce11 alone, each sequence at its ce11.chrom.sizes
  length.

  The callset maps each assembly, ce11 included, back onto the graph with
  minigraph -cxasm --call, and merges the calls with minigraph's
  mgutils.js merge and mgutils-es6.js merge2vcf (minigraph misc/ at
  2f569ebe), keeping the records where ce11's own call is allele 0 and
  dropping ce11's column.

Files
-----

  celegans-ce11-minigraph.rgfa.gz           the graph itself (bgzipped rGFA)

  celegans-ce11-minigraph.graph.bed.gz      nodes and links in one file,
    (+ .tbi)                                gfa-to-tabix's format 2 (built
                                            with gfa-to-tabix 5.0.0).
                                            GfaTabixAdapter takes the prefix
                                            `celegans-ce11-minigraph` with
                                            "format": 2

  celegans-ce11-minigraph.fold10000.graph.bed.gz
    (+ .tbi)                                coarse tier: the graph with
                                            variants under 10 kb folded into
                                            the reference, so a whole
                                            chromosome draws

  celegans-ce11-minigraph.joined.fold10000.graph.bed.gz (+ .tbi)
      the coarse tier the configs read since 2026-12-22, folded by
      gfa-to-tabix 6.4.1. It keeps a change of 10 kb or more that runs
      through several smaller alleles, which the .fold10000 file loses.
      celegans-ce11-minigraph.joined.fold10000.README.txt beside it has the source,
      command and checksums

  celegans-ce11-minigraph.bubbles.bed.gz   gfatools bubble output, indexed
    (+ .csi, .tbi)                          both ways

  celegans-ce11-minigraph.vcf.gz (+ .tbi)   the callset: one haploid column
                                            per strain, symbolic alleles, ALEN
                                            each allele's length, ce11's first

  celegans-ce11-minigraph.sv.vcf.gz         the same callset with each <X:n>
    (+ .tbi)                                allele named <DEL> or <INS> by its
                                            length, and SVLEN
                                            (minigraph_sv_alleles.awk)

  celegans-ce11-minigraph.parted.ce11.walks.gz.paths.events.gz
      (+ .idx) 430,241 and 466 bytes. Each strain's path in
      celegans-ce11-minigraph.parted.ce11.walks.gz
      without its changes under 1,000 bp, by gfa-to-tabix 6.9.0 events, from
      which a viewer draws the paths over a whole chromosome. The single changes
      that events lists are left out, since nothing outside the graph confirms
      them, and nor does anything the paths. Made on 2026-12-28;
      GMOD/gfa-to-tabix docs/events-format.md describes it

  celegans-ce11-minigraph.parted.ce11.walks.gz (+ .idx)
      the walk file the configs read since 2026-12-25, with the prefix
      celegans-ce11-minigraph.parted.ce11 as walksUri. It is made as the
      .ce11.walks.gz file below is, from the same alignments, by
      gfa-to-tabix 6.8.1, and states two things that file doesn't:
        - a gap in an assembly. from-gaf --gaps stops a walk at a run of 10 N
          or more that an indel of 50 bp or more lies within 1 kb of, and
          --walks --gaps marks the stop as a gap (nBp:i:)
        - a break wherever one alignment of a contig ends and another starts,
          between two that touch as well
      A viewer that reads the marks draws no deletion at either. A viewer from
      before 2026-12-25 ignores the gap marks

  celegans-ce11-minigraph.ce11.walks.gz     each strain's path through the
    (+ .idx)                                graph, from one more mapping onto
                                            it with minigraph -cxasm --vc,
                                            turned into walks by gfa-to-tabix
                                            6.2.0 from-gaf and --walks --refs
                                            ce11. GfaTabixAdapter takes the
                                            prefix celegans-ce11-minigraph.ce11
                                            as walksUri

  qc.dropped.tsv                            strain, contig, length, reason
                                            and evidence for every contig the
                                            input QC dropped

  sources.sha256.tsv                        name, accession and SHA-256 of
                                            each assembly's genomic.fna

  checksums.sha256                          SHA-256 of each file above

Caveats
-------

  - The graph holds no path per strain. minigraph -cxggs writes no P or W
    lines, so a segment's rank (SR) is the order in which minigraph added it,
    never which strains carry it; the callset says that.
  - minigraph adds variants of 50 bp and more. Smaller ones, including most
    of a hyper-divergent region's differences, are not in the graph.
  - The panel is whatever NCBI holds, one assembly per isotype, not a
    population sample. A share of the panel is not a population frequency.
  - At plg-1, JU310's assembly carries N2's Cer1 insertion across one
    contig, where Blevins et al. 2026 (bioRxiv, from short reads) call JU310
    plugging.

Lifted-over genes
-----------------

  liftoff/<name>.liftoff.gff3.gz (+ .csi)   ce11's RefSeq genes
                                            (https://jbrowse.org/ucsc/ce11/ncbiRefSeq.gff.gz)
                                            placed on each assembly by Liftoff
                                            (v1.5.1), in the assembly's own contig
                                            names. Each gene carries Liftoff's
                                            coverage and sequence_ID.
  liftoff/<name>.unmapped.txt               the genes Liftoff could not place,
                                            among them every one of ce11's
                                            15,363 piRNA genes
  liftoff/<name>.chrom.sizes                the assembly's contig sizes, which
                                            JBrowse loads the assembly from

    liftoff -g ce11.ncbiRefSeq.gff -o <name>.liftoff.gff3 \
      -u <name>.unmapped.txt <name>.fa ce11.fa

  A lifted gene is a projection of the ce11 model, not an annotation of the
  strain: a gene the strain has and ce11 lacks is in neither file.

Strains as rows
---------------

  rows/celegans_rows.pif.gz (+ .csi)        ce11, CB4856, CB4852 and DL238, every
                                            pair aligned with minimap2 -cx asm20
                                            --secondary=no and indexed with
                                            jbrowse make-pif, for a stack that
                                            joins each genome to the next

Reproduce
---------

  bash scripts/build_celegans_pangenome.sh <outdir>   (GMOD/jbrowse-components)

  It needs the NCBI datasets CLI, sra-tools, purge_dups, minimap2, minigraph,
  gfatools, gfa-to-tabix, k8, bcftools, htslib, liftoff and python3, and skips
  each stage whose output exists.

Licence and attribution
-----------------------

  The assemblies are public NCBI GenBank and RefSeq records, and the reads
  public SRA runs; cite their papers and accessions, not this file. The graph,
  the callset and the projections here are derived work produced for the
  JBrowse 2 demos and carry no additional restriction.
