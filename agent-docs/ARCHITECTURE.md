---
name: architecture
description: The map of the code — plugins and the workspace tiers, the MST session tree and where a setting lives, the worker/main-thread split, the grammar of graphics every display's settings speak, and which doc to read next. Read first.
---

# Architecture

JBrowse is a small core plus plugins, held in one mobx-state-tree session. This
doc is the map: what the parts are, the rules that hold across all of them, and
where to read next. Two systems carry most of the code and each has its own
doc. [The grammar of graphics](reference/GRAMMAR_OF_GRAPHICS.md) says what a track
draws, and [the display pipeline](reference/DISPLAY_PIPELINE.md) says how it
fetches and paints. [reference/README.md](reference/README.md) is the generated
index of every reference doc.

## The parts

- **Plugin**: a class whose `install(pluginManager)` registers pluggable
  elements and whose `configure` runs once they are built. The built-in tracks
  and views are plugins too, and a product is a list of plugins plus a shell.
- **Pluggable element**: an adapter, text-search adapter, display, track,
  connection, view, widget, RPC method, internet account or add-track workflow.
  The plugin manager builds them in that order, so a later kind can look up an
  earlier one by name. Extension points are named callbacks the host fires.
- **Session**: the MST root. It holds `views[]`, each view's `tracks[]`, each
  track's `displays[]`, and the session-wide state, `trackConfigDeltas` among
  it.
- **Config**: the JSON that declares an assembly, track or view, read through a
  `ConfigurationSchema`. A track's config names its adapter and its display
  settings.
- **Adapter**: reads one file format in an RPC worker and answers the features,
  or a typed table, for a region.
- **Display**: draws one track in one view. A track can have one display per
  view type.
- **Grammar**: the vocabulary every display's settings speak, which is
  `encoding`, `facet`, `rows`, `filter`, `transform` and `marks`, with one
  object per concept.

## Plugins

The public guides cover the plugin class and every element type:
[pluggable_elements.md](../website/docs/developer_guides/pluggable_elements.md),
[extension_points.md](../website/docs/developer_guides/extension_points.md) and
[simple_plugin.md](../website/docs/developer_guides/simple_plugin.md). Runtime
plugins share the host's singletons (React, MST, `@jbrowse/core`), so every
name the host serves is ABI and a removal fails at the plugin's runtime, not at
the host's build ([reference/PLUGIN_ABI_STABILITY.md](reference/PLUGIN_ABI_STABILITY.md),
[ADR-128](architecture-decision-records/adr-128-the-runtime-abi-is-the-exports-maps.md)).
Which list a plugin is installed in decides whether it survives the session
(`packages/app-core/CLAUDE.md`).

## Workspace tiers

The three workspace roots are a direction, not three places to put things:

`packages/*` (libraries: core, render-core, the `*-core` domain libraries, the
leaf utils, and the product-assembly libs) → `plugins/*` (+ `example-plugins/*`,
same tier) → `products/*` (web, desktop, cli, the embedded React components,
img, capture).

Dependencies run **down** this list (`scripts/workspaceLayering.test.ts`).

## The state tree

A view's track is session state that names its config by `trackId`; the config
node a display reads is hydrated from the track's config plus the session's
`trackConfigDeltas`. The MST rules that fail silently are in the root
`CLAUDE.md`; the MobX shapes the code relies on are in the public [mst_patterns.md](../website/docs/developer_guides/mst_patterns.md).

## Where a display's state lives

A new setting has three possible homes, and picking wrong fails silently rather
than loudly. Each has its own JSDoc tag and its own generated doc page:

| home | tag | survives a reload? | read/written as |
| --- | --- | --- | --- |
| config slot | `#slot` | yes — in the track config | `getConf`, written with `setConf` |
| MST property | `#property` | yes — in the session snapshot, on the display node | `self.x`, written by an action |
| MST volatile | `#volatile` | no | `self.x`, written by an action |

