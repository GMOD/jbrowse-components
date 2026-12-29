---
title: Command line tools
description:
  npm packages that set up JBrowse Web, export images and take screenshots from
  the command line
---

JBrowse has three npm packages with command line tools.

| Task                                                    | Package                                   | Requirements                               |
| ------------------------------------------------------- | ----------------------------------------- | ------------------------------------------ |
| Install JBrowse Web and add assemblies and tracks to it | [@jbrowse/cli](/docs/cli)                 | Node.js                                    |
| Export a view as SVG, PNG or PDF                        | [@jbrowse/img](/docs/jbrowse-img)         | Node.js, and `rsvg-convert` for PNG or PDF |
| Take a screenshot of JBrowse in a browser               | [@jbrowse/capture](/docs/jbrowse-capture) | Node.js                                    |

An AI agent can also run these tools: see [](/docs/agents_authoring).
