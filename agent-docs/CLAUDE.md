# Agent documentation

Top level is `ARCHITECTURE.md`, `TODO.md` and this file. `ARCHITECTURE.md` is a
map that routes to subsystem docs; depth goes in those. Everything else is
filed:

- `reference/`: what the code cannot say. A rule that fails silently across
  files, how something is operated, a contract with another repo, a fact about
  outside data, a decline with its number. Not a tour of a subsystem, a list a
  type states, or a change log: a site rule goes in JSDoc or the nearest
  `CLAUDE.md`, and a change that breaks no sentence here edits none.
- `ideas/`: one parked proposal per file, real bugs included, in the subfolder
  naming what it waits on. A verdict leaves `ideas/` as an ADR or a deletion.
- `architecture-decision-records/`: why, one per file.
- `handoffs/`: live state of an unfinished thread, as pointers rather than
  content. Re-read the "next" list against main before editing one. When the
  thread lands, file the remainder (a worked proposal goes to `ideas/`) and
  delete the handoff in the same pass.
- `todo/`: work v5.0.0 turns on (`TODO.md` is generated from it). Work for after
  the release goes to `ideas/`.
- `measurements/` holds the records the generated tables read, and `img/` the
  diagrams.
- Something tried and declined gets a sentence, with the number, at the site
  that would re-try it, and no shelf of its own.
- Git history holds what a session did, so no doc restates it; "state as of
  \<date\>" belongs in `handoffs/` only.
- A `CLAUDE.md` holds only what an agent working there would get wrong silently
  and could not learn by reading the code or docs: no rule a check enforces, no
  rationale (`reference/`), no history. Claude Code loads a `CLAUDE.md` on
  reading a file below it, and never loads `AGENTS.md`.

## Generated tables

- **If a sentence tells the reader to go look at a file, generate the table
  under it from that file.** A block between `<!-- BEGIN GENERATED NAME -->` and its
  `END` is not hand-editable; `website/scripts/api-docs/README.md` has the markers
  and the measurement records.
- No hand-drawn diagrams or flowcharts here: generate one from the code or leave
  it out.

## Public counterparts

Nothing generates these, so change both by hand in the same pass:

- A new measurement lands in its `reference/` doc first, then in
  `website/docs/developer_guides/optimizations.md` and the v5 manuscript's
  strategy table.
- `creating_display.md`, `plotting_features.md`, `creating_gpu_display.md` and
  `data_fetching.md` under `website/docs/developer_guides/` walk through
  `reference/DISPLAY_PIPELINE.md`'s sections: change them with the lifecycle,
  mixins or upload patterns (`check-docs` checks their links, not their prose).
- `website/docs/config_guides/grammar.md` is the public face of
  `reference/GRAMMAR_OF_GRAPHICS.md`: a new grammar object or a respelling changes
  both.
- Under `website/docs/developer_guides/`, each of these pairs with a reference
  doc, which holds what the page leaves out: `svg_export.md` with
  `SVG_EXPORT.md`, `plugin_load_cost.md` with `EAGER_BUNDLE.md`,
  `rpc_workers.md` with `PROGRESS_REPORTING.md`, `testing_plugins.md` with
  `TEST_INFRASTRUCTURE.md`, and `upgrading_v5.md` §"What to check in your own
  plugin" with `PLUGIN_ABI_STABILITY.md`, whose behavior changes it lists.

## Third parties: say what we chose, not how they rank

The agent docs are public. Justify a default by what it does for us, not by a
claim about the alternative. A real limitation stays, as does an outage we hit.
