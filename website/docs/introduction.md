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

- Savant genome browser: genome arcs
- Gap5 genome browser, samplot: the "read cloud", a cousin of genome arcs
- [Mummerplots](https://jmonlong.github.io/Hippocamplus/2017/09/19/mummerplots-with-ggplot2/):
  auto-diagonalization routines for better synteny figures
- minimap2 and the PAF format: the basis our synteny visualizations are built on
- samtools and the hts-specs community: a continued substrate for complex
  bioinformatics formats like BAM, CRAM and VCF
- pggb, cactus and the other pangenome tool developers: for proving pangenomics
  works
- chain2paf, paftools.js and the rest of the ecosystem that grew around PAF
- jcvi/MCScan: the easy protein-alignment synteny workflow we standardized
  around, whose `.anchors` and `.blocks` formats other programs (the OrthoFinder
  workflow among them) use to this day
- ReactJS, TypeScript, mobx-state-tree and the JavaScript community: building a
  bioinformatics ecosystem on the web is hard when most of the field works in
  other languages
- IGV and igv.js: much of the alignments track, particularly read pairing and
  modBAM color schemes, view as pairs, and link supplementary alignments
- D-GENIES: for establishing a very high quality, easy to use dotplot viewer
- GenomeSpy: for proving GPU powered rendering (and grammar-of-graphics
  techniques)
- gosling.js: for proving grammar-of-graphics techniques
- NCBI genomes: for hosting fundamental datasets, and creating genome browsers
  including comparative CGV
- UCSC genome browser - For their genome browser and open data sharing, enabling
  genomes.jbrowse.org
- PangyPlot, vgteam, pggb, Cactus, Bandage, and other tools for paving the way
  to graph genome viewing
- cgview.js - for intuitive circular genome browsing

[...and all the other awesome genome visualization developers](https://cmdcolin.github.io/awesome-genome-visualization/?latest=true).
Thank you!

## Contact

Ask questions on the
[GitHub discussions board](https://github.com/GMOD/jbrowse-components/discussions),
report a bug on
[GitHub issues](https://github.com/GMOD/jbrowse-components/issues), or
[contact us](/contact) directly with suggestions and feedback.

Enjoy!
