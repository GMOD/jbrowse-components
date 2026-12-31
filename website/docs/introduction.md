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
Points of reference:

- [Savant genome browser](https://doi.org/10.1093/bioinformatics/btq332): genome
  arcs
- [Gap5](https://doi.org/10.1093/bioinformatics/btq268) genome browser,
  [samplot](https://github.com/ryanlayer/samplot): the "read cloud", a cousin of
  genome arcs
- [IGV](https://igv.org/) and [igv.js](https://github.com/igvteam/igv.js): how
  we color read pairs and modBAM base modifications, along with view as pairs
  and link supplementary alignments
- [Biodalliance](https://www.biodalliance.org/) by Thomas Down: for early work
  on reading BigWig and BAM files directly in the browser, which our own parsers
  adapted code from
- [UCSC genome browser](https://genome.ucsc.edu/): for their genome browser and
  open data sharing, enabling
  [genomes.jbrowse.org](https://genomes.jbrowse.org/)
- [NCBI genomes](https://www.ncbi.nlm.nih.gov/datasets/genome/): for hosting
  fundamental datasets, and creating genome browsers including the comparative
  [CGV](https://www.ncbi.nlm.nih.gov/cgv/)
- [cgview.js](https://js.cgview.ca/): for intuitive circular genome browsing
- [minimap2](https://github.com/lh3/minimap2) and the
  [PAF format](https://github.com/lh3/miniasm/blob/master/PAF.md): the basis our
  synteny visualizations are built on
- [chain2paf](https://github.com/AndreaGuarracino/chain2paf), paftools.js and
  the rest of the ecosystem that grew around PAF
- [jcvi/MCScan](https://github.com/tanghaibao/jcvi): the easy protein-alignment
  synteny workflow we standardized around, whose `.anchors` and `.blocks`
  formats other programs (the OrthoFinder workflow among them) use to this day
- [D-GENIES](https://github.com/genotoul-bioinfo/dgenies): for establishing a
  very high quality, easy to use dotplot viewer
- [Mummerplots](https://jmonlong.github.io/Hippocamplus/2017/09/19/mummerplots-with-ggplot2/):
  auto-diagonalization routines for better synteny figures
- [pggb](https://github.com/pangenome/pggb),
  [Cactus](https://github.com/ComparativeGenomicsToolkit/cactus),
  [vgteam](https://github.com/vgteam) and the other pangenome tool developers:
  for proving pangenomics works
- [Bandage](https://github.com/rrwick/Bandage),
  [PangyPlot](https://github.com/strug-hub/pangyplot) and other tools: for
  paving the way to graph genome viewing
- [GenomeSpy](https://genomespy.app/): for proving GPU powered rendering, the
  way we split genomic coordinates for the GPU, and several of the mark and
  transform names in our [mark display](/docs/config_guides/mark_display)
- [gosling.js](https://gosling-lang.org/): for proving grammar-of-graphics
  techniques
- [samtools](https://www.htslib.org/) and the
  [hts-specs](https://samtools.github.io/hts-specs/) community: a continued
  substrate for complex bioinformatics formats like BAM, CRAM and VCF
- [ReactJS](https://react.dev/), [TypeScript](https://www.typescriptlang.org/),
  [mobx-state-tree](https://mobx-state-tree.js.org/) and the JavaScript
  community: for making it possible to build a bioinformatics ecosystem on the
  web, when most of the field works in other languages

[...and all the other awesome genome visualization developers](https://cmdcolin.github.io/awesome-genome-visualization/?latest=true).
Thank you!

## Contact

Ask questions on the
[GitHub discussions board](https://github.com/GMOD/jbrowse-components/discussions),
report a bug on
[GitHub issues](https://github.com/GMOD/jbrowse-components/issues), or
[contact us](/contact) directly with suggestions and feedback.

Enjoy!
