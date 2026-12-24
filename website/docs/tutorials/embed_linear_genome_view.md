---
title: Put a genome browser in your web page
sidebar_label: Embedding JBrowse
description:
  Add JBrowse's linear genome view to an HTML page with one script tag, point it
  at your own files, and use the same component in a React app
guide_category: Tutorials
tutorial_category: Configuration & embedding
---

You can put a genome browser inside a web page of your own, such as a lab site,
a data portal or a report. JBrowse's linear genome view loads from one
`<script>` tag, and you give it a genome, your tracks and the place to open.

<Figure caption="JBrowse inside an ordinary web page: BRCA1's largest exon with exome reads and known variants." src="/img/embed_linear_genome_view/final.png" />

## Prerequisites

- a text editor
- a local HTTP server, because the page fetches its data over HTTP. This page
  uses `npx serve`, which needs [Node.js](https://nodejs.org)

## Embed a linear genome view with one script tag {#quick-start}

Save this page as `index.html`:

```html title="index.html"
<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <title>JBrowse Linear Genome View</title>
    <script
      src="https://unpkg.com/@jbrowse/react-linear-genome-view2@next/dist/react-linear-genome-view.umd.production.min.js"
      crossorigin
    ></script>
  </head>
  <body>
    <h1>BRCA1 in NA12878</h1>
    <div id="jbrowse_linear_genome_view"></div>
    <script>
      const { React, createRoot, LinearGenomeView } =
        JBrowseReactLinearGenomeView

      const assembly = {
        name: 'hg38',
        uri: 'https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz',
        refNameAliases: {
          uri: 'https://jbrowse.org/genomes/GRCh38/hg38_aliases.txt',
        },
        geneticCodes: { chrM: 2 },
      }

      const tracks = [
        {
          trackId: 'ncbi_genes',
          name: 'NCBI RefSeq Genes',
          uri: 'https://jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz',
          // leaves out the region records in the file, which draw as a long bar
          displayDefaults: { filter: ['geneLike'] },
        },
      ]

      const view = {
        loc: '17:43,044,000..43,126,000',
        tracks: ['ncbi_genes'],
      }

      const root = createRoot(
        document.getElementById('jbrowse_linear_genome_view'),
      )
      root.render(
        React.createElement(LinearGenomeView, { assembly, tracks, view }),
      )
    </script>
  </body>
</html>
```

Serve the folder. `-S` lets it follow symlinks to data files:

```bash
npx serve -S .
```

Open the URL `serve` prints. The browser opens on _BRCA1_, under the heading.

- **Tracks**: `{ trackId, uri }` is enough for a track. JBrowse works out the
  rest from the file's extension and the page's one `assembly`
  ([the shortest track](/docs/config_guides/tracks#the-shortest-track)).
- **Version**: `@next` is the newest v5 prerelease, which these short `assembly`
  and `tracks` forms need. For production, pin the version you tested
  (`@jbrowse/react-linear-genome-view2@<version>`).
- **Other views, bundlers and demo repos**: see [](/docs/embedded_components).

## Point the view at your own data files

The visitor's browser fetches each file itself:

- A relative `uri` such as `uri: 'sample.bam'` loads a file beside `index.html`.
  Use a full URL for a file hosted elsewhere.
- Index each BAM, CRAM, VCF, GFF and FASTA, and bgzip the VCF and GFF. Keep the
  index beside its file, named with the added suffix (`sample.bam.bai`). A
  bgzipped FASTA needs both `.fai` and `.gzi`.
- For a `.csi` index, add `csi: true` beside `uri`. For an index kept elsewhere,
  add `index` with its URL.
- A server on another origin must send CORS headers that allow your page and
  `Range` requests, because the browser reads slices of each file.
- Sequence names in a track must match the assembly's, or be mapped by its
  `refNameAliases`.

The [web quickstart](/docs/quickstart_web#adding-tracks) has the commands that
prepare each track format.

## Add reads, variants and gene-name search {#more-complete-example}

Each track is another entry in `tracks`, and `view.tracks` lists the ones that
open. Replace the three objects in `index.html` with these to get the browser in
the first figure:

```js
const assembly = {
  name: 'hg38',
  uri: 'https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz',
  refNameAliases: {
    uri: 'https://jbrowse.org/genomes/GRCh38/hg38_aliases.txt',
  },
  cytobands: {
    uri: 'https://jbrowse.org/genomes/GRCh38/cytoBand.txt',
  },
  geneticCodes: { chrM: 2 },
}

const tracks = [
  {
    trackId: 'ncbi_genes',
    name: 'NCBI RefSeq Genes',
    category: ['Genes'],
    uri: 'https://jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz',
    displayDefaults: { filter: ['geneLike'] },
    textSearch: {
      adapter: {
        uri: 'https://jbrowse.org/genomes/GRCh38/ncbi_refseq/trix/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz.ix',
      },
    },
  },
  {
    trackId: 'NA12878_exome',
    name: 'NA12878 Exome',
    category: ['1000 Genomes', 'Alignments'],
    uri: 'https://jbrowse.org/genomes/GRCh38/alignments/NA12878/NA12878.alt_bwamem_GRCh38DH.20150826.CEU.exome.cram',
  },
  {
    trackId: '1000g_vcf',
    name: '1000 Genomes Variant Calls',
    category: ['1000 Genomes', 'Variants'],
    uri: 'https://jbrowse.org/genomes/GRCh38/variants/ALL.wgs.shapeit2_integrated_snvindels_v2a.GRCh38.27022019.sites.vcf.gz',
  },
]

const view = {
  loc: '17:43,091,000..43,095,500',
  tracks: ['ncbi_genes', 'NA12878_exome', '1000g_vcf'],
}
```

`textSearch` lets a visitor type a gene name into the location box. To index the
gene names in your own file:

```bash
# --fileId is the track's trackId, so a search opens that track
npx @jbrowse/cli@next text-index --file genes.gff3.gz --fileId genes --out .
```

The track then names the index:

```js
const tracks = [
  {
    trackId: 'genes',
    uri: 'genes.gff3.gz',
    textSearch: { adapter: { uri: 'trix/genes.gff3.gz.ix' } },
  },
]
```

## Use the component in a React app

Install the package in an app on React 19 or newer:

```bash
npm install @jbrowse/react-linear-genome-view2@next
```

Pass the same `assembly`, `tracks` and `view` as props:

```jsx
import { LinearGenomeView } from '@jbrowse/react-linear-genome-view2'

function GenomeBrowser() {
  return <LinearGenomeView assembly={assembly} tracks={tracks} view={view} />
}
```

The component reads its props once, on mount. To switch genomes, change its
React `key`, which destroys the old view and mounts a new one. Unmounting also
destroys the view.

To move the view from your own code, build its state with `useCreateViewState`,
which takes the same options. It returns `undefined` until the view is built:

```jsx
import {
  useCreateViewState,
  JBrowseLinearGenomeView,
} from '@jbrowse/react-linear-genome-view2'

function GenomeBrowser() {
  const state = useCreateViewState({ assembly, tracks, view })
  return state ? (
    <>
      <button
        onClick={() =>
          state.session.view.navToLocString('17:43,094,500..43,095,000')
        }
      >
        Start of the exon
      </button>
      <JBrowseLinearGenomeView viewState={state} />
    </>
  ) : null
}
```

A `ref` on `<LinearGenomeView>` gives event handlers the same `state`, as
`ref.current`.

## See also

- [](/docs/embedded_components)
- [](/docs/config_guides/assemblies)
- [](/docs/config_guides/tracks)
- [LGV storybook](https://jbrowse.org/storybook/lgv/)
- [](/docs/jbrowse_anywidget)
- [](/docs/jbrowser)
