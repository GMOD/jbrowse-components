---
title: Put a genome browser in your web page
sidebar_label: Embedding JBrowse
description:
  Add JBrowse's linear genome view to an HTML page with one script tag, point it
  at your own files, and use the same component in a React app
guide_category: Tutorials
tutorial_category: Configuration & embedding
---

A genome browser can sit inside a page of your own, such as a lab site, a data
portal or a report, with your genome and your tracks beside the rest of the
text. JBrowse's linear genome view loads from one `<script>` tag with no build
step, and takes three objects: the genome, the tracks, and the place to open.

<Figure caption="JBrowse inside an ordinary web page: BRCA1's largest exon with exome reads and known variants." src="/img/embed_linear_genome_view/final.png" />

## Prerequisites

- a text editor
- a local HTTP server, because the page fetches its data over HTTP.
  `npx serve -S` in the folder works (`-S` resolves symlinks, so a data file you
  symlink in still loads)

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

A `tracks` entry's shortest form is `{ trackId, uri }`: type and adapter come
from the file's extension, `assemblyNames` from the one `assembly` above (see
[the shortest track](/docs/config_guides/tracks#the-shortest-track)).

```bash
npx serve -S .
```

Open the URL `serve` prints. The page shows its heading with the browser under
it, open on _BRCA1_.

The `@next` tag points at the newest v5 prerelease, which the `assembly` and
`tracks` shorthand above needs. For production, pin the version you tested
against in place of `@next` (`@jbrowse/react-linear-genome-view2@<version>`).
For other view types, a different bundler, or working demo repos, see
[](/docs/embedded_components).

## Point the view at your own data files

The browser fetches each file itself, so each must be reachable and indexed:

- A relative `uri` such as `uri: 'sample.bam'` resolves against the page, so
  with `npx serve -S .` a file beside `index.html` loads. Use a full URL for a
  file hosted elsewhere.
- A BAM, CRAM, VCF or GFF is indexed (`.bai`, `.crai`, `.tbi`) with the index
  beside the file under the same name plus its suffix. A `.csi` index also needs
  `csi: true` beside `uri`. A VCF or GFF is bgzipped; a FASTA has its `.fai`,
  and a bgzipped one its `.gzi`.
- A file on another origin needs CORS headers allowing the page's origin and
  `Range` requests, because the browser reads slices.
- Sequence names in tracks match the assembly's, or the assembly's
  `refNameAliases` map them.

Prep your own data files with the
[web quickstart](/docs/quickstart_web#adding-tracks) recipes.

## Add reads, variants and gene-name search {#more-complete-example}

Each track is another entry in `tracks`, and `view.tracks` lists the ones that
open. These three objects take the place of the smaller ones above and draw the
browser in the first figure, whose page has a paragraph of text on each side of
it:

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

- JBrowse looks for each index next to its data file. Add `index` beside `uri`
  for one kept elsewhere.
- `textSearch` lets a visitor type a gene name into the location box. To index
  the gene names in your own file:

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

In a React app, pass the same `assembly`, `tracks`, and `view` as props:

```jsx
import { LinearGenomeView } from '@jbrowse/react-linear-genome-view2'

function GenomeBrowser() {
  return <LinearGenomeView assembly={assembly} tracks={tracks} view={view} />
}
```

The component reads its props once, on mount. To navigate or show a track from
code afterwards, take a `ref` or use `useCreateViewState`, which builds the same
view state as a hook.

Both destroy the view when the component unmounts, and a changed React `key`
swaps in a new one. The hook returns `undefined` until it has built the view, so
render nothing until then. It takes the same options:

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

## See also

- [](/docs/embedded_components)
- [](/docs/config_guides/assemblies)
- [](/docs/config_guides/tracks)
- [LGV storybook](https://jbrowse.org/storybook/lgv/)
- [](/docs/jbrowse_anywidget)
- [](/docs/jbrowser)
