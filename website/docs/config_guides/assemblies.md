---
title: Assemblies
description:
  Setting up reference genomes with sequence adapters and refname aliases
guide_category: Core configuration
---

At its flattest an assembly is just `{ "name": "hg38", "uri": "hg38.fa.gz" }`.
JBrowse infers the adapter from the file extension and fills in the rest. See
the [BaseAssembly config docs](/docs/config/baseassembly/) for the full slot
reference.

## Shorthand and full forms

JBrowse infers the sequence adapter from the extension, derives the
`.fai`/`.gzi` siblings, and fills in the `ReferenceSequenceTrack`.
`refNameAliases` and `cytobands` take the same `{ "uri": "..." }` object, so a
relative uri resolves against the config's own location:

```json addassembly
{
  "name": "hg38",
  "uri": "hg38.fa.gz",
  "refNameAliases": { "uri": "hg38.aliases.txt" },
  "cytobands": { "uri": "hg38.cytoBand.txt" }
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
        "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/hg38_aliases.txt"
      }
    }
  },
  "geneticCodes": { "chrM": 2 }
}
```

Every other field is on the
[BaseAssembly config docs](/docs/config/baseassembly/):
[`displayName`](/docs/config/baseassembly/#slot-displayname),
[`refNameColors`](/docs/config/baseassembly/#slot-refnamecolors) (a list of CSS
colors cycled across the reference sequences in the whole-genome ideogram), and
the ones below that need more than a slot description.

## Configuring reference name aliasing

A track that loads without error but stays empty is usually a reference name
mismatch: the file names its chromosomes `chr1` or `NC_000001.11` where the
assembly uses `1`, and JBrowse matches by exact name. `refNameAliases` points at
a tab-separated file, one row per sequence, primary name first. UCSC
[chromAlias files](https://hgdownload.soe.ucsc.edu/goldenPath/hg38/bigZips/hg38.chromAlias.txt)
are that format; an NCBI `sequence_report.tsv` or `_assembly_report.txt` goes
through `NcbiSequenceReportAliasAdapter`. A sequence report also states each
sequence's role, so a whole-genome view of that assembly opens its assembled
molecules (chromosomes, plasmids, organelle genomes) and leaves out its
unplaced, unlocalized, alt and patch scaffolds, which **Show all _N_ regions**
in the view menu adds. Where the assembled molecules hold less than half the
bases, as in a scaffold-level assembly that assembled only its mitochondrion,
the whole genome is every region. [](/docs/developer_guides/refname_aliasing)
has the adapters and how to see, in the reference track's About dialog, which
names resolved.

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

Keys match through refname aliasing, so `chrM` applies when the FASTA names the
sequence `MT` only if the alias file lists `MT` in the chrM row. With no alias
file, key the map by the FASTA's own name. A sidecar TSV
([`geneticCodesLocation`](/docs/config/baseassembly/#slot-geneticcodeslocation),
`refName<TAB>geneticCodeId`) supplies the same map; the inline entry wins if
both are present.

## Marking circular sequences

A GenBank record whose `LOCUS` line says `circular` is read as circular. A FASTA
has no such field, and Prokka writes every record `linear`, so for those the
assembly's
[`circularRefNames`](/docs/config/baseassembly/#slot-circularrefnames) lists the
plasmids, organelles and bacterial chromosomes. The circular view closes each
one into a ring, and **Save track data...** writes it as a circular GenBank
record:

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
  `{ "name": "hg38", "uri": "hg38.chrom.sizes" }` is the whole assembly — six
  wheat genomes are tens of gigabytes as sequence and a few kilobytes as this.
- **[`metadataLocation`](/docs/config/bgzipfastaadapter/#slot-metadatalocation)**
  attaches free-form metadata to a FASTA;
  [FFRGS](https://github.com/FFRGS/FFRGS-Specification) is one convention, and
  JBrowse enforces no format.

## Configuring cytoband ideograms

`cytobands` supplies banding data for the views that draw ideograms, read by a
`CytobandAdapter` from a UCSC-style `cytoBand.txt`, as the first example above
writes it.

## See also

- [](/docs/user_guides/sequence_track)
- [](/docs/user_guides/basic_usage)
- [BaseAssembly config docs](/docs/config/baseassembly/)
