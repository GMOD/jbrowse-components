---
title: Assemblies
description:
  Setting up reference genomes with sequence adapters and refname aliases
guide_category: Core configuration
search_tags: fasta 2bit reference genome
---

An assembly is a genome: a `name` that tracks refer to it by, and a sequence
file.

## Shorthand and full forms

The assembly of the [example config](/docs/config_guides/intro), with chromosome
bands added. JBrowse picks the sequence adapter from the extension, and looks
for the `.fai` and `.gzi` indexes beside the file:

```json addassembly
{
  "name": "hg38",
  "uri": "https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz",
  "refNameAliases": {
    "uri": "https://jbrowse.org/genomes/GRCh38/hg38_aliases.txt"
  },
  "cytobands": {
    "uri": "https://jbrowse.org/genomes/GRCh38/cytoBand.txt"
  }
}
```

The full form spells out what the shorthand fills in. Write `sequence.adapter`
to name the adapter or set a slot on it; `sequence.type` and `sequence.trackId`
can still be omitted:

```json
{
  "name": "hg38",
  "aliases": ["GRCh38"],
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "hg38_config",
    "adapter": {
      "type": "BgzipFastaAdapter",
      "uri": "https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz"
    }
  },
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "location": {
        "uri": "https://jbrowse.org/genomes/GRCh38/hg38_aliases.txt"
      }
    }
  },
  "geneticCodes": { "chrM": 2 }
}
```

Every field is on the [BaseAssembly config docs](/docs/config/baseassembly/).
Two that need no more than a line:

