---
slug: /
title: Introduction
description:
  JBrowse 2 is a pluggable open-source genome browser for the web, the desktop,
  and your own app. Start here.
---

JBrowse 2 is a pluggable, open-source genome browser that runs on the web, on
the desktop, and embedded in your own app. It draws your files as
[tracks](/docs/config_guides/tracks), such as genes or sequencing reads, along
an [assembly](/docs/config_guides/assemblies), the reference genome they belong
to.

See the [tutorials](/docs/tutorials/), or hosted genomes at
[Genome Hubs](https://genomes.jbrowse.org/).

## Run JBrowse

- [JBrowse web](/docs/quickstart_web): build a browser on a website that others
  can open
- [JBrowse desktop](/docs/quickstart_desktop): install it and open files from
  your own computer
- [](/docs/embedded_components): put a genome view in a React page

## Use JBrowse with an AI agent

- [](/docs/agents): Claude Desktop, Claude Code or Claude in Chrome driving the
  open app
- [](/docs/agents_authoring): an agent writing and rendering a config from a
  shell

## Use JBrowse

- [](/docs/user_guide)
- [Tutorials](/docs/tutorials)
- [Feature overview](/features/)
- [](/docs/faq)
- [](/docs/troubleshooting)

## Configure and host

- [](/docs/automating)
- [](/docs/config_guide)
- [](/docs/cookbook)
- [](/docs/config_guides/file_types)
- [Plots declared in a track's config](/docs/config_guides/mark_display)
- [Config reference](/docs/config)
- [@jbrowse/cli](/docs/cli)

## Embed and script

- [](/docs/urlparams)
- [](/docs/jbrowser)
- [](/docs/jbrowse_anywidget)
- [@jbrowse/img](/docs/jbrowse-img)

## Extend JBrowse

- [](/docs/developer_guide)
- [](/docs/developer_guides/simple_plugin/)
- [State model reference](/docs/models)
- [](/docs/api)

## Prior art, credit, inspiration, and more

JBrowse 2 stands on the shoulders of many great scientists that came before us.

Genome browsers and read visualization:

- [UCSC Genome Browser](https://genome.ucsc.edu/): their genome browser, and the
  open data sharing that makes
  [genomes.jbrowse.org](https://genomes.jbrowse.org/) possible
- [NCBI](https://www.ncbi.nlm.nih.gov/datasets/genome/): hosting fundamental
  datasets, and genome browsers including the
  [Comparative Genome Viewer](https://www.ncbi.nlm.nih.gov/cgv/)
- [IGV](https://igv.org/) and [igv.js](https://github.com/igvteam/igv.js): much
  of our alignments track, particularly the read pairing and modBAM color
  schemes, view as pairs, and linking supplementary alignments
- [Savant](https://doi.org/10.1093/bioinformatics/btq332): genome arcs
- [Gap5](https://doi.org/10.1093/bioinformatics/btq268) and
  [samplot](https://github.com/ryanlayer/samplot): the "read cloud", a cousin of
  genome arcs
- [CGView.js](https://js.cgview.ca/): intuitive circular genome browsing

Synteny and dotplots:

- [minimap2](https://github.com/lh3/minimap2) and the
  [PAF format](https://github.com/lh3/miniasm/blob/master/PAF.md): the basis of
  our synteny visualizations, along with the tools that grew up around PAF, such
  as paftools.js and [chain2paf](https://github.com/AndreaGuarracino/chain2paf)
- [jcvi/MCScan](https://github.com/tanghaibao/jcvi): the easy protein-alignment
  synteny workflow we standardized around, whose `.anchors` and `.blocks`
  formats are also used by other programs, including the OrthoFinder workflow
- [D-GENIES](https://github.com/genotoul-bioinfo/dgenies): a very high quality,
  easy to use dotplot viewer
- [Mummerplots with ggplot2](https://jmonlong.github.io/Hippocamplus/2017/09/19/mummerplots-with-ggplot2/):
  auto-diagonalization routines for better synteny figures

Pangenomes:

- [pggb](https://github.com/pangenome/pggb),
  [Cactus](https://github.com/ComparativeGenomicsToolkit/cactus),
  [vgteam](https://github.com/vgteam) and the other pangenome tool developers:
  proving that pangenomics works
- [Bandage](https://github.com/rrwick/Bandage) and
  [PangyPlot](https://github.com/strug-hub/pangyplot): paving the way for genome
  graph viewing

Grammar of graphics and GPU rendering:

- [GenomeSpy](https://genomespy.app/): proving GPU-powered rendering and
  grammar-of-graphics techniques
- [Gosling](https://gosling-lang.org/): proving grammar-of-graphics techniques

Formats and software we build on:

- [samtools](https://www.htslib.org/) and the
  [hts-specs](https://samtools.github.io/hts-specs/) community: a continued
  substrate for complex bioinformatics formats like BAM, CRAM and VCF
- [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/),
  [mobx-state-tree](https://mobx-state-tree.js.org/) and the JavaScript
  community: building a bioinformatics ecosystem on the web is hard when most of
  the field works in other languages

Thank you to them, and to
[all the other awesome genome visualization developers](https://cmdcolin.github.io/awesome-genome-visualization/?latest=true)!

## Contact

Ask questions on the
[GitHub discussions board](https://github.com/GMOD/jbrowse-components/discussions),
report a bug on
[GitHub issues](https://github.com/GMOD/jbrowse-components/issues), or
[contact us](/contact) directly with suggestions and feedback.

Enjoy!
