---
title: A bacterial genome annotated by Prokka
sidebar_label: Bacterial genome (Prokka GenBank)
description:
  Annotate a bacterial assembly with Prokka, open the GenBank file it writes,
  look up a gene and its protein, and draw a plasmid as a ring
guide_category: Tutorials
tutorial_category: Genes & annotation
---

Prokka annotates a bacterial assembly and writes the sequence and its genes into
one GenBank file, which JBrowse opens as both the genome and its genes. In
_Escherichia coli_ O157:H7 Sakai, an outbreak strain with toxin genes on its
chromosome and a plasmid, we look up a gene, check its protein, and draw the
plasmid as a ring.

<Figure src="/img/prokka_genbank/po157_ring.png" caption="Plasmid pO157 with Prokka's genes. The enterohemolysin operon, hlyC to hlyD, runs from two to three o'clock." />

## Prerequisites

- a JBrowse to open the sessions in ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop))
- [Prokka](https://github.com/tseemann/prokka), which annotates the assembly
- [Node.js](https://nodejs.org/), which the JBrowse CLI runs on
- the [JBrowse CLI](/docs/cli), for `jbrowse add-assembly`, `jbrowse add-track`
  and `jbrowse text-index`

<!-- BEGIN GENERATED TUTORIAL_INSTALL prokka,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge nodejs
# prokka in a conda environment of its own
conda create -n prokka -c bioconda -c conda-forge prokka=1.15.6
conda activate --stack prokka
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL prokka,node,jbrowse-cli -->

Install Prokka in a conda environment of its own, apart from the other tools.

## The data

GCF_000008865.2 is NCBI's assembly of the Sakai strain: the chromosome
NC_002695.2 and the plasmids pOSAK1 (NC_002127.1) and pO157 (NC_002128.1). Its
FASTA is the only input. For your own genome, use your assembly's FASTA instead.

| What it is                                 | File                                                                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| The Sakai assembly, a copy of NCBI's FASTA | [GCF_000008865.2_ASM886v2_genomic.fna.gz](https://jbrowse.org/demos/prokka_sakai/GCF_000008865.2_ASM886v2_genomic.fna.gz) |

## Annotate the assembly

We'll download the assembly, 1.6 MB compressed:

```bash
wget -c https://jbrowse.org/demos/prokka_sakai/GCF_000008865.2_ASM886v2_genomic.fna.gz
```

We decompress it for Prokka:

```bash
gzip -dc GCF_000008865.2_ASM886v2_genomic.fna.gz > assembly.fna
```

Prokka finds the genes and names them by similarity to known proteins. On your
own assembly, pick your own locus tag prefix:

<!-- from: scripts/build_prokka_genbank.sh -->

```bash
# --locustag prefixes every gene's locus_tag (SAKAI_00001, ...)
# --cpus 0 uses every core
prokka --outdir annotation --prefix sakai --locustag SAKAI --cpus 0 assembly.fna
```

`annotation/sakai.gbk` is the GenBank file, with one record per contig, named
after the contig.[^names] Bakta's GenBank file, `<prefix>.gbff`, loads the same
way.[^bakta] Prokka writes every record as linear:

```bash
grep '^LOCUS' annotation/sakai.gbk
```

```text output
LOCUS       NC_002695.2          5498578 bp    DNA     linear       21-NOV-2026
LOCUS       NC_002127.1             3306 bp    DNA     linear       21-NOV-2026
LOCUS       NC_002128.1            92721 bp    DNA     linear       21-NOV-2026
```

## Load the genome and the genes

We'll run the JBrowse commands from the `annotation` folder, beside `sakai.gbk`.
The GenBank file is the genome, and `circularRefNames` lists the contigs that
are rings, since Prokka marks none. Flye's `assembly_info.txt` marks each
circular contig of your own assembly `Y`.

```json addassembly
{
  "name": "sakai",
  "displayName": "E. coli O157:H7 Sakai (Prokka)",
  "uri": "sakai.gbk",
  "circularRefNames": ["NC_002695.2", "NC_002127.1", "NC_002128.1"]
}
```

The add-genome form has no field for `circularRefNames`, so open the folder the
CLI writes:

- in JBrowse Desktop, as a
  [CLI-built config.json](/docs/user_guides/desktop#open-a-folder-the-jbrowse-cli-built)
- in JBrowse Web,
  [from a web server](/docs/config_guides/deploying#serve-a-config-apart-from-the-app)

`sakai.gbk` is also the gene track. It holds Prokka's CDS, tRNA, rRNA and tmRNA
records, each labeled by its `/gene`, else its `/locus_tag`, and one CRISPR
array as a `repeat_region`:

```json addtrack
{
  "trackId": "sakai_prokka",
  "name": "Prokka genes",
  "assemblyNames": ["sakai"],
  "uri": "sakai.gbk"
}
```

JBrowse reads the whole file into memory for the assembly and again for the
track, which suits a genome of a few megabases.[^gff]

## Find stxA by name and read its protein

We'll index each record's `/gene` and `/locus_tag`, so the location box finds a
gene by name:

<!-- from: scripts/build_prokka_genbank.sh -->

```bash
jbrowse text-index --tracks sakai_prokka
```

Prokka numbers a name it gives more than once, so typing `stxA` offers `stxA_1`
and `stxA_2`, the A subunits of the chromosome's two Shiga toxin operons.
Choosing `stxA_1` opens the gene, with `stxB_1` beside it:

```json session config=test_data/prokka_sakai/config.json
{
  "defaultSession": {
    "name": "Prokka's stxA_1",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "sakai",
        "loc": "NC_002695.2:1,266,700-1,268,700",
        "tracks": ["sakai_prokka"]
      }
    ]
  }
}
```

1. Click `stxA_1` to open its details, with the qualifiers Prokka wrote. The
   `/inference` lines name the protein it was matched to.
2. Click **Show feature sequence** to read the CDS's bases from the genome.
3. Choose **Protein** in the menu to translate them with the genetic code in the
   CDS's `/transl_table`.

JBrowse's translation and Prokka's `/translation` are the same 319 residues:

<Figure src="/img/prokka_genbank/stx_protein.png" caption="stxA_1's details, with Prokka's /translation and, below it, JBrowse's translation of the CDS's bases." />

## Open pO157 in the circular view

A circular view of one circular sequence closes at position 1, ticks its bases,
and prints the sequence's name and length in the middle:

```json session config=test_data/prokka_sakai/config.json
{
  "defaultSession": {
    "name": "pO157 as a circle",
    "views": [
      {
        "type": "CircularView",
        "assembly": "sakai",
        "regions": ["NC_002128.1"],
        "tracks": ["sakai_prokka"]
      }
    ]
  }
}
```

This session is the ring at the top of the page. `hlyC`, `ehxA`, `hlyB` and
`hlyD` are the enterohemolysin operon
([Makino et al. 1998](https://doi.org/10.1093/dnares/5.1.1)).

## Save a plasmid as GenBank

We'll save pO157 and its genes as a GenBank file, for a plasmid map program or a
collaborator:

1. Type `NC_002128.1` into a linear view's location box to show the whole
   plasmid.
2. Choose **Save track data...** in the gene track's menu and pick **GenBank**.

The file holds one record, circular because the assembly lists the plasmid in
`circularRefNames`. It begins:

```text
LOCUS       NC_002128.1            92721 bp    DNA     circular UNK 10-JAN-1970
DEFINITION  NC_002128.1:1..92721 from sakai.
ACCESSION   NC_002128.1
VERSION     NC_002128.1
KEYWORDS    .
SOURCE      Genus species
  ORGANISM  Genus species
            .
FEATURES             Location/Qualifiers
     source          1..92721
                     /organism="Genus species"
                     /mol_type="genomic DNA"
                     /strain="strain"
     CDS             88..2502
                     /label="stcE"
                     /gene="stcE"
                     /locus_tag="SAKAI_05419"
                     /EC_number="3.4.24.-"
                     /inference="ab initio prediction:Prodigal:v2.6"
                     /inference="similar to AA sequence:UniProtKB:O82882"
                     /codon_start=1
                     /transl_table=11
                     /product="Metalloprotease StcE"
```

- JBrowse adds each `/label` from the feature's name. The other CDS qualifiers
  and the `source` feature are Prokka's.
- The `LOCUS` date is a fixed placeholder.
- `Genus species` and `strain` are Prokka's placeholders. Its `--genus`,
  `--species` and `--strain` options fill them in.

## Reproduce it end to end

[`build_prokka_genbank.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_prokka_genbank.sh)
wraps every step above. It:

- downloads the Sakai assembly, or takes your own FASTA
- annotates it with Prokka
- writes a JBrowse with the GenBank file as the assembly and the gene track, the
  chromosome and plasmids circular and the gene names indexed

With your own FASTA, `CIRCULAR` names the contigs that are rings. The default
session opens the last one listed in the circular view, or every contig in a
linear view when you list none.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_prokka_genbank.sh
bash build_prokka_genbank.sh                    # builds ./prokka_genbank_build/jbrowse2
npx --yes serve prokka_genbank_build/jbrowse2  # then open the printed URL
```

For your own FASTA, the positional argument names the output directory:

```bash
FASTA=my_assembly.fna CIRCULAR=contig_2,contig_3 NAME=my_genome LOCUSTAG=MYG DISPLAY_NAME="My genome" bash build_prokka_genbank.sh my_build
npx --yes serve my_build/jbrowse2              # then open the printed URL
```

[^names]:
    A long contig name, such as SPAdes's `NODE_1_length_52345_cov_23.451523`,
    runs into the length on the `LOCUS` line. JBrowse separates the two, so its
    refNames match your FASTA and any reads mapped to it. Prokka refuses a name
    over 37 characters. Its `--centre` and `--compliant` options rename the
    contigs, which then match neither.

[^gff]:
    Prokka also writes the sequence as `sakai.fna` and the genes as `sakai.gff`.
    To load indexed files in place of the GenBank file, use `sakai.fna` as the
    assembly and `sakai.gff` for the track:
    `jbrowse sort-gff sakai.gff | bgzip > sakai.gff.gz`, then
    `tabix -p gff sakai.gff.gz`. `sort-gff` drops the sequence Prokka appends.

[^bakta]:
    On this assembly, Bakta (Schwengers et al. 2021) renamed the contigs
    `contig_1` to `contig_3` and marked each circular, because NCBI's headers
    call them complete (`--complete` does that for any FASTA).

## See also

- [](/docs/tutorials/embed_linear_genome_view)
- [](/docs/tutorials/organelle_map)
- [](/docs/tutorials/pangenome_ecoli)
- [](/docs/user_guides/circular_view)
- [](/docs/config_guides/text_searching)

## External links

- [GCF_000008865.2 at NCBI](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000008865.2/)
- [Prokka](https://github.com/tseemann/prokka)
- [Bakta](https://github.com/oschwengers/bakta)

## Citations

- Hayashi et al. (2001).
  [Complete genome sequence of enterohemorrhagic Escherichia coli O157:H7 and genomic comparison with a laboratory strain K-12](https://doi.org/10.1093/dnares/8.1.11)
- Makino et al. (1998).
  [Complete nucleotide sequences of 93-kb and 3.3-kb plasmids of an enterohemorrhagic Escherichia coli O157:H7 derived from Sakai outbreak](https://doi.org/10.1093/dnares/5.1.1)
- Seemann (2014).
  [Prokka: rapid prokaryotic genome annotation](https://doi.org/10.1093/bioinformatics/btu153)
- Schwengers et al. (2021).
  [Bakta: rapid and standardized annotation of bacterial genomes via alignment-free sequence identification](https://doi.org/10.1099/mgen.0.000685)
