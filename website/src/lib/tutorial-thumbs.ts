import type { ThumbSpec } from './guide-thumbs.ts'

export interface TutorialThumbSpec extends ThumbSpec {
  // The figure's sentence on the Demos page, which lists only the tutorials
  // that have one. It describes `src`, so it changes when `src` does.
  caption?: string
}

// Each tutorial's showcase figure: the card thumbnail on the tutorials index
// (scripts/gen-tutorial-thumbs.ts crops it) and the tutorial's entry on the
// Demos page. Prefer a clean render as the source, without hand-added callout
// paint.
export const TUTORIAL_THUMB_SPECS: Record<string, TutorialThumbSpec> = {
  quickstart_web: {
    // the EDEN gene over the reads, as the finished browser shows them
    src: 'quickstart/finished.png',
    band: [0.206, 0.57],
    xband: [0.006, 0.406],
    position: 'center',
  },
  quickstart_desktop: {
    // the start screen, which is what tells this card from the web one's browser
    src: 'desktop-landing.png',
    band: [0.088, 0.883],
    xband: [0.014, 0.771],
    position: 'center',
  },
  agent_synteny: {
    // The X inversion with its callout whole. The 2R figure of the same event is a
    // fan of short blocks, which at card size reads as noise.
    src: 'agent_synteny/inversion_x.png',
    caption:
      'Drosophila simulans against D. mauritiana on chrX, from a minimap2 alignment an AI agent ran.',
    band: [0.28, 0.913],
    xband: [0.102, 0.523],
    position: 'center',
  },
  alphagenome: {
    // the heatmap of base changes under the letters of the sequence, from the one
    // with the largest effect rightward: its callout is wider than a card
    src: 'alphagenome2/ets2_enhancer_ism.png',
    caption:
      "AlphaGenome's predicted effect on ETS2 of each base change around rs2836882.",
    band: [0.44, 0.962],
    xband: [0.463, 0.73],
    position: 'center',
  },
  embed_linear_genome_view: {
    // the page's own heading with the browser under it, whole width: the card has
    // to say web page
    src: 'embed_linear_genome_view/final.png',
    band: [0.011, 0.838],
    xband: [0, 1],
    position: 'center',
  },
  analyze_trio: {
    // the haplotype rows and their framed pairs, starting at the connector
    // zone, past the gene track the figure carries for genomic scale
    src: 'trio-matrix-phased-clean.png',
    caption: "A 1000 Genomes trio's phased genotypes on chr1.",
    band: [0.47, 0.98],
    position: 'left',
  },
  dog10k_selection: {
    // The Manhattan scan rather than the IGF1 matrix, which was rejected for this
    // surface ("looks cool but is not a very clear message"). The scan half on
    // its own, not the composed two-panel figure, framed on two labelled peaks.
    src: 'dog10k-size-fst-scan-genome.png',
    caption:
      'A genome-wide Fst scan between toy and giant dog breeds in Dog10K.',
    band: [0.326, 0.978],
    xband: [0.337, 0.671],
    position: 'center',
  },
  dog10k_svs: {
    // the retrocopy skipping both introns, over the two deletion calls they leave.
    // Left of the callouts.
    src: 'dog10k-fgf4-retrogene-synteny.png',
    caption:
      'Dog FGF4 and its two retrocopies on CFA18 and CFA12, with Dog10K genotypes.',
    band: [0.239, 0.537],
    xband: [0.1, 0.411],
    position: 'center',
  },
  local_ancestry: {
    // wolf rows over wolfdog rows, close enough to read their names, left of the
    // callouts
    src: 'dog10k-wolfdog-ancestry.png',
    caption: 'FLARE wolf and dog local ancestry along dog chr1.',
    band: [0.317, 0.567],
    xband: [0.005, 0.256],
    position: 'center',
  },
  dog10k_roh: {
    // the animal rows and their labels, past the app header
    src: 'dog10k-roh.png',
    caption: 'Runs of homozygosity along dog chr38, one row per animal.',
    band: [0.21, 1],
    position: 'left',
  },
  new_genome: {
    // the published model over NdhO and ARR15, and the gap in the reads between them
    src: 'new_genome/merged_gene.png',
    caption:
      'One published Cardamine amara gene over the two Arabidopsis genes NdhO and ARR15, with RNA-seq reads.',
    band: [0.438, 0.996],
    xband: [0.096, 0.654],
    position: 'center',
  },
  rnaseq: {
    // the last junctions in both tissues, where the arcs into the boxed exon are
    // thin in muscle and thick in liver
    src: 'rnaseq/atp5f1c_junction_table.png',
    caption:
      'Splice junction counts across ATP5F1C in skeletal muscle and liver RNA-seq, with the exon muscle skips boxed.',
    band: [0.457, 0.971],
    xband: [0.567, 0.967],
    position: 'center',
  },
  circular_rna: {
    // the back-splice from STAR's table over the reads of the circle
    src: 'circrna/zkscan1_backsplice.png',
    caption:
      'The back-splice that closes a ZKSCAN1 circular RNA, over the HeLa RNase R reads.',
    band: [0.289, 0.989],
    xband: [0.127, 0.827],
    position: 'center',
  },
  dtu: {
    // the colored transcripts under the coverage peaks. The ramp only exists in the
    // gene lane. Left of the exon callouts and their boxed column.
    src: 'dtu/dtu_colored_gene_glyph.png',
    caption:
      'Skeletal muscle and liver RNA-seq over ATP5F1C, with transcripts colored by the change in isoform fraction.',
    band: [0.507, 0.762],
    xband: [0.36, 0.567],
    position: 'center',
  },
  methylation: {
    // the two haplotypes' reads at the CpG island, methylated over unmethylated
    src: 'methylation/hg002_snrpn_combined.png',
    caption:
      'HG002 nanopore 5mC methylation at the SNRPN CpG island, grouped by haplotype.',
    band: [0.567, 0.843],
    xband: [0.383, 0.717],
    position: 'center',
  },
  bisulfite: {
    // the transposon: the three context rows over its methylated reads
    src: 'methylation/arabidopsis_wgbs_contexts.png',
    caption:
      'Arabidopsis bisulfite reads over AT1G12930 and a Copia transposon, under CpG, CHG and CHH methylation rows.',
    band: [0.477, 0.913],
    xband: [0.54, 0.957],
    position: 'center',
  },
  chipseq_peaks: {
    // the PER1 end of the two signal rows and the peaks under them
    src: 'chipseq_peaks/per1_dex_vs_untreated.png',
    caption:
      'Glucocorticoid receptor ChIP-seq over input at PER1, with and without dexamethasone, and the called peaks.',
    band: [0.42, 0.99],
    xband: [0, 0.5],
    position: 'left',
  },
  chromhmm: {
    // the six rows, between the callouts above them and the window edge
    src: 'chromhmm_hoxa_fibroblasts.png',
    caption:
      'ChromHMM chromatin states over HOXA in lung fibroblasts, foreskin fibroblasts and stem cells.',
    band: [0.634, 0.939],
    xband: [0.005, 0.231],
    position: 'center',
  },
  scrna_pseudobulk: {
    // the pseudobulk rows alone, one hill per cell type
    src: 'scrna/percell_lyz.png',
    caption: '10x PBMC single-cell RNA-seq at LYZ, grouped by cell type.',
    band: [0.245, 0.51],
    xband: [0.443, 0.827],
    position: 'center',
  },
  ld_human: {
    // both lanes at LCT, each with its callout whole
    src: 'ld/lct_pooled_vs_panel.png',
    caption:
      'Linkage disequilibrium around LCT for all 1000 Genomes populations and the European panel.',
    band: [0.445, 0.948],
    xband: [0.148, 0.651],
    position: 'center',
  },
  bxd_qtl: {
    // the QTL peak over the red and blue haplotype painting, below the figure's
    // Tyrp1 callout
    src: 'qtl/bxd_tyrp1_locus.png',
    caption:
      "A coat-color QTL scan of BXD mice at Tyrp1, with each strain's B6 and DBA/2 genotype.",
    band: [0.279, 0.794],
    xband: [0.217, 0.8],
    position: 'center',
  },
  population_genomics: {
    // Fst high over the inversion and falling past its end, over the diversity ratio
    // that dips under it
    src: 'popgen/in2lt_pi_ratio.png',
    caption:
      'Fst and the diversity ratio between Drosophila melanogaster lines with and without the In(2L)t inversion.',
    band: [0.646, 0.986],
    xband: [0.333, 0.717],
    position: 'center',
  },
  sv_multisamples: {
    // the carriers of the RHD deletion sorted to the top, with the callouts for one
    // and two copies
    src: 'multisv_rhd.png',
    band: [0.266, 0.578],
    xband: [0.412, 0.842],
    position: 'center',
  },
  cancer_sv: {
    // The reconstruction zoomed to the junctions: the hg38 split reads over
    // four ribbons of comparable width and the segment labels, the one frame
    // that says "derivative allele" rather than "another read pileup".
    //
    // A fraction only survives a re-render of the SAME layout. Since the
    // derivative's gene lane left, a callout sits between the segment labels
    // and the realigned pileup, so the band stops above it.
    src: 'cancer_sv/derivative_inserts.png',
    band: [0.35, 0.72],
  },
  k562_fusions: {
    // The two loci with the molecules crossing between them, framed off the
    // divider: coverage and the arc fan above, the pileup converging on it
    // below. The xband drops the right-hand callouts.
    src: 'cancer_sv/k562_fusion_inspector_reads.png',
    caption:
      "K562 PacBio Iso-Seq reads across the NUP214-XKR3 fusion, with STAR-Fusion's calls.",
    band: [0.4, 0.7],
    xband: [0.28, 0.72],
    position: 'center',
  },
  sv_visualization_cgiab: {
    // the tumor reads crossing between chr18 and chrX at both junctions
    src: 'sv_cgiab/disputed_junction.png',
    caption: 'PacBio HiFi reads at a chr18-chrX exchange in the HG008 tumor.',
    band: [0.55, 0.82],
    position: 'center',
  },
  cnv_cgiab: {
    // KRAS's gain: the copy ratio, the depth and the allele frequency all step at
    // the same two edges
    src: 'sv_cgiab/driver_kras_gain.png',
    caption:
      'Copy ratio, read depth and B-allele frequency around KRAS in the HG008 tumor.',
    band: [0.315, 0.857],
    xband: [0.317, 0.89],
    position: 'center',
  },
  sv_callset_review: {
    // the split tumor reads over the normal's unbroken ones
    src: 'sv_callset_review/call_reads.png',
    caption:
      'COLO829 tumor and normal nanopore reads at a chr7-chr15 junction.',
    band: [0.35, 0.98],
    position: 'center',
  },
  hic_structural_variants: {
    // the K562 fusion wedge with its callout whole
    src: 'hic/bcr_abl1_translocation.png',
    caption: 'GM12878 and K562 Hi-C at ABL1 and BCR.',
    band: [0.588, 0.99],
    xband: [0.09, 0.59],
    position: 'center',
  },
  variant_interpretation: {
    // the carrier's reads in strand colors, with the variant's column down them
    src: 'variant_interpretation/carrier_reads.png',
    caption:
      "A carrier's reads at a stop codon in BRCA2's last exon, colored by strand, under ClinVar variants.",
    band: [0.588, 0.941],
    xband: [0.65, 0.983],
    position: 'center',
  },
  mappability_qc: {
    // the edge between SMN1, where both tracks are nearly empty, and an ordinary
    // window, where they are solid
    src: 'qc/smn1_mapq_coverage.png',
    caption:
      'Mappability, gnomAD coverage and NA12878 reads by mapping quality at SMN1, beside an ordinary window.',
    band: [0.27, 0.66],
    xband: [0.283, 0.717],
    position: 'center',
  },
  genomes_proteins: {
    // the structure with its callout whole, beside a strip of the genome and
    // alignment it is linked to
    src: 'protein/protein_browser_tp53.png',
    caption:
      'TP53 residue R248 in the genomes.jbrowse.org protein browser, with a P53 family alignment and the 3KMD structure.',
    band: [0.255, 0.745],
    xband: [0.455, 0.985],
  },
  protein_variants_sickle_cell: {
    // panel C: Val6 in the next molecule's pocket
    src: 'protein/hbb_e6v.png',
    caption:
      'The HBB sickle codon above wild-type and sickle hemoglobin (PDB 2HHB and 2HBS).',
    band: [0.5, 0.95],
    xband: [0.55, 0.98],
    position: 'center',
  },
  protein_variants_met_exon14: {
    // panel A's DNA reads and junction arcs, where the skip shows
    src: 'protein/met_ex14.png',
    caption:
      'MET exons 13 to 15 with NCI-H596 and EBC-1 lung cancer reads, beside the 3BUX structure.',
    band: [0.24, 0.62],
    xband: [0, 0.6],
    position: 'center',
  },
  synteny_visualization: {
    // the lower strains, ending on IAI39's inversion and its callout
    src: 'multiway_synteny/ecoli_pangenome.png',
    caption: 'Five E. coli strains stacked from one minimap2 alignment.',
    band: [0.399, 0.957],
    xband: [0.123, 0.567],
    position: 'center',
  },
  mcscan_synteny_grape_peach: {
    // The ribbons and the cacao genome labels between them, below the view's
    // toolbar: a top crop of this 3.5:1 capture framed only the toolbar.
    src: 'multiway_synteny/grape_peach_cacao.png',
    caption:
      'Peach, cacao and grape from one MCScan table of genes in conserved order.',
    band: [0.37, 0.86],
    xband: [0.2, 0.5],
    position: 'center',
  },
  hg002_haplotypes: {
    // The 8p23 inversion: the reverse chain bar on both haplotypes, landmark
    // genes in opposite order, and the ribbons crossing between them. The crop
    // drops the track labels and the left callout.
    src: 'hg002_haplotypes_8p23_inversion.png',
    caption:
      'The 8p23.1 inversion between the maternal and paternal chromosome 8 of the T2T-HG002 diploid assembly.',
    band: [0.288, 0.947],
    xband: [0.313, 0.83],
    position: 'center',
  },
  homoeolog_synteny: {
    // The middle of the dotplot at the size its two callouts are read. The whole
    // plot at card size is a scatter of specks.
    src: 'homoeolog_synteny/oat_ds.png',
    caption:
      'A dotplot of hexaploid oat against itself, with homoeologous gene pairs colored by dS.',
    band: [0.238, 0.703],
    xband: [0.328, 0.989],
    position: 'center',
  },
  orthofinder_synteny: {
    // The band between the two rows, past the app chrome and the location
    // boxes: each tauschii color fanning into its three wheat chromosomes. The
    // cover-crop keeps the middle groups, where 4A's crossing links sit.
    src: 'orthofinder_synteny/wheat.png',
    caption:
      'Aegilops tauschii against bread wheat, with a link per OrthoFinder ortholog pair.',
    band: [0.21, 0.95],
    position: 'center',
  },
  primate_orthologs_synteny: {
    // The upper lanes over the middle genes, close enough to read the symbols the
    // join is made on.
    src: 'multiway_synteny/primate_tp53_lanes.png',
    caption:
      'TP53 on human chr17 and seven other primates, with ribbons between matching genes.',
    band: [0.24, 0.636],
    xband: [0.483, 0.85],
    position: 'center',
  },
  ecoli_orthologs_synteny: {
    // Three strains from ugd into the cluster: matching genes in color with
    // ribbons on the left, each serotype's own genes in grey on the right.
    src: 'multiway_synteny/ecoli_symbol_oantigen.png',
    caption:
      'The O-antigen genes of E. coli strains, with ribbons between genes of the same name.',
    band: [0.375, 0.68],
    xband: [0.12, 0.62],
    position: 'center',
  },
  organelle_map: {
    // the whole ring: the circle is what the page draws
    src: 'organelle_map/mito_ring.png',
    caption: 'The human mitochondrial genome, NC_012920.1, as a circular map.',
    band: [0.125, 0.98],
    xband: [0.01, 0.99],
    fit: 'contain',
  },
  hepatitis_b: {
    // the whole ring with its overlapping genes
    src: 'hepatitis_b/ring.png',
    caption: 'The hepatitis B virus genome, NC_003977.2, colored by gene.',
    band: [0.125, 0.98],
    xband: [0.01, 0.99],
    fit: 'contain',
  },
  prokka_genbank: {
    // the whole plasmid ring with its gene labels
    src: 'prokka_genbank/po157_ring.png',
    caption:
      'E. coli O157:H7 Sakai annotated by Prokka and opened from its GenBank file.',
    band: [0.125, 0.98],
    xband: [0.01, 0.99],
    fit: 'contain',
  },
  hg38_vertebrates_synteny: {
    // The gorilla and orangutan lanes, where the matching side alternates, below
    // the callouts on the chimpanzee's.
    src: 'multiway_synteny/hg38_vertebrates_chr2_copies.png',
    caption:
      'The human chromosome 2 fusion site over the two chromosomes each great ape has there, from UCSC liftOver chains.',
    band: [0.575, 0.943],
    xband: [0.283, 0.717],
    position: 'center',
  },
  syri_synteny: {
    // The inversion alone: a crossed ribbon between two uncrossed ones.
    src: 'syri/col_ler_chr4.png',
    caption:
      'Arabidopsis Col-0 and Ler chromosome 4, with aligned regions colored by SyRI type.',
    band: [0.342, 0.91],
    xband: [0.233, 0.523],
    position: 'center',
  },
  brassica_ancestral_blocks_synteny: {
    // where block U's ribbons part for its B. rapa copies, below the one-letter
    // callouts
    src: 'brassica_ack/stack_chr4.png',
    caption:
      'Arabidopsis against Brassica rapa, gene pairs colored by ancestral crucifer block.',
    band: [0.449, 0.899],
    xband: [0.271, 0.614],
    position: 'center',
  },
  odp_linkage_groups_synteny: {
    // the stack's lower bands, where the groups run as bundles, below the callout.
    // The dotplots carry callouts.
    src: 'linkage_groups/alg_stack.png',
    caption:
      'Comb jellies, a jellyfish, amphioxus and sponges, with ortholog ribbons colored by ancestral linkage group.',
    band: [0.606, 0.961],
    xband: [0.429, 0.827],
    position: 'center',
  },
  pangenome_ecoli: {
    // IAI39's inverted stretches in red under three strains that run K12's way. A
    // part of pangenome/pggb_untangle_inversion, because the composite has no live
    // link.
    src: 'pangenome/pggb_untangle_rows.png',
    caption:
      "Four E. coli strains' direction against K12 along the chromosome, read from a pggb graph.",
    band: [0.322, 0.989],
    xband: [0.005, 0.505],
    position: 'center',
  },
  genomes_synteny: {
    // sheep chr1 over the two cattle chromosomes it joins, with the callout whole
    src: 'genomes_synteny/cattle_sheep_fusions.png',
    caption: 'Sheep chromosomes over cattle, colored by strand.',
    band: [0.347, 0.867],
    xband: [0.004, 0.388],
    position: 'center',
  },
  genomes_basics: {
    // one histone track, a colored peak per cell line
    src: 'genomes_basics/promoter_regulation.png',
    caption:
      'TP53 on hg38 with regulation tracks from the genomes.jbrowse.org catalog.',
    band: [0.5, 0.723],
    xband: [0.614, 0.932],
    position: 'center',
  },
  pangenome_hprc: {
    // the FLNA and EMD inversion between two haplotypes in the usual order
    src: 'pangenome/hprc_rows_flna.png',
    caption:
      'FLNA and EMD on GRCh38 and three HPRC haplotypes, inverted in one.',
    band: [0.405, 0.974],
    xband: [0.24, 0.79],
    position: 'center',
  },
  pangenome_mouse: {
    // the ribbon parting where C57BL/6J's row lacks the exons C57BL/6NJ has
    src: 'pangenome/mouse_rows_nnt.png',
    caption: 'Nnt in C57BL/6J, which lacks five exons, and in C57BL/6NJ.',
    band: [0.517, 0.879],
    xband: [0.35, 0.7],
    position: 'center',
  },
  pangenome_fly: {
    // founders A4, B4 and A1, which each have a second Cyp28d1, row names whole
    src: 'pangenome/fly_rows_cyp28d1.png',
    caption: 'Cyp28d1 and Cyp28d2 on dm6 and five strains.',
    band: [0.342, 0.737],
    xband: [0.006, 0.506],
    position: 'center',
  },
  pangenome_rice: {
    // SD1 whole over SD1 with the piece missing
    src: 'pangenome/rice_rows_sd1.png',
    caption: 'SD1 in Nipponbare, a semi-dwarf rice and a tall one.',
    band: [0.333, 0.921],
    xband: [0.144, 0.769],
    position: 'center',
  },
  pangenome_arabidopsis_genes: {
    // RPS5's ribbon, ending at the first accession without the gene
    src: 'pangenes/rps5_lanes.png',
    caption:
      'RPS5 on Col-0 and eight other Arabidopsis accessions as lanes, with genes and ribbons colored by pan-gene class.',
    band: [0.402, 0.754],
    xband: [0.375, 0.761],
    position: 'center',
  },
  soybean_rhg1: {
    // six varieties' depth on one axis, with their names
    src: 'soybean/rhg1_copies_by_variety.png',
    caption:
      'Copies of Rhg1 in soybean varieties that resist cyst nematode and two that do not.',
    band: [0.33, 0.965],
    xband: [0.02, 0.8],
    position: 'center',
  },
  pangenome_tomato: {
    // one copy of the repeat widening to three down the rows
    src: 'pangenome/tomato_rows_fw32.png',
    caption:
      'Copies of SlKLUH in two small-fruited and two big-fruited tomatoes.',
    band: [0.288, 0.975],
    xband: [0.081, 0.925],
    position: 'center',
  },
  pangenome_dog: {
    // The Basenji's two copies over the beagle's three and a Labrador's four.
    src: 'pangenome/dog_rows_amy2b.png',
    caption: 'AMY2B in six dog and wolf assemblies.',
    band: [0.425, 0.93],
    xband: [0.11, 0.63],
  },
  pangenome_arabidopsis: {
    // KBS-Mac-74 without RPS5 between TAIR10 and TueWa1-2, which have it, row names
    // whole
    src: 'pangenome/arabidopsis_rows_rps5.png',
    caption: 'RPS5 on TAIR10, and an accession that lacks it.',
    band: [0.263, 0.71],
    xband: [0.006, 0.506],
    position: 'center',
  },
  pangenome_celegans: {
    // the graph at N2's element, with both callouts whole
    src: 'pangenome/worm_peel1.png',
    band: [0.69, 0.971],
    xband: [0.205, 0.68],
    position: 'center',
  },
  pangenome_cattle: {
    // the two coverage tracks, the bull's depth doubled over the duplication
    src: 'pangenome/bovine_polled_sire_calf.png',
    caption:
      'Nanopore reads of a hornless bull and his horned calf over the POLLED duplication.',
    band: [0.26, 0.96],
    xband: [0.15, 1],
    position: 'center',
  },
  pangenome_prepare_graph: {
    // RPS5 in red over its bubble and the accessions without it
    src: 'pangenome/prepare_graph_rps5.png',
    band: [0.21, 0.653],
    xband: [0.31, 0.96],
    position: 'center',
  },
  pangenome_cactus: {
    // K12's row and CFT073's, the lac genes with a gap on either side
    src: 'pangenome_cactus/rows_lac.png',
    caption: 'The genes around the lac operon in two of five E. coli strains.',
    band: [0.3, 0.75],
    xband: [0.01, 0.95],
    position: 'left',
  },
  tcga_cohort_cnv: {
    // The matrix's chr6 to chr12 with the recurrence track and the 8q callout above
    // it.
    src: 'tcga/cohort_cnv_genome.png',
    caption:
      'Copy-number segments for TCGA breast tumors across the genome, with gain and loss frequency.',
    band: [0.161, 0.532],
    xband: [0.303, 0.697],
    position: 'center',
  },
  tcga_cohort_mutations: {
    // TP53's bar in the HER2-positive and triple-negative rows
    src: 'tcga/mutation_recurrence_genome.png',
    caption:
      'Mutation rate per gene for TCGA breast tumors, by receptor subtype.',
    band: [0.493, 0.873],
    xband: [0.577, 0.923],
    position: 'center',
  },
  population_cnv: {
    // The lower half of the 2504-row cohort heatmap, below the CCL3L1 / CCL4L1 pill.
    src: 'cnv1000g/zarr_cohort.png',
    caption:
      '1000 Genomes copy number at CCL3L1 and CCL4L1, read from a Zarr store.',
    band: [0.514, 0.916],
    xband: [0.2, 0.633],
    position: 'center',
  },
  cookbook: {
    // RepeatMasker boxes in the recipe's color per class
    src: 'cookbook_color_by_type.png',
    caption: 'UCSC RepeatMasker on hg38, colored by repeat class.',
    band: [0.414, 0.827],
    xband: [0.406, 0.673],
    position: 'center',
  },
  embedding_examples: {
    // the examples site's single-cell page: its own UMAP over the embedded view
    src: 'scrna/umap_embed.png',
    band: [0, 0.384],
    xband: [0.06, 0.867],
  },
  agents: {
    // the video poster: the agent's terminal beside the view it built
    src: '../media/mcp/agent_derivative_take2.jpg',
    band: [0.019, 0.996],
    xband: [0.094, 0.979],
    position: 'center',
  },
  protein_domains: {
    // the one exon with SET, whole on the top row and cut short on the predicted
    // rows below, left of the callout
    src: 'protein_domains/suvar39.png',
    caption: 'Pfam protein domains on honey bee Su(var)3-9 transcripts.',
    band: [0.459, 0.941],
    xband: [0.416, 0.631],
    position: 'center',
  },
}

