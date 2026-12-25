---
name: plugin-abi-stability
description: What counts as plugin ABI, what guards each surface, what has left it, where behavior changes external plugins inherit are listed, and which community-plugin-API decisions stand? Read when removing, renaming or reshaping a plugin-facing name.
kind: spec
---

# Plugin ABI stability

Runtime plugins share the host's singletons (React, MST, `@jbrowse/core`), so
every name the host serves is ABI, and a removal fails at the plugin's runtime,
not at the host's build. In-tree consumers get the compiler; external plugins,
built against a published `@jbrowse/*`, get nothing. This is not a formal
stability policy; RFC-001 deferred one.

## The surfaces and their guards

- **`@jbrowse/core`'s published `exports` map, which nobody writes.**
  `packages/core/scripts/generateExports.mjs` derives it from import
  specifiers under `packages plugins products example-plugins`. A subpath
  stays published only while something there imports it, so deleting the last
  importer un-publishes it in the same commit with nothing said. No gate
  compares against the previous release; `preservedExports` in the script is
  the only lever that keeps a subpath with no in-repo importer.
- **The accumulating extension points fail quietest.** `addToExtensionPoint`
  excludes them in its type, so a rebuilt plugin gets a compile error naming
  `contributeToExtensionPoint`. A prebuilt bundle carries no types, and its
  callback joins the same fold as in v4: v4's documented
  `(items, props) => [...items, mine]` still works. A callback returning
  `[mine]` drops the entries registered before it, and one returning a bare
  entry drops those and makes every later contribution throw into the console,
  both as in v4. Nothing reaches the user, and the plugins that lose entries
  are the other ones.

**The served set is four packages' exports maps, less three kinds of subpath.**
`scripts/generateReExports.ts` serves core, display-kit, display-ui and
render-core, and leaves out the re-export registry, render-core's `shaders/*`
and display-kit's `conformance/*`. A plugin draws on the GPU through
`defineMark`, and a plugin that imports a shader source bundles its own copy.
`conformance/*` is lint and test setup, which a plugin's bundle never reaches.

**A baseline per surface was tried and dropped.** Maintaining one per refactor
costs more than the removals it catches. Only `preservedExports` survives.

**What the store plugins read is checked instead.**
`packages/core/src/ReExports/publishedPluginReads.json` lists every
`module#name` an ES module store plugin's shipped bundle takes off the host, and
`pnpm autogen --check` fails when `reExports.generated.json` stops serving one
(`scripts/check-plugin-reads.ts`). A removal that has to break a plugin goes in
`acceptedPluginReadRemovals.json` with its reason, and that entry fails as stale
once the plugin releases without the read. `pnpm check-published-plugins --write`
refreshes the list from the store, so a plugin published since the last refresh
is not covered, and neither is a UMD bundle or a plugin outside the store.
For those, grep the bundle: `JBrowseExports["key"]`, `getPlugin("X").exports.Y`,
and `grep -oE '\.jbrequire\("[^"]+"\)|\.lib\["[^"]+"\]'`. A core-internal token in a
bundle is often a second copy it carries, not a host reach.

**The members an external display reads are pinned by hand.** A name check
cannot see `display.regionPayloads`, so
`plugins/linear-genome-view/src/displayKitTests/externalDisplayReads.test.ts`
lists the foundation members the ARG and graph displays read, measured from
their source, and fails typecheck and jest when one goes. The other direction
is pinned there too, as typecheck failures only, since the graph display
mounts the host's `DisplayChrome`: the exact sets of `ChromeModel`'s required
and optional keys (a new chrome input goes in optional), and the members of
each host the chrome finds by name (legend, axis, highlight, context menu,
config-problem corner). A read a plugin
adds after the measurement is not covered until someone adds it.

**Every display-kit subpath is served, chrome internals included, and that
stays.** `chromeOverlaySlots`, `DisplayContextMenu` and
`DisplayBackgroundProgress` have importers in other packages, so they cannot
leave the exports map. The Material overlay bindings with none
(`DisplayErrorBar`, `DisplayRenderErrorOverlay`) are what a host imports to
keep JBrowse's look in all but one overlay, since `DisplayUIProvider` merges a
partial set over the plain one. A served-set exclusion list would be a
hand-kept baseline of the kind dropped above. A rename after 5.0.0 is caught
where a store plugin reads the name (`check-plugin-reads`) and is silent
elsewhere, as for every served name.

