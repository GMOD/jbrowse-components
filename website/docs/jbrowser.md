---
title: JBrowseR
sidebar_label: Embedding in R / Shiny
description:
  Embed a GPU-accelerated JBrowse 2 linear genome view (or a synteny/dotplot
  comparison) in R Markdown, Shiny, or the R console with the JBrowseR
  htmlwidget
---

[JBrowseR](https://github.com/GMOD/JBrowseR) puts a JBrowse 2 genome browser in
an R Markdown document or a Shiny app, or opens one from the R console, as an
[htmlwidget](https://www.htmlwidgets.org/).

## Install

Install from GitHub. CRAN has an older version, 0.10.2, whose functions differ
from the ones below:

```r
# install.packages("pak")
pak::pak("GMOD/JBrowseR")
```

## A first browser

Name a hosted genome, and its aliases, cytobands and gene-name search come with
it, so `location` can be a gene symbol:

```r
library(JBrowseR)

JBrowseR(assembly = "hg38", location = "BRCA1")
```

Add tracks by URL. The track type and index files (`.bai`/`.crai`/`.tbi`) are
inferred from the extension:

```r
JBrowseR(
  assembly = "hg38",
  tracks = list(
    list(
      uri = "https://jbrowse.org/genomes/GRCh38/alignments/NA12878/NA12878.alt_bwamem_GRCh38DH.20150826.CEU.exome.cram",
      name = "NA12878 Exome"
    )
  ),
  location = "17:43,044,295..43,048,000"
)
```

- **A data frame** becomes a track with `track_data_frame()`, with no file or
  server.
- **A genome of your own** is
  `list(name = "mygenome", uri = "https://.../mygenome.fa.gz")`.
- **Files on your computer** go in `local_files`, a vector of paths. A track
  then uses the file's name as its `uri`, and an index beside the file comes
  along.

## Every option is JBrowse's own

Each argument is a JBrowse [embedding option](/docs/embedded_components) under
the name JBrowse gives it. Assemblies, tracks and views are JBrowse's
[config objects](/docs/config_guide) written as R lists, so any track type, view
type or option works, and a whole config is `do.call(JBrowseRApp, config)`.

R turns a vector of one into a single value, so write a field JBrowse reads as a
list with `list()`, as in `assemblyNames = list("hg38")`.

## Comparing genomes

`JBrowseR()` shows a single linear genome view. `JBrowseRApp()` drives the full
app from a `views` list, each entry a view as a config's `defaultSession.views`
writes it, so a linear synteny view or a dotplot is one call:

```r
base <- "https://jbrowse.org/demos/ecoli_pangenome"
strains <- c("K12", "Sakai", "CFT073", "NCTC86")

JBrowseRApp(
  assemblies = list(
    list(name = "K12", uri = paste0(base, "/K12.fa.gz")),
    list(name = "Sakai", uri = paste0(base, "/Sakai.fa.gz"))
  ),
  tracks = list(
    list(
      type = "SyntenyTrack",
      trackId = "ecoli_ava",
      name = "E. coli all-vs-all",
      assemblyNames = as.list(strains),
      adapter = list(
        type = "PAFAdapter",
        assemblyNames = as.list(strains),
        pafLocation = list(uri = paste0(base, "/all_vs_all.paf.gz"))
      )
    )
  ),
  views = list(
    list(
      type = "DotplotView",
      views = list(list(assembly = "K12"), list(assembly = "Sakai")),
      tracks = list("ecoli_ava")
    )
  )
)
```

The
[comparative-synteny vignette](https://gmod.github.io/JBrowseR/articles/comparative-synteny.html)
stacks four strains from the same alignment in a linear synteny view, the hosted
data of the [E. coli synteny tutorial](/docs/tutorials/synteny_visualization).

## Reacting to clicks in Shiny

Pair `JBrowseROutput()` with `renderJBrowseR()`, or `JBrowseRAppOutput()` with
`renderJBrowseRApp()`. The browser sets three inputs, named after its output id:

| Input                               | Value                                     |
| ----------------------------------- | ----------------------------------------- |
| `input$<outputId>_selected_feature` | the clicked feature                       |
| `input$<outputId>_location`         | the region on screen                      |
| `input$<outputId>_session`          | the layout, which `session =` opens again |

`update_jbrowse()` changes a browser already on the page:
`observeEvent(input$gene, update_jbrowse("browser", location = input$gene))`.

## Run in Colab

A runnable
[R-runtime Colab notebook](https://colab.research.google.com/github/GMOD/JBrowseR/blob/main/examples/JBrowseR_colab.ipynb)
walks through the one-line genome, alignments, an R data-frame track, and cancer
structural variants.

Full documentation is at
[gmod.github.io/JBrowseR](https://gmod.github.io/JBrowseR/).

## See also

- [](/docs/jbrowse_anywidget): Python equivalent
- [](/docs/embedded_components): the JS/React view this wraps