export interface ExtraDemoSpec extends ThumbSpec {
  title: string
  caption: string
}

// Demos page figures no tutorial shows, under a section of their own.
export const PROTEIN_DEMO_SPECS: Record<string, ExtraDemoSpec> = {
  tp53_y220c: {
    src: 'protein/tp53_y220c.png',
    title: 'TP53 Y220C',
    caption:
      'The Y220C change opens a pocket in p53 that the drug rezatapopt fills.',
  },
  kras_g12c: {
    src: 'protein/kras_g12c.png',
    title: 'KRAS G12C',
    caption: 'Sotorasib bound to Cys12 of KRAS, beside the wild type.',
  },
  brca1_m1775r: {
    src: 'protein/brca1_m1775r_pocket.png',
    title: 'BRCA1 M1775R',
    caption:
      "BRCA1's peptide-binding pocket in wild type and M1775R, under function scores for each change.",
  },
  cftr_f508: {
    src: 'protein/cftr_f508.png',
    title: 'CFTR F508del',
    caption:
      'Phe508, the residue the common cystic fibrosis deletion removes, on the CFTR channel.',
  },
  apoe_e4: {
    src: 'protein/apoe_e4.png',
    title: 'APOE ε4',
    caption:
      "Alzheimer's disease association at APOE, above the ε3 and ε4 forms of the protein.",
  },
  f5_leiden: {
    src: 'protein/f5_leiden.png',
    title: 'Factor V Leiden',
    caption:
      'Venous thromboembolism association at F5, above Arg506 in the protease that cuts it.',
  },
  snca_e46k: {
    src: 'protein/snca_e46k.png',
    title: 'SNCA E46K',
    caption: 'One layer of the α-synuclein fibril in wild type and E46K.',
  },
  ccr5_delta32: {
    src: 'protein/ccr5_delta32.png',
    title: 'CCR5 Δ32',
    caption:
      'Reads from people with two, one and no copies of Δ32, above what the deletion removes from CCR5.',
  },
  ccr5_delta32_gene: {
    src: 'protein/ccr5_delta32_gene.png',
    title: 'CCR5 Δ32 as its own assembly',
    caption: 'The CCR5 gene on hg38 aligned to the Δ32 allele.',
  },
}
