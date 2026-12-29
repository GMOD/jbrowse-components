---
title: Protein structure and alignment views
description:
  Open a gene's 3D structure or an alignment of related proteins from its
  right-click menu, linked to the genome view residue by residue
guide_category: Views
search_tags: alphafold pdb msa codon
---

Two plugins add protein views to JBrowse. Protein3d draws a 3D structure, and
MsaView draws a multiple sequence alignment. Both open from a gene's right-click
menu and stay linked to it:

- Hover a codon to light its residue on the structure and its column in the
  alignment.
- Hover a residue or a column to light the codon.
- An intron, a UTR or a residue missing from the structure lights nothing.

<Figure caption="p53's nuclear export signal, clicked on the AlphaFold model's Motif row, bands its codons on the gene over their ClinVar records." src="/img/protein/connected.png" />

For a worked example, see [](/docs/tutorials/genomes_proteins).

## Install the plugins

Every genome on [genomes.jbrowse.org](https://genomes.jbrowse.org) loads both
plugins already. In your own JBrowse Web or Desktop, install **Protein3d** and
**MsaView** as [](/docs/user_guides/plugin_store) describes. Of the embedded
components, [](/docs/jbrowser)'s `JBrowseRApp` can show the two views. A
component with a single linear genome view cannot.

## Open a structure from a gene

Right-click a gene and choose **Launch → Protein view...**. The dialog opens on
the structures known for that gene:

- The bar at the top names the UniProt entry found from the transcript's
  accession and gene name. **Change** picks another.
- The list holds AlphaFold's model, checked, then the experimental PDB entries.
  Check several to open them superposed in one view. **Add PDB ID** takes an
  entry the list lacks.
- **Choose transcript isoform** sets the transcript the structure is mapped to,
  and tags the isoforms whose translation matches the structure.
- **Similar structures (Foldseek)** searches for structures of a similar shape.
- **Your file or URL** takes a PDB or mmCIF file of yours, such as a ColabFold
  model.

<Video src="/media/proteins/genomes_protein_launch.mp4" caption="TP53's right-click launcher, the dialog listing its structures, and the AlphaFold model Launch renders." />

A gene track of your own works when its features have a protein or transcript ID
the lookup recognizes.

## Read the structure's alignment panel

The panel above the structure lines up two sequences: **GENOME** is the
transcript's translation and **STRUCT** is the structure's. A residue the
structure lacks is a gap, and a residue where the two differ is marked.

- The ruler under them counts in the numbering the structure's authors chose.
- The feature rows come from UniProt. Click a feature to select its residues on
  the structure and band its codons on the gene. The genome view moves to them.
- In a complex, the chain picker in the header sets which chain is mapped to the
  gene. The plugin starts on the chain whose sequence aligns to the transcript.
- **Import manual alignment...** in the view menu takes a pairwise alignment of
  your own in Clustal format.

## Color the structure

The palette menu in the header sets the coloring:

- **pLDDT confidence (AlphaFold)** shows how sure AlphaFold is of each residue:
  dark blue is very high, light blue confident, yellow low and orange very low.
- **Domains from the alignment** takes its colors from an alignment open in the
  same session, whose rows show NCBI's conserved domains and sites.
- **Show domains on the genome**, in the alignment's view menu, adds the domains
  to the genome view as a track. The item appears once the domains have loaded,
  if NCBI has any for the isoform you aligned. A predicted `XM_` isoform may
  have none, so pick an `NM_` one.
- If the gene is drawn in reading frame colors, untick **Show → Show CDS reading
  frame colors** in the genome view's menu so they don't mix with the domains'.

<Figure src="/img/protein/kras_domains_three_views.png" caption="KRAS cancer hotspots G12, G13 and Q61. Each conserved site keeps one color on the gene, in the alignment and on the structure, where its side chains draw as sticks." />

To label a codon in every view, drag across it on the genome view's scale bar,
pick **Highlight region**, then **Edit label...** from the link chip at the top
of the band. [](/docs/user_guides/highlights) covers importing a BED file of
them.

## Draw a protein's annotations in one dimension {#protein-annotation-view}

Click the arrow beside **Launch** and choose **Launch 1D protein annotation
view**. It opens a linear genome view whose coordinates are residues, with
tracks for UniProt's features, AlphaFold's confidence, AlphaMissense's scores
and ClinVar's missense variants.

<Figure src="/img/protein/annotation_1d.png" caption="TP53 beside its 1D protein view. AlphaFold's confidence, AlphaMissense's scores and ClinVar's variants line up under the DNA-binding domain." />

<Video src="/media/proteins/annotation_1d.mp4" caption="The arrow beside Launch in TP53's dialog, then the 1D annotation view it opens." />

## Open an alignment from a gene

Choose **Launch → MSA view...** from the same menu. The dialog's **Orthologs**
tab looks up the gene's orthologs and aligns them, one row per species:

- **Source** depends on your organism:
  - **NCBI orthologs** covers vertebrates and insects.
  - **PANTHER** also covers yeast, worm, fly and plants.
  - **UniRef cluster** is every UniProtKB protein within 50% identity.
- **Query species** is the species the gene came from: a scientific name, a
  common name or a taxon ID. If the lookup fails on the name filled in, type the
  common one, such as `dog` where it says _Canis lupus_.
- **Rows to align** is how many species to include, closest first.
- **Choose isoform** picks the transcript the genome view stays linked to.
- **MSA Algorithm** offers aligners EBI runs and one that runs in your browser.

The other tabs are **BLAST query**, for a gene none of the sources has, and
**Manual upload**, for an alignment of your own.

Press **Submit**, then choose **View → Zoom → Fit width** in the alignment's
**⋮** menu to see all of it.

<Figure src="/img/genomes_msa/launch_sequence.png" caption="The Orthologs tab for NLRP1, then the alignment it builds. Each colored block is a conserved domain on that species' protein." />

- **Use as reference row**, on a row's name in the tree, pins that sequence
  above the alignment and draws every residue matching it as a dot.
- For a protein NCBI has no domain calls for, `react-msaview-cli interproscan`
  writes a domain file that **File → Open annotation file...** reads.

Each panel's menu has **Arrange all views → Side by side**, which puts the
genome, alignment and structure in three columns.

<Video src="/media/proteins/tiled_views.mp4" caption="TP53's gene menu launching an alignment and a structure, then Arrange all views → Side by side." />

## Draw UniProt's domains as a genome track

On hg38, UCSC projects UniProt's annotations onto the genome, and
genomes.jbrowse.org hosts them as tracks: **UniProt - Domains**, **Chains**,
**Mutations** and **AA Modifications**.

The track draws a domain once per isoform. To keep one record:

1. Choose **Filter by → Edit filters...** in the track menu.
2. Type an expression with the gene's reviewed entry into the large box, as
   below for _NLRP1_, and press **Apply**.

```js
feature.uniProtId == 'Q9C000'
```

<Figure src="/img/genomes_msa/genomic_domains.png" caption="NLRP1 with UniProt - Domains filtered to the gene's reviewed entry. Each domain sits over the exons that encode it." />

For your own gene models, [](/docs/tutorials/protein_domains) calls Pfam domains
and places them on the exons the same way.

## Open a structure from a link

A session spec opens a gene, a structure and a variant from one URL:
[](/docs/urlparams#plugin-provided-view-types) has an example.

## See also

- [](/docs/tutorials/genomes_proteins)
- [](/docs/tutorials/protein_variants_sickle_cell)
- [](/docs/tutorials/protein_variants_dog_myelopathy)
- [](/docs/user_guides/highlights)

## External links

- [jbrowse-plugin-protein3d](https://github.com/GMOD/jbrowse-plugin-protein3d)
- [jbrowse-plugin-msaview](https://github.com/GMOD/jbrowse-plugin-msaview)
- [JBrowseMSA user guide](https://github.com/GMOD/JBrowseMSA/blob/main/docs/user_guide.md)