**The host reads `haplotypeColors` off a plugin's display.** The variant
display reads it off every other display in its view (`viewDisplays`,
`plugins/variants/src/LinearVariantDisplay/walkColors.ts`), as the shape
`{ sample: string, haplotype?: number, color: string }[]`: PanSN sample,
haplotype counted from 1 and absent for a bare sample, a CSS color.
jbrowse-plugin-graphgenomeviewer's `LinearGraphDisplay` publishes it (ADR-287).
Nothing checks either side: renaming the member, or changing its shape,
silently turns off the variant rows' walk-colored label bars.

**`AssemblyManager` and `Assembly` are plain MobX classes, not MST models.**
Type one as `Assembly` from `@jbrowse/core/assemblyManager`, or as that
module's default export, `AssemblyManager`; `Instance<ReturnType<typeof assemblyManager>>`
no longer compiles. `getConf(assembly, …)` works, since it reads
`.configuration`. An MST function called on either (`getSnapshot`, `getParent`)
throws, and `assemblyNameMap` is gone: use `get`, or `has` for presence.

**The signature is as public as the name.** A required second argument breaks
a duck-typed caller as deleting the member does, so add plugin-facing
parameters optional, never required. The converse breaks subclasses: removing
a parameter from a base method makes an override with more required
parameters unassignable.

**Component props have no check.** Every checked surface is an exported name
or path, and a prop is neither. Dropping `slotProps` from `CascadingMenuProps`
is a compile error for a rebuilt plugin and a silently ignored prop for a
prebuilt bundle.

**The GPU stack stays `@experimental` past v5.0.0.** render-core, display-kit,
display-ui, the fetch mixins, the display hook table, `RenderLifecycleMixin`,
`installUpload`, the `GpuXxxRenderer` / `Canvas2DXxxRenderer` pairs and the
`rpcProps` / `zoomFetchArgs` stamps ship at each release's version with no
compatibility promise, as `upgrading_v5.md` tells plugin authors: a plugin
building against them rebuilds on upgrade. Weigh a redesign there on in-tree
cost and the store plugins `check-published-plugins` reads, and prefer the
design that would be right to publish over the one that keeps what is there.

## Community plugin API decisions

The 2026-07 RFC-001 decisions that stand:

- **Cross-plugin coupling is a static import plus esbuild `globalExternals`.**
  `pluginManager.getPlugin('X').exports` is removed for new plugin code.
- **Canvas2D or GPU.** GPU earns its keep above roughly 100K features per
  frame. Below that, Canvas2D is simpler, spends no context budget
  ([ARCHITECTURAL_LIMITS.md](ARCHITECTURAL_LIMITS.md)) and is the path SVG export reuses.
  The backend decides, not the display type.
- **Primitives, not a framework.** No glyph-registration, spec-grammar or DSL
  layer: it would lose per-feature batching, conditional paths and custom
  hit-testing, and each mark keeps its varying part explicit
  ([ADR-040](../architecture-decision-records/adr-040-no-genome-quad-vertex-helper.md)).
- **No backwards compatibility for legacy-API plugins**
  (`linearWiggleDisplayModelFactory`, `FeatureRendererType`).
- **`bpPerPx` stays the MST single source of truth, with no decoupled 60fps
  zoom animation.** Three approaches failed: a volatile `pendingBpPerPx` with a
  debounced commit, animating only the `bpRangeX`/`viewBp` uniform, and a
  discrete fetch-level tile model with a continuous GPU transform.
  **Decoupling needs its own ADR and an explicit go-ahead.**

## Behavior changes external plugins inherit

A change to how core interprets what a plugin declares reaches every external
plugin with no import to grep and no compile error. List it, with its
replacement, in `website/docs/developer_guides/upgrading_v5.md` §"What to check
in your own plugin"; only a surface v4.3.0 shipped belongs there.

- **Adding a path to `list.ts` is a version floor** for the next build of any
  plugin reaching it: that build error-pages on an older host. Drop the path
  from the plugin's globals map (msaview's `SHAPE_VARIES_BY_HOST`) or gate the
  publish with `pnpm host-compat`, the only check that sees this.
