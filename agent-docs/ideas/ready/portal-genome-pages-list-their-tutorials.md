---
name: portal-genome-pages-list-their-tutorials
description: "A genomes.jbrowse.org genome page (`/ucsc/<db>/`, `/accession/<GCF>/`) lists the tutorials that load its hub, from an index this repo generates out of the hub config URLs the tutorials carry, which jb2hubs fetches at build. No hand-kept list on either side."
---

# Portal genome pages list their tutorials

Tutorials link the genomes.jbrowse.org page whose hub they load; jb2hubs'
`website/src/pages/ucsc/[id].astro` names no tutorial. A generator here collects
per hub every tutorial whose fences or links load data from
`jbrowse.org/ucsc/<db>/` or a GenArk hub (a mention is not enough), published as
static JSON under `pnpm autogen`; jb2hubs fetches it at build and leaves the list
out on failure. Until a website deploy, jb2hubs can read it from GitHub main.
