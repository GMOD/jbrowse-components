# brassica_ack fixture

The config the
[ancestral crucifer block tutorial](../../website/docs/tutorials/brassica_ancestral_blocks_synteny.md)
opens on (`config=https://jbrowse.org/demos/brassica_ack/config.json`).

`scripts/build_brassica_ack_synteny.sh` writes it and its three data files,
`arabidopsis_brapa.blocks.gz`, `arabidopsis.bed.gz` and `brapa.bed.gz`: jcvi
MCScan gene pairs between the Arabidopsis (GCF_000001735.4) and B. rapa
(GCF_000309985.3) RefSeq annotations, each with the ancestral block of its
Arabidopsis gene from Kim et al. 2014, Additional file 1 (CC BY 4.0). The
assemblies and gene tracks are the GenArk hubs'.

Deploy each data file with `scripts/deploy-demo.sh <file> brassica_ack/<file>`,
and this config from its checked-in copy.

The blocks file's `color` column holds JBrowse's default categorical palette
dealt to the blocks in order A to X, the colors a `scale.domain` listing A to X
would give. Some blocks share a hue (A and J both blue, P and T both pink). No
published ACK palette is applied.
