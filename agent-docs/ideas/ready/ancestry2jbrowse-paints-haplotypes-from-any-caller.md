---
name: ancestry2jbrowse-paints-haplotypes-from-any-caller
description: Three tutorial scripts (FLARE, hap-ibd, GeneNetwork genotypes) each turn one tool's calls into the same painted BED. Move them to a pip package, ancestry2jbrowse, with a subcommand per tool, as orthologs2jbrowse did for ortholog tables.
---

# ancestry2jbrowse: painted haplotypes from any caller

Three pages have the reader `curl` a script that turns one tool's calls into a
BED9 with `itemRgb` and one or two named columns, which a multi-row display
paints:

| Script | Reads | Page | Extra columns |
| --- | --- | --- | --- |
| `flare_anc_to_bed.py` | FLARE `.anc.vcf.gz` | `local_ancestry` | `sample`, `ancestry` |
| `hapibd_to_bed.py` | hap-ibd `.ibd.gz` of a trio | `analyze_trio` | `parenthap` |
| `bxd_geno_to_painting_bed.py` | GeneNetwork `.geno` | `bxd_qtl` | `sample`, `genotype` |

They are about 400 lines together. The package is **`ancestry2jbrowse`**, with
`flare`, `hapibd` and `geno` subcommands. "Local ancestry" is what someone with
these files searches for, and the name was free on PyPI, npm and bioconda on
2026-12-25.

## Steps

- Follow `16ccb2316e`, which moved the ortholog converters: the package takes
  the scripts and their tests, and the pages and build scripts call the command.
- Add it to `website/scripts/api-docs/tutorialInstall.json` as a pip tool.
- Update what names the scripts: the three pages, `build_dog10k_wolfdog_ancestry.sh`,
  `build_khv_trio_hapibd.sh`, `bxd_build_demo.sh`, the pages' checks in
  `scripts/tutorial-fences/`, `website/scripts/shellCommands.ts` and its test,
  and `website/diagrams/wolfdog_ancestry_pipeline.dot`.
- Rebuild each hosted BED with the package and compare it with the hosted one.
- Write tests for `hapibd` and `geno`. Only FLARE's run boundaries are pinned
  now, in `check-build-scripts.py`.

## After the move

- `roh`: `dog10k_roh` converts `bcftools roh` output with an awk command.
- `msp`: the `.msp.tsv` RFMix2 and gnomix write. AncestryGrapher has an RFMix2
  to BED script, so look at its output first.

## Open

- The owner: `cmdcolin`, where `orthologs2jbrowse` and `syri2jbrowse` are, or
  `GMOD`.
- Whether `hapibd` also writes a `sample` column, so one track config fits all
  three.
