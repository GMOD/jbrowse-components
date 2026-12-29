---
title: jbrowse-anywidget
sidebar_label: Embedding in Python
description:
  Run a JBrowse 2 genome view in Jupyter, Colab, VS Code, or marimo as a Python
  anywidget, with two-way sync between Python and the view
search_tags: jupyter notebook
---

[`jbrowse-anywidget`](https://github.com/GMOD/jbrowse-anywidget) shows a JBrowse
2 genome view in a Python notebook: Jupyter, JupyterLab, VS Code, marimo or
Google Colab.

- **`LinearGenomeView`** is one linear genome view. `view.update(location=...)`
  navigates, and `view.location` is where the user has panned to.
- **`JBrowseApp`** is the full app, drawn from a `views` list, so it also opens
  a linear synteny view or a dotplot. Each entry is a view as a config's
  `defaultSession.views` writes it, as in the _E. coli_
  [example](#example-notebooks).

It replaces the older `jbrowse-jupyter` and `dash_jbrowse` packages, and needs
no Dash server.

## Install

The package is on GitHub until its first PyPI release:

```bash
pip install "jbrowse-anywidget @ git+https://github.com/GMOD/jbrowse-anywidget"
```

In Google Colab, also enable third-party widgets once per notebook:

```python
from google.colab import output
output.enable_custom_widget_manager()
```

## A first view

Put this in a notebook cell. It opens the human genome at a gene, with nothing
to download:

```python
from jbrowse_anywidget import LinearGenomeView

LinearGenomeView(assembly="hg38", location="BRCA1")
```

## The config the widget takes

A widget's keyword arguments are the JBrowse
[embedding options](/docs/embedded_components) as JSON, passed through
unchanged. Assemblies, tracks and sessions are the same
[config objects](/docs/config_guide) JBrowse uses everywhere, so every track
type, adapter and option works.

```python
from jbrowse_anywidget import LinearGenomeView, features_track

view = LinearGenomeView(
    assembly={"name": "mygenome", "uri": ".../mygenome.fa.gz"},
    location="chr1:1..20,000",
    tracks=[
        {
            "type": "AlignmentsTrack",
            "trackId": "reads",
            "name": "reads",
            "assemblyNames": ["mygenome"],
            "adapter": {"type": "CramAdapter", "uri": ".../reads.cram"},
        }
    ],
)
view            # display the widget
view.location   # read back the current region after panning

view.update(tracks=[*view.options["tracks"], features_track(df, name="peaks")])
```

- **`features_track`** turns a DataFrame into a track, with no file written.
- **`update`** changes the options you name and keeps the rest.
- **`view.add_local_file(path)`** sends a file from the machine running Python
  to the view, with an index beside it. Give a track the name it returns in
  place of a URL.
- **`assembly`** also takes a hosted genome by name: `"hg38"`, `"mm39"` or a
  GenArk `GCA_...`. It comes from
  [genomes.jbrowse.org](https://genomes.jbrowse.org) with cytobands, gene-name
  search and refName aliases, so your tracks line up even when they say `17` for
  `chr17`.

## Example notebooks

Each opens in Colab and runs top-to-bottom.

| Notebook                                                                                                                                              | What it shows                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [Quickstart](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/01_quickstart.ipynb)                                  | An assembly, a track by URL, two-way location sync                                                |
| [bioframe → track](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/02_dataframe_analysis.ipynb)                    | A bioframe result (real UCSC CpG islands → their shores) becomes a track                          |
| [GPU alignments](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/03_alignments.ipynb)                              | A BAM/CRAM pileup, colored by pair orientation                                                    |
| [Multi-sample variants](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/04_multisample_variants.ipynb)             | A multi-sample VCF as a per-sample band and a genotype matrix                                     |
| [Read depth from a BAM](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/05_bam_coverage.ipynb)                     | Real 1000G NA12878 exome coverage over _BRCA1_, computed with pysam                               |
| [Selection scan → view](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/06_popgen_selection.ipynb)                 | Windowed Fst between two _Drosophila_ populations; the sweep lands over _Cyp6g1_ (real DEST data) |
| [Differential expression → view](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/07_differential_expression.ipynb) | Counts → log2FC, Welch t-test (scipy) + BH-FDR (statsmodels) → a colored gene track               |
| [Hosted assembly hub](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/08_hosted_assembly_hub.ipynb)                | `fetch_hub` for easy human data; navigate by gene name                                            |
| [Interactive controls](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/09_interactive_controls.ipynb)              | An `ipywidgets` slider re-runs the analysis and repaints the track                                |
| [Region-reactive](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/10_region_reactive.ipynb)                        | Recompute pysam coverage only over the window in view, adapting to zoom                           |
| [Compare genomes (synteny)](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/11_synteny_ecoli.ipynb)                | Four _E. coli_ strains in a linear synteny view from one all-vs-all PAF                           |
| [Large results](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/12_large_data.ipynb)                               | When to write a file to disk instead of passing data to `features_track`                          |
| [Large signal](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/13_large_wiggle.ipynb)                              | Three routes for a quantitative track, the data type that gets big fastest                        |
| [Lasso cells on a UMAP](https://colab.research.google.com/github/GMOD/jbrowse-anywidget/blob/main/examples/14_scatac_umap.ipynb)                      | Lassoed 5k PBMC scATAC cells pooled into one track at _MS4A1_, recomputed on every selection      |

To see a result you computed in Python, start with _Read depth from a BAM_. For
a view that makes Python recompute as you pan, see _Region-reactive_. For a
result too big for `features_track`, which holds every row in the notebook, see
_Large results_.

## See also

- [](/docs/embedded_components): the JS/React view this wraps
- [](/docs/jbrowser): R/Shiny equivalent
