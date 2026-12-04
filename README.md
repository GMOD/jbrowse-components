# JBrowse 2

[![Build Status](https://img.shields.io/github/actions/workflow/status/GMOD/jbrowse-components/push.yml?branch=main&logo=github&style=for-the-badge)](https://github.com/GMOD/jbrowse-components/actions)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg?style=for-the-badge)](LICENSE)

An open-source genome browser for the web, the desktop, and your own app.

[![JBrowse showing genes, a structural-variant call and long reads at a 1.8 kb deletion](https://jbrowse.org/jb2/img/screenshot.webp)](https://jbrowse.org/jb2/gallery/)

- [Docs](https://jbrowse.org/jb2/docs/)
- [JBrowse 2 genome hubs](https://genomes.jbrowse.org/)
- [Download](https://jbrowse.org/jb2/download/)
- [Demos](https://jbrowse.org/jb2/demos/)
- [Tutorials](https://jbrowse.org/jb2/docs/tutorials/)

## Where to start

- Desktop app:
  [JBrowse Desktop](https://jbrowse.org/jb2/docs/quickstart_desktop/)
- Web app: [JBrowse Web](https://jbrowse.org/jb2/docs/quickstart_web/)
- Embedded mode:
  [React components](https://jbrowse.org/jb2/docs/embedded_components/)
- R & Python: [ggjbrowse (new!)](https://github.com/GMOD/ggjbrowse) ·
  [JBrowseR](https://jbrowse.org/jb2/docs/jbrowser/) ·
  [jbrowse-anywidget](https://jbrowse.org/jb2/docs/jbrowse_anywidget/)
- CLI image generation:
  [jbrowse-img (headless CLI SVG export)](https://jbrowse.org/jb2/docs/jbrowse-img/)
  ·
  [jbrowse-capture (headless browser automation screenshot capture)](https://jbrowse.org/jb2/docs/jbrowse-capture/)
- [AI agents](https://jbrowse.org/jb2/docs/agents/)

The tutorials cover usage of the app from multiple 'perspectives' e.g.
point-and-click desktop usage, CLI loading of tracks for website admins, AI
agent approach, CLI image generation, and more:
https://jbrowse.org/jb2/docs/tutorials/

## Get help

- [Troubleshooting](https://jbrowse.org/jb2/docs/troubleshooting/) ·
  [FAQ](https://jbrowse.org/jb2/docs/faq/)
- [Questions](https://github.com/GMOD/jbrowse-components/discussions)
- [Bug reports](https://github.com/GMOD/jbrowse-components/issues)
- [Office hours](https://jbrowse.org/jb2/contact/)

## Cite

Citations support our funding. If you publish with JBrowse, please cite both:

- [JBrowse 2: a modular genome browser with views of synteny and structural variation (2023)](https://doi.org/10.1186/s13059-023-02914-z).
  _Genome Biology_, 24, 74.
- [Scaling interactive genome visualization in JBrowse 2 (2026)](https://doi.org/10.3389/fbinf.2026.2021678).
  _Frontiers in Bioinformatics_.

If you use our protein functionality please cite:

- [Proteins in the genome browser: Integration of phylogenies, alignments, and structures with nucleotide-level evidence in JBrowse 2 (2026)](https://www.sciencedirect.com/science/article/abs/pii/S0022283626000185)

## Contribute

[CONTRIBUTING.md](CONTRIBUTING.md) · [Architecture](agent-docs/ARCHITECTURE.md)

- `products/`: the apps, CLI and React components
- `plugins/`: views, track types, data adapters
- `packages/`: shared libraries
- `website/`: docs and jbrowse.org
