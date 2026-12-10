---
name: config-compat
description: Which old configs, sessions and spellings v5 still loads, and how a setting gets respelled. Read before renaming or removing a config slot, a display state key or a display type, or retiring a compat mapping.
kind: spec
---

# Config compatibility

- **A respell is a complete sweep.** One change updates every display, the
  docs, the figure specs and each writer. A partial respell leaves the next
  session a divergence to fix.
- **Beta share links and display state may break**, with no migration, except
  that a retired display type a beta session names stays declared, so the
  session still loads (Colin, 2026-11-03: "we still need to load old snapshots
  from sessions").
- **v4.3.0 configs load where a mapping exists.** An edge-case slot may drop
  with a warning naming it.
- **A `retired` key, `retiredState` key or `retiredTypes` entry maps a name a
  v1–v4 release declared as that kind** (config slot, display state, type), in
  the tree or in the last v4-compatible release of a plugin since folded in
  (jbrowse-plugin-mafviewer, jbrowse-plugin-gwas). A word appearing in a tag is
  not a declaration: v4 spelled `referenceDrawingMode` as a renderer prop and a
  model getter, never a slot. No test checks this, since v4 shipped no JSON
  schema; grep each key in every v1–v4 tag
  (`git grep -w <key> <tag> -- '*configSchema*' '*ConfigSchema*'`) and its
  state models.
- **`LinearMarkDisplay`'s own words** (`marks`, the transform steps, facet
  bands) change additively, and a mark-display change never respells a
  shared-vocabulary slot (`encoding`, `scale`, `legend`, `axis`, `filter`,
  parts with `show`).
- **Writers outside the tree** write main's spellings: jb2hubs, both genomes
  sites, JBrowseR, ggjbrowse, the graph plugin. ggjbrowse's closed-schema bundle
  drops an old key silently, so a key its R code writes needs an engine re-pin,
  an R respell and a tutorial re-knit; the downstream canary
  (`.github/workflows/downstream-canary.yml`) runs it on every push to main.
  In-tree writers fail loudly on a dead key (`pnpm check-specs`,
  `pnpm verify --full`, the pre-commit config check), but a jexl filter trips
  none of them.
