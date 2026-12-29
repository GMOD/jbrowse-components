---
title: Hosted genomes and tracks for agents
sidebar_label: Hosted data
description:
  genomes.jbrowse.org publishes a ready-made JBrowse config per assembly, which
  an agent can discover, open, and add its own files to without authoring
  anything
---

An agent asked to "show me BRCA1 in human" needs no genome of its own.
[genomes.jbrowse.org](https://genomes.jbrowse.org) hosts a self-contained,
CORS-enabled JBrowse `config.json` per assembly, covering the UCSC genome
browser databases and the UCSC GenArk assemblies.

## What a hosted config contains

Fetch `https://jbrowse.org/ucsc/hg38/config.json` and you have, in one document:

- the **sequence**, as a remote 2bit
- **refName aliases**, so `1`, `chr1` and `NC_000001.11` resolve to the same
  contig and a file with the "wrong" naming style still lines up
- **cytobands**, which draw the ideogram in the overview
- a **track catalog**, the UCSC track set for that assembly, each with a
  `trackId` you can name
- for the UCSC databases, an **aggregate text-search index**, which makes a gene
  name work as a location

The GenArk assemblies include the sequence, aliases and a smaller track set, and
index different genes by prefix:

- A `GCF_` (RefSeq) assembly has NCBI's annotation of that genome, and the index
  holds its gene names.
- A `GCA_` (GenBank) assembly usually has no NCBI annotation. Its index holds
  the RefSeq mRNAs of other species aligned to it (`<accession>-xenoRefGene`),
  so a gene name lands on another species' version of the gene.
- When a gene name has to resolve, check that `aggregateTextSearchAdapters` is
  in the config.

### The URL scheme

```text
UCSC database    https://jbrowse.org/ucsc/<db>/config.json
                 e.g. hg38, hg19, mm39, hs1, danRer11

GenArk accession https://jbrowse.org/hubs/genark/<GCA|GCF>/<3>/<3>/<3>/<accession>/config.json
                 e.g. GCA_964188535.1 -> .../genark/GCA/964/188/535/GCA_964188535.1/config.json
```

- The GenArk path fans the first nine digits of the accession into three
  directories.
- `--genome` on `@jbrowse/img` and `@jbrowse/capture` takes the name and builds
  the URL.

### Two or more genomes

Name each genome, top row first, and `@jbrowse/capture` finds the alignment
between each pair of neighbors in their configs:

```bash
npx @jbrowse/capture@next url synteny --genome hg38 loc:PAX6 --genome mm39 loc:Pax6
```

`url` prints the link; leave it out and add `-o pax6.png` for an image.

With hg38's config already open, a pair needs only a spec that names the
alignment. The config lists one for each genome aligned to hg38, as
`hg38_to_mm39_liftOver`, and the second genome loads from its own config:

```json
{
  "views": [
    {
      "type": "LinearSyntenyView",
      "views": [
        { "assembly": "hg38", "loc": "chr11:31,780,000-31,820,000" },
        { "assembly": "mm39", "loc": "chr2:105,490,000-105,535,000" }
      ],
      "tracks": ["hg38_to_mm39_liftOver"]
    }
  ]
}
```

A spec without `tracks` draws the two genomes with no ribbons between them.

## Finding the assembly

- The UCSC databases are the small, familiar set (`hg38`, `mm39`, `danRer11` and
  a couple of hundred others), and `npx @jbrowse/img@next list` prints all of
  them with their organism.
- The GenArk assemblies are the long tail, tens of thousands of them.
  `https://genomes.jbrowse.org/searchIndex.json` is the index the Desktop start
  screen searches: one row per assembly, as a bare array.

```text
[accession, commonName, scientificName, assemblyName, assemblyStatus,
 source, taxonId, ncbiStatusBits, year, ucscRank, altAccession, ...]
```

```bash
curl -s https://genomes.jbrowse.org/searchIndex.json |
  jq -r '.[] | select((.[2]|ascii_downcase) | test("ambystoma mexicanum")) |
         "\(.[0])\t\(.[1])\t\(.[3])"'
```

```text output
GCA_002915635.3   axolotl (DD151 2021)             AmbMex60DD
GCF_040938575.1   axolotl (Mex_15411 2024 refseq)  UKY_AmexF1_1
GCA_040938575.1   axolotl (Mex_15411 2024 genbank) UKY_AmexF1_1
```

- The accession is the `--genome` name, and the config URL follows from it by
  the scheme above.
- It is one large file, so filter it with a tool rather than reading it into
  context.
- Two fields distinguish near-duplicates. A row whose `source` is `ucsc` is a
  UCSC database, with its db name (`danRer11`) in the accession field and the
  NCBI accession in `altAccession`; prefer it for the richer track set.
  `ncbiStatusBits & 1` marks NCBI's designated reference for the species, and
  `& 2` an assembly NCBI has suppressed.

## Finding a track

```bash
## every track in one assembly, as trackId / type / name
npx @jbrowse/img@next list hg38

## just the ones matching a filter, on id or display name
npx @jbrowse/img@next list hg38 conservation
```

```text output
  hg38-phyloP30way      QuantitativeTrack   Basewise Conservation (phyloP) - 30-way vertebrate alignment
  hg38-phyloP100way     QuantitativeTrack   Basewise Conservation (phyloP) - 100-way vertebrate alignment
  hg38-phastCons30way   QuantitativeTrack   Element Conservation (phastCons) - 30-way vertebrates
  ...
```

- `npx @jbrowse/capture@next list hg38 <filter>` prints the same thing.
- With the config open in the app, `jb.session.trackCatalog` is the same
  catalog.
- Hosted trackIds are prefixed with the assembly name (`hg38-clinvarMain`).
- Or read the config directly:

```bash
curl -s https://jbrowse.org/ucsc/hg38/config.json |
  jq -r '.tracks[] | select(.name | test("ClinVar"; "i")) | "\(.trackId)\t\(.type)\t\(.name)"'
```

## Opening a hosted assembly

- In JBrowse Desktop the `open` MCP tool takes the config URL directly, and
  JBrowse Web takes it as `?config=`. A session spec then builds the view, and a
  `loc` that is a gene name goes through the config's text index.
- "The genes" on a UCSC hub is the RefSeq Curated track
  (`hg38-ncbiRefSeqCurated`; `<db>-ncbiRefSeqCurated` on the others).
- RefSeq All adds predicted models. Others with RefSeq in the name (NMD Escape,
  Historical, Diffs, Func Elems) are not the current gene set, so read the whole
  list a search for "RefSeq" returns before picking.
- As a link, `?config=` plus the [URL parameters](/docs/urlparams) is a complete
  view with nothing authored. With `&assembly=` or `&loc=`, the link opens a new
  view with the tracks in `&tracks=` and ignores the config's default session.
- `&extendSession=true&tracks=` opens the default session and adds your tracks
  to the ones it shows
  ([](/docs/urlparams#navigating-within-the-default-session)). A session spec
  gives exact control.
- `npx @jbrowse/capture@next url --genome hg38 --loc BRCA1 --track hg38-ncbiRefSeqCurated`
  builds that link, correctly encoded, without launching anything.

```text
https://jbrowse.org/code/jb2/main/?config=https://jbrowse.org/ucsc/hg38/config.json&assembly=hg38&loc=BRCA1&tracks=hg38-ncbiRefSeqCurated,hg38-clinvarMain
```

As an image, with no browser at all:

```bash
npx @jbrowse/img@next --genome hg38 --track hg38-ncbiRefSeqCurated --track hg38-phyloP100way \
  --loc BRCA1 --width 1200 --out brca1.png
```

## Adding your own file to a hub

The hosted config supplies the assembly and the annotation context, and a
session spec's `sessionTracks` supplies your file.

```json
{
  "sessionTracks": [
    {
      "type": "VariantTrack",
      "trackId": "my_variants",
      "name": "NA12878 phased variants",
      "assemblyNames": ["hg38"],
      "adapter": {
        "type": "VcfTabixAdapter",
        "uri": "https://jbrowse.org/genomes/hg38/NA12878/NA12878.whatshap.strandseq-pacbio-phasing.2017-07-19.vcf.gz"
      }
    }
  ],
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "hg38",
      "loc": "chr17:43,044,000-43,126,000",
      "tracks": ["hg38-ncbiRefSeqCurated", "my_variants"]
    }
  ]
}
```

- The view's `tracks` list mixes a hosted `trackId` with the one just defined.
- In the app the same object goes to `jb.loadSessionSpec`, and for one file with
  no spec `jb.addTrack({ location })` infers the track type from the extension
  and `view.launchTrack(trackId)` shows it.
- From a script,
  `npx @jbrowse/capture@next --genome hg38 --spec spec.json -o mine.png` opens
  it, or `@jbrowse/capture url` prints it as a link.
- Your file must be reachable by the browser: a public URL with CORS enabled, or
  a local server.
- Its refNames must match the assembly or one of the hub's aliases, so a VCF
  using `1` works against a config whose contigs are `chr1`.

## Limits of the hosted hubs

- **The assembly is not there.** Non-model organisms outside GenArk, an
  unpublished assembly, a patched or custom reference. Build it with
  `jbrowse add-assembly` ([](/docs/quickstart_web)).
- **You need the tracks offline, or reproducibly pinned.** These are somebody
  else's servers and their contents change.
- **The hub's tracks are UCSC's own files.** Nearly all are read from UCSC's
  public bucket, `genome-browser.s3.amazonaws.com`, so an outage there affects
  the view. If a script must be reliable, mirror the specific files it needs.

## See also

- [](/docs/agents)
- [](/docs/agents_authoring)
- [](/docs/agents_recipes)
- [](/docs/urlparams)
