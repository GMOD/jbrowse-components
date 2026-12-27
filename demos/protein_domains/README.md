# protein_domains data

The Pfam domain track the
[protein domains tutorial](../../website/docs/tutorials/protein_domains.md) and
`website/scripts/specs/protein_domains.ts` read, at
`https://jbrowse.org/demos/protein_domains/pfam.gff3.gz` (and `.csi`). The
genome and genes come from the honey bee GenArk hub, `GCF_003254395.2`, so there
is no config here.

`pfam.gff3.gz` is domains2genome 2.7.0 `--gff3` run on NCBI's
`GCF_003254395.2_Amel_HAv3.1_genomic.gff.gz`, the annotation the hub's `ncbiGff`
track serves, and hmmscan 3.4 `--cut_ga` calls against Pfam 39.0 on its
proteins, as `scripts/build_protein_domains.sh` makes them. Each distinct
protein was searched once and its hits copied to the transcripts that share it.

- A fresh run of the script writes the same layout. Its domain calls can differ,
  since the script downloads Pfam's current release.
- `pfam.bed.gz` (and `.tbi`) is the same calls as BED12, domains2genome's
  default output. The domains2genome README's live link reads it, so keep it.
- A whole rebuild takes about an hour and a half on a 16-thread laptop, with 8
  GB free for the pressed Pfam library.

Deploy each of the four files with
`DEPLOY_DEMO_ALLOW_UNTRACKED=1 scripts/deploy-demo.sh pfam.gff3.gz protein_domains/pfam.gff3.gz`.
