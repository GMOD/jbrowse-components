# JBrowse 2

[![Build Status](https://img.shields.io/github/actions/workflow/status/GMOD/jbrowse-components/push.yml?branch=main&logo=github&style=for-the-badge)](https://github.com/GMOD/jbrowse-components/actions)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg?style=for-the-badge)](LICENSE)

An open-source genome browser for the web, the desktop, and your own app.

[![JBrowse showing genes, a structural-variant call and long reads at a 1.8 kb deletion](https://jbrowse.org/jb2/img/screenshot.webp)](https://jbrowse.org/jb2/gallery/)

**[Live demos](https://jbrowse.org/jb2/demos/)** ·
**[JBrowse 2 hubs](https://genomes.jbrowse.org/)** ·
**[Download](https://jbrowse.org/jb2/download/)** ·
**[Gallery](https://jbrowse.org/jb2/gallery/)** ·
**[Docs](https://jbrowse.org/jb2/docs/)**

## Where to start

| Product                                      | Start here                                                                                                                                                                        |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop app                                  | [JBrowse Desktop](https://jbrowse.org/jb2/docs/quickstart_desktop/)                                                                                                               |
| Setup jbrowse web app on your website        | [JBrowse Web](https://jbrowse.org/jb2/docs/quickstart_web/) · [CLI](https://jbrowse.org/jb2/docs/cli/)                                                                            |
| Setup embedded mode on your website          | [React components](https://jbrowse.org/jb2/docs/embedded_components/)                                                                                                             |
| Use it from ggplot2, R htmlwidget, or Python | [ggjbrowse (new!)](https://github.com/GMOD/ggjbrowse) · [JBrowseR](https://jbrowse.org/jb2/docs/jbrowser/) · [jbrowse-anywidget](https://jbrowse.org/jb2/docs/jbrowse_anywidget/) |
| Programmatically script images               | [jbrowse-img](https://jbrowse.org/jb2/docs/jbrowse-img/) · [jbrowse-capture](https://jbrowse.org/jb2/docs/jbrowse-capture/)                                                       |
| Use with AI agents                           | [AI agents](https://jbrowse.org/jb2/docs/agents/)                                                                                                                                 |

## Documentation

- [User guide](https://jbrowse.org/jb2/docs/user_guide/) ·
  [Features](https://jbrowse.org/jb2/features/)
- [Tutorials](https://jbrowse.org/jb2/docs/tutorials/)
- [Config guide](https://jbrowse.org/jb2/docs/config_guide/) ·
  [Cookbook](https://jbrowse.org/jb2/docs/cookbook/) ·
  [File type support](https://jbrowse.org/jb2/docs/config_guides/file_types/)

## Get help

- [Troubleshooting](https://jbrowse.org/jb2/docs/troubleshooting/) ·
  [FAQ](https://jbrowse.org/jb2/docs/faq/)
- [Questions](https://github.com/GMOD/jbrowse-components/discussions)
- [Bug reports](https://github.com/GMOD/jbrowse-components/issues)
- [Office hours](https://jbrowse.org/jb2/contact/)

## Cite

Citations support our funding. If you publish with JBrowse, please cite both:

- [Diesh et al. 2023, Genome Biology](https://doi.org/10.1186/s13059-023-02914-z)
- [Diesh et al. 2026, Frontiers in Bioinformatics](https://www.frontiersin.org/journals/bioinformatics/articles/10.3389/fbinf.2026.2021678/abstract)

Also:
[setup protocol](https://currentprotocols.onlinelibrary.wiley.com/doi/full/10.1002/cpz1.1120)
·
[synteny protocol](https://currentprotocols.onlinelibrary.wiley.com/doi/full/10.1002/cpz1.70236)
·
[protein views](https://www.sciencedirect.com/science/article/abs/pii/S0022283626000185)

## Contribute

[CONTRIBUTING.md](CONTRIBUTING.md) · [Architecture](agent-docs/ARCHITECTURE.md)

- `products/`: the apps, CLI and React components
- `plugins/`: views, track types, data adapters
- `packages/`: shared libraries
- `website/`: docs and jbrowse.org
