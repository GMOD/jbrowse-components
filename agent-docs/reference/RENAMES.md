---
name: renames
description: Which old configs, sessions and spellings v5 still loads, how a setting gets respelled, and where a rename or removal sweep misses. Read before renaming or removing a config slot, display state key, display type or any name, or retiring a compat mapping.
audience: internal
kind: spec
---

# Renames and config compatibility

## What still loads

- **A respell is a complete sweep.** One change updates every display, the
  docs, the figure specs and each writer. A partial respell leaves the next
  session a divergence to fix.
- **Beta share links and display state may break**, with no migration, except
  that a retired display type a beta session names stays declared, so the
  session still loads.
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
- **A view has no config schema, so its old booleans are `respelled` entries** in
  its `launchKeys.ts` ([VIEW_INIT.md](VIEW_INIT.md), ADR-306). `prerelease`
  marks one no stable release wrote.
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

## Where an old name goes

A name an older release used goes in the config schema's
`retired` map, which every door into a display setting reads — a `displays`
entry, the `displayDefaults` shorthand, a share link or agent settings bag, and
the session migration. Its value is what the old name becomes, or a string
naming what replaced a setting that is gone. Rewriting the **value** of a slot
the display still declares is the schema's `preProcessSnapshot`, which the
`displays` union does run while it works out which display an entry is. A
retired display type goes in its successor's `retiredTypes`, and a
display-instance prop an old session carries that is a slot now goes in its
`retiredState`, which `migratedDisplayKeys` reads.

## Where a rename or removal sweep misses

`pnpm typecheck` and `test-related` see none of these homes. Plugin-facing
names are in [PLUGIN_ABI_STABILITY.md](PLUGIN_ABI_STABILITY.md).

- **Configs and generators.** `git grep -l '\b<old>\b'` over the whole tree,
  excluding `*.generated.*`, `website/docs/config`, `website/docs/models` and
  changelogs, reaches `demos/*/config.json`, `test_data/*/config.json`, tutorial
  fences, `website/scripts/specs/*.ts` and `scripts/build_*.sh`. Then
  `pnpm autogen`, `website/scripts/audit-figures.ts`,
  `website/scripts/check-spec-recipes.ts`, and `ConfigSlotDefaults.test.ts -u`.
- **`website/src`.** `website/src/lib/spec-recipe/fields.ts` imports plugin menu
  constants by relative path, outside `pnpm typecheck` (`pnpm verify` runs the
  website's own), and spells menu paths, which only `pnpm autogen` checks.
- **The four `products/*/examples-site` trees** and
  `products/jbrowse-img/README.md` prose.
- **A retired enum value**, not just a key: `jbrowse validate` errors on it
  until it is in `LEGACY_VALUE_CANDIDATES`
  (`scripts/generateConfigManifest.ts`).
- **A retired-spelling lift rescues every writer the sweep missed.** Once the
  sweep is clean, make the lift `throw new Error('LIFTED_<name> ' + …)`, run the
  touched packages' suites, fix every writer the trace names, and confirm the
  lift's own tests fail under the trap. Build the old key at runtime in those
  tests (`{ [BETA]: … }`) so a regex sweep leaves them alone.
- **jbrowse-web tests, `products/jbrowse-web/browser-tests` and
  `website/scripts`** read model getters through hand-written interfaces, so
  typecheck misses them. Grep them, test files included, before deleting a
  member as unread, and after changing a menu label or tick rule.
- **A screenshot spec reaching a config through a shared const**
  (`GRASSES_RICE_LANES` in `specs/synteny.ts`): import `specs` from
  `screenshot-specs.ts` and match `decodeURIComponent(JSON.stringify(s))`.
- **Emitted `.d.ts` for barrel exports.** A type nobody imports can be what tsc
  serializes into another package's declarations, and
  `scripts/check-declaration-leaks.ts` fails when it goes. After `build:esm`,
  harvest `import("@jbrowse/plugin-…").X` from `plugins/*/esm packages/*/esm`.
- **Slot reads a string grep misses**: destructured off a config, read only by
  its own `preProcessSnapshot`, or only in `.tsx`.
- **Outside this tree**: `~/src/Apollo3` and the published plugin bundles
  ([PLUGIN_ABI_STABILITY.md](PLUGIN_ABI_STABILITY.md)). Minification keeps
  property names, so `grep -o ".\{160\}name.\{160\}"` on a fetched bundle reads
  the call in context. `pluginFacingSessionApi.test.ts` should perform a kept
  call and assert its destination, since a name can survive while its meaning
  moves.
