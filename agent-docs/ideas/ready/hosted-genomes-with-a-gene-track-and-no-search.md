---
name: hosted-genomes-with-a-gene-track-and-no-search
description: 137 of the 239 hosted UCSC genomes have no name index, mm9, hg18, dm3 and ce10 among them, so typing a gene finds nothing. 97 of them already host a gene track as a GFF3, which `jbrowse text-index` reads.
---

# Hosted genomes with a gene track and no search

The UCSC pipeline in jb2hubs indexes the NCBI RefSeq tracks, and an older
assembly has none. Counted from the 239 live `config.json` files: 137 name no
index, in `aggregateTextSearchAdapters` or on a track, and 97 of those serve
`refGene`, `ensGene`, `knownGene` or `flyBaseGene` through a Gff3 adapter.

`textIndexPlan` in jb2hubs picks what to index. Where an assembly has no RefSeq
GFF, fall back to `refGene`, then `ensGene`. mm9's `refGene`
names its genes by symbol (`Name=Xkr4`) and its transcripts by accession, so the
default attributes find both. The `ensGene` files were not opened.
