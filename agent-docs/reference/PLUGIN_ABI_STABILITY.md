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
For those, grep the bundle itself: `JBrowseExports["key"]` per module,
`getPlugin("X").exports.Y` per plugin export, and
`grep -oE '\.jbrequire\("[^"]+"\)|\.lib\["[^"]+"\]'` for jbrequire. An
extension point's name greps the same way. A built plugin's source map
`sources`, filtered to `node_modules/@jbrowse/`, lists the workspace files it
carries as second copies (ADR-128's 84 files), so a core-internal token in a
bundle is often that copy, not a host reach.

**The members an external display reads are pinned by hand.** A name check
cannot see `display.regionPayloads`, so
`plugins/linear-genome-view/src/displayKitTests/externalDisplayReads.test.ts`
lists the foundation members the ARG and graph displays read, measured from
their source, and fails typecheck and jest when one goes. It also pins the
exact set of `ChromeModel`'s required keys, since the host's `DisplayChrome`
reads those off a plugin's model: a new chrome input goes in optional. The
graph display also mounts `DisplayChrome` itself, so `DisplayChrome`'s own reads
(`displayPhase`, `painted`, `renderError`, `regionTooLargeReason`,
`zoomCanReleaseGate`, `forceLoad`, `reload`, `statusMessage`, `notices`) are
plugin ABI with no check. A read a plugin adds after the measurement is not
covered until someone adds it.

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

**The GPU stack is not ABI until v5.0.0 ships.** render-core, display-kit, the
fetch mixins, the display hook table, `RenderLifecycleMixin`, `installUpload`,
the `GpuXxxRenderer` / `Canvas2DXxxRenderer` pairs and the `rpcProps` /
`zoomFetchArgs` stamps are on npm only under the `next` beta tag, and only our
own plugins (jb2plugins included) build against them. Weigh a redesign there on
in-tree cost alone, and prefer the design that would be right to publish over
the one that keeps what is there.

## Community plugin API decisions

The 2026-07 RFC-001 decisions that stand:

- **Cross-plugin coupling is a static import plus esbuild `globalExternals`.**
  `pluginManager.getPlugin('X').exports` is removed for new plugin code.
- **Canvas2D or GPU.** GPU earns its keep above roughly 100K features per
  frame. Below that, Canvas2D is simpler, spends no context budget
  ([GPU_PORTABILITY.md](GPU_PORTABILITY.md)) and is the path SVG export reuses.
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

- **Config slot overrides merge over `baseConfiguration`** (`mergeSchemaDefinition`). An override inherits every field it leaves out (`description`, `advanced`, `contextVariable`, `validate`, `model`); an override that relied on replacement to shed one gains it back. **Opt-out: state the field (`advanced: false`).** Sub-schemas and constants still replace wholesale.
- **`RpcMethodType.deserializeArguments` runs in the base `invoke`.** A plugin `execute` that still calls it runs it twice, so **an override must be idempotent**: replace wholesale or test the type before rebuilding (the filters override checks `instanceof SerializableFilterChain`). A non-idempotent override fails inside plugin code with no core frame. **Opt-out: drop the call from `execute`.**
- **`@jbrowse/core/data_adapters/dataAdapterCache` is now served**, and this one runs the opposite direction: *adding* to `list.ts` has the consequence. A deep path absent from the list is bundled, not host-bound; serving it makes the plugin's **next rebuild** host-bound, and it error-pages on any host older than this release. A plugin that deep-imported `getAdapter` had a second adapter cache in the worker that `freeAdapterResources` never reached, so adapters lived as long as the worker. **Opt-out: keep bundling** by dropping the path from the plugin's globals map before `globalExternals` sees it (msaview's `SHAPE_VARIES_BY_HOST` in `esbuild.mjs`). Gate the publish with `pnpm host-compat`, the only check that sees this class. General rule: **an ABI addition is safe for the host and every published bundle, but it is a version floor for the next build of any plugin already reaching that path.**
- **The multi-sample variant display's `renderingMode` is `unit`.** `setPhasedMode` is gone, and a plugin reading `display.renderingMode` gets `undefined`. **Opt-out: read `display.unit` (`'sample' | 'haplotype'`) and write it with `setUnit`.**
- **The wiggle display lost `setColor`.** A plugin calling it throws. **Opt-out: `display.setColorValue(value)`, or `display.applyPlot({ color })` for a whole object.** ADR-223.
- **LD's statistic is `colorField`.** `LDTrackDisplay`'s `ldMetric` and `setLDMetric` became `colorField` and `colorByField`. A plugin reading the old getter gets `undefined`, and one calling the setter throws. **Opt-out: read `display.colorField`.**
- **A feature id is unique within its track, not across tracks.** Built-in adapters no longer prefix their feature ids with `BaseAdapter.id` (a BED feature is `ctgA-3` where it was `adp-123-ctgA-3`, a BAM read its file offset), and `BaseAdapter.id` is a deprecated lazy getter computed only when read. The session's selection carries its source as `selectionTrackId`, which `setSelection(feature, trackId)` sets and `BaseDisplay.selectedFeatureId` checks, and embedders get it as `onFeatureSelect`'s second argument, which can name a source no track has. A plugin display that matched `session.selection.id()` against its own features highlights a same-id feature selected in another track; a plugin calling `setSelection(feature)` with no trackId highlights in no display. **Opt-out: read `display.selectedFeatureId` or `selectedFeatureIdFor(session, trackId)` from `@jbrowse/core/util`, and pass the trackId when setting a selection — `openFeatureWidget`'s `sourceTrackId` where a display draws another track's features.** Saved feature ids (hidden, solo, pinned, expanded) match nothing: the features show again and the lists stay in the session until cleared.
- **An RPC call cannot be pinned to a driver.** `BaseDisplay` lost `rpcDriverName`, `effectiveRpcDriverName`, `setRpcDriverName` and `parentDisplay`, and `baseTrackConfig` its `rpcDriverName` slot. A plugin reading the members gets `undefined`, and a config carrying the slot gets an unknown slot JBrowse ignores. `registerDriverFactory`, `driverFactories`, `driverObjects` and `RpcDriverFactory` are gone too. No opt-out. ADR-086.
- **An RPC method's `args.sessionId` is the driver's claim, `rpc<N>:<id>`.** Each driver prefixes the session id after serialization so engines sharing the main thread's adapter cache keep their claims apart. Passing it on to `getAdapter` is unchanged; a plugin comparing it with a literal, or calling `getAdapter` on the main thread outside an RPC under a track's `rpcSessionId`, no longer matches the track's claim, so closing the track does not free that one. **Opt-out: claim through `rpcManager.call`.** ADR-086.
- **Hi-C's `setResolution` takes steps.** It writes `data.resolution`, a count of binsizes finer than the zoom's pick, where it took a multiplier on the zoom: `setResolution(2)` goes two binsizes finer. **Opt-out: lock to a binsize with `setBinSize(binSize)`.**
- **`LinearVariantDisplay` is the multi-sample display.** The type that name held extended `LinearFeatureDisplay` and is the genotype display with a records band (ADR-255), so `setMafFilter`, `minorAlleleFrequencyFilter` and the feature display's members read `undefined` or throw. `MultiLinearVariantDisplay` and `LinearVariantMatrixDisplay` are `retiredTypes` aliases, which a config, a session and `resolveDisplayTypeRecord` resolve but a `Core-extendPluggableElement` callback does not: matching `element.name` to an old name extends nothing, and nothing says so. **Opt-out: match `LinearVariantDisplay` (or call `extendDisplayType` / `addDisplayMenuItems`, where a retired name is a compile error), and read `display.drawsGenotypeRows` for whether it draws sample rows.**
- **The alignments display's `height` slot is unset by default.** `LinearAlignmentsDisplay`'s and `LGVSyntenyDisplay`'s `height` is a `maybeNumber` where it was a `number` defaulting to 250. A plugin reading `getConf(display, 'height')` gets `undefined` until a drag, a session or `setShowPileup` writes it. **Opt-out: read `display.configuredHeight`, the slot resolved, or `display.height`, the height drawn.**
- **A display opens the feature widget its track type declares.** `TrackType` takes an optional `featureWidget`, and `VariantTrack`, `AlignmentsTrack` and `SyntenyTrack` declare theirs; `BaseDisplay`'s `featureWidgetType` returns the parent track type's declaration when a loaded plugin registers that widget, and `BaseFeatureWidget` otherwise. A plugin display on one of those three tracks that does not override `featureWidgetType` opens that track's widget where it opened the generic one, and an override on a variant-row or `LinearSyntenyDisplay` subclass also redirects the breakpoint view's overlay and the synteny ribbon clicks. **Opt-out: override `featureWidgetType` on the display.**
- **A display built on `linearBasicDisplayConfigSchemaFactory` admits 10 features/px.** `maxFeatureScreenDensity` defaulted to 0.3, so a plugin display whose config extends LinearBasicDisplay's draws, and fetches whole, a window it used to refuse with the "too many features" banner; the byte gate still applies. `linearFeatureBaseDisplayConfigSchemaFactory` and `featureGateConfigSchemaFields` hold 1. Its default `labels.description.field` ends in `getUnbranched(feature,'product')`. **Opt-out: state `maxFeatureScreenDensity: { defaultValue: 1 }` and `labels.description.field` in the extending schema.**
- **A connection's `tracks` are plain configs.** `BaseConnectionModelFactory`'s `tracks` is a frozen array of track configs where it was an array of config nodes, so `addTrackConf` returns the plain config (or `undefined` for a type with no plugin) and `setTrackConfs` leaves such a track out where it threw. A plugin calling `readConfObject` or `getSnapshot` on an element gets a refusal. The one out-of-tree connection type found, the TrackHubRegistry plugin's, already throws at a `self.clear()` the base model lacks. **Opt-out: read `trackId` and `type` off the element, and `hydrateTrackConfig` for a slot at its default.**
- **A job card offers Cancel only when its producer can cancel the job.** The Jobs list widget's `cancelCallback` is optional and unset by default, where it defaulted to a no-op. **Opt-out: pass `cancelCallback` to `addJob`.**
- **An internet account's stored credential is tied to its config.** `storeToken` and the OAuth `storeRefreshToken` write `{ token, binding }` JSON under the same keys, where `binding` is the account's config minus `name` and `description` with sorted keys, and `retrieveToken` / `retrieveRefreshToken` return the token only to an account whose binding is identical. A value written straight to `sessionStorage` or `localStorage` under `tokenKey` / `refreshTokenKey`, and every value stored before this release, reads as absent, so the user logs in once more. `getToken` takes `internetAccountPreAuthorization.authInfo.token` only in a worker; on the main thread it reads storage or prompts. Apollo3's `ApolloInternetAccount` inherits the binding; its own `getToken` override still reads the pre-authorization on the main thread. **Opt-out: none; store through `storeToken` (or `bindCredential`).**
- **An assembly's cytobands hold canonical refNames.** `assembly.cytobands` respells each band's `refName` through the assembly's aliases and casing at load, and `getCytobands` compares the stored name directly. A plugin matching a band against a refName spelled as the file spells it misses, and nothing throws. **Opt-out: compare against `assembly.getCanonicalRefName`.**
- **`Plugin` lost `configurationSchemaUnnamespaced`, and `PluginManager` lost `pluginConfigurationUnnamespacedSchemas`.** An unnamespaced schema was merged into the root's slot definitions, so its MST type's own keys became slots. No plugin in `~/src/jb2plugins` or the store uses either. A plugin still setting the schema adds no slots. **Opt-out: put the slots in `configurationSchema` or `rootConfigurationSchema`.**
- **A plugin loaded by url fails alone.** A throw from its `install()`, from an element-creation callback (the function given to `addViewType`, `addDisplayType`, `addTrackType`, `addAdapterType` and the rest) or from its `configure()` is recorded in `pluginManager.installFailures` and reported on the session, where a throw after `install()` failed the whole app. After a throw in `install()` none of the elements or extension point callbacks it registered remain. After a throw in an element callback, the elements it had already created and the extension point callbacks from `install()` stay registered, while its later element callbacks and its `configure()` do not run. A second runtime plugin whose class `name` equals an installed one's, under a definition naming a different plugin, is reported the same way. `session.addSessionPlugin` replaces an entry for the same plugin where it threw. **Opt-out: none; give each plugin class its own `name`.**
- **The alignments plugin no longer exports `MismatchParser`.** A plugin reading `getPlugin('AlignmentsPlugin').exports.MismatchParser` gets `undefined`. **Opt-out: the CIGAR and mismatch parsing is in `@jbrowse/cigar-utils`.**
- **A spreadsheet row holds its cells under `cellData`.** A row of the sheet's `rows` keeps each data column at `row.cellData[name]`, where it spread them over the row, so a plugin reading `row[name]` gets `undefined`. **Opt-out: read `row.cellData[name]`.**
- **`@jbrowse/sv-core` lost `BreakpointSplitViewChoiceDialog`.** A plugin importing it gets `undefined`. **Opt-out: call `launchBreakpointSplitView`, which opens the same dialog.**
- **Saved ids on a version-1 PIF or a BLAST track stop matching.** A version-1 PIF row's id is `${offset}-${assembly}` and a BLAST hit's is spelt as a PAF's, where each was a number and an assembly name run together, so `1` + `2asm` and `12` + `asm` gave one id. Hidden and selected features show again. **Opt-out: none; `jbrowse make-pif` rebuilds a version-2 PIF, whose ids are unchanged.**
