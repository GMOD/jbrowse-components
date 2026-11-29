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
  `contributeToExtensionPoint`. A prebuilt bundle carries no types: the old
  callback returns its own single-element array in place of everyone else's
  entries. Nothing throws, and the plugins that lose entries are the other ones.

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
`zoomFetchKey` stamps are on npm only under the `next` beta tag, and only our
own plugins (jb2plugins included) build against them. Weigh a redesign there on
in-tree cost alone, and prefer the design that would be right to publish over
the one that keeps what is there.

## What has already left the re-export surface

<!-- BEGIN GENERATED ABI_REMOVED_NAMES -->

_Generated by `pnpm autogen` — edit the source, not this block._

88 names over 103 entries, since 15 of them were served from two modules each.

<!-- prettier-ignore -->
| What went | Names |
| --- | --- |
| the renderer registry | `RendererType`, `FeatureRendererType`, `BoxRendererType`, `CircularChordRendererType`, `ServerSideRendererType`, `GlyphType`, `getParentRenderProps` |
| layout, which moved onto the GPU packing path | `PileupLayout`, `SceneGraph`, `calculateLayoutBounds`, `getLayoutId`, `MultiLayout`, `PrecomputedLayout` |
| the 2.x `AbortSignal` helpers; cancellation is an `AbortSignal` again, and `checkAbortSignal` is back | `abortBreakPoint`, `observeAbortSignal`, `makeAbortableReaction` |
| stop tokens, replaced by the platform `AbortController` | `createStopToken` → `new AbortController()`, `stopStopToken` → `controller.abort()`, `checkStopToken` → `checkAbortSignal`, `createStopTokenChecker` → `createAbortBreakpoint` |
| the renderer era's RPC retry and progress reporting | `RetryError`, `isRetryException`, `updateStatus2`, `getProgressDisplayStr`, `getStatsId` |
| desktop file handles, which the desktop package now owns | `getFileHandleCache`, `setFileHandleCache`, `removeFileHandle`, `cleanupStaleHandles`, `getPendingFileHandleIds`, `setPendingFileHandleIds`, `clearPendingFileHandleIds`, `restorePendingFileHandles` |
| renames with a survivor | `contrastingTextColor` → `makeContrasting`, `checkStopToken2` → `checkAbortSignal`, `assembleLocStringFast` → `assembleLocString`, `findLast` → `Array.prototype.findLast`, `findLastIndex` → `Array.prototype.findLastIndex`, `bpToPxMap` → `bpToPx` |
| react-dom, which a rendering library should not ask its host for — react-msaview owns its copy from 71e835ae, which `jbrowse-plugin-msaview` 3.6.0 and `-tview` 2.2.3 include | `renderToStaticMarkup` |
| names with no caller left in core, which the last callers inlined or folded away | `forEachWithStopTokenCheck`, `TextSearchManager`, `isContainedWithin`, `iterMap`, `when`, `blobToDataURL`, `cartesianToPolar`, `degToRad`, `getUriLink`, `defaultStops`, `useDebouncedCallback`, `sampleFeaturesForInterval`, `customAlphabet`, `customRandom`, `random`, `urlAlphabet`, `createCanvas`, `createImageBitmap`, `isImageBitmap`, `collectTransferables`, `isDetachedBuffer`, `matchCSSObject` |
| plugin-definition helpers, now in `@jbrowse/core/pluginDefinitions`, so reading a definition does not load the re-export registry | `isESMPluginDefinition`, `isUMDPluginDefinition`, `pluginDescriptionString`, `pluginUrl` |
| the CJS plugin loader, which wrote a bundle to a temp file and `require`d it in Desktop’s renderer — publish UMD or ESM instead | `isCJSPluginDefinition` |
| the track and display configuration references, which `ConfigurationReference` picks between | `TrackConfigurationReference` → `ConfigurationReference`, `DisplayConfigurationReference` → `ConfigurationReference` |
| the color pickers, one default export per subpath: `@jbrowse/core/ui/PopoverPicker` is the popover, which besides `{ color, onChange }` now takes a required `label` naming what the swatch colors (a screen reader announces it), and the default of `@jbrowse/core/ui/ColorPicker`, the popover in 4.3.0, is now the inline panel | `PopoverPicker`, `ColorPicker` |
| palettes, still served as members of `paletteColors` | `dark2` → `paletteColors.dark2`, `ggplot2Colors3` → `paletteColors.ggplot2Colors3`, `ggplot2Colors4` → `paletteColors.ggplot2Colors4`, `ggplot2Colors5` → `paletteColors.ggplot2Colors5`, `ggplot2Colors6` → `paletteColors.ggplot2Colors6`, `set2` → `paletteColors.set2`, `tableau10` → `paletteColors.tableau10` |
| block classes, now interfaces discriminated by `type`, so a block is an object literal | `BaseBlock`, `ContentBlock`, `ElidedBlock`, `InterRegionPaddingBlock` |
| the config models that were flattened | `isConfigurationSlotType` |
| MST reflection `@jbrowse/mobx-state-tree` provides itself: `getWrappedType` and `unwrapType` see through an optional, a refinement, a snapshotProcessor or a resolved late, `asArrayType`/`asMapType` reach a collection, `getUnionSubtypes` a union through any of those | `getDefaultValue`, `getPropertyType`, `getSubType`, `getUnionSubTypes`, `resolveLateType` |

<!-- END GENERATED ABI_REMOVED_NAMES -->

## What has left the published `exports` map

<!-- BEGIN GENERATED ABI_REMOVED_SUBPATHS -->

_Generated by `pnpm autogen` — edit the source, not this block._

17 subpaths the published `exports` map no longer serves, against what 4.3.0 published.