**The slot is the default, and by a wide margin.** On most displays
the surviving properties are just `type` and `configuration`, the structural
minimum MST needs.

A slot is not admin-only. A user's edit is diffed into `trackConfigDeltas` — a
frozen `trackId → partial config` map on the session — so a slot is
per-instance *and* persistent without the display model holding it
([ADR-032](architecture-decision-records/adr-032-track-config-nodes-are-throwaway-views.md),
which is also why the hydrated config node is a detached scratch root and
`getSession()` on it throws). Volatiles are for what genuinely dies with the
view: `BaseDisplay`'s own are `error`, `statusMessage`, `statusProgress`.

**"A display node" means two different things, and they take opposite keys.**
In **config** (`tracks[].displays[]`) the node is built by the display's config
schema, so slots are live and a state-model property is meaningless. In a
**session** (`views[].tracks[].displays[]`) the node is instantiated by the
state model, so properties are live and a slot name is dropped exactly like a
misspelling: `"height": 250` on a session display node silently does nothing.
The JSON Schema's `$defs/<Display>Snapshot` closes the node to its state-model
properties, and `jbrowse validate` reports the slot as one written in the
wrong place (ADR-120).

**Migrating one:** a name an older release used goes in the config schema's
`retired` map, which every door into a display setting reads — a `displays`
entry, the `displayDefaults` shorthand, a share link or agent settings bag, and
the session migration. Its value is what the old name becomes, or a string
naming what replaced a setting that is gone. Rewriting the **value** of a slot
the display still declares is the schema's `preProcessSnapshot`, which the
`displays` union does run while it works out which display an entry is. A
retired display type goes in its successor's `retiredTypes`, and a
display-instance prop an old session carries that is a slot now goes in its
`retiredState`, which `migratedDisplayKeys` reads.

How a slot then reaches the renderer — snapshot, plain object, RPC payload, and
the JEXL callbacks along the way — is
`packages/core/src/configuration/CLAUDE.md`.

## Worker and main thread

