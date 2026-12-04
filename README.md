# JBrowse 2

[![Build Status](https://img.shields.io/github/actions/workflow/status/GMOD/jbrowse-components/push.yml?branch=main&logo=github&style=for-the-badge)](https://github.com/GMOD/jbrowse-components/actions)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg?style=for-the-badge)](LICENSE)

An open-source genome browser for the web, the desktop, and your own app.

[![JBrowse showing genes, a structural-variant call and long reads at a 1.8 kb deletion](https://jbrowse.org/jb2/img/screenshot.webp)](https://jbrowse.org/jb2/gallery/)

**[Live demo](https://jbrowse.org/jb2/demos/)** ·
**[Download](https://jbrowse.org/jb2/download/)** ·
**[Gallery](https://jbrowse.org/jb2/gallery/)** ·
**[Docs](https://jbrowse.org/jb2/docs/)**

## Where to start

| I want to…                   | Start here                                                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Browse a public genome       | [Genome Hubs](https://genomes.jbrowse.org/)                                                                       |
| View my own files            | [JBrowse Desktop](https://jbrowse.org/jb2/docs/quickstart_desktop/)                                               |
| Host a browser for my genome | [JBrowse Web](https://jbrowse.org/jb2/docs/quickstart_web/) · [CLI](https://jbrowse.org/jb2/docs/cli/)            |
| Embed a view in my web app   | [React components](https://jbrowse.org/jb2/docs/embedded_components/)                                             |
| Use it from R or Python      | [JBrowseR](https://jbrowse.org/jb2/docs/jbrowser/) · [anywidget](https://jbrowse.org/jb2/docs/jbrowse_anywidget/) |
| Make a figure from a script  | [jbrowse-img](https://jbrowse.org/jb2/docs/jbrowse-img/)                                                          |
| Drive it with an AI agent    | [AI agents](https://jbrowse.org/jb2/docs/agents/)                                                                 |
| Add a plugin                 | [Plugin store](https://jbrowse.org/jb2/plugin_store/)                                                             |
| Write a plugin               | [Developer guide](https://jbrowse.org/jb2/docs/developer_guide/)                                                  |

## Once it is running

| I want to…                        | Read                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Check my file format is supported | [File types](https://jbrowse.org/jb2/docs/config_guides/file_types/)                                            |
| Learn the views and tracks        | [User guide](https://jbrowse.org/jb2/docs/user_guide/) · [Features](https://jbrowse.org/jb2/features/)          |
| Follow a worked analysis          | [Tutorials](https://jbrowse.org/jb2/docs/tutorials/)                                                            |
| Change how a track looks          | [Config guide](https://jbrowse.org/jb2/docs/config_guide/) · [Cookbook](https://jbrowse.org/jb2/docs/cookbook/) |
| Fix something broken              | [Troubleshooting](https://jbrowse.org/jb2/docs/troubleshooting/) · [FAQ](https://jbrowse.org/jb2/docs/faq/)     |
| See what changed                  | [Release notes](https://jbrowse.org/jb2/blog/)                                                                  |

## Get help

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