<!-- prettier-ignore -->
| Subpath | What happened |
| --- | --- |
| `@jbrowse/core/data_adapters/BaseAdapter/BaseOptions` | the adapter options bag, folded into `data_adapters/BaseAdapter` itself, which still exports `BaseOptions` and is still a published subpath |
| `@jbrowse/core/pluggableElementTypes/GlyphType` | glyphs are drawn by the GPU displays, not registered |
| `@jbrowse/core/pluggableElementTypes/renderers/BoxRendererType` | renderer registry removed |
| `@jbrowse/core/pluggableElementTypes/renderers/CircularChordRendererType` | renderer registry removed |
| `@jbrowse/core/pluggableElementTypes/renderers/FeatureRendererType` | renderer registry removed |
| `@jbrowse/core/pluggableElementTypes/renderers/LayoutSession` | the block layout cache the box renderer kept; layout moved onto the GPU packing path |
| `@jbrowse/core/pluggableElementTypes/renderers/RendererType` | renderer registry removed; displays compose RenderLifecycleMixin + DisplayChrome |
| `@jbrowse/core/pluggableElementTypes/renderers/ServerSideRendererType` | renderer registry removed, core no longer renders on the server |
| `@jbrowse/core/pluggableElementTypes/renderers/util` | helpers for the classes above, deleted with them |
| `@jbrowse/core/rpc/coreRpcMethods` | alive — `CorePlugin` imports `packages/core/src/rpc/coreRpcMethods.ts` relatively, so nothing publishes the subpath any more |
| `@jbrowse/core/rpc/methods/util` | renderer-era RPC helpers, removed with `CoreRender` |
| `@jbrowse/core/ui/ErrorMessage` | folded into `ErrorBanner`, which `@jbrowse/core/ui` also exports as `ErrorMessage` — import either from the barrel |
| `@jbrowse/core/util/QuickLRU` | alive, a vendored copy of the npm package of the same name that core reaches relatively — depend on `quick-lru` yourself |
| `@jbrowse/core/util/compositeMap` | dead, with no caller in or out of the tree |
| `@jbrowse/core/util/layouts/BaseLayout` | the interface `GranularRectLayout` implemented for `MultiLayout` and `PrecomputedLayout` to share; deleted with them, along with the serialization types (`SerializedLayout`, `RectTuple`) that only the worker-to-main layout handoff used |
| `@jbrowse/core/util/offscreenCanvasUtils` | the server-side canvas helpers behind `renderToAbstractCanvas` |
| `@jbrowse/core/util/stopToken` | stop tokens are gone (ADR-122): a caller holds an `AbortController` and passes its `signal`; a worker checks with `checkAbortSignal` and yields through `createAbortBreakpoint`, both in `@jbrowse/core/util/aborting` |

<!-- END GENERATED ABI_REMOVED_SUBPATHS -->

## The real cure: bound what external plugins can reach

An internal is safe to refactor only when it is unreachable, and nothing in tree
can prove an external plugin does not use it. By leverage:

1. **Split the runtime surface into published and not.** ADR-128 did, by making
   the published set every exports-map subpath.
2. **Fail loud at load time.** A version gate cannot do it without false alarms:
   a plugin built on one beta runs on later hosts (ARG, beta.4 on beta.18), so
   a gate would warn on or refuse plugins that work. Core's
   `ReExports/hostShim` esbuild plugin checks names instead. A build fails on
   a name the installed `@jbrowse/core` does not serve, and the bundle throws
   naming the export when an older host lacks one. Graphgenomeviewer, ARG,
   msaview, protein3d and tandem-repeat build through it with a floor check.
   Ten store plugins and both plugin templates still build against v4 core for
   v4.3.0 hosts, each with its own copy of `host-compat-probe.mjs`; `hostShim`
   needs a v5 core installed, so they move at 5.0.0 stable, with one generic
   probe in the templates.
3. **Instrument deprecations with a warning getter.** Not built, and only worth
   it to accelerate a removal, since telemetry sees only observed deployments.
4. **Make the blessed extension points good enough that nobody reaches into
   internals.** `BaseLinearDisplay` leaked because no stable custom-display
   API existed.

"Nothing is removed" is not an iron law: the GPU rewrite removed the legacy
block stack and accepted the gdc/icgc breakage.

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

## Measured: what v5 cost one out-of-tree plugin

Apollo (`GMOD/Apollo3`, then on its `jbrowse_5` branch) was the one
substantial external plugin tracking main. It pinned jbrowse by committed
tarball, so typechecking its same source against its own pin and against main
gave a clean control.

- **A core dependency bump on a package whose types cross the plugin boundary is an ABI event.**
  When core's `@jbrowse/mobx-state-tree` and `@mui/material` ranges moved
  without the plugin's, a second copy of each appeared and produced hundreds of
  errors naming neither duplication nor the cause: MST reports `[$type]`
  missing, MUI reports palette members missing, because a module augmentation
  cannot reach a second copy of the module it augments. No checker sees this
  class
  ([ideas/waiting-on-a-number/a-dependency-bump-is-an-abi-event.md](../ideas/waiting-on-a-number/a-dependency-bump-is-an-abi-event.md)).
  It recurred at beta.18: core moved to `@jbrowse/mobx-state-tree@^6.10.0`,
  Apollo's `v2` lockfile kept 6.9.0 beside it, and its typecheck went from 0
  errors to about 400 until Apollo raised its own range.