Adapters run in RPC workers and everything else on the main thread. A worker
has no assembly manager, so an assembly name is resolved before the call, and
the reference sequence rides with it as part of the adapter's identity
([reference/REFNAME_NAMESPACES.md](reference/REFNAME_NAMESPACES.md#the-reference-is-part-of-the-adapters-identity)).
What crosses back is plain data: features, typed tables or encoded layers in
absolute coordinates.

## Coordinate system

JBrowse uses **0-based half-open intervals** `[start, end)` internally, matching
BED/BAM. Worker output is **absolute genomic uint32** — no regionStart-relative
arithmetic crosses the worker boundary. The precision machinery that makes this
work on a float32 GPU is in
[reference/GPU.md](reference/GPU.md#bp-precision).

**Positions cross the worker boundary cleanly; names do not.** `refName` means
one thing on the main thread and another to an adapter, and which side is
allowed to canonicalize is a rule of its own —
[reference/REFNAME_NAMESPACES.md](reference/REFNAME_NAMESPACES.md), summarized
in the root `CLAUDE.md`.

## The grammar of graphics

Every display's appearance settings are the same few objects, spelt as
Vega-Lite spells them
([ADR-238](architecture-decision-records/adr-238-every-display-speaks-vega-lite.md)):
`encoding.color`, `encoding.y`, `facet`, `rows`, `filter`, `transform` and
`marks`. Every surface (menu, legend, axis, "Edit plot...", the agent API's `plot`,
`jbrowse validate`, a share link, SVG export) reads that one object, so a display
that spells a concept its own way is the bug. A display's grammar settings
together are its `plot`
([ADR-204](architecture-decision-records/adr-204-every-display-edits-its-grammar-settings-as-one-plot.md)).
The stages, decisions and declined features are
[reference/GRAMMAR_OF_GRAPHICS.md](reference/GRAMMAR_OF_GRAPHICS.md).

## Drawing a track

A worker fetches and parses; the main thread uploads the result once and
redraws it every frame through whichever backend the runtime picked, WebGPU,
WebGL2 or Canvas2D. Every canvas display has a Canvas2D draw function, and SVG
export reuses it, so the GPU path is an accelerator over it.

## Where to read next

| Task | Read |
| --- | --- |
| Changing what a track draws, or a color, facet, rows or filter setting | [GRAMMAR_OF_GRAPHICS.md](reference/GRAMMAR_OF_GRAPHICS.md) |
| Respelling, renaming or removing a config key or any other name | [RENAMES.md](reference/RENAMES.md), `node scripts/printConfigSpellings.ts`, `packages/core/src/configuration/CLAUDE.md` |
| Writing or changing a display | [DISPLAY_PIPELINE.md](reference/DISPLAY_PIPELINE.md), [DISPLAYCHROME.md](reference/DISPLAYCHROME.md), `packages/display-kit/CLAUDE.md` |
| A fetch that loops, refetches or never wakes | [FETCH_KEYS.md](reference/FETCH_KEYS.md) |
| A shader, a backend or context loss | [GPU.md](reference/GPU.md) |
| Opening a view from a spec or URL | [VIEW_INIT.md](reference/VIEW_INIT.md) |
| Removing or renaming a plugin-facing name | [PLUGIN_ABI_STABILITY.md](reference/PLUGIN_ABI_STABILITY.md) |
| Tests and their harnesses, or whether a green suite covers a change | [TEST_INFRASTRUCTURE.md](reference/TEST_INFRASTRUCTURE.md) |
| Rebasing, landing, pushing, removing a worktree, or whose red it is | [WORKTREES.md](reference/WORKTREES.md) |
| Seeing, probing or capturing a change in the running app | [DRIVING_THE_APP.md](reference/DRIVING_THE_APP.md) |
| The in-app guided tours (`&tour=`) | [TOURS.md](reference/TOURS.md) |
| Measuring performance or bytes | [BENCHMARKING.md](reference/BENCHMARKING.md) |
| What a host or plugin downloads before anything draws | [EAGER_BUNDLE.md](reference/EAGER_BUNDLE.md) |
| A resource ceiling, or a symptom that looks like one | [ARCHITECTURAL_LIMITS.md](reference/ARCHITECTURAL_LIMITS.md) |
| Widening the blocking canvas2d-vs-GPU gate, or judging a GPU picture | [CROSS_BACKEND_GATE.md](reference/CROSS_BACKEND_GATE.md) |
| An SVG export that hangs, blanks or mislays its key | [SVG_EXPORT.md](reference/SVG_EXPORT.md) |
| The "region too large" banner and the byte/density gate | [REGION_TOO_LARGE.md](reference/REGION_TOO_LARGE.md) |
| Loading status and cancellation between worker and UI | [PROGRESS_REPORTING.md](reference/PROGRESS_REPORTING.md) |
| A refName on either side of the RPC boundary | [REFNAME_NAMESPACES.md](reference/REFNAME_NAMESPACES.md) |
| A synteny display's tiers and fetch | [SYNTENY_LOD.md](reference/SYNTENY_LOD.md) |
| `MultiWaySyntenyDisplay`'s lanes | [MULTIWAY_SYNTENY_DISPLAY.md](reference/MULTIWAY_SYNTENY_DISPLAY.md) |
| `@jbrowse/tables`, the R export and ggjbrowse | [TABLES.md](reference/TABLES.md) |
| A TypeScript version, a lint rule, the React Compiler or `pnpm autogen` | [TOOLCHAIN.md](reference/TOOLCHAIN.md) |
| Uploading to jbrowse.org, the figure store, or a hosted dataset | [HOSTING.md](reference/HOSTING.md) |
| Website prose, captions or a tutorial | [WEBSITE_WRITING.md](reference/WEBSITE_WRITING.md) |
