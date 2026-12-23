---
name: tutorial-command-tests
description: All 62 tutorials with commands have tests that run each command as printed, and all pass on ada in the monthly job's environment. Waiting on the next @jbrowse/cli release candidate, for one workaround.
---

# Run every tutorial's commands as printed

Colin asked for end-to-end tests of all tutorial commands (December 2026). Every
page has one, and all 62 passed on ada on 2026-12-22, in about 10 minutes, in the
environment its monthly job uses. That job runs them again on the 1st and writes
`~/tutorial-runs/latest-full/fences.log`. `reference/TEST_INFRASTRUCTURE.md`
§"Tutorial commands" says how they work and what makes a check that can fail.

## What is left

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
