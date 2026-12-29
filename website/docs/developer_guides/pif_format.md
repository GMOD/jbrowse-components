---
title: PIF (Pairwise Indexed Format)
description:
  Tabix-indexed pairwise alignment format for large-scale synteny data
guide_category: Advanced topics
sidebar_label: PIF format
---

PIF is a tabix-indexed form of
[PAF](https://github.com/lh3/miniasm/blob/master/PAF.md), the pairwise alignment
format minimap2 writes. It stores each alignment twice, once indexed on each
genome, so a region query on either genome fetches only the alignments that
overlap it. JBrowse has to load a plain PAF entirely into memory, so convert one
of whole-genome size:

```bash
jbrowse make-pif input.paf   # writes input.pif.gz and input.pif.gz.tbi
```

`make-pif` needs `sort`, `bgzip` and `tabix` on the `PATH`. `jbrowse add-track`
picks [](/docs/config/pifadapter) from the `.pif.gz` extension.

## Lines

Each PAF line becomes two PIF lines, one per indexed perspective. Both keep
PAF's 12 mandatory columns and its optional tags, in PAF's order. Column 1 has a
one-letter prefix naming the perspective.

| Line | Column 1      | Columns 2-4 | Columns 6-9 | `cg:Z:`           |
| ---- | ------------- | ----------- | ----------- | ----------------- |
| `t`  | `t` + `tname` | target      | query       | PAF's, unchanged  |
| `q`  | `q` + `qname` | query       | target      | reoriented, below |

A [coarse tier](#coarse-tier) repeats both lines under `T`/`Q`. The prefix is
always the first character of column 1.

The two or four lines of one PAF row share `pi:i:<n>`, the 0-based index of that
row among the alignments written.

- Rows left out do not advance it: comments, rows with fewer than 12 columns, no
  `+` or `-` strand or a coordinate not in plain digits, and the unmapped
  queries minimap2 writes under `--paf-no-hit` (target name `*`).
- A reader can use it to hold a selection across the tier switch, or to match a
  coarse line to its fine one. It takes `pi` as an id only under a header of
  version 2 or later that it supports.
- It is unique within one file, so two PIFs concatenated would repeat it.

The tags PIF adds come last on the line, in the order `pi:i:`, `cr:Z:`
([coarse lines](#coarse-tier) only), `mi:f:` ([mean identity](#mean-identity)).
An incoming `pi:`, `cr:` or `mi:` of any type is dropped and rewritten, and a
tag with no value, such as the bare `id:Z:` that rustybam writes, is dropped.

Lines are sorted by column 1, then numerically by column 3, under `LC_ALL=C`,
and are bgzipped and indexed with:

```bash
tabix -s1 -b3 -e4 -0
```

## CIGAR reorientation

A PAF CIGAR is written from the target's perspective, following SAM: `D`
consumes the target, `I` consumes the query. A PIF line is walked against
columns 1-4, so:

- the `t` line's own axis is already the target, and has the CIGAR unchanged
- the `q` line on the plus strand swaps every `I` and `D`
- the `q` line on the minus strand reverses the op order and swaps `I` and `D`

Each line has exactly one thing rewritten: `t` swaps the columns, `q` swaps the
CIGAR.

PIF is for whole-genome alignments, whose aligners write no introns. `N` is not
swapped, so a spliced alignment's `q` line does not walk to its own end.

## Alignment strings

A row has at most one, `cg:Z:`.

- a `cs:Z:` is converted to a CIGAR (`=` for matches, `X` for substitutions) and
  replaces any `cg:Z:` the row also had, since `cs` spells out mismatches that
  minimap2's own `cg` folds into `M`. The substituted bases are dropped, their
  positions survive as `X`
- `cs` is never emitted. To reorient a `cs` yourself, reverse the op order _and_
  reverse-complement its spelled-out bases

Run minimap2 with `--eqx` so the CIGAR distinguishes `=` from `X`.

## Identity

The renderer reads the first of these that a row has:

- `de:f:`, minimap2's gap-compressed per-base divergence, as `1 - de`
- `id:f:`, written by odgi untangle, as a fraction or a percentage
- the `num_matches` / `block_len` columns

`de:f:` counts each indel once, however long it is, which is `perID_by_events`
in rustybam's `rb stats`. The two columns count every base of an indel, which is
`perID_by_all` there and the identity
[SVbyEye](https://github.com/daewoooo/SVbyEye) colors by.

Identity is never recomputed from the CIGAR, where a plain `M` hides mismatches
and would report a divergent alignment as identical. A coarse row has its fine
row's counts and tags, so identity coloring does not change at a tier switch.

### Mean identity

Every line ends with `mi:f:`, the mean identity of all the alignments between
its query and target contigs, each weighted by its `block_len`. An all-vs-all
file states A against B and B against A in separate rows, and each direction has
its own mean.

JBrowse shows it in tooltips and feature details, and leaves it out for a PIF
built before `make-pif` wrote the tag.

## Header

One meta line, sorted first and kept by tabix (`tabix -H file.pif.gz`):

```tsv
#pif	version:i:2	tiers:Z:fine,coarse	coarse:i:10000	cigars:Z:all
```

| Field     | Meaning                                                      |
| --------- | ------------------------------------------------------------ |
| `version` | format generation: 2 adds `pi:i:` on every line              |
| `tiers`   | `fine` or `fine,coarse`                                      |
| `coarse`  | the coarse tier's bound in bp, absent when there is no tier  |
| `cigars`  | whether every input row had a CIGAR: `all`, `some` or `none` |

Every field is optional, and files built before the header have none. A reader
skips a header key it does not know, such as the `writer:Z:` key that files from
the 5.0.0 betas contain.

### Format version

`version` states the format generation, and nothing in the header names the tool
or its release.

- `jbrowse make-pif --format-version` prints `version` and exits without reading
  input. A pipeline can stamp each PIF with it and rebuild only when it changes.
- `version` goes up only when a reader needs the number to read a file
  correctly: a reader of the previous version would misread the new files, or a
  new reader would misread the old ones without it.
- It stays the same for an addition a reader can skip, such as a header key or
  the `mi:f:` tag, and for a fix to rows that contradicted this page. The
  release notes name the inputs a fix affects, and only files made from those
  need rebuilding.
- Within one `version`, the uncompressed bytes for one input and one set of
  options change only where the release notes say so. The CLI's tests pin them
  (`products/jbrowse-cli/test/data/pif-golden/`).
- A higher `version` may change `cr:Z:`, `pi:i:` and the header. The columns,
  the `t`/`q`/`T`/`Q` letters, the fine `cg:Z:` and `mi:f:` keep their meaning,
  so an older reader can still draw the fine lines. A change to those needs a
  new adapter type.
- The compressed bytes can differ, because another htslib build may compress the
  same content another way. To get byte-identical `.pif.gz` files, pin your
  bgzip build.

## Coarse tier

`make-pif` writes a second tier of the same alignments under `T`/`Q` by default.
Low zooms serve it, drawing the same ribbons without parsing megabyte-scale
CIGARs. The "Level of detail" control defaults to `auto` (settings menu on both
comparative views, track menu on the LGV synteny track).

A coarse row is its fine row with the coordinate columns and every non-alignment
tag verbatim. A **coarse CIGAR** in a `cr:Z:` tag takes the place of the CIGAR:

- an indel longer than half of `--coarse` keeps its `I`/`D`/`N` op and length
- everything between two kept indels folds into one match run, written
  `<own>:<mate>M` when the two sides consumed different lengths and `<n>M` when
  square, the row's own side first
- a run also closes before the small indels it absorbs would skew it past half
  of `--coarse`, so the straight line between a run's corners is never more than
  `--coarse` off the alignment's real path, the bound `--coarse` sets
- the alphabet is `M I D N` plus the run form, lengths are non-negative, and a
  run never has a zero side. A reader takes `=`/`X` as `M` and ignores `S`, `H`
  and `P`, which the writer never emits
- the `Q` row is reoriented the way the fine tier's `cg` is

```text
cg:Z:31198M4800I18803M   fine row
cr:Z:31198M4800I18803M   coarse T row at --coarse 1000, the insertion is kept
cr:Z:31198M4800D18803M   the same alignment's coarse Q row
```

At the default `--coarse 10000` that insertion is under half the bound and folds
into the run, leaving a single run, so the tag is omitted altogether.

`cr:Z:` is omitted when:

- the row has no CIGAR
- the fold is a single run that closes on the coordinate columns, which then
  already describe it

A single run whose walk misses the row's own far corner (clipping ops, a
hand-written `cg`, a `cs` whose spans do not add up) keeps its tag: the fine
tier walks that CIGAR as written, and the coarse tier has to land where it
lands.

In a file whose header states a bound and `cigars:Z:all`, a tagless coarse row
is therefore exactly one run, and readers walk it as `<own>:<mate>M` over its
columns.

A reader that meets a `version` newer than it supports keeps only that field: no
bound, no implied runs, and `cr:Z:` ignored, so the coarse tier draws as plain
ribbons.

JBrowse draws a coarse CIGAR as it draws a CIGAR at that zoom: each run is a
ribbon segment between its corners, and each kept gap a colored indel wedge. An
indel large enough to see at whole-genome zoom looks the same in both tiers.

Navigation reads the coarse CIGAR too, so "Move other panel to the matching
region", follow mode and the launch dialog's clip-to-region are within
`--coarse` bp of the CIGAR's position.

```bash
jbrowse make-pif input.paf                 # default, runs within 10kb
jbrowse make-pif input.paf --coarse 1000   # runs within 1kb
jbrowse make-pif input.paf --no-coarse     # fine t/q tier only
jbrowse make-pif input.paf --csi           # CSI index, for chromosomes > 512Mb
jbrowse make-pif input.paf --out out.pif.gz
jbrowse make-pif input.paf --threads 8     # bgzip threads, default 4
jbrowse make-pif --format-version          # prints the format version, e.g. 2
```

[`coarseBpPerPxThreshold`](/docs/config/pifadapter/#slot-coarsebpperpxthreshold)
is the zoom at which `auto` switches, and the header's `coarse` field sets a
floor: a value below the `--coarse` the file was built with is raised to it. A
`--no-coarse` file serves the fine tier at every zoom whatever the setting says.

A PIF built before `cr:Z:` existed has coarse rows split at large indels with no
alignment string, and draws as plain ribbons.

## Multi-genome

A PAF aligning more than two genomes, all-vs-all or each against one reference,
takes the same format and the same command. Each sequence name includes its
genome, following the [PanSN](https://github.com/pangenome/PanSN-spec)
convention `sample#haplotype#contig`:

```tsv
qgrape#1#chr1	1000	100	200	+	peach#1#G1	1000	300	400	90	100	60	pi:i:0	mi:f:0.9
tpeach#1#G1	1000	300	400	+	grape#1#chr1	1000	100	200	90	100	60	pi:i:0	mi:f:0.9
```

Column 1 is the prefix letter followed by the whole PanSN name. The mate in
column 6 is the PanSN name alone, with no letter.

[](/docs/config/pifadapter) reads a file by these names when its config lists
three or more assemblies, lists none, or sets
[`assemblyNameToPanSN`](/docs/config/pifadapter/#slot-assemblynametopansn). With
two assemblies and no mapping it reads by column, as `[query, target]`, even if
the names are PanSN.

**The letter is a perspective, not an assembly.** In a pairwise file `q` is
`assemblyNames[0]` and `t` is `assemblyNames[1]` in every row, so one query per
contig is complete. An all-vs-all aligner writes each pair in whichever order it
reached it, so a sample is the query in some records and the target in others.
Above, peach is the target, so its line is under `tpeach#1#G1`; where peach was
the query, its line is under `qpeach#1#G1`. A reader takes both.

**Assembly identity comes from the name.** Each entry in the adapter's
[`assemblyNames`](/docs/config/pifadapter/#slot-assemblynames) must match a
PanSN prefix in the file:

- a sample, such as `grape`, which covers all of its haplotypes
- one haplotype, such as `grape#1`, for a pangenome that loads each haplotype
  separately
- any other name, mapped to its prefix with `assemblyNameToPanSN`

An assembly matching no prefix raises an error listing the prefixes the file
does hold.

Mates need not be listed. A plain linear genome view draws the track's assembly
against every other sample in the file, labelling an unlisted mate by its PanSN
prefix. A synteny view naming a target assembly narrows the same track to that
pair.

**An alignment stated from both ends is drawn once.** Such a file usually has A
against B and B against A. The adapter keeps one of two alignments that agree on
both spans and lie on the same diagonal, since the two passes need not cut a
homology into the same blocks. A file with one direction per pair
(`minimap2 -X`, a curated PAF) has nothing to drop.

## Preprocessing with rustybam

Optional, for PAFs where duplications or inversions leave the same query bases
aligned by more than one record:

```bash
minimap2 -cx asm5 --eqx reference.fa query.fa \
  | rb trim-paf \
  | rb break-paf --max-size 10000 \
  | rb filter --paired-len 1000 \
  | jbrowse make-pif /dev/stdin --out alignment.pif.gz
```

- **`rb trim-paf`** cuts each query overlap where the overlapping CIGARs score
  best, so every query base aligns once (Mirchandani and Vollger 2026,
  [doi:10.1093/bioinformatics/btag799](https://doi.org/10.1093/bioinformatics/btag799)).
  It writes only the `cg` and `id` tags, so minimap2's `NM`, `tp` and the rest
  are gone by the time `make-pif` reads the file.
- **`rb break-paf --max-size N`** splits an alignment at each indel longer than
  N, so both tiers have the same pieces. `--coarse` instead keeps a large indel
  inside one row.
- Leave out **`rb orient`**: it appends `+` or `-` to every query name, which
  then matches no assembly.

[SafFire](https://github.com/vollgerlab/SafFire) documents the rationale for
each step.

## Configuration

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "my_synteny",
  "name": "My synteny",
  "assemblyNames": ["query", "reference"],
  "adapter": {
    "type": "PIFAdapter",
    "assemblyNames": ["query", "reference"],
    "pifGzLocation": { "uri": "alignment.pif.gz" },
    "index": {
      "indexType": "TBI",
      "location": { "uri": "alignment.pif.gz.tbi" }
    }
  }
}
```

A multi-genome file, where `assemblyNames` are PanSN prefixes:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "my_pangenome",
  "name": "All vs all",
  "assemblyNames": ["grape", "peach", "cacao"],
  "adapter": {
    "type": "PIFAdapter",
    "assemblyNames": ["grape", "peach", "cacao"],
    "pifGzLocation": { "uri": "all_vs_all.pif.gz" },
    "index": {
      "indexType": "TBI",
      "location": { "uri": "all_vs_all.pif.gz.tbi" }
    }
  }
}
```

Use `"indexType": "CSI"` for an index created with `--csi`.

## Comparison with PAFAdapter

|                | PAFAdapter          | PIFAdapter             |
| -------------- | ------------------- | ---------------------- |
| Input file     | `.paf` (plain text) | `.pif.gz` (bgzipped)   |
| Index required | No                  | Yes (`.tbi` or `.csi`) |
| Data loading   | Entire file on open | Only visible region    |
| Large genomes  | Slow / memory-heavy | Efficient              |

Either format can be browsed from both genomes. A plain PAF is fine for small
alignments.

## Comparison with pairix

[Pairix](https://github.com/4dn-dcic/pairix) indexes Hi-C pairs files, whose
records also name two sequences. Both formats put the second dimension into the
tabix sequence key.

|                    | pairix                                            | PIF                                             |
| ------------------ | ------------------------------------------------- | ----------------------------------------------- |
| Key                | both chromosomes, `chr1\|chr2`                    | a perspective letter and one sequence name      |
| Each record stored | once, with autoflip querying the swapped pair     | twice, so the file is larger                    |
| Query              | bins on the first position, filters on the second | bins on the side the letter names               |
| Reader             | a modified index and a dedicated reader           | stock tabix                                     |
| Record             | a pair of points                                  | two intervals, a strand and an alignment string |

## See also

- Adapter config: [](/docs/config/pifadapter), [](/docs/config/pafadapter)
- [Config guide: synteny track](/docs/config_guides/synteny_track)

Tutorials that build or load a PIF:

- [](/docs/tutorials/synteny_visualization) aligns two assemblies with minimap2,
  then five in one all-vs-all run, and shows where PanSN names come from when
  the aligner does not write them
- [](/docs/tutorials/pangenome_ecoli) and [](/docs/tutorials/pangenome_cactus)
  take the PAF out of a pggb and a Minigraph-Cactus graph
