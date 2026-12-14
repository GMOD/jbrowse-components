---
name: plugin-abi-stability
description: What counts as plugin ABI, what guards each surface, what has left it, which behavior changes external plugins inherit, and which community-plugin-API decisions stand? Read when removing, renaming or reshaping a plugin-facing name.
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

## Ledger: behavior changes external plugins inherit

A change to how core interprets what a plugin declares reaches every external
plugin with no import to grep and no compile error. Each entry carries the
opt-out. Only a surface v4.3.0 shipped is listed: what changed between v5 betas
is in git history, and an entry leaves once `upgrading_v5.md` covers it.

- **Config slot overrides merge over `baseConfiguration`** (`mergeSchemaDefinition`), so an override inherits each field it leaves out (`advanced`, `validate`, `model`). Opt-out: state the field. Sub-schemas and constants still replace wholesale.
- **`RpcMethodType.deserializeArguments` runs in the base `invoke`.** A plugin `execute` that still calls it runs it twice, so an override must be idempotent; one that is not fails inside plugin code with no core frame. Opt-out: drop the call.
- **`@jbrowse/core/data_adapters/dataAdapterCache` is now served.** *Adding* to `list.ts` is safe for the host and every published bundle, and a version floor for the next build of any plugin reaching that path: it error-pages on an older host. Opt-out: drop the path from the globals map (msaview's `SHAPE_VARIES_BY_HOST`); gate the publish with `pnpm host-compat`, the only check that sees this.
- **The variant display's `renderingMode` is `unit`**, and `setPhasedMode` is gone. Opt-out: `display.unit` (`'sample' | 'haplotype'`), `setUnit`.
- **The wiggle display lost `setColor`**, which throws. Opt-out: `setColorValue(value)` or `applyPlot({ color })`.
- **LD's `ldMetric` / `setLDMetric` are `colorField` / `colorByField`**; the old getter reads `undefined` and the old setter throws.
- **A linear genome view's `colorByCDS` / `setColorByCDS` are `translation.frame` / `setTranslationFrame`**; the old getter reads `undefined` and the old setter throws.
- **A feature id is unique within its track, not across tracks**: adapters no longer prefix ids with `BaseAdapter.id`. A display matching `session.selection.id()` highlights another track's feature, and `setSelection(feature)` with no trackId highlights nowhere. Opt-out: `display.selectedFeatureId` or `selectedFeatureIdFor(session, trackId)`, and pass the trackId (`openFeatureWidget`'s `sourceTrackId`). Saved hidden, solo, pinned and expanded ids match nothing.
- **An RPC call cannot be pinned to a driver.** `rpcDriverName`, `effectiveRpcDriverName`, `setRpcDriverName`, `parentDisplay`, the track slot and the driver-factory API are gone. No opt-out. ADR-086.
- **An RPC method's `args.sessionId` is the driver's claim, `rpc<N>:<id>`.** A plugin comparing it with a literal, or calling `getAdapter` outside an RPC under `rpcSessionId`, misses the track's claim. Opt-out: claim through `rpcManager.call`.
- **Hi-C's `setResolution` takes steps** finer than the zoom's pick, not a multiplier. Opt-out: `setBinSize(binSize)`.
- **`LinearVariantDisplay` is the multi-sample display** (ADR-255), so the feature display's members are gone from it. `MultiLinearVariantDisplay` and `LinearVariantMatrixDisplay` are `retiredTypes` aliases which a `Core-extendPluggableElement` callback does not resolve: matching `element.name` extends nothing, silently. Opt-out: match `LinearVariantDisplay`, or `extendDisplayType`; read `drawsGenotypeRows`.
- **The alignments and LGV-synteny `height` slot is unset by default.** Opt-out: `display.configuredHeight`, or `display.height` as drawn.
- **A display opens the feature widget its track type declares** (`VariantTrack`, `AlignmentsTrack`, `SyntenyTrack`). A plugin display on those tracks that does not override `featureWidgetType` opens that widget where it opened the generic one; an override on a variant-row or `LinearSyntenyDisplay` subclass also redirects the breakpoint overlay and ribbon clicks. Opt-out: override `featureWidgetType`.
- **A display on `linearBasicDisplayConfigSchemaFactory` admits 10 features/px** (was 0.3), so it fetches windows it refused, and `labels.description.field` ends in `getUnbranched(feature,'product')`. Opt-out: state `maxFeatureScreenDensity` and that field.
- **A connection's `tracks` are plain configs**, so `readConfObject` or `getSnapshot` on one is refused, and `addTrackConf` returns the plain config or `undefined`. Opt-out: read `trackId` and `type` off the element, and for a slot at its default `hydrateTrackConfig`.
- **A job card offers Cancel only with a `cancelCallback`.**
- **A stored credential is tied to its account's config** (`{ token, binding }`), so a value written straight to storage, or before this release, reads as absent. `getToken` takes `internetAccountPreAuthorization.authInfo.token` only in a worker; Apollo3's override still reads it on the main thread. Opt-out: store through `storeToken`.
- **An assembly's cytobands hold canonical refNames.** A plugin matching a band against the file's spelling misses, and nothing throws. Opt-out: compare against `assembly.getCanonicalRefName`.
- **`Plugin.configurationSchemaUnnamespaced` and `PluginManager.pluginConfigurationUnnamespacedSchemas` are gone.** Opt-out: `configurationSchema` or `rootConfigurationSchema`.
- **A plugin loaded by url fails alone**, recorded in `pluginManager.installFailures`: a throw in `install()` removes what it registered, and one in an element callback stops its later callbacks and `configure()`. A second runtime plugin with an installed plugin's class `name` is reported the same way. Opt-out: give each class its own `name`.
- **The alignments plugin no longer exports `MismatchParser`.** Opt-out: `@jbrowse/cigar-utils`.
- **A spreadsheet row holds its cells under `cellData`.** Opt-out: `row.cellData[name]`.
- **`@jbrowse/sv-core` lost `BreakpointSplitViewChoiceDialog`.** Opt-out: `launchBreakpointSplitView`.
- **Saved ids on a version-1 PIF or a BLAST track stop matching.** Opt-out: none; `jbrowse make-pif` rebuilds a version-2 PIF.
- **A linear genome view's `visibleRegions` is the on-screen regions in whole bases** (`{ assemblyName, refName, start, end }`), where v4.3.0 returned the content blocks. A plugin reading `offsetPx`, `widthPx` or `displayedRegionIndex` off an entry reads `undefined` and draws at NaN, and nothing throws. Opt-out: `view.visibleBlocks` (screen-positioned, fractional bp), or `view.dynamicBlocks.contentBlocks` for v4.3.0's exact blocks. The v5 betas called this getter `visibleWholeBaseRegions`, which is gone.
