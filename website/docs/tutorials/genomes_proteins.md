---
title: Proteins on genomes.jbrowse.org
sidebar_label: genomes.jbrowse.org (proteins)
description:
  Type a gene into the protein browser and open its exons, its 3D structure and
  a protein alignment as one linked JBrowse session, then launch the same views
  from a gene's right-click menu
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
---

A missense variant changes one codon, and what it does depends on where that
residue sits in the folded protein and how conserved it is across related
proteins. The [protein browser](https://genomes.jbrowse.org/protein-browser/) on
genomes.jbrowse.org takes a gene symbol and opens the gene, its 3D structure and
an alignment of related proteins as one JBrowse session, linked so that a
residue picked in one view lights up in the other two. We start on _TP53_ at
R248, a cancer hotspot, stop at the grapevine seedlessness gene _VviAGL11_, on
its AlphaFold model, and end on _NLRP1_, whose domains differ between mammals.
We:

- open _TP53_ on R248 from the protein browser, which launches a linear genome
  view, an alignment view and a Mol\* structure as one linked session
- change what the session opens on: a domain, a residue, a partner, a structure
  or a coloring, and color _VviAGL11_'s AlphaFold model by its confidence
- add the protein3d and msaview plugins to your own JBrowse, then launch a
  structure from the gene's right-click menu with **Launch → Protein view...**,
  choosing the structure source and the isoform
- launch an ortholog alignment of _NLRP1_ with **Launch → MSA view...**, then
  read NCBI's conserved domains on it and UniProt's domains as a genome track

## Prerequisites

- for the right-click route in your own JBrowse, the protein3d and msaview
  plugins from the plugin store
  ([Add the plugins to your own instance](#add-the-plugins-to-your-own-instance));
  genomes.jbrowse.org already loads them

## The data

Nothing to download: the protein browser and the two plugins fetch from these
services, per gene, when you open a session.
[Add the plugins to your own instance](#add-the-plugins-to-your-own-instance)
covers your own JBrowse.

<details>
<summary>The files</summary>

| What it is                                                                                                                  | File                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AlphaFold DB, the predicted structures                                                                                      | [alphafold.ebi.ac.uk](https://alphafold.ebi.ac.uk/)                                                                                                                                                                                                                                                                                                                        |
| PDBe, the experimental structures                                                                                           | [pdbe/](https://www.ebi.ac.uk/pdbe/)                                                                                                                                                                                                                                                                                                                                       |
| UniProt, the protein each gene encodes and the projected Domains, Chains, Mutations and AA Modifications tracks             | [www.uniprot.org](https://www.uniprot.org/)                                                                                                                                                                                                                                                                                                                                |
| InterPro, the protein browser's domain map and the Pfam seed alignments                                                     | [interpro/](https://www.ebi.ac.uk/interpro/)                                                                                                                                                                                                                                                                                                                               |
| PDBe-KB, the protein browser's partner and ligand lists                                                                     | [pdbe-kb/](https://www.ebi.ac.uk/pdbe/pdbe-kb/)                                                                                                                                                                                                                                                                                                                            |
| UniRef, the cluster a protein with no NCBI orthologs is aligned with                                                        | [uniref](https://www.uniprot.org/help/uniref)                                                                                                                                                                                                                                                                                                                              |
| NCBI's ortholog report, the rows of an ortholog alignment                                                                   | [rest-api/](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/reference-docs/rest-api/)                                                                                                                                                                                                                                                                                        |
| NCBI's Conserved Domain Database, the alignment's domain overlay                                                            | [cdd.shtml](https://www.ncbi.nlm.nih.gov/Structure/cdd/cdd.shtml)                                                                                                                                                                                                                                                                                                          |
| The 1000 Genomes 30x CRAMs of a Δ32/Δ32, a Δ32/+ and a +/+ sample; the CCR5 figure reads slices of them around the deletion | [HG00137.final.cram](https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/data/ERR3240143/HG00137.final.cram)<br>[HG00101.final.cram](https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/data/ERR3240118/HG00101.final.cram)<br>[HG00096.final.cram](https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/data/ERR3240114/HG00096.final.cram) |

</details>

## Open TP53 in the protein browser

We'll start on _TP53_'s R248, one of the residues most often mutated in human
cancer, where the protein contacts DNA. Open the
[protein browser](https://genomes.jbrowse.org/protein-browser/) and click the
**TP53** chip, which focuses the page on that residue:

- The page draws the protein end to end with its InterPro domains, marks R248 on
  the ruler, and shows the focus beside the launch button as **Opens at Cancer
  hotspot R248**.
- Tick **Advanced**. The **Structure** box shows the entry the chip picked,
  3KMD, the DNA-binding core of p53 bound to DNA.
- Set **Color** to **AlphaMissense pathogenicity**, which colors each residue by
  how damaging AlphaMissense predicts a substitution there to be.
- Click **Open in JBrowse ↗**.

<Figure caption="The TP53 chip focuses the page on R248, ticked on the protein map. Advanced shows the structure it picked and the AlphaMissense coloring." src="/img/protein/protein_browser_page.png" />

The protein browser page also opens a gene of your own:

- type its symbol into the search box and press **Search**, which opens the same
  card with no focus
- under **Advanced**, the species box takes any species name or NCBI taxon ID
  whose genome genomes.jbrowse.org hosts with NCBI gene annotation
- the chips after **TP53** open other organisms on a residue each, such as
  rifampicin resistance in _M. tuberculosis_ _rpoB_

## Read the TP53 session

Open in JBrowse opens a new tab with one session and three views of the same
transcript:

- **The gene**, its coding exons back to back with the introns cut out, read 5′
  to 3′, above ClinVar's variants and AlphaMissense's scores
- **The alignment**, the seed alignment of the Pfam family R248 falls in, P53,
  opened on the columns around R248 with the _TP53_ row, linked to the gene, in
  the middle. The launch button's tooltip names the alignment before you click.
- **The structure**, 3KMD in [Mol\*](https://molstar.org/), with R248 selected

Hover a codon in the gene view and its residue lights up on the structure and
its column in the alignment; hover the structure or the alignment and the codon
lights up in turn. [g2p_mapper](https://github.com/cmdcolin/g2p_mapper) maps
each position through the transcript's coding sequence, so hovering an intron, a
UTR or a residue outside the structure highlights nothing.

<Figure caption="TP53 as the protein browser opens it: the coding exons over ClinVar (red: pathogenic) and AlphaMissense, the P53 family alignment, and 3KMD. Codon 248, its alignment column and Arg248 in each chain mark one residue." src="/img/protein/protein_browser_tp53.png" />

## Change what the TP53 session opens on

The page picks the session's alignment and structure from the focus beside the
launch button. Click **Clear** to drop it, and choose another:

- **A domain**: click a block on the map's Domains row. The session opens on the
  domain, with the seed alignment of its Pfam family.
- **A residue**: type a position into the **Residue** box, which Advanced shows
  while nothing is focused. The alignment becomes the Pfam seed of the domain
  the residue falls in, and the structure the PDB entry in which that residue
  was seen touching DNA, a small molecule or another protein, else the AlphaFold
  model.
- **A partner or a ligand**: under Advanced, click **Partners…** or **Ligands…**
  on the map to list the proteins and small molecules PDB entries show touching
  this one. Clicking one opens the complex they were seen in.
- **A truncation**: under a focused residue, **More about residue** offers to
  open on the residues a stop codon there, or skipping its exon, would remove.
- **Nothing**: the session opens on the whole gene, the AlphaFold model and an
  alignment of the gene's orthologs from NCBI, one per species, built in the
  browser when the session opens. NCBI lists orthologs for vertebrates and
  insects; any other protein gets its UniRef50 cluster instead.

Two more boxes under Advanced change the structure itself:

- **Structure** overrides the pick with any AlphaFold or PDB entry
- **Color** also offers ClinVar pathogenic variants and, on an AlphaFold model,
  AlphaFold confidence (pLDDT)

The page URL holds the gene, the focus and the structure, so
[?gene=TP53&ref=9606&residue=248&structure=3kmd](https://genomes.jbrowse.org/protein-browser/?gene=TP53&ref=9606&residue=248&structure=3kmd)
reopens this launch.

## Color VviAGL11's AlphaFold model by pLDDT {#an-alphafold-model-colored-by-plddt}

_VviAGL11_ is the grapevine seedlessness gene, with the R197L change
([Royo et al. 2018](https://doi.org/10.1104/pp.18.00259)). NCBI names it
_MADS5_, on the minus strand of chr18 in the Pinot Noir reference. Its AlphaFold
model, UniProt A0A217EJJ0, was predicted from the protein of the seedless
cultivar Sultanina, so residue 197 of the model is leucine, where the Pinot Noir
genome codes arginine. The PDB has no structure of the protein, so the session
opens on the model. Open the protein browser on residue 197:

- open
  [genomes.jbrowse.org/protein-browser/?gene=AGL11&ref=29760&residue=197](https://genomes.jbrowse.org/protein-browser/?gene=AGL11&ref=29760&residue=197)
  and click **Open in JBrowse ↗**
- type `chr18:32255673-32255763[rev]` into the location box. `[rev]` keeps the
  minus-strand gene reading left to right
- click **Reset Zoom**, the circular arrow at the top right of the structure, to
  fit the whole model
- hover column 197 of the `wine_grape_query` row in the alignment

The model opens colored by pLDDT, AlphaFold's per-residue confidence, which the
protein view's palette menu sets as **pLDDT confidence (AlphaFold)**. Dark blue
is very high, light blue confident, yellow low and orange very low, and the
header's **pLDDT** row shows the same scale along the sequence.

<Figure src="/img/protein/agl11_codon_hover.png" caption="VviAGL11 at codon 197 with its UniRef alignment and the AlphaFold model colored by pLDDT. The model has Leu where Pinot Noir codes Arg, and its confidence drops there." />

## Add the plugins to your own instance

The plugin store lists the two plugins as **Protein3d** and **MSAView**, and
[](/docs/user_guides/plugin_store) covers each way to install them.

The protein3d and msaview plugins add view types launched from a gene's
right-click menu, so they appear wherever JBrowse hosts more than one view:

- JBrowse Web and Desktop
- [](/docs/jbrowser)'s `JBrowseRApp`, which takes both runtime plugins and a
  `views` list[^session]

The single-view embedded components host only a linear genome view, and
[anywidget](/docs/jbrowse_anywidget)'s `JBrowseApp` loads no plugins yet, so
neither view type appears there.

## Launch from the gene's right-click menu

The protein browser picks the structure and the alignment for you. A gene's
right-click menu, in any JBrowse with the protein3d and msaview plugins, lets
you pick both, and starts from a gene already on screen.

Open [hg38 on genomes.jbrowse.org](https://genomes.jbrowse.org), type `TP53`
into the location box, and right-click the gene. Its **Launch** submenu has
**Protein view...** from protein3d and **MSA view...** from msaview. Choose
**Launch → Protein view...**.

The dialog opens on its **Structures for TP53** tab:

- The bar at the top names the UniProt entry found from the transcript's
  accession and gene name, the reviewed one where there is one. **Change** picks
  another.
- The list holds AlphaFold's model, checked, then the experimental PDB entries
  for the protein, alone and with partners. Check several to open them in one
  view, superposed.
- **Choose transcript isoform** opens on the isoform you right-clicked, picks
  which transcript becomes the query, and tags the isoforms whose translation
  matches the structure's residues.
- **Launch** renders the structure.

<Video src="/media/proteins/genomes_protein_launch.mp4" caption="TP53's right-click launcher, the dialog listing the protein's structures, and the AlphaFold model Launch renders. Hovering a coding position picks out its residue." />

The structure opens beside the genome view, or under it with **Open beside the
genome view** unticked, linked the same way as the protein browser's:

- **The Pairwise alignment panel** shows each residue the structure lacks as a
  gap, where the structure's sequence differs from the transcript's translation.
  **Import manual alignment...** in the view menu takes a pairwise alignment of
  your own in Clustal format instead.
- **A gene track of your own** works when its features have a protein or
  transcript ID the lookup recognizes, as the hosted configs' **NCBI RefSeq -
  RefSeq All** and **NCBI RefSeq - RefSeq Curated** tracks do.
- **Per-residue tracks** in the protein view show pLDDT, domains, helices and
  hydrophobicity.

Leave **Open beside the genome view** ticked, then click the nuclear export
signal on the alignment panel's **Motif** row, which selects its residues and
bands their codons on the gene. With just the genome view and the structure side
by side, each gets half the window, wide enough to read a codon beside the
residue it encodes. Turn on **ClinVar variants (NCBI)** in the genome view to
see the records under those codons.

<Figure caption="The nuclear export signal clicked on the AlphaFold model's Motif row: its codons band the gene over their ClinVar records, and its residues are outlined on the structure." src="/img/protein/connected.png" />

### Pick another structure source or view

The dialog's other tabs take a structure from elsewhere:

- **Similar structures (Foldseek)** searches for structures of a similar shape
- **Your file or URL** takes a PDB or mmCIF file of yours

Click the arrow beside **Launch** to list everything the dialog can build, and
choose **Launch 1D protein annotation view**. It opens a linear genome view
whose genome is the protein. The plugin registers the UniProt accession as a
temporary assembly with the amino-acid sequence as its reference, so coordinates
are residues. The view opens with these tracks on:

- **UniProt features**, a section per feature type
- **Antigen**
- **AlphaFold confidence** (pLDDT) and **AlphaMissense scores**
- **ClinVar**, the transcript's missense variants

<Figure src="/img/protein/annotation_1d.png" caption="TP53 above its 1D protein view, on residues rather than base pairs. Across the DNA-binding domain (orange bar) AlphaFold is confident (dark blue), AlphaMissense runs red and ClinVar's pathogenic calls (dark red) crowd." />

<Video src="/media/proteins/annotation_1d.mp4" caption="TP53's launch dialog opened on the arrow beside Launch, then the 1D annotation view." />

<Video src="/media/proteins/variant_to_residue.mp4" caption="TP53 exon 7 over the five single-base missense changes at codon 248, beside the p53 core domain. Hovering the R248 codon in the genome marks residue 248 in the fold." />

Launch an alignment from the same right-click menu too, and each panel's menu
has **Arrange all views → Side by side**, which puts the genome, alignment and
structure in three columns.

<Video src="/media/proteins/tiled_views.mp4" caption="TP53's gene menu launching an alignment and a structure, then Arrange all views → Side by side. One hover in the genome moves the highlight in both." />

## Launch an ortholog alignment of NLRP1

**Launch → MSA view...** builds an alignment from the orthologs NCBI publishes
for most annotated genes, one per species, with the rows and the aligner yours
to choose. We'll use _NLRP1_, an inflammasome sensor whose domain architecture
varies between mammals. Type `NLRP1` into the location box, right-click the gene
and choose **Launch → MSA view...**. The dialog opens on its **Orthologs** tab:

- **Query species** is the species the gene came from, free text resolved
  against NCBI's taxonomy: a scientific name, a common name or a taxon id
- **Rows to align** is how many species to build. NCBI orders its ortholog
  report from the reference organisms outward, so the box takes the closest N
- **Choose isoform** picks which transcript becomes the query row, the one the
  genome view stays linked to
- **MSA Algorithm** sets which aligner EBI runs, Clustal Omega by default
- **BLAST query**, a separate tab, takes a gene with no resolvable symbol

Press **Submit**. With **Open beside the genome view** ticked, as it is by
default, the alignment opens beside the genome view at residue zoom on the N
terminus, with a tree on the left and NCBI's conserved domains drawn over the
residues once NCBI returns them. Choose **View → Zoom → Fit width** (View is the
eye icon in the alignment's toolbar) to put the whole alignment on screen, the
zoom at which the domain blocks are readable.

<Figure src="/img/genomes_msa/launch_sequence.png" caption="The Launch MSA view dialog on its Orthologs tab, then the alignment Submit builds, fit to width. Each colored block is a domain NCBI calls on that species' protein: the NACHT, FIIND and CARD blocks line up down the rows, and some rows have no pyrin block." />

### Read NLRP1's conserved domains on the MSA

Each colored block is an NCBI conserved domain, drawn in alignment columns.

The domain calls come from NCBI's protein records. For a protein NCBI has no
calls for:

- `react-msaview-cli interproscan` scans the sequences into a domain file.
- **File → Open annotation file...** reads that file in. The dialog's _How to
  make one_ link opens a
  [walkthrough](https://gmod.org/JBrowseMSA/tutorials/protein_family) that also
  covers `interpro`, the route for rows that are UniProt accessions.

### Load NLRP1's UniProt domains as a genome track

UCSC projects UniProt's annotations onto the genome, so the hosted hg38 config
holds them as tracks. Turn on **UniProt - Domains** (under Genes and Gene
Predictions) in the linear view you launched from, then narrow it to one record:

- In **Filter by...** in the track menu, add the row `uniProtId` is `Q9C000`,
  the gene's reviewed UniProt entry. Without it, the track draws a domain once
  per isoform, and isoforms sharing exons overlap.
- **UniProt - Chains**, **Mutations** and **AA Modifications** hold the rest of
  the record, projected the same way.

<Figure src="/img/genomes_msa/genomic_domains.png" caption="NLRP1 reversed to read from its N terminus, with UniProt - Domains filtered to the gene's reviewed entry. Each domain sits over the exons that encode it, Pyrin first and CARD last." />

For a genome UCSC projects no UniProt record onto, or for your own gene models,
[](/docs/tutorials/protein_domains) shows how to call Pfam domains on the
proteins and place each one on the exons that encode it, as a track of the same
kind.

## Open the same views on other genes

Open a figure's live link to load its session, then hover the highlighted codon
in the genome view: each protein view highlights the residue that codon
encodes.[^constructs]

<Figure src="/img/protein/tp53_y220c.png" caption="TP53 codon 220 in a CRISPR scan, above the p53 surface in wild type, Y220C and Y220C with rezatapopt, from one camera. Y220C opens a pocket that the drug fills." />

<Figure src="/img/protein/brca1_m1775r_pocket.png" caption="BRCA1 codon 1775 with function scores and ClinVar, above the BACH1 peptide in its pocket on wild-type BRCA1 and on M1775R, where Arg1775 takes the place of the peptide's phenylalanine. Arg, Val and Lys at codon 1775 all score as loss of function." />

<Figure src="/img/protein/snca_e46k.png" caption="SNCA codons 46 and 80, above one layer of the wild-type and E46K α-synuclein fibrils. Glu46 touches Lys80 in wild type; in E46K the two sit on opposite sides of a different fold." />

<Figure src="/img/protein/tp53_r273h.png" caption="TP53 codon 273 in a CRISPR scan, above p53 on DNA in wild type and R273H, from one camera. Arg273 reaches a DNA phosphate; the shorter His273 stops farther from it." />

<Figure src="/img/protein/kras_g12c.png" caption="KRAS codon 12 with its single-base missense changes, above the KRAS surface in wild type, G12C and G12C with sotorasib, from one camera. The drug bonds Cys12 in a pocket under switch II." />

<Figure src="/img/protein/hbb_e6v.png" caption="HBB at the sickle codon with its two single-base changes, above wild-type and sickle hemoglobin. Val6 sits in a pocket of the next molecule; wild-type Glu6 has no partner." />

<Figure src="/img/protein/ccr5_delta32.png" caption="CCR5 reads from a Δ32/Δ32, a Δ32/+ and a +/+ sample over the deletion, which shifts the frame to an early stop, then the receptor bound by HIV gp120 beside what Δ32 leaves of it." />

<Figure src="/img/protein/ccr5_delta32_gene.png" caption="CCR5 on hg38 above the Δ32 allele as its own assembly. The deletion is the pinch between the two alignment blocks, and the Δ32 coding sequence stops early." />

<Figure src="/img/protein/apoe_e4.png" caption="APOE under FinnGen Alzheimer's disease statistics, above apoE ε3 (AlphaFold) and ε4 (1B68) from one camera. In ε3 Glu109 holds Arg61; in ε4 Arg112 takes Glu109 and Arg61 swings free." />

<Figure src="/img/protein/f5_leiden.png" caption="F5 under FinnGen venous thromboembolism statistics, above factor Va bound to activated protein C (9MOV). Arg506, the residue Leiden changes, sits in the protease's cutting pocket." />

<Figure src="/img/protein/cftr_f508.png" caption="CFTR codon 508 with ClinVar (red: pathogenic), above 5UAK. Phe508, the residue F508del removes, packs against Arg1070 in a loop of the membrane domain." />

## See also

- [](/docs/tutorials/genomes_basics)
- [](/docs/tutorials/genomes_synteny)
- [](/docs/tutorials/tp53_structures)
- [](/docs/tutorials/protein_variants_sickle_cell)
- [](/docs/tutorials/protein_domains)

## External links

- [Protein browser](https://genomes.jbrowse.org/protein-browser/)
- [JBrowseMSA user guide](https://github.com/GMOD/JBrowseMSA/blob/main/docs/user_guide.md)
- [jbrowse-plugin-protein3d](https://github.com/GMOD/jbrowse-plugin-protein3d)
- [jbrowse-plugin-msaview](https://github.com/GMOD/jbrowse-plugin-msaview)
- [g2p_mapper](https://github.com/cmdcolin/g2p_mapper)
- [AlphaFold DB](https://alphafold.ebi.ac.uk/)
- [UniProt](https://www.uniprot.org/)
- [InterPro](https://www.ebi.ac.uk/interpro/)
- [NCBI Datasets gene orthologs](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/reference-docs/rest-api/)
- [NCBI Conserved Domain Database](https://www.ncbi.nlm.nih.gov/Structure/cdd/cdd.shtml)
- [Proteins in the Genome Browser](https://github.com/GMOD/proteinbrowser)

## Citations

- [_Proteins in the Genome Browser_](https://doi.org/10.1016/j.jmb.2026.169645)
  (_Journal of Molecular Biology_, 2026), the approach this page uses
- Royo et al. (2018).
  [The major origin of seedless grapes is associated with a missense mutation in the MADS-box gene VviAGL11](https://doi.org/10.1104/pp.18.00259)
- Varadi et al. (2024).
  [AlphaFold Protein Structure Database in 2024: providing structure coverage for over 214 million protein sequences](https://doi.org/10.1093/nar/gkad1011)

[^constructs]:
    Some of these crystals contain engineered mutations. In the Y220C figure,
    2J1X and 9S9O have the stabilizing M133L, V203A, N239Y and N268D, none of
    them in the pocket. In the KRAS figure, 6OIM has C51S, C80L and C118S, which
    remove the construct's other cysteines a covalent drug could react with.

[^session]:
    A `ProteinView` entry in a session-spec URL opens a connected view for demo
    links and embedded apps. The short form takes `uniprotId`, `transcriptId`
    and a `connectedView` with the `assembly`, `loc` and `tracks` to look the
    transcript up in; the plugin derives the AlphaFold structure and translates
    the transcript's CDS. The explicit form takes a structure `url`, feature and
    protein sequence, for a transcript that is in no loaded track. A
    `ProteinView` with only a `url` opens as a standalone structure. The
    protein3d
    [launching guide](https://github.com/GMOD/jbrowse-plugin-protein3d/blob/main/docs/launching.md#a-structure-connected-to-the-genome)
    has both forms.
