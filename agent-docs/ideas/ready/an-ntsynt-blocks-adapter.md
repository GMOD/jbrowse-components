---
name: an-ntsynt-blocks-adapter
description: ntSynt writes multi-genome synteny blocks as a long table, one row per genome per `block_id`, and JBrowse reads none of it. A leaf adapter that pairs two genomes' rows per block feeds the existing synteny renderer, the long-format twin of `MCScanBlocksAdapter`.
---

# An ntSynt blocks adapter

ntSynt writes a long table (`block_id · genome · chrom · start · end · strand ·
n_minimizers · indel_flag`), one row per genome per block, and JBrowse reads none
of it. For a pair `[a, b]` group their rows by `block_id` and emit a feature and
mate, the long-format twin of `MCScanBlocksAdapter` with no BED join and no
renderer change; `adapterHint` only, since `.tsv` is generic. Pairwise features,
not N-way blocks
([MULTIWAY_SYNTENY_DISPLAY](../../reference/MULTIWAY_SYNTENY_DISPLAY.md)). Demo:
`~/src/vendor/ntSynt-viz/tests/`' great-apes table, `.fai`s and Newick, hosted on
jbrowse.org.
