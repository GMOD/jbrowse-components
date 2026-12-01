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
   a name the installed `@jbrowse/core` does not serve, and on an older host
   that lacks an export the bundle throws naming it when the export is called,
   constructed or rendered; a property read off a missing value export is
   `undefined`. The jb2plugins checkouts whose build imports `hostShim` build
   through it with a floor check.
   Both plugin templates still build against v4 core for v4.3.0 hosts and
   carry no `host-compat-probe.mjs`; `hostShim` needs a v5 core installed, so
   they move at 5.0.0 stable, with one generic probe in the templates.
   `ls ~/src/jb2plugins/*/scripts/host-compat-probe.mjs` lists the plugins that
   keep a copy of the probe.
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
opt-out. Only a surface v4.3.0 shipped is listed: what changed between v5 betas
is in git history, and an entry leaves once `upgrading_v5.md` covers it.

- **Config slot overrides merge over `baseConfiguration`** (`mergeSchemaDefinition`). An override inherits every field it leaves out (`description`, `advanced`, `contextVariable`, `validate`, `model`); an override that relied on replacement to shed one gains it back. **Opt-out: state the field (`advanced: false`).** Sub-schemas and constants still replace wholesale.
- **`RpcMethodType.deserializeArguments` runs in the base `invoke`.** A plugin `execute` that still calls it runs it twice, so **an override must be idempotent**: replace wholesale or test the type before rebuilding (the filters override checks `instanceof SerializableFilterChain`). A non-idempotent override fails inside plugin code with no core frame. **Opt-out: drop the call from `execute`.**
- **`@jbrowse/core/data_adapters/dataAdapterCache` is now served**, and this one runs the opposite direction: *adding* to `list.ts` has the consequence. A deep path absent from the list is bundled, not host-bound; serving it makes the plugin's **next rebuild** host-bound, and it error-pages on any host older than this release. A plugin that deep-imported `getAdapter` had a second adapter cache in the worker that `freeAdapterResources` never reached, so adapters lived as long as the worker. **Opt-out: keep bundling** by dropping the path from the plugin's globals map before `globalExternals` sees it (msaview's `SHAPE_VARIES_BY_HOST` in `esbuild.mjs`). Gate the publish with `pnpm host-compat`, the only check that sees this class. General rule: **an ABI addition is safe for the host and every published bundle, but it is a version floor for the next build of any plugin already reaching that path.**
- **The observation unit is one `unit` slot.** The alignments display lost `linkedReads`, `setLinkedReads` and `isChainMode`, and `@jbrowse/plugin-alignments` exports `AlignmentsUnit` where it exported `LinkedReadsMode`; the multi-sample variant display lost `renderingMode` and `setPhasedMode`. A plugin reading those members gets `undefined`, and one calling the setters throws. A config spelling `renderingMode` still loads through the schema's `retired` lift; `linkedReads` was a beta-only spelling and loads without the setting. **Opt-out: read `display.unit` (`'read' | 'chain'`, `'sample' | 'haplotype'`) and write it with `setUnit`.**
- **A color object takes two writes.** The alignments display lost `setColorBy`, `setColorByTag` and `setColor`; the feature displays `setFeatureColor` and `setColorScale`; MAF and the multi-sample variant display `setColorField`; the multi-sample variant and wiggle displays `setColor`. Hi-C's `setColorScale` is `setLogScale(log)` and its `setColorField` is `colorByField`, and `@jbrowse/plugin-alignments` exports `colorFieldOptions` (fields) where it exported `pickColorOptions` (scheme names). A plugin calling a removed setter throws. **Opt-out: `display.colorByField(field)` and `display.setColorValue(value)`, or `display.applyPlot({ color })` for a whole object.** ADR-223.
- **LD's statistic is `colorField`.** `LDTrackDisplay`'s getter `ldMetric` became `colorField`, which reads `encoding.color.field`, and `setLDMetric` became `colorByField`, from `ColorWritesMixin`. Its members took their slots' words: `showNames`/`setShowNames` (`labels.name.show`), `atGenomicPositions` (the layout as loaded), and `paintedColorField` for `effectiveLdMetric`. `showGuides`/`setShowGuides` went with the `guides` slot, and the clicked SNP is the index SNP: `setFocalSnp`, `focalSnpLocus` and `focalSnpIndex` became `setIndexSnp`, `indexSnpLocus` and `indexSnpColumn`. A plugin reading `display.ldMetric` or a removed member gets `undefined`, and one calling a removed setter throws. A config spelling the `ldMetric` slot still loads, through the schema's `retired` lift. **Opt-out: read `display.colorField`.**
- **A feature id is unique within its track, not across tracks.** Built-in adapters no longer prefix their feature ids with `BaseAdapter.id` (a BED feature is `ctgA-3` where it was `adp-123-ctgA-3`, a BAM read its file offset), and `BaseAdapter.id` is a deprecated lazy getter computed only when read. The session's selection carries its source as `selectionTrackId`, which `setSelection(feature, trackId)` sets and `BaseDisplay.selectedFeatureId` checks, and embedders get it as `onFeatureSelect`'s second argument, which can name a source no track has (a multi-way lane whose genes come from its assembly description). `@jbrowse/alignments-core`'s `ReadIdentity` lost `readIdPrefix`, since `readIdAt` spells a key alone, and `readIdPrefixOf` is deprecated for `recordIdsAreIds`. A plugin display that matched `session.selection.id()` against its own features now highlights a same-id feature selected in another track; a plugin calling `setSelection(feature)` with no trackId highlights in no display. **Opt-out: read `display.selectedFeatureId` or `selectedFeatureIdFor(session, trackId)` from `@jbrowse/core/util`, and pass the trackId when setting a selection — `openFeatureWidget`'s `sourceTrackId` where a display draws another track's features.** Session state holding feature ids (hidden, solo, pinned, expanded) saved before this matches nothing: the features show again and the lists stay in the session until cleared.
- **An adapter answers no score statistics.** `BaseFeatureDataAdapter` lost `getRegionQuantitativeStats` and `getMultiRegionQuantitativeStats`, and `BigWigAdapter` and `MultiWiggleAdapter` their overrides. A plugin calling either throws "not a function"; an adapter still defining one keeps a method nothing calls. **Opt-out: `scoresToStats(region, adapter.getFeatures(region))` from `@jbrowse/core/util/stats`, which is what the base method did.** ADR-124.
- **An RPC call cannot be pinned to a driver.** `BaseDisplay` lost `rpcDriverName`, `effectiveRpcDriverName`, `setRpcDriverName` and `parentDisplay`; `baseTrackConfig` lost its `rpcDriverName` slot; `RpcRouting` left `RpcCallArgs`. A plugin reading the display members gets `undefined`, and a config carrying the slot gets an unknown slot JBrowse ignores. No opt-out. A plugin cannot supply a driver either: `registerDriverFactory`, `driverFactories`, `driverObjects` and `RpcDriverFactory` are gone, since `BaseRpcDriver` has no `exports` entry. ADR-086.
- **An RPC method's `args.sessionId` is the driver's claim, `rpc<N>:<id>`.** Each driver prefixes the session id after serialization so engines sharing the main thread's adapter cache keep their claims apart, and an `execute` (or a `Core-extendWorker` wrapper) sees the prefixed form where it saw the id `rpcManager.call` was given. Passing it on to `getAdapter` is unchanged; a plugin comparing it with a literal, or calling `getAdapter` on the main thread outside an RPC under a track's `rpcSessionId`, no longer matches the track's claim, so closing the track does not free that one. **Opt-out: claim through `rpcManager.call`.** ADR-086.
- **`getMethBins` always fills.** `@jbrowse/modifications-utils`' `getMethBins(data, context, isVisible)` lost its third parameter `fill`, which every caller passed as `true`. A caller still passing `(data, context, true, isVisible)` hands `true` to `isVisible` and throws "isVisible is not a function" on a 5mC read with a `?` skip flag; one passing `false` loses the visibility filter. **Opt-out: drop the third argument.**
- **An alignments color scheme is named by its field.** `ColorSchemeType` (now `ColorFieldKind`), `ColorBy` and `ReadColorBy`, exported from `@jbrowse/plugin-alignments`, spell `mapq`, `baseQuality` and `base` where they spelt `mappingQuality`, `perBaseQuality` and `perBaseLetter`. A plugin comparing `display.colorBy.type` or `display.baseLayer.type` to an old name never matches. **Opt-out: compare against the field name, which is `encoding.color.field` or the `pileup.bases.encoding.color` field as written.** ADR-148.
- **The alignments display members take their slots' words.** `showSoftClipping`/`setShowSoftClipping` are `showSoftClips`/`setShowSoftClips`, `showSashimiCounts`/`setShowSashimiCounts` are `showSashimiLabels`/`setShowSashimiLabels`, `showInterbaseIndicators`/`setShowInterbaseIndicators` are `showInterbase`/`setShowInterbase`, `configuredReadHeight`/`setReadHeight` are `markHeight`/`setMarkHeight`, `readConnectionsLineWidth`/`setReadConnectionsLineWidth` are `readConnectionsStrokeWidth`/`setReadConnectionsStrokeWidth`, and the pileup render state's `fadeLowFrequencyMismatches` is `fadeLowFrequency`. A plugin reading an old getter gets `undefined`, and one calling an old setter throws. **Opt-out: call the new names.**
- **Hi-C's resolution is `data.resolution`'s steps.** `setResolution(steps)` writes the slot, a count of binsizes finer than the zoom's pick, where it took a binsize: `setResolution(25000)` clamps to the finest binsize. `stepResolution(delta)` steps `delta` binsizes finer, so `stepResolution(1)` goes finer where it went coarser. The other members take the slots' words too: `resolutionSteps` is `resolution`, `resetResolution()` is `setResolution(0)`, `setResolutionIdx` is `setBinSizeIdx`, `availableResolutions` is `availableBinSizes`, `effectiveResolution`, `effectiveResolutionIdx` and `autoResolutionIdx` are `binSize`, `binSizeIdx` and `autoBinSizeIdx`, `hasResolutions` is `hasBinSizes`, `colorQuantile` is `colorDomainQuantile`, `saturationQuantile` is `clipColorDomainQuantile`, `selectedNormalization`/`setSelectedNormalization` are `normalization`/`setNormalization`, and `colorFollowsPercentile`/`setColorFollowsPercentile` are gone for `colorDomainQuantile` and `setColorDomainQuantile(q)`. **Opt-out: lock to a binsize with `setBinSize(binSize)`, and flip the sign of a `stepResolution` delta.**
- **`LinearVariantDisplay` is the multi-sample display.** The type named `LinearVariantDisplay` was LinearBasicDisplay's canvas model and is now the genotype display with a records band (ADR-255), so a plugin reading the old members gets `undefined`: the feature-set and layout members (`rpcDataMap`, `laidOutDataMap`, `flatbushIndexes`, `pinnedFeatureIds`, `soloFeatureIds`, `hiddenFeatureIds`, `hideFeature`, `soloFeature`), the color getters `colorsByConsequenceImpact`, `colorsBySvType` and `colorByAttribute`, `colorBySubMenuItems`, `contextMenuInfo.item` (the menu info holds `feature`), and the display mode and label setters, whose settings sit under `records`. It answers `searchFeatureByID`, `layoutReady`, `featureHighlights` and `setSearchHighlight` off its records band. Its `rpcMethods` are `MultiSampleVariantGetCellData` where they were `RenderFeatureData`. `LinearMultiSampleVariantDisplay` is a `retiredTypes` alias, which a config, a session and `resolveDisplayTypeRecord` resolve but a `Core-extendPluggableElement` callback does not: the element it is handed is named `LinearVariantDisplay`, so a plugin matching only `element.name === 'LinearMultiSampleVariantDisplay'` extends nothing, and nothing says so. `@jbrowse/plugin-variants` still exports `LinearMultiSampleVariantDisplayModel`, `@deprecated`, naming `LinearVariantDisplayModel`. **Opt-out: match `LinearVariantDisplay` (or call `extendDisplayType` / `addDisplayMenuItems`, where a retired name is a compile error), and read `display.drawsGenotypeRows` for whether it draws sample rows (`recordsOnly` is false with the rows hidden, when none draw).**
- **A display type switch hands nothing over.** `DisplayModel` lost the optional `getPortableSettings(newDisplayId)`, which no display implemented, and `BaseTrackModel.launchDisplay` and a spec's display switch no longer call it. A plugin display defining it keeps a method nothing calls, and its settings do not reach the display switched to. **Opt-out: pass the settings to `track.replaceDisplay(oldId, newId, snapshot)` yourself, or write them with `applyDisplaySettings` after the switch.**
- **Config reads type through to the slot, at compile time only.** `session.configuration` and `jbrowse.configuration` name only the root slots core and the app declare, so a plugin's own root namespace (`getConf(session, ['MyPlugin', 'x'])`) no longer compiles; a track config's `displays` entries are `DisplayConfigNode`, whose members other than `displayId` and `type` read `unknown`; a slot declaring `holds: 'adapter'` reads as the adapter config it holds; and a subclass schema that redeclares a base's `holds` slot without `holds`, or swaps a list default for an object, no longer assigns to its base. Nothing changes at runtime. **Opt-out: read a plugin namespace through a config typed `AnyConfigurationModel`, as `sessionTrackLabels` does, and keep `holds` and the default's shape on a redeclared slot.**
- **The circular view cannot resize its width.** `CircularView` lost `resizeWidth(distance)`, which nothing in the tree called; `resizeHeight` stays. A plugin or embedder calling it throws. **Opt-out: `view.setWidth(view.width + distance)`.**
- **The alignments display's `height` slot is unset by default.** `LinearAlignmentsDisplay`'s and `LGVSyntenyDisplay`'s `height` is a `maybeNumber` where it was a `number` defaulting to 250, and the track opens at 250 with the pileup shown and at 100 with it hidden. A plugin reading `getConf(display, 'height')` gets `undefined` until a drag, a session or `setShowPileup` writes it. **Opt-out: read `display.configuredHeight`, the slot resolved, or `display.height`, the height drawn.**
- **The Hi-C and LD displays' `legend.show` is unset by default.** `LinearHicDisplay`'s and `LDTrackDisplay`'s `legend` is a `FigureLegend`, whose `show` is a `maybeBoolean` where it was a `boolean` defaulting to `false`: unset keeps the key off on screen and draws it in an SVG export. A plugin reading `getConf(display, ['legend', 'show'])` gets `undefined` until a config, a session or `setShowLegend` writes it. **Opt-out: read `display.showLegend`, the key on screen, or `display.showLegendInExport`, the key in an export.**
- **`getTrackById` resolves an alias.** A track config's `aliases` lists ids it went by before, and `session.getTrackById(id)` returns the renamed track for one, so the config it returns can hold a `trackId` other than the `id` passed. A plugin keying a Map by the id it asked with, or comparing `conf.trackId === id`, misses for an old id, and nothing throws. **Opt-out: key and compare by `conf.trackId`, or translate the id first with `canonicalTrackId(session, id)` from `@jbrowse/core/util/tracks`.**
- **A display opens the feature widget its track type declares.** `TrackType` takes an optional `featureWidget`, and `VariantTrack`, `AlignmentsTrack` and `SyntenyTrack` declare theirs; `BaseDisplay`'s `featureWidgetType` returns the parent track type's declaration when a loaded plugin registers that widget, and `BaseFeatureWidget` otherwise. `LinearVariantDisplay`, `ChordVariantDisplay`, `LinearAlignmentsDisplay`, `LGVSyntenyDisplay` and `ChordSyntenyDisplay` lost their own overrides and answer the same widgets through the track. A plugin display on one of those three tracks that passes `self.featureWidgetType` without overriding it now opens that track's widget where it opened the generic one, and `selectEncodedFeature`'s `self` must carry `featureWidgetType`, which every display does. The breakpoint view's variant overlay and the synteny view's ribbon clicks read the getter too, so an override on a variant-row or `LinearSyntenyDisplay` subclass now redirects those clicks, which were hard-wired. **Opt-out: override `featureWidgetType` on the display.**
- **A display built on `linearBasicDisplayConfigSchemaFactory` admits 10 features/px and describes a feature by its `product`.** `maxFeatureScreenDensity` defaults to 10 top-level features per pixel where it defaulted to 1, so a plugin display whose config extends LinearBasicDisplay's draws, and fetches whole, a window it used to refuse with the "too many features" banner; the byte gate still applies. `FEATURE_DESCRIPTION_FIELD`, the default `labels.description.field`, ends in `getUnbranched(feature,'product')`, so a feature with no note, description or function shows the `product` it or its line of only children carries, where it showed no description. `linearFeatureBaseDisplayConfigSchemaFactory` and `featureGateConfigSchemaFields` keep 1. **Opt-out: state `maxFeatureScreenDensity: { defaultValue: 1 }` in the extending schema, and set `labels.description.field` to `jexl:get(feature,'note') || get(feature,'description') || get(feature,'function')`.**
- **A connection's `tracks` are plain configs.** `BaseConnectionModelFactory`'s `tracks` is a frozen array of track configs where it was an array of config nodes, so `addTrackConf` returns the plain config (or `undefined` for a type with no plugin) and `setTrackConfs` leaves such a track out where it threw. A plugin calling `readConfObject` or `getSnapshot` on an element gets a refusal. A grep of jb2plugins, the `jbrowse-plugin-*` repos, JBrowseR, jbrowse-jupyter, ggjbrowse, jbrowse-demos, Apollo3 and jb2hubs on 2026-11-20 found no connection type and no caller of the three actions; the TrackHubRegistry plugin, outside those, defines one on `BaseConnectionModelFactory` and calls `setTrackConfs`, though its `connect` throws first at a `self.clear()` the base model lacks. **Opt-out: read `trackId` and `type` off the element, and `hydrateTrackConfig` for a slot at its default.**
- **A job card offers Cancel only when its producer can cancel the job.** The Jobs list widget's `cancelCallback` is optional and unset by default, where it defaulted to a no-op: a running job filed with `addJob` and no `cancelCallback` shows no Cancel button where it showed one that did nothing, and a queued job filed with one now shows Cancel. Apollo3's `jbrowse-v5-beta18` branch passes `cancelCallback` on every running job it files, so its cards keep their button. **Opt-out: pass `cancelCallback` to `addJob`.**
- **An internet account's stored credential is tied to its config.** `storeToken` and the OAuth `storeRefreshToken` write `{ token, binding }` JSON under the same keys, where `binding` is the account's config minus `name` and `description` with sorted keys, and `retrieveToken` / `retrieveRefreshToken` return the token only to an account whose binding is identical. A value written straight to `sessionStorage` or `localStorage` under `tokenKey` / `refreshTokenKey`, and every value stored before this release, reads as absent, so the user logs in once more. `getToken` takes `internetAccountPreAuthorization.authInfo.token` only in a worker; on the main thread it reads storage or prompts. Apollo3's `ApolloInternetAccount` calls `retrieveToken` and `storeToken` and inherits the binding; its own `getToken` override still reads the pre-authorization on the main thread. **Opt-out: none; store through `storeToken` (or `bindCredential`) rather than writing the key directly.**
- **An assembly's cytobands hold canonical refNames.** `assembly.cytobands` respells each band's `refName` through the assembly's aliases and casing at load, where it held the name the cytoband file wrote, and `getCytobands` compares the stored name directly. A plugin matching a band against a refName spelled as the file spells it (`1` on an assembly whose canonical name is `chr1`) misses, and nothing throws. **Opt-out: compare against the canonical name (`assembly.getCanonicalRefName`).**
- **`Plugin` lost `uninstall` and `configurationSchemaUnnamespaced`, and `PluginManager` lost `removePlugin` and `pluginConfigurationUnnamespacedSchemas`.** Nothing called `uninstall`; `removePlugin` dropped a plugin from the list and left every element and callback it registered; an unnamespaced schema was merged into the root's slot definitions as if it were one, so its MST type's own keys became slots. A grep of `~/src/jb2plugins` and the plugin store bundles found no plugin using any of them. A plugin calling `removePlugin` throws "not a function"; one still setting the schema adds no slots. **Opt-out: put the slots in `configurationSchema` or `rootConfigurationSchema`.**
- **A plugin loaded by url fails alone.** A throw from its `install()`, from an element-creation callback (the function given to `addViewType`, `addDisplayType`, `addTrackType`, `addAdapterType` and the rest) or from its `configure()` is recorded in `pluginManager.installFailures` and reported on the session, where a throw after `install()` failed the whole app. After a throw in `install()` none of the elements or extension point callbacks it registered remain. After a throw in an element callback, the elements it had already created stay registered and so do the extension point callbacks it registered in `install()`, while its later element callbacks and its `configure()` do not run. A second runtime plugin whose class `name` equals an installed one's, under a definition naming a different plugin, is reported the same way. A plugin the build bundles still throws. `session.addSessionPlugin` replaces an entry for the same plugin where it threw. **Opt-out: none; give each plugin class its own `name`.**
- **A spreadsheet row holds its cells under `cellData`.** `GridRow`, exported from `@jbrowse/plugin-spreadsheet-view` and read off the sheet's `rows`, `gridRows`, `visibleRows` and `sortedRows`, keeps each data column at `row.cellData[name]` where it spread them over the row, so a column named `id`, `feature` or `derived` showed the row's own field. A plugin reading `row[name]` gets `undefined`. The saved snapshot (`rowSet.rows[].cellData`) is unchanged. **Opt-out: read `row.cellData[name]`, or a `SheetColumn`'s `value(row)`.**
- **`@jbrowse/sv-core` no longer exports `BreakpointSplitViewChoiceDialog`.** The entry point re-exported the launch dialog that `launchBreakpointSplitView` loads lazily, so importing any of the package's helpers loaded React components and MUI. A search of the tree found no import of it outside the package. A plugin importing it gets `undefined`. **Opt-out: call `launchBreakpointSplitView`, which opens the same dialog.**
- **`@jbrowse/sv-core`'s `svMateLocus` reads `junctionEnds`, and `makeFeaturePair` is gone.** For a record with a `mate` field (BEDPE, STAR-Fusion) the mate's `pos` is the junction edge, the block's end where its strand or `mateDirection` says it keeps the sequence to its left, where it was the block's start; the circle's chords and the sheet's SV size move to where the split view opens. VCF records are unchanged. `makeFeaturePair` and its `FeatureEnd` and `FeaturePair` types had no caller left outside the package. A plugin importing them gets `undefined`, or fails to compile. **Opt-out: none for the mate position; read `junctionEnds(feature)`, whose `own` and `mate` ends each carry `refName`, `pos` and `keeps`.**
- **`@jbrowse/cigar-utils` reads no MD tag and walks no read sequence.** It lost `cigarToMismatches2`, `mdToMismatches2`, `SEQRET_NUMERIC_DECODER` and `CIGAR_M_EQ_MASK`, and `getMismatches` takes only a CIGAR: a caller passing `md`, `seq`, `ref` or `qual` gets the CIGAR's clips, `X` bases, insertions, deletions and skips, with no SNVs and no inserted bases, and nothing throws. A plugin importing a removed name gets `undefined`. **Opt-out: `forEachCigarMismatch`, or `@gmod/bam`'s `forEachMismatchNumeric` for a read with its sequence.**
- **Hi-C's `MultiRegionContacts` drops `resolution`.** `HicAdapter.getMultiRegionContactRecords` echoed back the binsize it was asked for; a plugin reading `result.resolution` gets `undefined`. **Opt-out: read the `resolution` it passed in the options.**
- **A version-1 PIF row's feature id is `${offset}-${assembly}`**, where it was the two run together, so `1` + `2asm` and `12` + `asm` gave one id. Saved hidden or selected feature ids on a headerless (version-1) PIF track stop matching, and those features show again. **Opt-out: none; rebuild the PIF with `jbrowse make-pif`, whose version-2 ids are unchanged.**
- **A BLAST hit's feature id names its subject side `t`, as a PAF's does.** `BlastTabularAdapter` reads through `PafRecordsAdapter`, so a subject-side id is `0-t-<assembly>` where it was `0-s-<assembly>`. Saved hidden or selected BLAST feature ids on the subject side stop matching, and those features show again. **Opt-out: none.**
