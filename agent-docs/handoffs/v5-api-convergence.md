---
name: v5-api-convergence
description: "How the v5 API surface settles without a freeze date: a conformance suite, a settling meter, and which compat shims stay. Read before respelling a setting, amending ADR-238, or cutting a release candidate."
---

# v5 API convergence

- **In:** the config slots, session spec, jbrowse-img and `jb` arguments, and
  plugin ABI that v5 ships.
- **Out:** a surface that stops changing once the work is done.

Claim a step here before starting it.

## Rules

- **No freeze date and no quiet window.** Churn continues while a rename still
  improves the surface. The release candidate waits on the gates below, which
  close when the work does, not on a calendar.
- **A respell is a complete sweep.** One change updates every display, the
  docs, the figure specs and each writer. A partial respell leaves the next
  session a divergence to fix.
- **Beta share links and display state may break**, with no migration, except
  that a retired display type a beta session names stays declared, so the
  session still loads (Colin, 2026-11-03: "we still need to load old snapshots
  from sessions").
- **v4.3.0 configs load where a mapping exists.** An edge-case slot may drop
  with a warning naming it.
- **Built-in display types converge as far as they can.** The shared
  vocabulary (`encoding`, `scale`, `legend`, `axis`, `filter`, parts with
  `show`) is the surface that settles.
- **`LinearMarkDisplay` may keep evolving.** Its own words (`marks`, the
  transform steps, facet bands) change additively, and a mark-display change
  never respells a shared-vocabulary slot.
- **Review rounds test conformance.** A taste item goes to `ideas/`.

## Measuring churn

`node scripts/settling-meter.ts [--days 30]` prints the slot paths the committed
schema gained and lost per day, shared and `LinearMarkDisplay` apart;
`--list <day>` names them. One shared sub-schema change counts once per display
that embeds it, so read the trend, not the size. An addition or a removal counts
as a shared-path change, as a respell does.

- The last shared-path change is the `sort` value `firstOfPairStrand` on
  `LinearAlignmentsDisplay` and `LGVSyntenyDisplay` (2026-12-04, additive).
  The one removal since beta.22 is `legend.missingLabel` → `legend.invalid`
  (2026-12-02), a mark-grammar key only beta.23 shipped. Update this line with
  the next one.
- `node scripts/printConfigSpellings.ts` prints the surface on one page, its first
  table each path whose members differ between displays, with the
  ruling on each.
- Stable already: CLI commands and flags, session-spec format, registered type
  names, the MCP tool set.
- jbrowse-img's modifiers and README, the `jb` copies and the R export's reader
  tables each have a test against the committed schema. `scripts/slotNames.test.ts`
  refuses a new `show*`, `hide*`, `min*` or `max*` slot outside its allowlist.

## Next

- **Writers outside the tree**: jb2hubs with its hosted configs and both genomes
  sites, JBrowseR, ggjbrowse, the graph plugin and the figure specs write main's
  spellings.
  - ggjbrowse's closed-schema bundle drops an old key silently, so a rename or a
    new key its R code writes needs an engine re-pin, an R respell and a tutorial
    re-knit. The downstream canary
    (`.github/workflows/downstream-canary.yml`) runs it on every push to main.
  - jb2hubs checks its configs against `HOST_VERSIONS`
    (`jb2hubs/scripts/checkConfigCompat.mjs`). Its Trix adapters keep writing
    `textSearchAdapterId`, which v4.3.0 needs to boot and v5 retires; the merge
    lambda dedupes them by resolved `ixFilePath`.
  - In-tree writers fail loudly on a dead key: `pnpm check-specs` (in `website/`),
    `pnpm verify --full` and the pre-commit config check. A jexl filter trips none
    of them.
- **Plugin ABI.** The served list leaves out render-core's shader subpaths.
  `@jbrowse/tables` and `@jbrowse/launch-args` ship with v5 at its version, betas
  included (Colin, 2026-10-27). No baseline is taken at the release candidate:
  `abiPreviousRelease.json` stays on 4.3.0 until 5.0.0 ships
  (`reference/PLUGIN_ABI_STABILITY.md`).
- **Plugin types are checked only with a plugin manifest**
  (`scripts/generateConfigManifest.ts --plugin <esm bundle> --out <file>`,
  `--umd-plugin` for UMD; `jbrowse validate --plugin-manifest <file>`). Keep none
  anywhere: generate it from the bundle url with the tree whose validator reads
  it, since a main manifest does not load in beta.20's CLI. Apollo's own
  `jbrowse_config.json` carries `google` and `microsoft` blocks its account never
  declares, which waits on a coworker.

## Release candidate gates

- No ruling in `scripts/configSpellingRulings.ts` is `open`, which the release
  candidate rechecks. Each ruling in `scripts/configSpellingRulings.ts` pins its
  variants' members, so a changed member fails its test until its why is
  re-read. A display that moves between two existing variants passes the pin.
- The meter shows no shared-path change past the one "Measuring churn" names.
- Every `retired` key, `retiredState` key and `retiredTypes` entry maps a name a
  v1–v4 release declared as that kind (config slot, display state, type), in the
  tree or in the last v4-compatible release of a plugin since folded in
  (jbrowse-plugin-mafviewer, jbrowse-plugin-gwas). A word appearing in a tag is
  not a declaration: v4 spelled `referenceDrawingMode` as a renderer prop and a
  model getter, never a slot. Excepted: a display type a beta session names. No
  test checks this, since v4 shipped no JSON schema; grep each key in every v1–v4
  tag (`git grep -w <key> <tag> -- '*configSchema*' '*ConfigSchema*'`) and its
  state models. `textSearchIndexingAttributes` (v1.3.1–v1.3.5) and
  `cytobandsLocation` (desktop, v2.10.0–v4.3.0) hold. Rechecked 2026-11-13.
- `jbrowse validate` reports no warning on hosted configs, `demos/` and the
  tutorials, plugin types checked against manifests, but for a track a plugin
  creates at runtime. `demos/` held on 2026-11-08
  (`scripts/validate-built-config.ts --schema-only`).
- The v5 release draft and the schema use the same spellings, including the word
  "experimental" for `LinearMarkDisplay`. Held on 2026-10-30.
- The v5 changelog draft
  (`website/release_announcement_drafts/v5.0.0.changelog.md`, which `release.ts`
  prepends to `CHANGELOG.md`) reaches main. A sweep at the release candidate adds
  what never got a line and moves its `changelog-through` marker, which
  `check-release-drafts.ts` counts from. The migration table it can point at is
  generated (`website/docs/config_guides/v4_config_migration.md`).