- **pnpm keys MST's directory by its mobx peer**
  (`@jbrowse+mobx-state-tree@6.5.1_mobx@7.0.0` and `…_mobx@7.0.3` are two
  copies), so a plugin checkout symlinked against this one needs both `mobx`
  and `@jbrowse/mobx-state-tree` at core's versions. Compare `readlink -f
  node_modules/@jbrowse/mobx-state-tree` in both trees before reading a single
  type error.

## Ledger: behavior changes external plugins inherit

A change to how core interprets what a plugin declares reaches every external
plugin with no import to grep and no compile error. Each entry carries the
opt-out.

- **Config slot overrides merge over `baseConfiguration`** (`mergeSchemaDefinition`). An override inherits every field it leaves out (`description`, `advanced`, `contextVariable`, `validate`, `model`); an override that relied on replacement to shed one gains it back. **Opt-out: state the field (`advanced: false`).** Sub-schemas and constants still replace wholesale.
- **`RpcMethodType.deserializeArguments` runs in the base `invoke`.** A plugin `execute` that still calls it runs it twice, so **an override must be idempotent**: replace wholesale or test the type before rebuilding (the filters override checks `instanceof SerializableFilterChain`). A non-idempotent override fails inside plugin code with no core frame. **Opt-out: drop the call from `execute`.**
- **`@jbrowse/core/data_adapters/dataAdapterCache` is now served**, and this one runs the opposite direction: *adding* to `list.ts` has the consequence. A deep path absent from the list is bundled, not host-bound; serving it makes the plugin's **next rebuild** host-bound, and it error-pages on any host older than this release. A plugin that deep-imported `getAdapter` had a second adapter cache in the worker that `freeAdapterResources` never reached, so adapters lived as long as the worker. **Opt-out: keep bundling** by dropping the path from the plugin's globals map before `globalExternals` sees it (msaview's `SHAPE_VARIES_BY_HOST` in `esbuild.mjs`). Gate the publish with `pnpm host-compat`, the only check that sees this class. General rule: **an ABI addition is safe for the host and every published bundle, but it is a version floor for the next build of any plugin already reaching that path.**
- **The observation unit is one `unit` slot.** The alignments display lost `linkedReads`, `setLinkedReads` and `isChainMode`, and `@jbrowse/plugin-alignments` exports `AlignmentsUnit` where it exported `LinkedReadsMode`; the multi-sample variant display lost `renderingMode` and `setPhasedMode`. A plugin reading those members gets `undefined`, and one calling the setters throws. A config spelling `renderingMode` still loads through the schema's `retired` lift; `linkedReads` was a beta-only spelling and loads without the setting. **Opt-out: read `display.unit` (`'read' | 'chain'`, `'sample' | 'haplotype'`) and write it with `setUnit`.**
- **A color object takes two writes.** The alignments display lost `setColorBy`, `setColorByTag` and `setColor`; the feature displays `setFeatureColor` and `setColorScale`; MAF and the multi-sample variant display `setColorField`; the multi-sample variant and wiggle displays `setColor`. Hi-C's `setColorScale` is `setLogScale(log)` and its `setColorField` is `colorByField`, and `@jbrowse/plugin-alignments` exports `colorFieldOptions` (fields) where it exported `pickColorOptions` (scheme names). A plugin calling a removed setter throws. **Opt-out: `display.colorByField(field)` and `display.setColorValue(value)`, or `display.applyPlot({ color })` for a whole object.** ADR-223.
- **Hidden sections are config.** `HiddenGroupsMixin`'s `hiddenGroups` is a getter over the host's `facet.field` and `facet.hidden` slots where it was a volatile set, so a plugin display composing the mixin declares a `facet` with both (`sectionFacetConfigSchema`) or hides nothing, and `dropGroupState` no longer clears the hidden sections. A plugin calling `hiddenGroups.add` or `.clear` writes to a copy, or to the empty set every display with nothing hidden shares. **Opt-out: `display.hideGroup(key)` and `display.showAllGroups()`.**
- **Save track data asks the display for its features.** `FileTypeExporter` gained `featureSet` (`'drawn' | 'counted'`, default `'drawn'`), and a display may answer the export with `fetchExportedFeatures(request)`. The alignments display does, through the worker's `PileupGetExportReads`, and lost its `exportedFeatures` override: a plugin calling `exportedFeatures` on an alignments display gets every read it passes in, unfiltered. **Opt-out: call `fetchExportedFeatures` with the format's `featureSet`.**
- **LD's statistic is `colorField`.** `LDTrackDisplay`'s getter `ldMetric` became `colorField`, which reads `encoding.color.field`, and `setLDMetric` became `colorByField`, from `ColorWritesMixin`. Its members took their slots' words: `showNames`/`setShowNames` (`labels.name.show`), `atGenomicPositions` (the layout as loaded), and `paintedColorField` for `effectiveLdMetric`. `showGuides`/`setShowGuides` went with the `guides` slot, and the clicked SNP is the index SNP: `setFocalSnp`, `focalSnpLocus` and `focalSnpIndex` became `setIndexSnp`, `indexSnpLocus` and `indexSnpColumn`. A plugin reading `display.ldMetric` or a removed member gets `undefined`, and one calling a removed setter throws. A config spelling the `ldMetric` slot still loads, through the schema's `retired` lift. **Opt-out: read `display.colorField`.**
- **A feature id is unique within its track, not across tracks.** Built-in adapters no longer prefix their feature ids with `BaseAdapter.id` (a BED feature is `ctgA-3` where it was `adp-123-ctgA-3`, a BAM read its file offset), and `BaseAdapter.id` is a deprecated lazy getter computed only when read. The session's selection carries its source as `selectionTrackId`, which `setSelection(feature, trackId)` sets and `BaseDisplay.selectedFeatureId` checks, and embedders get it as `onFeatureSelect`'s second argument, which can name a source no track has (a multi-way lane whose genes come from its assembly description). `@jbrowse/alignments-core`'s `ReadIdentity` lost `readIdPrefix`, since `readIdAt` spells a key alone, and `readIdPrefixOf` is deprecated for `recordIdsAreIds`. A plugin display that matched `session.selection.id()` against its own features now highlights a same-id feature selected in another track; a plugin calling `setSelection(feature)` with no trackId highlights in no display. **Opt-out: read `display.selectedFeatureId` or `selectedFeatureIdFor(session, trackId)` from `@jbrowse/core/util`, and pass the trackId when setting a selection — `openFeatureWidget`'s `sourceTrackId` where a display draws another track's features.** Session state holding feature ids (hidden, solo, pinned, expanded) saved before this matches nothing: the features show again and the lists stay in the session until cleared.
- **An adapter answers no score statistics.** `BaseFeatureDataAdapter` lost `getRegionQuantitativeStats` and `getMultiRegionQuantitativeStats`, and `BigWigAdapter` and `MultiWiggleAdapter` their overrides. A plugin calling either throws "not a function"; an adapter still defining one keeps a method nothing calls. **Opt-out: `scoresToStats(region, adapter.getFeatures(region))` from `@jbrowse/core/util/stats`, which is what the base method did.** ADR-124.
- **An RPC call cannot be pinned to a driver.** `BaseDisplay` lost `rpcDriverName`, `effectiveRpcDriverName`, `setRpcDriverName` and `parentDisplay`; `baseTrackConfig` lost its `rpcDriverName` slot; `RpcRouting` left `RpcCallArgs`. A plugin reading the display members gets `undefined`, and a config carrying the slot gets an unknown slot JBrowse ignores. No opt-out. A plugin cannot supply a driver either: `registerDriverFactory`, `driverFactories`, `driverObjects` and `RpcDriverFactory` are gone, since `BaseRpcDriver` has no `exports` entry. ADR-086.
- **An RPC method's `args.sessionId` is the driver's claim, `rpc<N>:<id>`.** Each driver prefixes the session id after serialization so engines sharing the main thread's adapter cache keep their claims apart, and an `execute` (or a `Core-extendWorker` wrapper) sees the prefixed form where it saw the id `rpcManager.call` was given. Passing it on to `getAdapter` is unchanged; a plugin comparing it with a literal, or calling `getAdapter` on the main thread outside an RPC under a track's `rpcSessionId`, no longer matches the track's claim, so closing the track does not free that one. **Opt-out: claim through `rpcManager.call`.** ADR-086.
- **A triangle's height and a feature display's chevrons follow their slots.** `TriangleMatrixMixin` (Hi-C, LD) lost `squashToHeight` and `setSquashToHeight` for `heightMode` (`'fixed' | 'fit'`) and `setHeightMode`, and `@jbrowse/display-kit/TriangleMatrixMixin` exports `fitToHeightCheckboxItem` where it exported `squashToHeightCheckboxItem`. The feature displays lost the getter `displayDirectionalChevrons` for `showChevrons`, and LinearBasicDisplay its setter for `setShowChevrons`. A config spelling v4's `fitToHeight` still loads through the schema's `retired` lift; `squashToHeight` was beta-only, and v4.3.0's `displayDirectionalChevrons` loads with chevrons at their default. **Opt-out: read `display.heightMode === 'fit'` and `display.showChevrons`.**
- **A pileup sort names a `field`.** `@jbrowse/plugin-alignments` exports `SORT_FIELDS` where it exported `SORT_TYPES`; `SortColumn` and `@jbrowse/alignments-core`'s `VariantSortColumn` carry `field` where they carried `type`, a tag sort is `field: "tags.HP"` where it was `type: "tag"` with `tag: "HP"`, and the base at a column is `base` where it was `basePair`. `sortAtCenterLine(field)` takes the field alone. A plugin passing `{ type, ... }` to `setSort` writes a sort the closed schema refuses. A v4 session's `sortedBy` still lifts; a v5-beta `sort.type` loads with the sort at its default. **Opt-out: write `display.setSort({ field, pos, refName })`.** ADR-224.
- **`getMethBins` always fills.** `@jbrowse/modifications-utils`' `getMethBins(data, context, isVisible)` lost its third parameter `fill`, which every caller passed as `true`. A caller still passing `(data, context, true, isVisible)` hands `true` to `isVisible` and throws "isVisible is not a function" on a 5mC read with a `?` skip flag; one passing `false` loses the visibility filter. **Opt-out: drop the third argument.**
- **An alignments color scheme is named by its field.** `ColorSchemeType` (now `ColorFieldKind`), `ColorBy` and `ReadColorBy`, exported from `@jbrowse/plugin-alignments`, spell `mapq`, `baseQuality` and `base` where they spelt `mappingQuality`, `perBaseQuality` and `perBaseLetter`. A plugin comparing `display.colorBy.type` or `display.baseLayer.type` to an old name never matches. **Opt-out: compare against the field name, which is `encoding.color.field` or the `pileup.bases.encoding.color` field as written.** ADR-148.
- **The alignments per-base layer is `pileup.bases`.** `@jbrowse/plugin-alignments` no longer exports `ModificationColorBy`; `BaseLayer` holds `field`, plus `unmodified` and `filter` (`BasesFilter`: a `probability` floor from 0 to 1, `context`, `codes`) on a `modifications` or `bisulfite` layer, where it held `type` and a `modifications` object with a percent `threshold`. `setBaseLayer` is `setBases({ show, field, unmodified, filter })`, and `modificationSettings` is `basesFilter`. A plugin calling `setBaseLayer` throws; one reading `baseLayer.type` gets `undefined`. `BaseLayer` is a union discriminated by `field`, so a plugin narrows on `field` before reading `unmodified` or `filter`. A config's `modifications.unmodified` still lifts to `pileup.bases.unmodified.show`. **Opt-out: call `display.setBases(...)` and read `display.baseLayer?.field`.**
- **The alignments read fill travels as its field.** The `RenderAlignmentData` RPC takes `colorField` (`'tags.HP'`, `'mateRefName'`, an attribute) where it took a `colorBy` object, so a plugin still sending `colorBy` gets no per-read tag, attribute or mate values, and nothing throws. `display.colorBy` is gone, and `@jbrowse/plugin-alignments` no longer exports `ColorBy` or `ReadColorBy`: a plugin reading the getter gets `undefined`. **Opt-out: read `display.colorField` (undefined for the plain fill) and classify it with the field name, and send `colorField`.**
- **An alignments read filter is written as predicates.** The alignments display lost `applyFilterObject`, which took v4's object form (`flagInclude`, `minMapq`, `tags`, `junctions`, ...), and `@jbrowse/plugin-alignments` no longer exports `FilterObject`. A plugin calling the action throws. A v4.3.0 `filterBy` still lifts. **Opt-out: call `display.setFilterFields({ [field]: entries })` with `{ field, equal | gte | valid }` entries, `[]` clearing a field and its defaults.** ADR-240.
- **The MAF rows are a fill and layers, read through `rowPlan`.** `LinearMafDisplay` lost `activeRowRendering`, `rowsColor`, `rowsY`, `basesRenderingActive`, `identityEncoding` and `selectedColorField`, and `colorField` is undefined for the default fill where it was `'mismatch'`; `encoding.color.field` takes `identity` or `refNameRank`, the mismatches are `alignments.mismatches` and every base or each codon `alignments.bases`. A plugin reading a removed getter gets `undefined`. **Opt-out: read `display.rowPlan` (`{ mark, color, mismatches, bases, perBase }`) and write `setBasesField` and `setShowMismatches`.**
- **"No field" is undefined.** The alignments display's `colorField`, `ColorFieldOption.field` (from `colorFieldOptions`, exported by `@jbrowse/plugin-alignments`) and the multi-way synteny display's `geneColorField` are undefined for the plain fill where they were `''`. display-kit's `colorForField(current, field)` and every display's `colorByField(field)` drop the field on undefined, and still on `''`. A plugin comparing `display.colorField === ''` never matches. `@jbrowse/synteny-core` follows: `paintedField` returns undefined for the default color, `syntenyColorFor(undefined, current)` clears the field, as `''` still does, `COLOR_MODES`' Default entry and `ColorByMenuTarget`'s `field` and `structuralFields` hold undefined for Default, and `getColorBySwatch`, `colorByScales` and `colorByShortLabel` take undefined for the default color's key. The synteny views' `colorField`, `opacityField`, `setColorField` and `setOpacityField`, and the multi-way display's `ribbonColorField` and `setRibbonColorField`, do the same. **Opt-out: test `=== undefined`, pass `undefined` to clear, and pass `colorFieldOptions(undefined, ...)` for the plain fill radio.**
- **The alignments display members take their slots' words.** `showSoftClipping`/`setShowSoftClipping` are `showSoftClips`/`setShowSoftClips`, `showSashimiCounts`/`setShowSashimiCounts` are `showSashimiLabels`/`setShowSashimiLabels`, `showInterbaseIndicators`/`setShowInterbaseIndicators` are `showInterbase`/`setShowInterbase`, `configuredReadHeight`/`setReadHeight` are `markHeight`/`setMarkHeight`, `readConnectionsLineWidth`/`setReadConnectionsLineWidth` are `readConnectionsStrokeWidth`/`setReadConnectionsStrokeWidth`, and the pileup render state's `fadeLowFrequencyMismatches` is `fadeLowFrequency`. A plugin reading an old getter gets `undefined`, and one calling an old setter throws. **Opt-out: call the new names.**
- **The read connections mark is `link` or `rule`.** `drawnReadConnections` answers `'off' | 'link' | 'rule'` where it answered `'arc'` and `'cloud'`, and `setDrawnReadConnections` writes its argument straight to `readConnections.mark.type`. A plugin passing `'arc'` or `'cloud'` throws, since the slot refuses a mark it does not take. **Opt-out: pass `'link'` for the arcs and `'rule'` for the cloud.**
- **Color by for reads is its own builder.** `getColorByMenuItem(model, { colorOptions })` builds the menu for a display without reads (LGVSyntenyDisplay) and ignores `includeTagOption`, `includePairedEnd` and `includeModifications`, so a prebuilt plugin passing them loses its Tag, Paired end and Modifications rows, and nothing throws. **Opt-out: call `getReadsColorByMenuItem(model)`, exported by `@jbrowse/plugin-alignments`.**
- **Hi-C's resolution is `data.resolution`'s steps.** `setResolution(steps)` writes the slot, a count of binsizes finer than the zoom's pick, where it took a binsize: `setResolution(25000)` clamps to the finest binsize. `stepResolution(delta)` steps `delta` binsizes finer, so `stepResolution(1)` goes finer where it went coarser. The other members take the slots' words too: `resolutionSteps` is `resolution`, `resetResolution()` is `setResolution(0)`, `setResolutionIdx` is `setBinSizeIdx`, `availableResolutions` is `availableBinSizes`, `effectiveResolution`, `effectiveResolutionIdx` and `autoResolutionIdx` are `binSize`, `binSizeIdx` and `autoBinSizeIdx`, `hasResolutions` is `hasBinSizes`, `colorQuantile` is `colorDomainQuantile`, `saturationQuantile` is `clipColorDomainQuantile`, `selectedNormalization`/`setSelectedNormalization` are `normalization`/`setNormalization`, and `colorFollowsPercentile`/`setColorFollowsPercentile` are gone for `colorDomainQuantile` and `setColorDomainQuantile(q)`. **Opt-out: lock to a binsize with `setBinSize(binSize)`, and flip the sign of a `stepResolution` delta.**
- **Wiggle's size is two channels.** The wiggle displays lost `setSize` for `setPointSize`, writing `encoding.size`, and `setStrokeWidth`, writing `encoding.strokeWidth`. A plugin calling `setSize` throws. **Opt-out: call the setter for the mark the plot draws.** ADR-238.
- **The wiggle row layout is `isRowLayout`.** The wiggle displays lost the getter `rows`, a `{ field, sort }` object or undefined, and `@jbrowse/display-kit/rowsConfigSchema` no longer exports `rowsSettingOf` or `RowsSetting`. A plugin reading `display.rows` gets `undefined`, which reads as every source on one plot. **Opt-out: read `display.isRowLayout`, and `display.rowSort` for the order.**
- **`LinearVariantDisplay` is the multi-sample display.** The type named `LinearVariantDisplay` was LinearBasicDisplay's canvas model and is now the genotype display with a records band (ADR-255), so a plugin reading the old members gets `undefined`: the feature-set and layout members (`rpcDataMap`, `laidOutDataMap`, `flatbushIndexes`, `pinnedFeatureIds`, `soloFeatureIds`, `hiddenFeatureIds`, `hideFeature`, `soloFeature`), the color getters `colorsByConsequenceImpact`, `colorsBySvType` and `colorByAttribute`, `colorBySubMenuItems`, `contextMenuInfo.item` (the menu info holds `feature`), and the display mode and label setters, whose settings sit under `records`. It answers `searchFeatureByID`, `layoutReady`, `featureHighlights` and `setSearchHighlight` off its records band. Its `rpcMethods` are `MultiSampleVariantGetCellData` where they were `RenderFeatureData`. `LinearMultiSampleVariantDisplay` is a `retiredTypes` alias, which a config, a session and `resolveDisplayTypeRecord` resolve but a `Core-extendPluggableElement` callback does not: the element it is handed is named `LinearVariantDisplay`, so a plugin matching `element.name === 'LinearMultiSampleVariantDisplay'` (jbrowse-plugin-graphgenomeviewer's `FORMS_DISPLAYS`) extends nothing, and nothing says so. `@jbrowse/plugin-variants` still exports `LinearMultiSampleVariantDisplayModel`, `@deprecated`, naming `LinearVariantDisplayModel`. **Opt-out: match `LinearVariantDisplay`, and read `display.drawsGenotypeRows` for whether it draws sample rows (`recordsOnly` is false with the rows hidden, when none draw).**
- **A band stack is bound as one.** `Band.bounds` is deprecated: `reservedPx` still honors it, but a per-band ceiling lets two bands at their ceilings take the plot to 0 px, so `boundStackedBands` and `dragBandHeight` (`@jbrowse/core/util/bandLayout`) bind a stack against its `BandPlot`; `bandDragBounds` is deprecated for `dragBandHeight`, and `BandStack` gained a required `height` record, so a plugin building a `BandStack` literal rather than calling `stackBands` no longer typechecks. `LinearMafDisplay` lost `statedBandBounds` and `resizableBandBounds`, and `LinearAlignmentsDisplay` its `resizableBandBounds`, for `bandPlot`; MAF's `coverageDisplayHeight` and `conservationDisplayHeight`, deprecated aliases of `topBands.rects`, went after it. A plugin reading a removed getter gets `undefined`. **Opt-out: read `display.topBands.rects` (MAF) or `display.bandHeights` (alignments).**
- **An alignments section's render carries each band once.** `SectionRender`, exported from `@jbrowse/plugin-alignments`, lost `sashimiBandTop` for `sashimiBand {top, height}` (as `arcBand`), `covClipTop` and `covClipHeight` for `coverageTopOffset` and the render state's `coverage.height`, and `connectorClipTop` for `pileupClipTop`; the display's render state lost `sashimiHeight`. A plugin reading a removed field gets `undefined`. **Opt-out: read `section.sashimiBand`, `section.coverageTopOffset` with `state.coverage.height`, and `section.pileupClipTop`.** `Section`, also exported, holds its band stack as `bands` (a core `BandStack` keyed `coverage`, `readConnections`, `sashimi`) and where the read connections draw as `arcBand`, where it held `coverageHeight`, `arcBandTop`, `arcBandHeight`, `arcDown`, `hasArcsBand`, `sashimiBandTop`, `sashimiBandHeight` and `hasSashimiBand`. **Opt-out: read `section.bands.reserved[key]` and `section.arcBand`.**
- **An alignments arc band says where it sits against coverage.** `sashimi.placement` and `readConnections.placement` take `overlay`, `above` or `below` (and sashimi `auto`) where they took `up` and `down`, so `setSashimiPlacement('up')` and `setReadConnectionsPlacement('down')` throw, and the exported `SashimiPlacement` and `ReadConnectionsPlacement` types changed. A strip can stack above the coverage band, so `Section.coverageTop`, which was both the section's top and the coverage band's, is `sectionTop`, and `SectionRender.sashimiBand` gained a required `above`. The display's `sashimiDownKeysByGroup`, `sashimiDownArcLanes`, `statedBelowCoverageBands`, `belowCoverageBandsInput` and `drawnBelowCoverageBandsInput` are `sashimiStripKeysByGroup`, `sashimiStripLanes`, `statedLaneBands`, `laneBandsInput` and `drawnLaneBandsInput`, and the exported type `BelowCoverageBandsSettings` is `LaneBandsSettings`, with required `readConnectionsPlacement` and `junctionsPlacement` (the effective one) in place of its placement booleans. A plugin reading an old member gets `undefined`. **Opt-out: pass `overlay` for `up` and `below` for `down`; read `section.sectionTop` for the section and `section.coverageTopOffset` on its render for the coverage band.**
- **An alignments section keeps no room under its rows.** `Section`, exported from `@jbrowse/plugin-alignments`, lost `dipReserve`, and the display lost `connectorDipReserve`, `sizedLaneDipCaps`, `sizedLaneConnectorPairs` and `laidOutByRowCaps`; the alignments tables' `sections` lost its `dipReserve` column. A read connector dipping below its section's last row draws over the next section, and `SectionRender.connectorClipHeight` runs to the bottom of the canvas. The tables' `dip` is the floored one the display draws, held above the bottom of the sections as the display stacks them. Only the last section's curves end above its rows: a curve in an earlier section runs over the sections below, as the display draws it. **Opt-out: none; a host stacking the sections as separately clipped panels lets the connectors run past a panel's bottom, and ends its y axis at the bottom of the last section.**
- **A junction through a region not shown takes the shape of any connection with the same ends.** In the alignments tables one whose ends share a row and face one way is `kind: 'straight'`, where it was a `curve` with `dip` 0 lying along that row; one whose ends face apart is a `curve` with its `dip`. `kind` also admits `'bow'`, which `alignmentConnectorCurves` places over its row, but no alignments connector is one. A host switching on `kind` draws the new shape. **Opt-out: none.**
- **A join between two rows of a folded molecule is an elbow that names its corner.** In the alignments tables a connector between the two rows of a linked-view molecule that folds back over itself (ADR-290) is `kind: 'elbowAlongRow'` (it runs along `row` and turns at `end`) or `'elbowAlongEndRow'` (it turns at `start` and runs along `endRow`), whichever the browser draws, where it was `'straight'` with its handles on its ends; `alignmentConnectorCurves` places both handles at that corner. A host that passes `kind` through to `alignmentConnectorCurves` draws the browser's elbow; one switching on `kind` meets two values it has not seen. **Opt-out: none.**
- **MAF's rows always fit.** `LinearMafDisplay` lost the `rowHeight` slot and getter, `setRowHeight`, `setFitToHeight` and `autoRowHeight`; `effectiveRowHeight` is the rows area over the row count, and the rows never scroll. The slot was beta-only, so a config or link carrying it meets the unknown-key check, while a jbrowse-plugin-mafviewer session's `rowHeight` state drops as unknown state; a plugin calling a removed action throws. `RowsPanelModel` no longer requires `RowResizeTarget`, and `useRowVirtualScroll` takes a model without `setRowHeight`, leaving `shift`+wheel to the view over it. **Opt-out: set the track `height`, or focus a clade with `setRowFocus`.**
- **A display type switch hands nothing over.** `DisplayModel` lost the optional `getPortableSettings(newDisplayId)`, which no display implemented, and `BaseTrackModel.launchDisplay` and a spec's display switch no longer call it. A plugin display defining it keeps a method nothing calls, and its settings do not reach the display switched to. **Opt-out: pass the settings to `track.replaceDisplay(oldId, newId, snapshot)` yourself, or write them with `applyDisplaySettings` after the switch.**
- **A feature display's gene slots reach the worker through `geneGlyphSettings`.** A display built on `@jbrowse/plugin-features/LinearBasicDisplay/baseStateModel` sends the worker the base's `geneGlyphSettings`, which is `GENE_GLYPH_DEFAULTS` with the display's `effectiveSubfeatureLabels`, where the worker read `transcripts`, `containers` and `utrs` off whatever the display's config snapshot held. A plugin display declaring those slots draws its genes with the defaults, its slot writes change nothing, and nothing throws; its `canonicalTranscripts` falls back to the defaults too, so its sequence panel opens on the defaults' first isoform rather than the one the display draws first. **Opt-out: install `geneGlyphRequestViews`, exported by `@jbrowse/plugin-features`, as a `.views()` layer over the base, with a `conf` getter returning the display's own config, as `LinearBasicDisplay` does.**
- **`@jbrowse/plugin-features/band` exports only what a band host reads.** The entry lost the values `featureBandViews`, `fittedHeight`, `scaleLaidOutData`, `unplaceBelow`, `indexById`, `featureGroupSections`, `buildRegionInstanceIndex` and `buildFeatureFlatbushIndex`, and the types `FeatureHighlightMenuSelf`, `FeatureRecordMenuSelf`, `FeatureHighlight`, `GateHost`, `FeatureBandPaint`, `FlatbushRegionIndexes`, `VisibleRegion` and `LayoutInputs`. The host does not serve the entry, so a prebuilt bundle keeps the copy it was built with; a plugin importing one of them fails to build against this release. **Opt-out: build the band with `hostFeatureBand(host)` over a `FeatureBandHost` and read its fit, layout, sections and hit indexes off the band it returns, as the variant display's records band does.**
- **Config reads type through to the slot, at compile time only.** `session.configuration` and `jbrowse.configuration` name only the root slots core and the app declare, so a plugin's own root namespace (`getConf(session, ['MyPlugin', 'x'])`) no longer compiles; a track config's `displays` entries are `DisplayConfigNode`, whose members other than `displayId` and `type` read `unknown`; a slot declaring `holds: 'adapter'` reads as the adapter config it holds; and a subclass schema that redeclares a base's `holds` slot without `holds`, or swaps a list default for an object, no longer assigns to its base. Nothing changes at runtime. **Opt-out: read a plugin namespace through a config typed `AnyConfigurationModel`, as `sessionTrackLabels` does, and keep `holds` and the default's shape on a redeclared slot.**
- **The row stages are named as rows.** The multi-sample variant and wiggle displays' `sources` getter, which v4.3.0 had, is `drawnRows` on every row display, and `TreeSidebarMixin`'s `editableSources`, `clusterableSources` and `bandedSources` are `arrangedRows`, `shownRows` and `stackedRows`, with `bandedRows`, the `{ rows, bands }` pass, `rowStack`. `@jbrowse/tree-sidebar` exports `Row`, `TreeRow` and `LabelledRow` where it exported `RowSource`, `TreeSource` and `RowLabelSource`, MAF's `MafSource` is `MafRow`, and a component prop that carried the rows is `rows`. A plugin reading `display.sources` gets `undefined`, and a plugin display overriding `sources` or `clusterableSources` keeps a getter the row views no longer read, so its palette, its band or its focus does nothing and nothing throws. **Opt-out: read and override the new names.**
- **The circular view cannot resize its width.** `CircularView` lost `resizeWidth(distance)`, which nothing in the tree called; `resizeHeight` stays. A plugin or embedder calling it throws. **Opt-out: `view.setWidth(view.width + distance)`.**
- **A wiggle adapter's bin extremes travel as one `summary`.** `RawFeatureArrays`, exported from `@jbrowse/plugin-wiggle` and the shape `getFeatureArrays` and `getMultiSourceFeatureArraysMulti` answer in, carries `summary?: { minScores, maxScores }` where it carried `minScores` and `maxScores`, from 5.0.0-beta.21. The fast path is duck-typed (ADR-021), so an adapter still returning the flat pair builds, loads and loses its extremes: no min-max band, and a y field of `minScore` or `maxScore` plots the mean. Nothing throws. `jbrowse-plugin-zarr` 0.0.1 returns the flat pair. **Opt-out: return `summary: { minScores, maxScores }`, left out where no row is a zoom bin, and require beta.21, since an older host reads only the flat pair.**
- **A wiggle adapter is not told what will be drawn.** From 5.0.0-beta.1 to beta.13 the `RenderMultiWiggleData` RPC handed the display's `summaryScoreMode` to the adapter in its options. From beta.14 the options are `bpPerPx`, `resolution`, `sources`, `yField`, `signal` and `statusCallback`, and one fetch serves the mean, the extremes and the band between them, so changing the y field or the extent redraws without a refetch. An adapter that skipped its summary reads under `avg` now always reads them, and nothing says so. **Opt-out: none. Ship the summary wherever the level holds one, as `BigWigAdapter` does.**
- **A read connector is never dashed.** The alignments tables' `connectors` lost the `dashed` column, true where a junction stepped over segments of its read in regions not shown. The display draws that junction solid, as the breakpoint split view does, and names the skipped loci only in its hover. `@jbrowse/sv-core` lost `HIDDEN_SEGMENT_DASH`, and render-core's connector mark lost the `CONNECTOR_DASHED` bit and its `strokeDash` param, with `CONNECTOR_ARROW` moving from 32 to 16. A host reading `connectors.dashed` gets `undefined` and nothing throws. **Opt-out: none; draw every connector solid.**
- **A junction through a region not shown is grey.** In the alignments display, its tables and the breakpoint split view, a split-read connector joining two segments across one the view never fetched paints the new `readThroughHidden` palette color (#2e2e2e, #ffffff on the dark theme) in place of its class color: the tables' `connectors.color` carries it, and `arcLegend` keys it as "Split read (skips parts aligned outside this view)" and no longer keys the class row for it. The display's `connectionColorTypes` leaves those junctions out, and `connectorKey.throughHidden` says one is drawn. `ReadConnection.hiddenSegmentsBetween` from `@jbrowse/alignments-core` holds `HiddenSegment` objects (`{ refName, start, end, loc }`) where it held locus strings, and `@jbrowse/sv-core`'s `hiddenSegmentsNote` takes them and reads "skipped parts: …". `ConnectorStyle` gains an optional `relation`. `ColorPalette`, exported from `@jbrowse/plugin-alignments`, gains the required `colorThroughHidden`, so a plugin building one by hand fails to compile until it adds it. A host matching `connectors.color` against class colors finds one it does not know. **Opt-out: none for the class color; a theme sets `readThroughHidden` to recolor the junction, and a host tells one apart by that color.**
- **The alignments display's `height` slot is unset by default.** `LinearAlignmentsDisplay`'s and `LGVSyntenyDisplay`'s `height` is a `maybeNumber` where it was a `number` defaulting to 250, and the track opens at 250 with the pileup shown and at 100 with it hidden. A plugin reading `getConf(display, 'height')` gets `undefined` until a drag, a session or `setShowPileup` writes it. **Opt-out: read `display.configuredHeight`, the slot resolved, or `display.height`, the height drawn.**
- **The Hi-C and LD displays' `legend.show` is unset by default.** `LinearHicDisplay`'s and `LDTrackDisplay`'s `legend` is a `FigureLegend`, whose `show` is a `maybeBoolean` where it was a `boolean` defaulting to `false`: unset keeps the key off on screen and draws it in an SVG export. A plugin reading `getConf(display, ['legend', 'show'])` gets `undefined` until a config, a session or `setShowLegend` writes it. **Opt-out: read `display.showLegend`, the key on screen, or `display.showLegendInExport`, the key in an export.**
- **`getTrackById` resolves an alias.** A track config's `aliases` lists ids it went by before, and `session.getTrackById(id)` returns the renamed track for one, so the config it returns can hold a `trackId` other than the `id` passed. A plugin keying a Map by the id it asked with, or comparing `conf.trackId === id`, misses for an old id, and nothing throws. **Opt-out: key and compare by `conf.trackId`, or translate the id first with `canonicalTrackId(session, id)` from `@jbrowse/core/util/tracks`.**
- **The alignments `sashimi` band is `junctions`.** `LinearAlignmentsDisplay`'s `sashimi` slot is `junctions` (`junctions.show`, `.height`, `.placement`, `.labels.show`), and the display members follow: `showJunctions`/`setShowJunctions`, `showJunctionLabels`/`setShowJunctionLabels`, `junctionsPlacement`/`setJunctionsPlacement`, `junctionsHeight`/`setJunctionsHeight`, `hasJunctions`, `drawsJunctions` and `junctionSections` where each said `Sashimi`. `@jbrowse/plugin-alignments` exports `JunctionsPlacement`, `JunctionsBandFeed` and `JunctionLabel` where it exported `SashimiPlacement`, `SashimiBandFeed` and `SashimiLabel`; `SectionRender` carries `junctionsBand` and `bands.reserved.junctions`, and the worker's junction arrays are `junctionX1`, `junctionX2`, `junctionCounts` and their siblings, the class codes `junctionSplitClass`. The `sashimi:` modifier of `jb2export` and the launch args is `junctions:`. A plugin reading an old member gets `undefined`, one calling an old setter throws, and a config or session writing `sashimi` names a slot the display does not have. **Opt-out: write `junctions` for `sashimi` in the slot, and `Junctions` or `Junction` for `Sashimi` in the member, as listed.**
- **A display opens the feature widget its track type declares.** `TrackType` takes an optional `featureWidget`, and `VariantTrack`, `AlignmentsTrack` and `SyntenyTrack` declare theirs; `BaseDisplay`'s `featureWidgetType` returns the parent track type's declaration when a loaded plugin registers that widget, and `BaseFeatureWidget` otherwise. `LinearVariantDisplay`, `ChordVariantDisplay`, `LinearAlignmentsDisplay`, `LGVSyntenyDisplay` and `ChordSyntenyDisplay` lost their own overrides and answer the same widgets through the track. A plugin display on one of those three tracks that passes `self.featureWidgetType` without overriding it now opens that track's widget where it opened the generic one, and `selectEncodedFeature`'s `self` must carry `featureWidgetType`, which every display does. The breakpoint view's variant overlay and the synteny view's ribbon clicks read the getter too, so an override on a variant-row or `LinearSyntenyDisplay` subclass now redirects those clicks, which were hard-wired. **Opt-out: override `featureWidgetType` on the display.**
- **A display built on `linearBasicDisplayConfigSchemaFactory` admits 10 features/px and describes a feature by its `product`.** `maxFeatureScreenDensity` defaults to 10 top-level features per pixel where it defaulted to 1, so a plugin display whose config extends LinearBasicDisplay's draws, and fetches whole, a window it used to refuse with the "too many features" banner; the byte gate still applies. `FEATURE_DESCRIPTION_FIELD`, the default `labels.description.field`, ends in `getUnbranched(feature,'product')`, so a feature with no note, description or function shows the `product` it or its line of only children carries, where it showed no description. `linearFeatureBaseDisplayConfigSchemaFactory` and `featureGateConfigSchemaFields` keep 1. **Opt-out: state `maxFeatureScreenDensity: { defaultValue: 1 }` in the extending schema, and set `labels.description.field` to `jexl:get(feature,'note') || get(feature,'description') || get(feature,'function')`.**
- **A connection's `tracks` are plain configs.** `BaseConnectionModelFactory`'s `tracks` is a frozen array of track configs where it was an array of config nodes, so `addTrackConf` returns the plain config (or `undefined` for a type with no plugin) and `setTrackConfs` leaves such a track out where it threw. A plugin calling `readConfObject` or `getSnapshot` on an element gets a refusal. A grep of jb2plugins, the `jbrowse-plugin-*` repos, JBrowseR, jbrowse-jupyter, ggjbrowse, jbrowse-demos, Apollo3 and jb2hubs on 2026-11-20 found no connection type and no caller of the three actions; the TrackHubRegistry plugin, outside those, defines one on `BaseConnectionModelFactory` and calls `setTrackConfs`, though its `connect` throws first at a `self.clear()` the base model lacks. **Opt-out: read `trackId` and `type` off the element, and `hydrateTrackConfig` for a slot at its default.**
- **A job card offers Cancel only when its producer can cancel the job.** The Jobs list widget's `cancelCallback` is optional and unset by default, where it defaulted to a no-op: a running job filed with `addJob` and no `cancelCallback` shows no Cancel button where it showed one that did nothing, and a queued job filed with one now shows Cancel. Apollo3's `jbrowse-v5-beta18` branch passes `cancelCallback` on every running job it files, so its cards keep their button. **Opt-out: pass `cancelCallback` to `addJob`.**
- **An internet account's stored credential is tied to its config.** `storeToken` and the OAuth `storeRefreshToken` write `{ token, binding }` JSON under the same keys, where `binding` is the account's config minus `name` and `description` with sorted keys, and `retrieveToken` / `retrieveRefreshToken` return the token only to an account whose binding is identical. A value written straight to `sessionStorage` or `localStorage` under `tokenKey` / `refreshTokenKey`, and every value stored before this release, reads as absent, so the user logs in once more. `getToken` takes `internetAccountPreAuthorization.authInfo.token` only in a worker; on the main thread it reads storage or prompts. Apollo3's `ApolloInternetAccount` calls `retrieveToken` and `storeToken` and inherits the binding; its own `getToken` override still reads the pre-authorization on the main thread. **Opt-out: none; store through `storeToken` (or `bindCredential`) rather than writing the key directly.**
- **A display's `labels` and the alignments display's `normalInsertSize` are closed sub-schemas.** A write naming a member the sub-schema does not declare (`labels.fontSize`, say) throws, where it was dropped in silence. **Opt-out: write declared members only.**
- **An alignments junction names its kind, and a gapped deletion is one.** The junctions band counts a CIGAR `D` of 50 bp or more as a junction of kind `gapDeletion`, `junction.class: deletion` and `junction.source: gap`. `MergedJunction`, exported from `@jbrowse/plugin-alignments`, gains the required `kind` (`'splice'`, a split class, or `'gapDeletion'`) and keeps `split`, undefined for a gapped deletion, so a plugin telling a splice by `split` alone reads one as a splice. `LaneJunction` and `HoveredJunction` gain an optional `kind`, and the junctions tooltip payload a `countLabel`. `JunctionFilter` gains `sources`, and its `classes` reads `junction.class` alone where it folded `junction.source` in (`junction.source: split` read as three classes and now reads as `sources: ['split']`); a `classes` write through `setJunctionFilter` no longer clears `junction.source`. The display's `junctionLegendKeys` holds `kinds` where it held `splitClasses`. A plugin building a `MergedJunction` fails to compile until it adds `kind`. **Opt-out: read `kind` for what made a junction, test `classes` and `sources` both, and write `junction.source: split` to keep only the split-read junctions.**
- **An unpaired split segment paints its own strand** (ADR-289). `LinearAlignmentsDisplay` lost `framesChainStrand` and `laidOutByGroupFramed` (`laidOutByGroupUncolored` is the same layout now), and `readColorOpts` is `{ unit }`. The `insertSizeAndOrientation` levels `unpairedSplitInverted` and `unpairedSplitSameStrand` (v5.0.0-beta.20 on) are `unpairedSplitReverse` and `unpairedSplitForward`, in the same places, so a `range` or `names` with no `domain` colors and names the same buckets, a `scale.domain` naming an old one meets the unknown-level notice and leaves the segments their default colors, and the tables' `level` column names the new ones. A plugin reading a removed getter gets `undefined`. **Opt-out: read `laidOutByGroupUncolored`, and name the new levels.**
