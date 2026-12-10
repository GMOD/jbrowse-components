---
title: PIF (Pairwise Indexed Format)
description:
  Tabix-indexed pairwise alignment format for large-scale synteny data
guide_category: Advanced topics
sidebar_label: PIF format
---

PIF is a tabix-indexed transformation of
[PAF](https://github.com/lh3/miniasm/blob/master/PAF.md). JBrowse has to load a
plain PAF entirely into memory; PIF stores each alignment twice, once indexed on
each genome, so a tabix region query on either genome's coordinates fetches only
the alignments that overlap it. Convert with `jbrowse make-pif` and use it over
plain PAF at whole-genome scale.

```bash
jbrowse make-pif input.paf   # writes input.pif.gz and input.pif.gz.tbi
```

`jbrowse add-track` picks [](/docs/config/pairwiseindexedpafadapter) from the
`.pif.gz` extension. Use PIF over plain PAF at whole-genome scale.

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

Every line of one PAF row has `pi:i:<n>`, the 0-based index of that row among
the alignments written: comment lines and rows with fewer than 12 columns are
skipped and do not advance it. It is the one id the row's two or four lines
share, so a reader can hold a selection across the tier switch and match a
coarse line to its fine one. It is file-local, so two PIFs concatenated would
repeat it. It sits after the input's own tags, before a coarse line's `cr:Z:`.
An incoming `pi:` or `cr:` of any type is dropped and rewritten, and a reader
takes `pi` as an id only under a header of version 2 or later.

Sorted under `LC_ALL=C`, bgzipped, and indexed with:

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

## Alignment strings

A row has exactly one, `cg:Z:`.

- a `cs:Z:` is converted to a CIGAR (`=` for matches, `X` for substitutions) and
  replaces any `cg:Z:` the row also had, since `cs` spells out mismatches that
  minimap2's own `cg` folds into `M`. The substituted bases are dropped, their
  positions survive as `X`
- `cs` is never emitted. To reorient a `cs`, reverse the op order _and_
  reverse-complement its spelled-out bases
- an incoming `cr:Z:` is stripped from both tiers

Run minimap2 with `--eqx` so the CIGAR distinguishes `=` from `X`.

## Identity

The renderer reads the first of these that a row has:

- `de:f:`, minimap2's gap-compressed per-base divergence, as `1 - de`
- `id:f:`, written by odgi untangle, as a fraction or a percentage
- the `num_matches` / `block_len` columns

The identity value is the same quantity as rustybam's `rb stats --paf`
`perID_by_all` and [SVbyEye](https://github.com/daewoooo/SVbyEye). It is never
recomputed from the CIGAR, where a plain `M` folds mismatches into matches and
would report a divergent alignment as identical. A coarse row has its fine row's
counts and tags, so identity coloring does not jump at a tier switch.

Every line also ends with `mi:f:`, the mean identity of all the alignments
between its query and target contigs, each weighted by its `block_len`. It is
what the in-memory PAF adapter computes for its mean identity coloring. An
incoming `mi:` is dropped and rewritten.

`mi:f:` came without a version bump, so a PIF built by an earlier make-pif says
`version:i:2` and has no mean identity; its mean identity coloring paints the
missing-value grey until it is rebuilt with a make-pif that writes the tag.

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

- For one input and one set of options, every release that writes one `version`
  writes the same uncompressed bytes, header and sorted rows. The CLI's tests
  pin them (`products/jbrowse-cli/test/data/pif-golden/`).
- `jbrowse make-pif --format-version` prints `version` and exits without reading
  input. A pipeline can stamp each PIF with it and rebuild only when it changes.
- A writer raises `version` when a reader of the previous generation would
  misread the new bytes, or when files already built should be rebuilt. A commit
  making any other byte change, such as a header key readers can skip, keeps
  `version` and regenerates the pinned bytes on purpose.
- The promise covers the uncompressed bytes only. bgzip and tabix from the
  `PATH` compress and index them, and another htslib build can write different
  `.gz` bytes for the same content. A consumer that needs byte-identical
  `.pif.gz` files pins its bgzip build.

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
columns. A reader that meets a `version` newer than it supports keeps only that
field: no bound, no implied runs, and `cr:Z:` ignored, so the coarse tier draws
as plain ribbons.

The renderer walks a coarse CIGAR exactly as it walks a CIGAR at that zoom: each
run is a ribbon segment between its corners, each kept gap a colored indel
wedge. An indel large enough to see at whole-genome zoom looks the same in both
tiers. Navigation walks it too, so "Move other panel to the matching region",
follow mode and the launch dialog's clip-to-region give positions within
`--coarse` bp of the CIGAR's.

```bash
jbrowse make-pif input.paf                 # default, runs within 10kb
jbrowse make-pif input.paf --coarse 1000   # runs within 1kb
jbrowse make-pif input.paf --no-coarse     # fine t/q tier only
jbrowse make-pif input.paf --csi           # CSI index, for chromosomes > 512Mb
jbrowse make-pif input.paf --out out.pif.gz
jbrowse make-pif --format-version          # prints the format version, e.g. 2
```

[`coarseBpPerPxThreshold`](/docs/config/pairwiseindexedpafadapter/#slot-coarsebpperpxthreshold)
is the zoom at which `auto` switches, and the header's `coarse` field sets a
floor: a value below the `--coarse` the file was built with is raised to it. A
`--no-coarse` file serves the fine tier at every zoom whatever the setting says.

A PIF built before `cr:Z:` existed has coarse rows split at large indels with no
alignment string, and draws as plain ribbons. A JBrowse older than `cr:Z:` reads
a new file and draws every coarse row as one straight ribbon, so build with
`--no-coarse` to serve such clients.

## Multi-genome

A PAF aligning more than two genomes, all-vs-all or each against one reference,
takes the same format and the same command. Each sequence name includes its
genome, following the [PanSN](https://github.com/pangenome/PanSN-spec)
convention `sample#haplotype#contig`:

```tsv
qgrape#1#chr1	1000	100	200	+	peach#1#G1	1000	300	400	90	100	60
tpeach#1#G1	1000	300	400	+	grape#1#chr1	1000	100	200	90	100	60
```

Column 1 is the prefix letter followed by the whole PanSN name. The mate in
columns 6-9 is the PanSN name alone, with no letter. Load such a file with
[](/docs/config/multigenomeindexedpafadapter).

**The letter is a perspective, not an assembly.** In a pairwise file `q` is
`assemblyNames[0]` and `t` is `assemblyNames[1]` in every row, so one query per
contig is complete. An all-vs-all aligner writes each pair in whichever order it
reached it, so a sample is the PAF query in some records and the target in
others. Above, `peach#1#G1` is the target, and wherever peach was the query its
rows are filed under `qpeach#1#G1`. Both letters are read and unioned.

**Assembly identity comes from the name.** Each entry in the adapter's
[`assemblyNames`](/docs/config/multigenomeindexedpafadapter/#slot-assemblynames)
must resolve to a PanSN prefix present in the file, either a sample (`grape`,
covering all of its haplotypes) or one haplotype (`grape#1`) for a
haplotype-resolved pangenome that loads each haplotype separately. Where the
JBrowse assembly name and the PanSN prefix differ, map them with
[`assemblyNameToPanSN`](/docs/config/multigenomeindexedpafadapter/#slot-assemblynametopansn).
An assembly matching no prefix raises an error listing the prefixes the file
does hold.

Mates need not be listed. A plain linear genome view draws the track's assembly
against every other sample in the file, labelling an unlisted mate by its PanSN
prefix. A synteny view naming a target assembly narrows the same track to that
pair.

**Reciprocal restatements are deduplicated.** Such a file usually states each
pair from both ends, so A against B and B against A are both present, and both
are anchored on A when A is the row being drawn. Drawn as they arrive the same
ribbon gets two coats. The adapter keeps one, testing agreement on both spans
and on the same diagonal rather than the same direction, since the two passes
need not chain a homology into the same blocks. A file holding one direction per
pair (`minimap2 -X`, a curated PAF) has nothing to drop.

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

`rb trim-paf` cuts each query overlap where the overlapping CIGARs score best,
so every query base aligns once (Mirchandani and Vollger 2026,
[doi:10.1093/bioinformatics/btag799](https://doi.org/10.1093/bioinformatics/btag799)).
It writes only the `cg` and `id` tags, so minimap2's `NM`, `tp` and the rest are
gone by the time `make-pif` reads the file. `rb break-paf --max-size N` splits
the alignments themselves, so both tiers inherit the same pieces, where
`--coarse` keeps a large indel inside one row as a wedge in both. Leave out
`rb orient`: it appends `+` or `-` to every query name, which then matches no
assembly. [SafFire](https://github.com/vollgerlab/SafFire) documents the
rationale for each step.

## Configuration

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "my_synteny",
  "name": "My synteny",
  "assemblyNames": ["query", "reference"],
  "adapter": {
    "type": "PairwiseIndexedPAFAdapter",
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
    "type": "MultiGenomeIndexedPAFAdapter",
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

|                     | PAFAdapter          | PairwiseIndexedPAFAdapter |
| ------------------- | ------------------- | ------------------------- |
| Input file          | `.paf` (plain text) | `.pif.gz` (bgzipped)      |
| Index required      | No                  | Yes (`.tbi` or `.csi`)    |
| Data loading        | Entire file on open | Only visible region       |
| Large genomes       | Slow / memory-heavy | Efficient                 |
| Bidirectional query | No                  | Yes                       |

PAFAdapter is fine for small alignments. Use PIF for whole-genome comparisons.

## Comparison with pairix

[Pairix](https://github.com/4dn-dcic/pairix) indexes Hi-C pairs files, whose
records also name two sequences. Both tools fold the second dimension into the
tabix sequence key and let ordinary tabix binning do the rest. Pairix folds the
mate chromosome into the key (`chr1|chr2`), bins on the first position and
filters the second position line by line, with autoflip querying the swapped
pair when a file stores each pair once. That needs a modified index format and a
dedicated reader. PIF folds only a perspective letter into the key and writes
each record twice, so stock tabix and every existing reader work unchanged, at
the cost of a larger file. PIF records are also strand-aware intervals with an
alignment string rather than point pairs, so they need the CIGAR reorientation
and the coarse tier.

## See also

- Adapter config: [](/docs/config/pairwiseindexedpafadapter),
  [](/docs/config/multigenomeindexedpafadapter), [](/docs/config/pafadapter)
- [Config guide: synteny track](/docs/config_guides/synteny_track)

Tutorials that build or load a PIF:

- [](/docs/tutorials/synteny_visualization) builds the pairwise case from two
  assemblies with minimap2
- [](/docs/tutorials/allvsall_synteny) is the smallest all-vs-all file, and
  shows where PanSN names come from when the aligner does not write them
- [](/docs/tutorials/pangenome_ecoli) and [](/docs/tutorials/pangenome_cactus)
  take the PAF out of a pggb and a Minigraph-Cactus graph
- [](/docs/tutorials/pangenome_hprc) loads hosted human PIF files
