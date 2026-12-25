---
name: helper-scripts-another-tool-already-covers
description: Which scripts/ helpers to delete, replace or fold into maf2bed and gfa-to-tabix (maf_to_bed.py is a second maf2bed), and which looked like repos of their own and are not yet, the Minigraph-Cactus driver and the tandem repeat converters. Read before spinning a script out.
---

# Helper scripts another tool already covers

From a pass over `scripts/` on 2026-12-25 for what should be a tool of its own.
Two sets should, and have their own docs:
[ancestry2jbrowse](ancestry2jbrowse-paints-haplotypes-from-any-caller.md) and
[genecopies](../waiting-on-a-number/genecopies-lists-a-regions-genes-in-each-assembly.md).
Each item below stands alone.

## Delete

- **`maf_to_bed.py`**, for `maf2bed K12`. Both write the same intervals and
  alignment column for the 434 blocks of `ce10Slice.maf.gz`. On
  `stanzas.maf.gz`, `maf2bed` also flips a `-` reference row to forward
  coordinates, which `maf_to_bed.py` does not. `pangenome_ecoli`, its
  build script and its fence test run it, `check-build-scripts.py` tests it, and
  `MafTabixAdapter.test.ts` names it.
- **`ribbon-plot.mjs`, `ribbon-plot-pif.mjs`, `verify-hs1-mm39.mjs` and
  `verify-hs1-mm39-dotplot.mjs`**, which only `.oxlintrc.json` names, and
  **`plink2ld.sh` and `plink2ldmat.py`** in `plugins/variants/scripts/`, which
  nothing names. Check first that nobody runs them by hand.
- **The copies of `trgt-to-cnv-tr.mjs` and `tandem-repeat-vcf.mjs`** in the
  frozen jbrowse-plugin-tandem-repeat, which have drifted from the ones here.
  Its README already points at this repo.

## Replace, after a test

- **`lift_bnd_vcf.py`**, with [liftoverSV](https://github.com/lgmgeo/liftoverSV),
  whose README says it lifts the coordinate in a breakend's ALT too. Not run
  yet: lift the K562 calls both ways and compare. `check-build-scripts.py` pins
  the cases to try, such as a record whose mate does not lift.

## Fold into a tool we have

- **`reroot_maf.py`** into `maf2bed`: it puts a pggb MAF on one reference, the
  step before the BED.
- **`untangle_to_bed.py`** into `gfa-to-tabix`: it fills the columns of that
  tool's `paths` command from `odgi untangle`.
- **`gfa_paths_to_rgfa.py`** into `gfa-to-tabix`: it gives a plain GFA the rGFA
  tags `gfatools bubble` needs. Only the cattle build uses it.

## Not a repo yet

- **The Minigraph-Cactus driver**: `build_minigraph_cactus.sh`, its two patched
  binary builds and the `split_mixed_molecule*` pair, about 690 lines. Only our
  four species builds use it, and publishing it means supporting patched
  binaries for other people. If someone outside asks, `cactus2jbrowse` is free.
- **`trgt-to-cnv-tr.mjs`**: a repo for one 211-line script. A vamos converter,
  still a todo in the plugin's repo, would make it two, as `repeats2vcf`.
- **The TCGA cohort scripts** (`maf_to_vcf.py`, `cnv_recurrence.py`,
  `mutation_recurrence.py`, `tcga_clinical_tsv.py`): two pages use them.
- **`hosted_assembly.py`**: `jbrowse add-assembly --genome` covers readers, and
  the file says why the build scripts keep it.
- **The TAF reader in `plugins/maf`**: it parses straight into the display's
  block format, and no second user of it is known.
