---
name: tutorial-command-tests
description: 12 of the 62 tutorials with commands have tests that run each command as printed. Waiting on the pangenome pages (cactus, C. elegans, rice, E. coli, fly, tomato first), then the rest, and on the first monthly run of the tests.
---

# Run every tutorial's commands as printed

Colin asked for end-to-end tests of all tutorial commands (December 2026), and
for a session of its own to take the pangenome pages and then the others. The
harness is `scripts/run-tutorial-fences.ts`; `reference/TEST_INFRASTRUCTURE.md`
§"Tutorial commands" says how it works, and the helpers are in
`scripts/tutorial-fences/lib.sh`. Read `pangenome_prepare_graph.sh` there first:
it makes graphs of 600 kb of _E. coli_ under a page's own sample names, in
seconds.

## What is left

A command with a `<!-- from: scripts/build_<page>.sh -->` marker has its tools and
flags checked against that script. One without has no check at all, so pages with
many of those come first. List both counts, unmarked first:

```bash
node --input-type=module -e '
import { existsSync, readdirSync, readFileSync } from "node:fs"
const { runnableFences } = await import(process.cwd() + "/scripts/tutorialFences.ts")
const dir = "website/docs/tutorials/"
for (const f of readdirSync(dir).filter(f => f.endsWith(".md"))) {
  const text = readFileSync(dir + f, "utf8"), lines = text.split("\n")
  const fences = runnableFences(text)
  const bare = fences.filter(x => !lines.slice(Math.max(0, x.line - 4), x.line - 1).join().includes("<!-- from:"))
  if (fences.length && !existsSync("scripts/tutorial-fences/" + f.replace(".md", ".sh")))
    console.log(bare.length, fences.length, f)
}' | sort -rn
```

- **`pangenome_cactus`** (12 commands): most run in the cactus docker image.
  lambda has no docker, apptainer or singularity; ada's was not checked. The page
  gives a singularity form of its wrapper. Cut the five strains to a few hundred
  kb, and `fasterq-dump` fetches a whole SRA run, so give it a stand-in
- **`pangenome_celegans`** (15) and **`pangenome_rice`** (18): minigraph,
  `mgutils.js` under `k8`, `bcftools`, Liftoff. One command holds a literal `...`
  for more strains, which `run_fence`'s sed argument can take out
- **`pangenome_ecoli`** (12), **`pangenome_fly`** (4), **`pangenome_tomato`** (7),
  **`pangenome_cattle`** (13), then the one- to three-command pangenome pages
- After those: `organelle_map`, `hic_structural_variants`, `prokka_genbank`,
  `protein_variants_dog_myelopathy`, and down the list

Not done either:

- **The monthly run has not run these yet.** ada's
  `~/.local/bin/tutorial-runs-scheduled` calls the runner and writes `fences.log`
  beside its other results, once main is pushed. Read the first one for a tool
  ada's environment lacks: `orthofinder_synteny`,
  `brassica_ancestral_blocks_synteny`, `homoeolog_synteny`,
  `pangenome_prepare_graph` and `odp_linkage_groups_synteny` have run only on
  lambda, in a hand-made environment
- `scrna_pseudobulk`'s AlphaGenome command skips without `ALPHAGENOME_API_KEY`,
  as it will in the monthly run

## Where to run

- **lambda** (`ssh lambda`, 20 cores) was idle, and Colin offered it. The tool
  environment is `~/scratch-fences/env`, with a repo copy beside it. Send
  `scripts/` and `website/docs/tutorials/` over with rsync, then
  `node scripts/run-tutorial-fences.ts --only <page> --env ~/scratch-fences/env --out ~/scratch-fences/out`,
  with `MAMBA_ROOT_PREFIX=$HOME/micromamba` set. Delete `~/scratch-fences` when
  the work ends
- **ada** refused a connection on 2026-12-22 and was not retried. Ask Colin first

## What the first pages taught

- **Expect the page to be wrong.** Seven commands or scripts were: a `sinto`
  that no longer installs, a `/` in a label, unplaced contigs, reads with no
  read group, an uninstalled `rsvg-convert`, stop codons that hang DIAMOND, and
  build targets odp dropped. An eighth bug, in `orthologs2jbrowse kaks`, lost
  most pairs of a soft-masked genome with exit status 0. Fix the page or script in the same commit
- **Check against something the command did not make**: the demo's published
  file (`cmp` on the wheat and _B. rapa_ tables), GT-AG introns, `minimap2`, the
  numbers the page prints. "The file exists" let real errors through
- **Plant an error in a copy of the page** and see the test fail. Leave the text
  `run_fence` looks a command up by alone, or it fails for that reason
- **Suspect the input before the tool.** A reference shorter than the BAM header
  says hangs `modkit`; a read reaching past a cut genome aborts portcullis
- A page's checks run at once, so share a download (`ncbi` in `lib.sh`): NCBI
  answers 503 to a dozen together
- Colin has said PRs to upstream tools are fine where a fix is needed. Reproduce
  the bug minimally first; none has been needed so far beyond
  `cmdcolin/orthologs2jbrowse`, which is Colin's

Each page lands with `pnpm check-docs`, `npx jest scripts/tutorialFences.test.ts`
and `shellcheck -S warning` passing.