- [`displayName`](/docs/config/baseassembly/#slot-displayname) is a longer name
  to show in place of `name`.
- [`refNameColors`](/docs/config/baseassembly/#slot-refnamecolors) is a list of
  CSS colors cycled across the reference sequences in the whole-genome ideogram.

## Listing many assemblies and versions {#many-assemblies}

A config with dozens of assemblies can sort them under headings with
[`category`](/docs/config/baseassembly/#slot-category), written as a list like a
track's, or as one string. Sub-categories join into one heading, so
`["Older", "2024"]` shows as `Older > 2024`. Here one genome has two versions:

```json
{
  "$schema": "https://jbrowse.org/jb2/schema/v5/config.json",
  "assemblies": [
    {
      "name": "Genome1A.v2",
      "displayName": "Genome1A v2 (Jan 2027)",
      "category": ["Current"],
      "uri": "genome1a.v2.fa.gz"
    },
    {
      "name": "Genome1A",
      "displayName": "Genome1A v1 (Mar 2024)",
      "category": ["Older versions"],
      "uri": "genome1a.fa.gz"
    }
  ]
}
```

<Figure src="/img/config_guides/assembly_categories.png" caption="The assembly list of a config with three categories. Both versions of each genome can be opened."/>

- **Order:** headings and the assemblies under them follow the config.
  Assemblies with no category come first. An import form starts a new visitor on
  the first assembly in the config.
- **Search:** once any assembly has a category, or there are more than 15,
  typing in the assembly box filters by display name, name, alias and category.
  Typing `1A` here lists both versions.
- **Names:** keep the old version's `name` when a new one arrives, so its tracks
  and saved links still open on the coordinates they were made for.
- **Release notes:** put them in the sequence track's `metadata`, which its
  About dialog shows:
  `"sequence": { "metadata": { "changes": "..." }, "adapter": { "uri": "..." } }`.

## Configuring reference name aliasing

**A track that loads without error but stays empty** is usually a reference name
mismatch, since JBrowse matches names exactly. In the example config the FASTA
says `1` and the gene file says `chr1`, so without `refNameAliases` the genes
would not draw. The file it points at is one of two kinds:

- **A tab-separated table**, one row per sequence, the FASTA's name first. UCSC
  [chromAlias files](https://genome-browser.s3.amazonaws.com/goldenPath/hg38/bigZips/hg38.chromAlias.txt)
  are such tables.
- **An NCBI sequence report**, known by its file name, which ends in
  `sequence_report.tsv` or `_assembly_report.txt`.

A sequence report also states each sequence's role, which changes what a
whole-genome view of that assembly opens on:

- It shows the assembled molecules (chromosomes, plasmids, organelle genomes)
  and leaves out unplaced, unlocalized, alt and patch scaffolds. **Show all _N_
  regions** in the view menu adds those.
- It shows every region where the assembled molecules hold less than half the
  bases, as in a scaffold-level assembly that assembled only its mitochondrion.

[](/docs/developer_guides/refname_aliasing) has the adapters and how to see, in
the reference track's About dialog, which names resolved.

## Configuring alternative genetic codes (translation tables)

JBrowse translates with the standard genetic code (NCBI table 1) unless told
otherwise. Vertebrate mitochondria use table 2, plastids and bacteria often
table 11 (the full list is on the
[NCBI genetic codes page](https://www.ncbi.nlm.nih.gov/Taxonomy/Utils/wprintgc.cgi)).

- **CDS features** read the code off the GFF's `transl_table` attribute, and use
  the assembly's `geneticCodes` entry when they carry none
  ([gene track](/docs/user_guides/gene_track)).
- **A MAF track's codon coloring** reads every species with the reference
  contig's `geneticCodes` entry
  ([](/docs/user_guides/maf_track#codon-amino-acid-view)).
- **The reference track's six-frame translation** has no CDS to read, so it uses
  the assembly's [`geneticCodes`](/docs/config/baseassembly/#slot-geneticcodes)
  map, keyed by refName:

```json addassembly
{
  "name": "hg38",
  "sequence": { "adapter": { "uri": "hg38.fa.gz" } },
  "geneticCodes": { "chrM": 2 }
}
```

- **Key the map by the FASTA's own name**, or by any name the alias file lists
  for that sequence: `chrM` reaches a sequence the FASTA calls `MT` only if one
  alias row has both.
- **A sidecar TSV** supplies the same map:
  [`geneticCodesLocation`](/docs/config/baseassembly/#slot-geneticcodeslocation),
  `refName<TAB>geneticCodeId`. The inline entry wins if both are present.

## Marking circular sequences

[`circularRefNames`](/docs/config/baseassembly/#slot-circularrefnames) lists the
plasmids, organelles and bacterial chromosomes. The circular view closes each
one into a ring, and **Save track data...** writes it as a circular GenBank
record. List them for:

- a FASTA, which has no field for it
- a GenBank file from Prokka, which writes every record `linear`

JBrowse reads any other GenBank record whose `LOCUS` line says `circular` as
circular by itself.

```json addassembly
{
  "name": "sakai",
  "uri": "sakai.gbk",
  "circularRefNames": ["NC_002695.2", "NC_002127.1", "NC_002128.1"]
}
```

## Sequence adapters

[Sequence file types](/docs/config_guides/file_types#sequence--assembly) maps
each format to its adapter; all take the
[`uri` shorthand](/docs/config_guides/file_types#the-uri-shorthand). Preparing a
FASTA:

```bash
bgzip -i sequence.fa           # -> sequence.fa.gz + sequence.fa.gz.gzi
samtools faidx sequence.fa.gz  # -> sequence.fa.gz.fai
```

- **`TwoBitAdapter`** parses upfront; a `chromSizes` file speeds up a 2bit with
  many chromosomes (UCSC `faToTwoBit` makes the file).
- **`ChromSizesAdapter`** has names and lengths but no sequence, enough to
  anchor a karyotype, synteny or whole-genome view without a FASTA.
  `{ "name": "hg38", "uri": "hg38.chrom.sizes" }` is the whole assembly. Six
  wheat genomes are tens of gigabytes as sequence and a few kilobytes as this.
- **[`metadataLocation`](/docs/config/bgzipfastaadapter/#slot-metadatalocation)**
  attaches free-form metadata to a FASTA;
  [FFRGS](https://github.com/FFRGS/FFRGS-Specification) is one convention, and
  JBrowse enforces no format.

## Configuring cytoband ideograms

`cytobands` points at a UCSC-style `cytoBand.txt`, as in the first example
above, for the views that draw ideograms.

## See also

- [Configuring tracks](/docs/config_guides/tracks)
- [](/docs/user_guides/sequence_track)
- [](/docs/user_guides/basic_usage)
- [BaseAssembly config docs](/docs/config/baseassembly/)
