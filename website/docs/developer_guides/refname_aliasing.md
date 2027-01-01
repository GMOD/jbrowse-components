---
title: RefName aliasing
description:
  Map between chromosome naming conventions across tracks and assemblies
guide_category: Advanced topics
---

For someone whose tracks come up empty because their files name chromosomes
differently from the FASTA (`chr1`, `1`, `NC_000001.11`), and for a plugin
author whose code compares those names. An alias file on the assembly lists
every name of each sequence, and JBrowse translates between them. One name in
each row must match your FASTA exactly.

## How resolution works

One sequence has up to three names at once:

- **canonical name**: what JBrowse displays and navigates by. Every alias
  resolves to it. It is the FASTA's name unless `useNameOverride` (below)
  changes it.
- **FASTA name**: what the reference file uses.
- **track name**: what a track's data file uses. JBrowse translates each query
  into it, so a BAM using `1` and a VCF using `chr1` both work.

In a plugin:

- An adapter is queried with the track's name.
  [`originalRefName`](/docs/developer_guides/creating_adapter#the-region) is the
  FASTA's.
- A worker method gets the track's name only if it extends
  [a renaming base](/docs/developer_guides/rpc_workers#renaming-regions).
- Translate a name a feature brings back, such as a read's mate, before
  comparing it with one from the view.
  [REFNAME_NAMESPACES.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/REFNAME_NAMESPACES.md)
  has the rule.

## Choosing an adapter

| Situation                                              | Recommended adapter                                       |
| ------------------------------------------------------ | --------------------------------------------------------- |
| UCSC genome, or any hand-maintained tab-separated file | `RefNameAliasAdapter`                                     |
| NCBI/RefSeq genome with a `sequence_report.tsv`        | `NcbiSequenceReportAliasAdapter`                          |
| FASTA uses RefSeq accessions but you want `chr1` shown | `NcbiSequenceReportAliasAdapter` (default)                |
| FASTA uses RefSeq accessions and you want them shown   | `NcbiSequenceReportAliasAdapter`, `useNameOverride:false` |

## RefNameAliasAdapter

Reads any tab-separated alias file, including the UCSC
[chromAlias](https://genome-browser.s3.amazonaws.com/goldenPath/hg38/bigZips/hg38.chromAlias.txt)
format. Each row lists every name for one sequence:

```tsv
chr1	1	NC_000001.11
chr2	2	NC_000002.12
```

One column is the "primary" refName that must match the names in your
FASTA/sequence adapter; the other columns become aliases. The primary column is
the first by default; use `refNameColumn` (below) to pick a different one.

```json addassembly
{
  "name": "hg38",
  "uri": "hg38.fa.gz",
  "refNameAliases": { "uri": "aliases.txt" }
}
```

The bare `{ "uri": ... }` form of `refNameAliases` is shorthand for the default
`RefNameAliasAdapter`. Spell the adapter out when you need one of its options,
or a different alias adapter entirely:

```json addassembly
{
  "name": "hg38",
  "uri": "hg38.fa.gz",
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "uri": "aliases.txt"
    }
  }
}
```

(`"uri": "..."` is shorthand for `"location": { "uri": "..." }`.)

**Options:**

- [`refNameColumn`](/docs/config/refnamealiasadapter/#slot-refnamecolumn) -
  zero-based index of the column matching your FASTA. Above, that's the first
  column (`chr1`/`chr2`).
- `refNameColumnHeaderName` (string) - selects that column by its header
  instead. The header is the **last** line starting with `#`, just above the
  data. A column the header does not have is an error, and a file with no `#`
  line falls back to `refNameColumn`.

```tsv
#name	alias1	alias2
chr1	1	NC_000001.11
```

```json addassembly
{
  "name": "hg38",
  "uri": "hg38.fa.gz",
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "uri": "aliases.txt",
      "refNameColumnHeaderName": "name"
    }
  }
}
```

## NcbiSequenceReportAliasAdapter

Reads NCBI `sequence_report.tsv` files, which map GenBank accessions, RefSeq
accessions, UCSC-style names, and sequence names all at once. Get them from the
[NCBI datasets](https://www.ncbi.nlm.nih.gov/datasets/) page for any RefSeq
assembly, or the `datasets` CLI.

```json
{
  "name": "GCF_000001405.40",
  "uri": "GCF_000001405.40.fa.gz",
  "refNameAliases": {
    "adapter": {
      "type": "NcbiSequenceReportAliasAdapter",
      "uri": "sequence_report.tsv"
    }
  }
}
```

- The file must have the columns `GenBank seq accession`, `RefSeq seq accession`
  and `UCSC style name`, in any order. `Sequence name` is optional. An
  `_assembly_report.txt` works too, with its `GenBank-Accn`, `RefSeq-Accn` and
  `UCSC-style-name`.
- The primary name is the `UCSC style name`, or the `Sequence name` where that
  is blank. A row with neither is skipped.
- Each of the four columns a row fills becomes an alias.

**Options:**

- [`useNameOverride`](/docs/config/ncbisequencereportaliasadapter/#slot-usenameoverride)
  controls which name is canonical (displayed) when your FASTA does **not** use
  UCSC names:
  - `true` - show UCSC-style names (`chr1`) even though your FASTA uses RefSeq
    accessions (`NC_000001.11`); JBrowse still fetches reference bases from the
    FASTA under `NC_000001.11`. The common case for NCBI FASTAs.
  - `false` - keep your FASTA's own names canonical. JBrowse displays
    `NC_000001.11`, and `chr1` resolves to it as a searchable alias.

## Troubleshooting

Look at what loaded first. In the reference sequence track's "About track"
dialog, the "Assembly" section has a **Show ref name aliases** button, which
lists every sequence beside its aliases. A row with no aliases was not matched
by the alias file, and a missing row is a sequence the FASTA does not have.

- **Aliases don't resolve / tracks appear empty.** The primary refName must
  match your FASTA exactly. For `RefNameAliasAdapter`, confirm `refNameColumn`
  points at the column whose values equal your FASTA's sequence names.
- **`Encountered invalid refName` error.** A name in the alias file contains
  characters outside the
  [SAM-spec refName](https://samtools.github.io/hts-specs/SAMv1.pdf) set (e.g.
  stray whitespace or quoting). Clean the offending row.
- **NCBI adapter throws about the header line.** The error names the missing
  column. The header is the last `#` line, or the first line where there is
  none, and must spell the three required columns as above. `Sequence name` is
  not required, so a file without it parses.

## See also

- [Configuring reference name aliasing](/docs/config_guides/assemblies/#configuring-reference-name-aliasing)
- Adapter config reference: [](/docs/config/refnamealiasadapter) and
  [](/docs/config/ncbisequencereportaliasadapter)
- [](/docs/developer_guides/creating_adapter)
- [](/docs/developer_guides/rpc_workers)
