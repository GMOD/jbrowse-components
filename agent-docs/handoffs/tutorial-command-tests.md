---
name: tutorial-command-tests
description: All 62 tutorials with commands have tests that run each command as printed, and pass on lambda. Waiting on their first run on ada, where the monthly job runs them.
---

# Run every tutorial's commands as printed

Colin asked for end-to-end tests of all tutorial commands (December 2026).
Every page has one. `reference/TEST_INFRASTRUCTURE.md` §"Tutorial commands" says
how they work and what makes a check that can fail.

## What is left

- **ada has not run most of these.** Its `~/.local/bin/tutorial-runs-scheduled`
  calls the runner on the 1st and writes `fences.log` beside its other results.
  Read the first one for a tool ada's environment lacks. `pangenome_ecoli` and
  `pangenome_cactus` pull a 0.5 and a 2.3 GB image there through a conda
  `apptainer`, which ada has not tried, and `analyze_trio` and the pages that use
  `datasets` need the system's `unzip`
- **`prokka_genbank`'s track, pasted from the page, is not indexed** by
  `jbrowse text-index` 5.0.0-rc.2, which skips a `uri` with no `adapter`. Fixed in
  `b139378cde`, published with the next release candidate. The test loads the
  track with `jbrowse add-track` until then
- **AlphaGenome's build commands have never run here.** `alphagenome` and
  `scrna_pseudobulk` skip them without `ALPHAGENOME_API_KEY`
- **`dtu`'s satuRn step is an `r` fence**, which the runner does not cover. The
  test makes its `results.tsv` from the demo's statistics

Found on the way and not fixed:

- The TAIR10 hub's `config.json` on jbrowse.org fails `jbrowse validate`: three
  tracks name assemblies such as `2.GCF_000001735.4_TAIR10.1`, which looks like
  jb2hubs splitting a name at the wrong underscore

## Where to run

lambda's `~/scratch-fences/fullenv` is made by `scripts/tutorial-tools-env.ts`. Send
`scripts/`, `website/docs/tutorials/`, `website/scripts/api-docs/` and `test_data/`
over with rsync, then
`node scripts/run-tutorial-fences.ts --only <page> --env ~/scratch-fences/fullenv --out <dir>`,
with `MAMBA_ROOT_PREFIX=$HOME/micromamba` set, and
`APPTAINER_CACHEDIR=$HOME/scratch-fences/apptainer-cache` for the two pages that
run a container. Delete `~/scratch-fences` when ada's first run is read.
