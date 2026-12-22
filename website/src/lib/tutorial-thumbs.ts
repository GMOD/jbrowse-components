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
    // volvox alignments, the first real track the walkthrough loads
    src: 'volvox_alignments.png',
    band: [0.22, 0.78],
  },
  quickstart_desktop: {
    // The Desktop landing screen. Every other figure on the page is an empty
    // volvox view or a dialog over one — the page walks through opening data, so
    // its captures are mid-flow; the front door is the one frame that reads as
    // "this is Desktop" on a card.
    src: 'desktop-landing.png',
    band: [0, 0.5],
    position: 'center',
  },
  agent_synteny: {
    // The X region: two reverse blocks crossing, forward alignment red on both
    // sides. The 2R figure of the same event is a fan of short blocks, which at
    // card size reads as noise.
    src: 'agent_synteny/inversion_x.png',
    caption:
      'Drosophila simulans against D. mauritiana on chrX, from a minimap2 alignment an AI agent ran.',
    band: [0.1, 1],
    position: 'center',
  },
  alphagenome: {
    // TAL1's gene model over the four predicted accessibility rows on one
    // axis: K562 dense, GM12878 nearly flat.
    src: 'alphagenome/accessibility_shared_axis.png',
    caption:
      "AlphaGenome's predicted ATAC and DNase accessibility at TAL1 in K562 and GM12878 cells.",
    band: [0.19, 0.91],
    position: 'center',
  },
  alphagenome2_singlecell: {
    // The seven cell-type sections over ETS2, red in the two myeloid ones and
    // white in the five lymphoid ones.
    src: 'alphagenome2/ets2_expression_effects.png',
    caption:
      "AlphaGenome 2's predicted effect of an IBD variant on ETS2 in seven ileum immune cell types.",
    band: [0.34, 0.56],
    position: 'left',
  },
  display_settings: {
    src: 'display_settings_url_snapshot.png',
    band: [0.3, 1],
  },
  embed_linear_genome_view: {
    src: 'embed_linear_genome_view/final.png',
    band: [0.06, 0.56],
  },
  analyze_trio: {
    // the haplotype rows and their framed pairs, starting at the connector
    // zone, past the gene track the figure carries for genomic scale
    src: 'trio-matrix-phased-clean.png',
    caption: "A 1000 Genomes trio's phased genotypes on chr1.",
    band: [0.47, 0.98],
    position: 'left',
  },
  // All three Dog10K cards come off the DENSE figure on their page rather than
  // the single-variant one, for a measured reason: a genotype column is a thin
  // band in a mostly empty frame, and at card size the empty frame is what a
  // reader sees. The lof card used to crop dog10k-cyp1a2-nonsense through its
  // callout ("Arg37…", "metabol…") and the svs card kept the 85% of the NHEJ1
  // window that is grey, because the deletion sits at the right edge of a
  // whole-gene view and no 5:3 crop holds both the row labels and the blocks.
  dog10k_lof: {
    // the two copy-number lanes, named animals over the collection: a red
    // expansion block against grey diploid, which is legible at card size where
    // the nonsense variant's single column is not
    src: 'dog10k-cyp1a2-cohort-copy-number.png',
    caption: 'Dog10K copy number over CYP1A2 on chr30.',
    band: [0.34, 1],
    xband: [0.05, 1],
  },
  dog10k_selection: {
    // the Manhattan scan rather than the IGF1 matrix, which was rejected for
    // this exact surface ("looks cool but is not a very clear message").
    // The scan states the same result in a shape that reads at card size.
    // the scan half on its own, not the composed two-panel figure: cropping that
    // one to 5:3 leaves the Manhattan a sliver above a second full app window.
    // band drops the chrome, and center keeps the two labelled peaks.
    src: 'dog10k-size-fst-scan-genome.png',
    caption:
      'A genome-wide Fst scan between toy and giant dog breeds in Dog10K.',
    band: [0.34, 1],
    position: 'center',
  },
  dog10k_svs: {
    // the whole three-level stack: both retrocopies' ribbons onto the parent
    // gene, the deletion genotypes between, and the callouts naming each level
    src: 'dog10k-fgf4-retrogene-synteny.png',
    caption:
      'Dog FGF4 and its two retrocopies on CFA18 and CFA12, with Dog10K genotypes.',
    band: [0.04, 1],
  },
  local_ancestry: {
    // the haplotype rows and their breed labels, past the app header
    src: 'dog10k-wolfdog-ancestry.png',
    caption: 'FLARE wolf and dog local ancestry along dog chr1.',
    band: [0.28, 1],
    position: 'left',
  },
  dog10k_roh: {
    // the animal rows and their labels, past the app header
    src: 'dog10k-roh.png',
    caption: 'Runs of homozygosity along dog chr38, one row per animal.',
    band: [0.21, 1],
    position: 'left',
  },
  gene_prediction_review: {
    // both annotation tracks, with the Tiberius model running unbroken over the
    // two GENCODE genes the pills name
    src: 'gene_prediction_merge.png',
    caption:
      'Tiberius gene predictions against GENCODE on human chr22, at a model that joins IL17REL and TTLL8.',
    band: [0.07, 1],
    position: 'left',
  },
  rnaseq: {
    // junction arcs over the junction reads
    src: 'rnaseq/basic.png',
    caption: 'Stranded paired-end RNA-seq over human ACTB.',
    band: [0.3, 1],
  },
  dtu: {
    // the colored transcript stack under the liver coverage lane: the ramp is
    // what the card is about and it only exists in the gene lane. Left of the
    // exon callouts and their boxed column.
    src: 'dtu/dtu_colored_gene_glyph.png',
    caption:
      'Skeletal muscle and liver RNA-seq over ATP5F1C, with transcripts colored by the change in isoform fraction.',
    band: [0.42, 0.95],
    xband: [0.18, 0.56],
    position: 'center',
  },
  methylation: {
    // hg002 5mC at SNRPN. Not alignments/modifications2.png, which carries
    // hand-added callout boxes — the card is a showcase surface.
    src: 'methylation/hg002_snrpn_combined.png',
    caption:
      'HG002 nanopore 5mC methylation at the SNRPN CpG island, grouped by haplotype.',
    band: [0.25, 1],
  },
  bisulfite: {
    // Arabidopsis WGBS: the per-context aggregate rows over the all-context
    // pileup, below the two sentence callouts and the RepeatMasker bar
    src: 'methylation/arabidopsis_wgbs_contexts.png',
    caption:
      'Arabidopsis bisulfite reads over AT1G12930 and a Copia transposon, under CpG, CHG and CHH methylation rows.',
    band: [0.43, 0.96],
    position: 'left',
  },
  chromhmm: {
    // the 127-epigenome state heatmap, not the gene lane above it
    src: 'chromhmm.png',
    caption:
      'ChromHMM chromatin states for the Roadmap epigenomes around PAX5.',
    band: [0.32, 1],
    position: 'left',
  },
  scrna_pseudobulk: {
    // The pseudobulk tracks over the per-cell LYZ rows, ending on the solid
    // monocyte block.
    src: 'scrna/percell_lyz.png',
    caption: '10x PBMC single-cell RNA-seq at LYZ, grouped by cell type.',
    band: [0.17, 0.99],
    position: 'center',
  },
  ld_human: {
    // The single-panel triangle, which is the lower of the two lanes: the page
    // no longer embeds the solo lactase figure, and a card has to come from a
    // figure the page shows. Framed on the block rather than on the whole lane
    // — the left third of this window is the pale flank, so a left-anchored
    // cover-crop of the full width lands on white.
    src: 'ld/lct_pooled_vs_panel.png',
    caption:
      'Linkage disequilibrium around LCT for all 1000 Genomes populations and the European panel.',
    band: [0.69, 1],
    xband: [0.25, 0.78],
    position: 'center',
  },
  ld_mosquitoes: {
    // Both lanes over the same span, one filled and one not, which is the whole
    // figure. This one keeps its callouts rather than framing past them: they sit
    // at x 0.62-0.9, so every crop that clears them also drops the filled
    // triangle and leaves a white card. Centered, so the cover-crop takes the
    // trim off both edges and neither callout ends up half a sentence.
    src: 'ld/anopheles_2la.png',
    caption:
      'Linkage disequilibrium across Anopheles gambiae arm 2L in Cameroon and Gabon, with 2La inversion genotypes.',
    band: [0.05, 1],
    xband: [0.08, 1],
    position: 'center',
  },
  bxd_qtl: {
    // the red/blue haplotype painting under the QTL scan, framed below the
    // figure's Tyrp1 callout
    src: 'qtl/bxd_tyrp1_locus.png',
    caption:
      "A coat-color QTL scan of BXD mice at Tyrp1, with each strain's B6 and DBA/2 genotype.",
    band: [0.38, 1],
    position: 'left',
  },
  population_genomics: {
    // the Fst plot only, left half of the genome: a centered crop lands on
    // 2R/3L and drops the 2L plateau that is the whole point of the figure.
    //
    // This is a compose PART now (of popgen/in2lt_inversion) rather than a
    // figure the page embeds directly, which is fine and deliberate: a part is
    // still rendered and still carries a figures.lock line, and cropping the
    // composite instead would mean re-deriving `band` against a frame twice as
    // tall for the same picture.
    src: 'popgen/fst_in2lt_2L.png',
    caption:
      'Fst between Drosophila melanogaster lines with and without the In(2L)t inversion.',
    band: [0.36, 0.93],
    xband: [0, 0.5],
    position: 'left',
  },
  sv_multisamples: {
    src: 'multisv.png',
    band: [0.3, 1],
    position: 'left',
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
    // The split reads at both breakends with the arcs joining them, over the
    // ribbons crossing into the fused scaffold. The frame keeps one callout
    // whole, the junction's ("the same reads run unbroken on hap1"), and
    // clears the breakend callouts at the top and the row label at the left.
    src: 'sv_cgiab/junction_synteny.png',
    caption:
      'PacBio HiFi split reads at a chr13-chr3 translocation in the HG008 tumor, on GRCh38 and on the tumor assembly.',
    band: [0.3, 0.92],
    xband: [0.14, 0.86],
    position: 'center',
  },
  cnv_cgiab: {
    // depth over BAF genome-wide
    src: 'sv_cgiab/cnv_depth_baf.png',
    caption:
      'Copy ratio, read depth and B-allele frequency along chr3 in the HG008 tumor.',
    band: [0.25, 1],
  },
  sv_callset_review: {
    // Cropped to the band that carries the junction itself — the fan of curves
    // between two panels — rather than to any one pileup, since the connections
    // are the only thing on this page a card can show at thumbnail size.
    //
    // The TUMOUR PANEL rather than the three-panel composition the page shows,
    // which is a card-framing decision and not a second figure: a 5:3 crop of
    // 3072 px lands inside one panel whatever `position` says, and of the three
    // only this one has connectors in it -- centred it took the matched normal,
    // which is by construction the panel with none, so the card was a
    // featureless grey pileup for exactly the reason the figure exists.
    src: 'jbrowse-img/sv_review_tumor.png',
    caption:
      'COLO829 tumor nanopore reads at three breakpoints, in one image rendered from the command line.',
    band: [0.3, 0.75],
  },
  hic_structural_variants: {
    // the K562 fusion wedge and the arrow into it, clear of the pills on the
    // left
    src: 'hic/bcr_abl1_translocation.png',
    caption: 'GM12878 and K562 Hi-C at ABL1 and BCR.',
    band: [0.6, 1],
    xband: [0.31, 0.75],
    position: 'center',
  },
  mappability_qc: {
    // The SMN1 half of the two-locus figure: the mappability lane mostly empty,
    // the coverage lane low, and a pileup that is entirely red. The compose is
    // the better figure and the worse card — a 5:3 crop of it either takes one
    // panel anyway or straddles the two window frames.
    src: 'qc/smn1_evidence.png',
    caption:
      'NA12878 reads at SMN1 colored by mapping quality, with Umap mappability and gnomAD coverage.',
    band: [0.2, 1],
    // Keeps the lane labels: the card is three lanes whose names are what say
    // what the red is, and a centred crop cuts them off mid-word.
    position: 'left',
  },
  genomes_proteins: {
    // The structure itself, the Mol* canvas right of the genome and alignment:
    // the folded ribbon is the one card in the set that isn't a genome browser.
    src: 'protein/protein_browser_tp53.png',
    caption:
      'TP53 residue R248 in the genomes.jbrowse.org protein browser, with a P53 family alignment and the 3KMD structure.',
    band: [0.22, 0.58],
    xband: [0.62, 0.97],
  },
  tp53_structures: {
    // The 1TUP canvas below its callout: p53 on the DNA with R248 and its
    // contacts in magenta.
    src: 'protein/tp53_hotspot.png',
    band: [0.26, 0.75],
    xband: [0.6, 0.975],
    position: 'center',
  },
  protein_variants_sickle_cell: {
    src: 'protein/hbb_codon_hover.png',
    caption:
      'The HBB sickle-cell codon in the gene, an ortholog alignment and the 2HBS structure.',
    band: [0.33, 0.9],
    xband: [0.6, 0.98],
    position: 'center',
  },
  protein_variants_dog_myelopathy: {
    src: 'protein/sod1_dog10k.png',
    caption:
      'Dog10K genotypes at SOD1 E40K, with an ortholog alignment and the 7WX0 structure.',
    band: [0.2, 0.7],
    xband: [0.62, 0.98],
    position: 'center',
  },
  protein_variants_kras: {
    src: 'protein/kras_domains_three_views.png',
    caption:
      'KRAS codons 12, 13 and 61 in the gene, an ortholog alignment and the 6OIM structure.',
    band: [0.4, 0.85],
    xband: [0.62, 0.98],
    position: 'center',
  },
  protein_variants_btg2: {
    src: 'protein/btg2_v141m.png',
    caption:
      'BTG2 codons 80 and 141 in the gene, an ortholog alignment and the AlphaFold model.',
    band: [0.4, 0.85],
    xband: [0.62, 0.98],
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
    // gene-level ribbons, not the near-empty dotplot the hand-made thumb used
    src: 'sv_synteny/linear_synteny_genes.png',
    caption:
      'Three Helicobacter pylori strains, 26695, CHC155 and J99, with genes and alignments.',
    band: [0.2, 1],
  },
  mcscan_synteny_grape_peach: {
    // The two adapters together, gene pairs over their blocks, which is what
    // the tutorial is about. Starts at the ruler: higher, the band cut through
    // the location boxes and the callout chip.
    src: 'mcscan_synteny/anchors_simple.png',
    caption:
      'Grape chromosome 9 against peach chromosome G3 from an MCScan run: gene pairs over the blocks they chain into.',
    band: [0.31, 1],
  },
  multiway_synteny_grape_peach_cacao: {
    // The ribbons and the cacao genome labels between them, below the view's
    // toolbar: a top crop of this 3.5:1 capture framed only the toolbar.
    src: 'multiway_synteny/grape_peach_cacao.png',
    caption:
      'Peach, cacao and grape from one MCScan table of genes in conserved order.',
    band: [0.37, 0.86],
    xband: [0.2, 0.5],
    position: 'center',
  },
  selection_pressure: {
    // The orange LYZ ribbon among its blue neighbours with the gene row above,
    // framed to hold the whole callout beside it: any crop through this wide
    // capture's centre cut the callout's text mid-word.
    src: 'selection_pressure/lysozyme.png',
    caption:
      'Human chromosome 12 against rhesus macaque around LYZ, with ortholog pairs colored by dN/dS.',
    band: [0.3, 0.8],
    xband: [0.46, 0.8],
    position: 'center',
  },
  hg002_haplotypes: {
    // The 8p23 inversion: the reverse chain bar on both haplotypes, landmark
    // genes in opposite order, and the ribbons crossing between them, with the
    // collinear right flank beside it. xband drops the track labels.
    src: 'hg002_haplotypes_8p23_inversion.png',
    caption:
      'The 8p23.1 inversion between the maternal and paternal chromosome 8 of the T2T-HG002 diploid assembly.',
    band: [0.205, 0.835],
    xband: [0.25, 0.895],
    position: 'center',
  },
  homoeolog_synteny: {
    // The dotplot itself, past the app chrome and the coordinate readout. A
    // dotplot card wants the plot area and nothing else: the scattered segments
    // are the whole shape, and they read at card size where the axis labels do
    // not. Cropped short of the rotated x labels along the bottom for the same
    // reason.
    src: 'homoeolog_synteny/oat_ds.png',
    caption:
      'A dotplot of hexaploid oat against itself, with homoeologous gene pairs colored by dS.',
    band: [0.152, 0.86],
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
    // The human lane and the first four ape lanes with their ribbons, past
    // the app chrome and the track header.
    src: 'multiway_synteny/primate_tp53_lanes.png',
    caption:
      'TP53 on human chr17 and seven other primates, with ribbons between matching genes.',
    band: [0.22, 0.75],
  },
  circular_synteny: {
    // The two-genome circle with its density ring and ribbons, past the app
    // chrome; the circle is centred so the full width keeps both arcs.
    src: 'circular_synteny/rings.png',
    caption:
      'Human and mouse chromosomes in a circle, joined by UCSC liftOver chains, with gene density.',
    band: [0.14, 0.94],
  },
  organelle_map: {
    // The middle of the mitochondrial ring, both gene rows and the sequence's
    // name; a 5:3 card cannot hold the whole circle at a readable size.
    src: 'organelle_map/mito_ring.png',
    caption: 'The human mitochondrial genome, NC_012920.1, as a circular map.',
    band: [0.19, 0.85],
  },
  prokka_genbank: {
    // The middle of the pO157 ring with the gene labels on its right, where
    // the enterohemolysin operon sits.
    src: 'prokka_genbank/po157_ring.png',
    caption:
      'E. coli O157:H7 Sakai annotated by Prokka and opened from its GenBank file.',
    band: [0.19, 0.85],
  },
  t2t_apes_cactus_synteny: {
    // The human lane and the ape lanes under it across the MAPT inversion,
    // past the app chrome and the gene track.
    src: 'multiway_synteny/t2t_apes_cactus_mapt.png',
    caption:
      'The MAPT inversion region on 17q21.31 across human and the T2T ape genomes, from a Cactus alignment.',
    band: [0.29, 0.86],
    position: 'left',
  },
  hg38_vertebrates_synteny: {
    // The anchor lane and the mammal lanes under it, past the app chrome and
    // the gene track, where each lane's liftOver ribbons run from hg38.
    src: 'multiway_synteny/hg38_vertebrates_chr2.png',
    caption:
      'The human chromosome 2 fusion site and eight mammal genomes, joined by UCSC liftOver chains.',
    band: [0.29, 0.86],
    position: 'left',
  },
  syri_synteny: {
    // The ribbon band alone: the crossed inversion between grey syntenic
    // regions is the whole shape, and the two empty track panels above and
    // below it add nothing at card size.
    src: 'syri/col_ler_chr4.png',
    caption:
      'Arabidopsis Col-0 and Ler chromosome 4, with aligned regions colored by SyRI type.',
    band: [0.1, 0.95],
  },
  brassica_ancestral_blocks_synteny: {
    // the stack's band, where block U fans out to its three B. rapa copies
    src: 'brassica_ack/stack_chr4.png',
    caption:
      'Arabidopsis against Brassica rapa, gene pairs colored by ancestral crucifer block.',
    band: [0.2, 0.9],
  },
  odp_linkage_groups_synteny: {
    // the stack's lower bands, where the groups run as bundles; the dotplots
    // carry callouts
    src: 'linkage_groups/alg_stack.png',
    caption:
      'Comb jellies, a jellyfish, amphioxus and sponges, with ortholog ribbons colored by ancestral linkage group.',
    band: [0.47, 0.96],
    xband: [0, 0.55],
  },
  allvsall_synteny: {
    // The five-strain stack, past the app chrome. collapseEmptyRows on this
    // figure's own spec dropped every row's "No tracks active" chip to a bare
    // scalebar, so unlike the grape/peach/cacao card above there's no centered
    // label to dodge — the crop can run wide and read as whole-genome zoomed
    // out.
    src: 'multiway_synteny/ecoli_pangenome.png',
    caption: 'Five E. coli strains from one minimap2 all-vs-all alignment.',
    band: [0.17, 1],
    position: 'left',
  },
  pangenome_ecoli: {
    // Per-strain presence/absence, the projection that replaced the genotype
    // matrix on this card. Framed past the app chrome and
    // coordinate ruler, row labels kept on the left. The source figure now
    // carries the aggregate depth curve above those rows, and the band takes in
    // the bottom of it: a dark curve over four blue rows is a card with a shape,
    // where the rows alone were a flat blue rectangle.
    src: 'pangenome/pav.png',
    caption:
      'E. coli K12 genes with the pggb pangenome depth of five strains and presence per strain.',
    band: [0.29, 1],
    position: 'left',
  },
  genomes_synteny: {
    // curved ribbons: the blue reverse-strand sweep
    // crossing the pink forward-strand, indels dropped to white
    src: 'genomes_synteny/ribbons_curved.png',
    caption: 'TNNT3 in hg38 and T2T-CHM13, joined by liftOver.',
    // the two gene panels and the ribbons between them; the [0, 0.95] band drops
    // the app header, which also carries the figure's baked-in callout text
    band: [0.28, 0.95],
  },
  genomes_basics: {
    // phyloP bars over the top of the 470-way alignment they were scored from
    src: 'genomes_basics/multiz_alignment.png',
    caption:
      'TP53 at single-base zoom, with the protein translation, phyloP and the 470-way mammal alignment.',
    band: [0.27, 0.72],
    xband: [0.05, 0.95],
  },
  pangenome_hprc: {
    // The deletion band running down from the graph into the phased VCF's
    // records, which is the question the page ends on. Not a force drawing, which the repeats card already is. Stops
    // above the graph pane because the arrow and the callout into it are
    // hand-added paint.
    src: 'pangenome/hprc_graph_vs_callset.png',
    caption: 'HLA-DRB5 on GRCh38, with HPRC genotypes and the pangenome graph.',
    band: [0.11, 0.468],
  },
  pangenome_hprc_repeats: {
    // The KIV-2 window force-directed with its bubbles haloed: the knot of
    // loops and LPA's label, below the linear lanes and left of the key.
    src: 'pangenome/hprc_lpa_kiv2.png',
    caption:
      'The LPA KIV-2 repeat array on GRCh38, with UniProt kringle domains and the HPRC pangenome graph.',
    band: [0.53, 0.86],
    xband: [0.12, 0.71],
    position: 'center',
  },
  pangenome_mouse: {
    // The Nnt bubble in the graph pane, its halo and callout, left of the key.
    src: 'pangenome/graph_mouse_nnt_halos.png',
    caption:
      'The C57BL/6J Nnt deletion in the mouse strain pangenome, as bubbles and as a graph.',
    band: [0.6, 0.95],
    xband: [0.43, 0.71],
    position: 'center',
  },
  pangenome_fly: {
    // Cyp28d1 over the callset's duplication alleles, row labels cut.
    src: 'pangenome/fly_cyp28d1.png',
    band: [0.1, 0.45],
    xband: [0.28, 0.68],
    position: 'center',
  },
  pangenome_rice: {
    // GW5 over the callset's three grain-width alleles, row labels cut.
    src: 'pangenome/rice_qsw5.png',
    band: [0.1, 0.45],
    xband: [0.3, 0.85],
    position: 'center',
  },
  pangenome_arabidopsis_genes: {
    // RPS5 in the presence/absence matrix, row labels cut.
    src: 'pangenes/rps5_matrix.png',
    caption:
      'RPS5 present in some Arabidopsis accessions and absent from others, as lanes and as a matrix.',
    band: [0.4, 1],
    xband: [0.35, 0.75],
    position: 'center',
  },
  soybean_rhg1: {
    // Jack's, Peking's and Williams 82's Rhg1 copies joined by synteny
    // ribbons, three copies over one, from Jack's lane down to Williams 82's
    // genes.
    src: 'soybean/rhg1_assemblies.png',
    band: [0.2, 0.76],
    xband: [0, 0.55],
    position: 'center',
  },
  pangenome_tomato: {
    // fw3.2's lanes, ribbons fanning from SL4.0's one copy to the cultivated
    // lanes' two and three.
    src: 'pangenome/tomato_fw32_lanes.png',
    band: [0.35, 0.95],
    position: 'center',
  },
  pangenome_dog: {
    // AMY2B's threads: Basenji_China#1's one-copy loop inside Alfie#1's
    // five-copy loop, under the gene's exons.
    src: 'pangenome/dog_amy2b_threads.png',
    band: [0.42, 0.9],
    xband: [0.15, 0.6],
    position: 'center',
  },
  pangenome_arabidopsis: {
    // RPS5's threads: KBS-Mac-74's bypass of the gene beside TueWa1-2's
    // 6.2 kb loop at its 3' end.
    src: 'pangenome/arabidopsis_rps5_threads.png',
    band: [0.55, 0.9],
    xband: [0.3, 0.75],
    position: 'center',
  },
  pangenome_celegans: {
    // peel-1 and zeel-1 over the callset's alleles without the element, row
    // labels cut.
    src: 'pangenome/worm_peel1.png',
    band: [0.1, 0.45],
    xband: [0.1, 0.9],
    position: 'center',
  },
  pangenome_hprc_haplotypes: {
    // The haplotype lanes across the whole window, down to where the CFHR3
    // form gives way to the deletion's.
    src: 'pangenome/hprc_cfhr_lanes.png',
    band: [0.5, 1],
    position: 'center',
  },
  // The HAL projected onto K12 as a MAF: the coverage band and one colored row
  // per strain, under the K12 gene lane. It used to be this tutorial's variant
  // matrix, deliberately echoing the pggb card — but the two cards then read as
  // the same genotype grid, and the base-level MAF is the projection only the
  // Cactus pipeline has. Frame the conservation band down through the strain
  // rows, left half only so their labels stay in — NOT from the gene lane down,
  // which is what [0.4, 0.98] did: three gene bars over a lot of white filled
  // half the card, and the alignment rows the card is about were a thin strip at
  // the bottom.
  pangenome_cattle: {
    // The KIT window from the variants track down: the breed-labelled genotype
    // matrix with its solid alt-allele block, over the graph's deletion arc and
    // its insertion loops. The xband drops both legends.
    src: 'pangenome/bovine_kit.png',
    caption: 'A deletion upstream of KIT in the bovine super-pangenome.',
    band: [0.3, 0.97],
    xband: [0, 0.8],
    position: 'left',
  },
  pangenome_cactus: {
    // The K12 genes over the graph's MAF rows, strain names kept, up to where
    // the other four strains drop out.
    src: 'pangenome_cactus/maf.png',
    caption: 'Five E. coli strains aligned to K12 by Minigraph-Cactus.',
    band: [0.33, 1],
    position: 'left',
  },
  // The genome-wide TCGA-BRCA CNV cohort matrix with the recurrence track
  // and its peak callouts above it.
  tcga_cohort_cnv: {
    src: 'tcga/cohort_cnv_genome.png',
    caption:
      'Copy-number segments for TCGA breast tumors across the genome, with gain and loss frequency.',
    band: [0.12, 0.6],
    position: 'center',
  },
  tcga_cohort_mutations: {
    // the genome-wide recurrence rows, a different gene tallest in each subtype,
    // from the row names to chr19
    src: 'tcga/mutation_recurrence_genome.png',
    caption:
      'Mutation rate per gene for TCGA breast tumors, by receptor subtype.',
    band: [0.07, 1],
    position: 'left',
  },
  // The 2504-row cohort heatmap rather than the page's hero, left of the
  // CCL3L1 / CCL4L1 pill.
  population_cnv: {
    src: 'cnv1000g/zarr_cohort.png',
    caption:
      '1000 Genomes copy number at CCL3L1 and CCL4L1, read from a Zarr store.',
    band: [0.3, 0.75],
    xband: [0.15, 0.68],
    position: 'center',
  },
  // Overlaid multi-wiggle coverage, the most figure-like of the cookbook
  // recipes. Skip the app header and its navigation row.
  cookbook: {
    src: 'cookbook_multiwig.png',
    caption: 'Copy number for eight samples at the human amylase (AMY) genes.',
    band: [0.24, 1],
  },
  // The partitioned track, which is the page's whole result, from its track
  // header down. Anchored left because the class names down the gutter are the
  // half that says what happened — the same window packed into one lane is the
  // top part of the same figure.
  //
  // The band is into the COMPOSED figure, whose two equal-height parts are the
  // colored form over the partitioned one, so the lower part starts at 0.5 and
  // the 0.42 that used to skip the app header is 0.71 here.
  repeatmasker_classes: {
    src: 'cookbook_color_by_type_two_ways.png',
    caption:
      'RepeatMasker at human 17q21, as one row and as a row per repeat class.',
    band: [0.71, 1],
    position: 'left',
  },
  gene_density: {
    // The four whole-chromosome bands, below the app header and the view's
    // toolbar: the gene and Alu bands sharing their peaks is the card.
    src: 'gene_density_chr1.png',
    caption:
      'Gene, Alu, L1 and simple-repeat density along human chromosome 1.',
    band: [0.18, 0.8],
    // the track labels and the 1p arm, where the gene and Alu peaks sit; a
    // centred crop lands on the centromere gap
    position: 'left',
  },
  protein_domains: {
    // the one exon, ending in SET on the top row and running into the eIF2
    // gamma domains on the rows below
    src: 'protein_domains/suvar39.png',
    caption: 'Pfam protein domains on honey bee Su(var)3-9 transcripts.',
    band: [0.45, 0.97],
    xband: [0.415, 0.648],
  },
  alu_age: {
    // The binned frame below the app header and the view's toolbar: the grey
    // count over the young share turning from red to blue is the card.
    src: 'alu_age/binned.png',
    caption:
      'Alu copies along human chromosome 1, and the share of them in the AluY subfamily.',
    band: [0.3, 0.98],
  },
  read_marks: {
    // The depth dip and the red and tan rows that span the deletion, with
    // both callout pills in frame.
    src: 'read_marks/depth.png',
    caption:
      "NA12878's reads at a one-copy deletion in EFCAB8: depth halves, and the pairs and split reads spanning it run across the gap.",
    band: [0.38, 0.8],
    xband: [0.28, 0.93],
    position: 'center',
  },
}
