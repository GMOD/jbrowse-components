---
title: TP53 from prediction to crystal
sidebar_label: Proteins (TP53 structures)
description:
  Open an AlphaFold model, the DNA-bound core domain and the MDM2 complex of p53
  in one view, all linked to the same transcript, and read a hotspot back to its
  codon
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
---

The p53 protein has a predicted structure covering every residue, and
experimental structures of the parts that fold: a crystal of the DNA-binding
core on DNA, a crystal of a short p53 peptide bound to its regulator MDM2, and
an NMR ensemble of the transactivation domain. In a crystal structure, residue
numbers start wherever the construct began, and a complex holds chains of more
than one protein, so reading a residue back to its codon means aligning each
structure to the transcript first. We:

- open an AlphaFold model and two crystal structures in one protein view beside
  the _TP53_ gene track, each mapped to the same transcript
- select the R248 hotspot on a crystal to band its codon on the gene, and read
  the codon on the reference sequence track
- switch the mapped chain in a complex with the **Mapped chain** picker
- open an NMR ensemble with its helices selected

## Prerequisites

- the protein3d plugin. In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store); the hosted
  config the links open already loads it

## The data

The links open a hosted hg38 config with NCBI RefSeq genes. Nothing to download:
the protein3d plugin fetches these files by URL when a link opens, and
[Open structures of your own gene](#open-structures-of-your-own-gene) covers a
gene of your own.

<details>
<summary>The files</summary>

| What it is                                                                             | File                                                                                     |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| The AlphaFold model of p53, UniProt P04637                                             | [AF-P04637-F1-model_v6.cif](https://alphafold.ebi.ac.uk/files/AF-P04637-F1-model_v6.cif) |
| The p53 core domain bound to DNA, PDB 1TUP (Cho et al. 1994)                           | [1TUP.cif](https://files.rcsb.org/download/1TUP.cif)                                     |
| The p53 transactivation peptide bound to MDM2, PDB 1YCR (Kussie et al. 1996)           | [1YCR.cif](https://files.rcsb.org/download/1YCR.cif)                                     |
| The p53 transactivation domain bound to CBP, solved by NMR, PDB 2L14 (Lee et al. 2010) | [2L14.cif](https://files.rcsb.org/download/2L14.cif)                                     |
| UniProt's feature annotation of p53, the domain and variant tracks                     | [P04637.gff](https://rest.uniprot.org/uniprotkb/P04637.gff)                              |
| SIFTS, which maps where each crystal's residues sit in the UniProt sequence            | [1tup](https://www.ebi.ac.uk/pdbe/api/mappings/uniprot/1tup)                             |

</details>

## Open three TP53 structures mapped to one transcript

An AlphaFold model is one chain, numbered like the UniProt sequence, and a
crystal often holds one domain. The protein3d plugin maps both kinds to the gene
by aligning the structure's sequence to the transcript's translation, and Mol\*
draws them.

[Open the three structures of TP53](https://jbrowse.org/code/jb2/main/?config=test_data/protein3d_config.json&session=spec-%7B%22views%22%3A%5B%7B%22type%22%3A%22ProteinView%22%2C%22structures%22%3A%5B%7B%22uniprotId%22%3A%22P04637%22%7D%2C%7B%22pdbId%22%3A%221TUP%22%7D%2C%7B%22pdbId%22%3A%221YCR%22%7D%5D%2C%22transcriptId%22%3A%22NM_000546.6%22%2C%22sideBySide%22%3Afalse%2C%22zoomToBaseLevel%22%3Afalse%2C%22connectedView%22%3A%7B%22assembly%22%3A%22hg38%22%2C%22loc%22%3A%22chr17%3A7%2C671%2C000-7%2C684%2C500%22%2C%22tracks%22%3A%5B%22hg38-ncbiRefSeq%22%5D%7D%2C%22encoding%22%3A%7B%22color%22%3A%7B%22field%22%3A%22mappedChain%22%7D%7D%7D%5D%7D).
The plugin superposes the structures with TM-align, and the **Color** menu is
set to Mapped chain, which colors the chain the transcript encodes blue and
everything else gray.

The arrow beside each structure in the header opens its alignment panel, with
the transcript's translation on the GENOME row, the structure's sequence on the
STRUCT row and a ruler in the authors' residue numbering:

- **AlphaFold** is one unbroken match. Under its STRUCT row, pLDDT (AlphaFold's
  per-residue confidence) is high across the core and falls away at both ends.
- **1TUP** covers the DNA-binding core alone, and its ruler starts at 94, the
  residue where the crystallized construct begins.

## Find the R248 codon from the crystal

Open the 1TUP panel:

- **The feature tracks** under it come from UniProt, shifted to the construct's
  numbering with the SIFTS offset. **Show all feature tracks** in the display
  settings menu adds secondary structure, modified residues and other minor
  types to the default domains, binding sites and variants.
- **The Mapped chain picker** lists the copies of the core and the DNA strands
  1TUP holds. The plugin chose the protein entity because its sequence aligns to
  the transcript. Hovering any copy in the 3D canvas highlights the same residue
  on the genome.

Click the R248 hotspot on its STRUCT row, or
[open the same session with R248 selected](https://jbrowse.org/code/jb2/main/?config=test_data/protein3d_config.json&session=spec-%7B%22views%22%3A%5B%7B%22type%22%3A%22ProteinView%22%2C%22structures%22%3A%5B%7B%22uniprotId%22%3A%22P04637%22%7D%2C%7B%22pdbId%22%3A%221TUP%22%2C%22initialResidues%22%3A%7B%22start%22%3A248%2C%22end%22%3A248%7D%7D%2C%7B%22pdbId%22%3A%221YCR%22%7D%5D%2C%22transcriptId%22%3A%22NM_000546.6%22%2C%22sideBySide%22%3Afalse%2C%22zoomToBaseLevel%22%3Afalse%2C%22connectedView%22%3A%7B%22assembly%22%3A%22hg38%22%2C%22loc%22%3A%22chr17%3A7%2C671%2C000-7%2C684%2C500%22%2C%22tracks%22%3A%5B%22hg38-ncbiRefSeq%22%5D%7D%2C%22encoding%22%3A%7B%22color%22%3A%7B%22field%22%3A%22mappedChain%22%7D%7D%7D%5D%7D).
The ruler and the transcript row give the same number, because the 1TUP authors
numbered their construct the way UniProt numbers the whole protein.

<Figure src="/img/protein/tp53_hotspot.png" caption="Selecting R248 in 1TUP marks its codon on TP53 and draws Arg248 in magenta on the copies of p53 in view. In the copy bound to its DNA site, Arg248 reaches into the minor groove." />

Hovering the codon on the gene highlights the residue on the structures that
contain it; hovering the intron beside the exon highlights nothing.

To read the codon itself, zoom the genome view into the band the selection drew
on _TP53_, down to base level, and tick **Reference sequence** in the track
selector. The transcript is on the minus strand, so the codon under the band
reads `CCG` left to right on the reference track, which is `CGG`, arginine, on
the transcript.

## Choose the mapped chain in the MDM2 complex 1YCR

1YCR holds the N-terminal domain of MDM2 and a peptide from the p53
transactivation region, which the transcript encodes. Open the 1YCR panel: its
**Mapped chain** picker lists both chains, and the plugin picked the peptide, a
short exact match near the start of the transcript row.

<Figure src="/img/protein/tp53_mapped_chain.png" caption="1YCR's Mapped chain picker: the plugin chose chain B, the 15-residue p53 peptide (blue), over MDM2 (gray)." />

Switch the picker to Chain A. The plugin realigns against MDM2, which turns
blue, and the GENOME row becomes a scatter of gapped fragments, because the
transcript does not encode MDM2.

## Open the transactivation domain as an NMR ensemble

PDB 2L14 holds residues 13 to 61 of the p53 transactivation domain, the region
where the AlphaFold pLDDT falls away, bound to the nuclear coactivator binding
domain of CBP. Its authors deposited an NMR ensemble of models that each fit the
data.

[Open 2L14 with its two helices selected](https://jbrowse.org/code/jb2/main/?config=test_data/protein3d_config.json&session=spec-%7B%22views%22%3A%5B%7B%22type%22%3A%22ProteinView%22%2C%22structures%22%3A%5B%7B%22pdbId%22%3A%222L14%22%2C%22initialTranscriptResidues%22%3A%5B%7B%22start%22%3A18%2C%22end%22%3A26%7D%2C%7B%22start%22%3A46%2C%22end%22%3A54%7D%5D%7D%5D%2C%22transcriptId%22%3A%22NM_000546.6%22%2C%22sideBySide%22%3Afalse%2C%22zoomToBaseLevel%22%3Afalse%2C%22connectedView%22%3A%7B%22assembly%22%3A%22hg38%22%2C%22loc%22%3A%22chr17%3A7%2C676%2C140-7%2C676%2C640%22%2C%22tracks%22%3A%5B%22hg38-ncbiRefSeq%22%5D%7D%2C%22encoding%22%3A%7B%22color%22%3A%7B%22field%22%3A%22mappedChain%22%7D%7D%7D%5D%7D).
The link selects the two helices the file annotates, residues 18 to 26 and 46 to
54, through `initialTranscriptResidues`, which counts along the transcript's
translation. The view opens slowly because the plugin loads each model as a
separate structure. Click **Reset Zoom**, the circular arrow at the top right of
the canvas, to fit the whole ensemble.

<Figure src="/img/protein/tp53_nmr_ensemble.png" caption="All 20 models of 2L14. Pink bands on the gene mark the codons of the two p53 helices, drawn in magenta; between and around them the p53 chain (blue) differs from model to model." />

## Open structures of your own gene

The protein3d plugin is in the [plugin store](/docs/user_guides/plugin_store):
install **Protein3d** from the Tools menu, then right-click a gene and choose
**Protein view...** under **Launch** to open its AlphaFold model. For several
structures at once, write the view as a session spec. This is the spec behind
the three-structure link. Swap the UniProt accession, the PDB ids, the
transcript and the locus for your gene's, and name a gene track your config has:

```json live config=test_data/protein3d_config.json
{
  "views": [
    {
      "type": "ProteinView",
      "structures": [
        { "uniprotId": "P04637" },
        { "pdbId": "1TUP" },
        { "pdbId": "1YCR" }
      ],
      "transcriptId": "NM_000546.6",
      "zoomToBaseLevel": false,
      "encoding": { "color": { "field": "mappedChain" } },
      "connectedView": {
        "assembly": "hg38",
        "loc": "chr17:7,671,000-7,684,500",
        "tracks": ["hg38-ncbiRefSeq"]
      }
    }
  ]
}
```

The transcript has to be in one of the `connectedView` tracks at `loc`, since
the plugin maps each structure by aligning its sequence to that transcript's
translation.

## See also

- [](/docs/tutorials/genomes_proteins)
- [](/docs/tutorials/protein_variants_sickle_cell)
- [](/docs/urlparams)

## External links

- [jbrowse-plugin-protein3d](https://github.com/GMOD/jbrowse-plugin-protein3d)
- [AlphaFold DB](https://alphafold.ebi.ac.uk/)
- [RCSB PDB](https://www.rcsb.org/)
- [UniProt](https://www.uniprot.org/)
- [SIFTS](https://www.ebi.ac.uk/pdbe/docs/sifts/)

## Citations

- Cho et al. (1994).
  [Crystal structure of a p53 tumor suppressor-DNA complex: understanding tumorigenic mutations](https://doi.org/10.1126/science.8023157)
- Kussie et al. (1996).
  [Structure of the MDM2 oncoprotein bound to the p53 tumor suppressor transactivation domain](https://doi.org/10.1126/science.274.5289.948)
- Lee et al. (2010).
  [Structure of the p53 transactivation domain in complex with the nuclear receptor coactivator binding domain of CREB binding protein](https://doi.org/10.1021/bi1012996)
