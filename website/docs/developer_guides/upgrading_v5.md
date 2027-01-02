---
title: Upgrading to v5
description: What changed for plugin authors and embedders in JBrowse 2 v5.0.0
guide_category: Plugins
---

Most v4 sessions and configs load in v5, and
[`jbrowse validate`](/docs/cli#jbrowse-validate) names the keys that do not. A
plugin may need changes: names left `@jbrowse/core`, custom renderers are gone,
most state models load later, and extension points register differently.

## For everyone

- **Web**: `jbrowse upgrade` updates an installation in place.
- **A plugin entry with an `integrity` hash**: the plugin's host must send CORS
  headers. A
  [content security policy](/docs/config_guides/deploying#content-security-policy)
  needs `'unsafe-eval'`, and that host in `script-src` and `connect-src`.
- **Desktop**: updates itself.
- **Embedded**: bump `@jbrowse/react-linear-genome-view2`,
  `@jbrowse/react-circular-genome-view2` and `@jbrowse/react-app2` to their v5
  line, then read [Embedded components](#embedded-components). The packages
  without the `2` are deprecated.
- **Track labels** sit above the data, where v4 drew them over it, so each track
  takes more height.
  `configuration.LinearGenomeViewPlugin.trackLabels: "overlapping"` restores
  v4's placement.

## Upgrade a plugin

1. Install the v5 packages and set the dependency ranges as
   [](/docs/developer_guides/simple_plugin#draw-on-a-track-with-v5) describes.
2. Typecheck and build. The errors cover removed subpaths, removed names and
   extension points registered the v4 way.
   [`hostShim`](/docs/developer_guides/imports_and_reexports#checking-imports-against-the-host)
   also fails the build on a name the host lacks.
3. Load the bundle in a v5 JBrowse. Click every menu item and open every panel
   the plugin adds, with the console open.
4. Read [What to check in your own plugin](#what-to-check-in-your-own-plugin)
   for the changes that raise no error.

A plugin rebuilt against v5 needs a host at least as new as the `@jbrowse/core`
it was built with.

## Find your error

<!-- prettier-ignore -->
| What you see | Read |
| --- | --- |
| `state model for display type X is not loaded yet` | [A state model is a lazy loader](#a-state-model-is-a-lazy-loader-so-extending-one-is-asynchronous) |
| `state model for view type X is not loaded yet — use launchView()` | [Opening a view or a track](#opening-a-view-or-a-track-is-asynchronous-too) |
| `This JBrowse does not serve 'X' to plugins` | [The host serves four packages](#the-host-serves-four-jbrowse-packages-to-plugins) |
| `Cannot read properties of undefined`, or `X is not a function` on an import | [Names removed from the re-export ABI](#names-removed-from-the-re-export-abi) |
| `Cannot read properties of undefined` at `getPlugin('X').exports` | [The session and `exports`](#names-removed-from-the-session-and-from-a-plugins-exports) |
| `Cannot find module '@jbrowse/core/...'` in a build | [Subpaths removed](#subpaths-removed-from-jbrowsecore) |
| `addRendererType was removed in JBrowse 5` | [The renderer registry is gone](#the-renderer-registry-is-gone) |
| `RpcMethodType 'X' is not registered` | [Removed RPC methods](#removed-rpc-methods) |
| `this extension point accumulates a list; register with contributeToExtensionPoint` | [Extension points](#extension-points-changed-shape) |
| React error #130, `Element type is invalid`, in the feature widget or About dialog | [Feature and About panels](#feature-and-about-panels) |
| `X is not a function` on `session`, or `'x' in session` turned false | [The session](#names-removed-from-the-session-and-from-a-plugins-exports) |
| `CJS plugins are no longer loaded` | [Other removals](#removals-with-no-replacement) |
| `X ignored unknown key(s)` | [A view reports an unknown key](#a-view-reports-an-unknown-key) |
| `X nests its settings under "init", which is deprecated` | [Every setting goes directly on the view object](#every-setting-goes-directly-on-the-view-object) |
| `createViewState cannot open this session` | [`createViewState` options and timing](#createviewstate-options-and-timing) |
| `Cannot read properties of undefined (reading 'session')` in a component that calls `useCreateViewState` | [`createViewState` options and timing](#createviewstate-options-and-timing) |
| A menu item or panel is missing, with no error | [Display types merged](#display-types-merged), then [What to check](#what-to-check-in-your-own-plugin) |

## A state model is a lazy loader, so extending one is asynchronous

Most view and display types now register a loader, and a session fetches the
model when it first names the type. Until then, reading `stateModel` throws.
Call `extendStateModel`, which applies your function at once when the model is
loaded and otherwise when it arrives:

```diff
-pluggableElement.stateModel = pluggableElement.stateModel.extend(self => ({
-  views: {
-    menuItems() {
-      /* ... */
-    },
-  },
-}))
+pluggableElement.extendStateModel(stateModel =>
+  stateModel.extend(self => ({
+    views: {
+      menuItems() {
+        /* ... */
+      },
+    },
+  })),
+)
```

- **Prefer the typed helpers** where you are editing the code anyway:
  [`extendViewType` and `extendDisplayType`](/docs/developer_guides/extension_points#core-extendpluggableelement),
  or `addViewMenuItems` and `addDisplayMenuItems` for
  [a menu item](/docs/developer_guides/menus#adding-track-context-menu-items).
- **`LinearGenomeView` is registered with its model**, so a bundle tested only
  against it can pass and still throw on a lazy type.
- **The v4 assignment still works inside a `Core-extendPluggableElement`
  callback**, because the point fires once the model has loaded.
- **A `configSchema` changed in that callback has no effect on a lazy type**,
  and raises no error. The host has already read the schema.

### Opening a view or a track is asynchronous too

<!-- prettier-ignore -->
| The v4 call | When the model is not loaded | The v5 call |
| --- | --- | --- |
| `session.addView('DotplotView', snap)` | throws, naming the type | `await session.launchView('DotplotView', snap)` |
| `view.showTrack(trackId)` | returns `undefined`, and the track appears once its model loads | `await view.launchTrack(trackId)` |
| `view.toggleTrack(trackId)` | same as `showTrack` | `await view.launchToggleTrack(trackId)` |
| `pluginManager.getViewType(name).stateModel` | throws, naming the loader | `await pluginManager.getViewType(name).loadStateModel()` |
| `pluginManager.getDisplayType(name).stateModel` | throws, naming the loader | `await pluginManager.getDisplayType(name).loadStateModel()` |

Where you cannot await, test `isStateModelLoaded` on the type first.

## The host serves four `@jbrowse` packages to plugins

The host serves every published subpath of `@jbrowse/core`,
`@jbrowse/display-kit`, `@jbrowse/display-ui` and `@jbrowse/render-core`, where
v4 served a short list of `@jbrowse/core` subpaths. A plugin bundles every other
`@jbrowse` package. [](/docs/developer_guides/imports_and_reexports) has the
table.

- **Import a display mixin from `@jbrowse/display-kit`** and let the build
  externalize it. A bundled second copy of a mixin or a React context does not
  work.
- **A module the host lacks throws at the first read, naming it.** JBrowse Web
  shows one notification and opens the session without the plugin. Rebuild
  against the host's `@jbrowse/core`.
- **A name the host lacks in a module it serves reads as `undefined`**, with no
  error at load.
- **`@jbrowse/display-kit`, `@jbrowse/display-ui` and `@jbrowse/render-core` are
  `@experimental`.** A minor release can rename or remove what they export, so
  expect to rebuild. `@jbrowse/core` has the compatibility promise.

## Names removed from the re-export ABI

Names that `@jbrowse/core` 4.3.0 exported and v5 does not. An already-built
bundle reads one as `undefined` if 4.3.0 served its subpath to runtime plugins
(`util`, `configuration`, `pluggableElementTypes` and the rest of the v4 list).
A name from any other subpath is inlined in the bundle, so it fails at the next
build.

<!-- BEGIN GENERATED ABI_REMOVED_NAMES -->

<!-- prettier-ignore -->
| Removed | Use instead |
| --- | --- |
| `createStopToken` | `new AbortController()` |
| `stopStopToken` | `controller.abort()` |
| `checkStopToken` | `checkAbortSignal(signal)` |
| `checkStopToken2` | `checkAbortSignal(signal)` |
| `createStopTokenChecker` | `createAbortBreakpoint(signal)` |
| `TrackConfigurationReference` | `ConfigurationReference` |
| `DisplayConfigurationReference` | `ConfigurationReference` |
| `assembleLocStringFast` | `assembleLocString` |
| `bpToPxMap` | `bpToPx` |
| `contrastingTextColor` | `makeContrasting` |
| `findLast` | `Array.prototype.findLast` |
| `findLastIndex` | `Array.prototype.findLastIndex` |
| `PopoverPicker`, `ColorPicker` | the default export of `@jbrowse/core/ui/PopoverPicker` for the popover, which takes a required `label` naming what the swatch colors beside `{ color, onChange }`. The default of `@jbrowse/core/ui/ColorPicker`, the popover in 4.3.0, is now the inline panel |
| `dark2`, `ggplot2Colors3`, `ggplot2Colors4`, `ggplot2Colors5`, `ggplot2Colors6`, `set2`, `tableau10` | the same name on `paletteColors`, as `paletteColors.set2` |
| `BaseBlock`, `ContentBlock`, `ElidedBlock`, `InterRegionPaddingBlock` | an object literal: a block is an interface told apart by its `type` |
| `default` | `Assembly` from `@jbrowse/core/assemblyManager`, a plain class. `default` was the model factory of `@jbrowse/core/assemblyManager/assembly` |
| `isESMPluginDefinition`, `isUMDPluginDefinition`, `pluginDescriptionString`, `pluginUrl` | the same names in `@jbrowse/core/pluginDefinitions` |
| `getDefaultValue`, `getPropertyType`, `getSubType`, `getUnionSubTypes`, `resolveLateType` | `@jbrowse/mobx-state-tree`: `getWrappedType` and `unwrapType` see through an optional, a refinement, a snapshotProcessor or a resolved late, `asArrayType` and `asMapType` reach a collection, and `getUnionSubtypes` reaches a union through any of those |
| `abortBreakPoint`, `observeAbortSignal`, `makeAbortableReaction` | an `AbortSignal`, checked with `checkAbortSignal` |
| `renderToStaticMarkup` | a copy in your plugin; the helper rendered through react-dom |
| `RendererType`, `FeatureRendererType`, `BoxRendererType`, `CircularChordRendererType`, `ServerSideRendererType`, `GlyphType`, `getParentRenderProps` | none: the renderer registry is gone, and a display draws its own data |
| `PileupLayout`, `SceneGraph`, `calculateLayoutBounds`, `getLayoutId`, `MultiLayout`, `PrecomputedLayout` | none: layout moved onto the GPU packing path |
| `RetryError`, `isRetryException`, `updateStatus2`, `getProgressDisplayStr`, `getStatsId` | none: the renderers' RPC retry and progress reporting |
| `isConfigurationSlotType` | none: config slots are no longer models of their own |
| `getFileHandleCache`, `setFileHandleCache`, `removeFileHandle`, `cleanupStaleHandles`, `getPendingFileHandleIds`, `setPendingFileHandleIds`, `clearPendingFileHandleIds`, `restorePendingFileHandles` | none: JBrowse Desktop keeps its file handles itself |
| `isCJSPluginDefinition` | none: publish UMD or ESM, since no host loads a CJS bundle |
| `forEachWithStopTokenCheck`, `TextSearchManager`, `isContainedWithin`, `iterMap`, `when`, `blobToDataURL`, `cartesianToPolar`, `degToRad`, `getUriLink`, `defaultStops`, `useDebouncedCallback`, `sampleFeaturesForInterval`, `customAlphabet`, `customRandom`, `random`, `urlAlphabet`, `createCanvas`, `createImageBitmap`, `isImageBitmap`, `collectTransferables`, `isDetachedBuffer`, `matchCSSObject` | none: core has no caller left, so inline what you use |

<!-- END GENERATED ABI_REMOVED_NAMES -->

Two scripts track the plugin store: `scripts/check-published-plugins.ts` reads
what each bundle takes off the host, and `abi-watch.yml` refreshes this table
weekly. A store entry with `jbrowseRange: "*"` is offered to v5 users whatever
its state here.

<!-- BEGIN GENERATED ABI_PLUGIN_BREAKS -->

1 of the 15 plugins in the store break against this build.

<!-- prettier-ignore -->
| Plugin | What breaks |
| --- | --- |
| Apollo | `worker eval: Cannot read properties of undefined (reading 'createElement')` |

<!-- END GENERATED ABI_PLUGIN_BREAKS -->

A `worker eval:` line means the bundle threw while the RPC worker evaluated it.
If a global such as `window` or `document` is missing, the plugin reads the DOM
at module scope, and only the plugin can fix that.

### Subpaths removed from `@jbrowse/core`

An import of one of these fails at your next build. A published bundle inlined
the module and keeps working.

<!-- BEGIN GENERATED ABI_REMOVED_SUBPATHS -->

<!-- prettier-ignore -->
| Removed | Use instead |
| --- | --- |
| `@jbrowse/core/data_adapters/BaseAdapter/BaseOptions` | `BaseOptions` from `@jbrowse/core/data_adapters/BaseAdapter` |
| `@jbrowse/core/pluggableElementTypes/GlyphType` | none: the displays draw their glyphs |
| `@jbrowse/core/pluggableElementTypes/renderers/BoxRendererType` | none, as `RendererType` |
| `@jbrowse/core/pluggableElementTypes/renderers/CircularChordRendererType` | none, as `RendererType` |
| `@jbrowse/core/pluggableElementTypes/renderers/FeatureRendererType` | none, as `RendererType` |
| `@jbrowse/core/pluggableElementTypes/renderers/LayoutSession` | none: it was the box renderer's layout cache |
| `@jbrowse/core/pluggableElementTypes/renderers/RendererType` | none: a display composes `RenderLifecycleMixin` and `DisplayChrome` |
| `@jbrowse/core/pluggableElementTypes/renderers/ServerSideRendererType` | none, as `RendererType` |
| `@jbrowse/core/pluggableElementTypes/renderers/util` | none: helpers of the renderer classes |
| `@jbrowse/core/rpc/coreRpcMethods` | none: core registers these methods itself |
| `@jbrowse/core/rpc/methods/util` | none: helpers of `CoreRender` |
| `@jbrowse/core/ui/ErrorMessage` | `ErrorMessage` from `@jbrowse/core/ui`, the same component as `ErrorBanner` |
| `@jbrowse/core/util/QuickLRU` | the npm package `quick-lru`, as your own dependency |
| `@jbrowse/core/util/compositeMap` | none |
| `@jbrowse/core/util/layouts/BaseLayout` | none: the interface behind `GranularRectLayout`, `MultiLayout` and `PrecomputedLayout`, with the types `SerializedLayout` and `RectTuple` |
| `@jbrowse/core/util/offscreenCanvasUtils` | none: helpers of `renderToAbstractCanvas`, which drew on the server |
| `@jbrowse/core/util/stopToken` | `checkAbortSignal` and `createAbortBreakpoint` from `@jbrowse/core/util/aborting`. A caller holds an `AbortController` and passes its `signal` |

<!-- END GENERATED ABI_REMOVED_SUBPATHS -->

### `@material-ui/*` {#the-material-ui-aliases-are-gone}

`@material-ui/core`, `@material-ui/core/<Component>`,
`@material-ui/core/styles`, `@material-ui/core/utils` and `@material-ui/lab/*`
are no longer served, so a bundle that reads one fails to load. Import
`@mui/material` and rebuild with the current template.

### `mobx-state-tree` {#names-removed-from-mobx-state-tree}

The host serves `@jbrowse/mobx-state-tree` 7.0, also under the name
`mobx-state-tree`, and to user scripts as `jb.mst`.

<!-- prettier-ignore -->
| Removed | Use instead |
| --- | --- |
| `types.lazy`, `extendInstance` | `types.union({ members: () => [...] })`, or a [lazy state model](#a-state-model-is-a-lazy-loader-so-extending-one-is-asynchronous) for a display or a view |
| `types.resilient` | `type.is(snapshot)` before creating |
| `types.custom` | the serialized value in the model, and a getter that builds the object from it |
| `decorate`, `createActionTrackingMiddleware`, `createActionTrackingMiddleware2` | `addMiddleware` |
| `recordActions`, `applyAction` | `onAction` to record, `recordPatches` to record and replay |
| the second argument of a `types.snapshotProcessor`'s `postProcessor` | none; it receives the snapshot alone |

The library's
[upgrade notes](https://github.com/GMOD/mobx-state-tree#upgrading-to-70) have
the rest, including which member a union picks in the RPC worker, where type
checking is off.

## The renderer registry is gone

Core no longer renders on the server. `CoreRender`, `RendererType` and its
subclasses, and `pluginManager.addRendererType` have no replacement of the same
kind: a display draws its own data. Rewrite a custom renderer as a display,
following [](/docs/developer_guides/creating_gpu_display)
(`RenderLifecycleMixin` and `DisplayChrome`).

`addRendererType` throws from the plugin's `install()`, so the plugin does not
load and the session opens without it. A display's `renderProps()`,
`rendererTypeName` and `renderDelay` are not read any more.

### Removed RPC methods

`rpcManager.call(sessionId, name, args)` with one of these names throws
`RpcMethodType 'X' is not registered`, followed by the names this build does
register.

<!-- prettier-ignore -->
| Removed | Use instead |
| --- | --- |
| `CoreRender`, `ComparativeRender` | none; the display draws |
| `CoreGetFeatureDetails`, `MultiVariantGetFeatureDetails` | `GetBasicFeatureDetails`, or `fetchAdapterRecordById` from `@jbrowse/core/util` in a display: one record by id, looked up in the `region` you pass |
| `CoreGetFeatureDensityStats` | none; the density estimate is gone |
| `WiggleGetGlobalQuantitativeStats`, `WiggleGetMultiRegionQuantitativeStats` | `RenderMultiWiggleData` returns the score arrays of each region, and the display computes the domain from them |
| `MultiWiggleGetSources` | `RenderMultiWiggleData`, whose payload lists the sources of each region |
| `MultiVariantGetSources` | `MultiSampleVariantGetSources` |
| `MultiVariantGetGenotypeMatrix`, `MultiWiggleGetScoreMatrix` | none; both fed the cluster dialog's R script, which is gone |
| `MultiVariantClusterGenotypeMatrix` | `MultiSampleVariantClusterGenotypeMatrix` |
| `MultiVariantGetSimplifiedFeatures`, `PileupGetVisibleModifications` | none |
| `RenderLinearReadArcsDisplay`, `RenderLinearReadCloudDisplay` | none; `LinearAlignmentsDisplay` draws both |
| `BreakpointGetFeatures` | each panel display's `junctionRecords` |

### Removed adapter methods

- `getRegionQuantitativeStats` and `getMultiRegionQuantitativeStats` left
  `BaseFeatureDataAdapter`. `scoresToStats` from `@jbrowse/core/util/stats`
  computes the same from an adapter's `getFeatures`.
- `setSequenceAdapterConfig` is gone. The constructor's fourth argument sets
  `sequenceAdapterConfig`, which is read-only.
- `opts.stopToken` is `opts.signal`, an `AbortSignal`, in adapter options and
  RPC arguments. Pass it as the second argument of `ObservableCreate`. The old
  name reads `undefined`, so a fetch stops being cancelled, with no error.

## Extension points changed shape

A point that accumulates a list is registered with `contributeToExtensionPoint`.
The callback takes the props and returns only its own entries, or `undefined`
for none:

```diff
-pluginManager.addToExtensionPoint(
-  'TrackSelector-multiTrackMenuItems',
-  items => [
-    ...items,
-    { label: 'Merge', onClick: model => merge(model.selection) },
-  ],
-)
+pluginManager.contributeToExtensionPoint(
+  'TrackSelector-multiTrackMenuItems',
+  ({ model }) => ({ label: 'Merge', onClick: () => merge(model.selection) }),
+)
```

- **The v4 registration still runs in an already-built bundle.** Rebuilding it
  is a type error that names the method to use, unless the call writes out a
  type argument (`addToExtensionPoint<T>(...)`), which skips the check.
- **A `TrackSelector-multiTrackMenuItems` item's `onClick` gets no argument.**
  v4 passed it the track selector's model, which is now the `model` prop.
- **`LinearGenomeView-searchResultSelected` and
  `Core-handleUnrecognizedAssembly`** only notify, so register with
  `listenToExtensionPoint`, whose callback returns nothing.

<!-- prettier-ignore -->
| To | Call |
| --- | --- |
| add an item to a track's menu | `addExtraTrackMenuItems` |
| add an overlay element to a view | `addExtensionElement` |
| wrap or replace one component: `Core-replaceWidget`, `Core-replaceAbout`, a desktop start-screen panel | [`wrapComponent`](/docs/developer_guides/extension_points#wrapcomponent-the-one-way-to-fill-a-slot), from `@jbrowse/core/ui` |
| limit a wrapper or a panel to some tracks | [`matchesTrackSelector`](/docs/developer_guides/extension_points#matchestrackselector-which-tracks-a-contribution-is-for), from `@jbrowse/core/ui` |

### Feature and About panels

`Core-extraFeaturePanel` and `Core-extraAboutPanel` take a React component,
which draws its own card. In v4 the callback returned a `{ name, Component }`
descriptor and core drew the card. A v4 bundle that returns the descriptor makes
React throw error #130 ("Element type is invalid").

```diff
-pluginManager.addToExtensionPoint('Core-extraFeaturePanel', () => ({
-  name: 'Score',
-  Component: ScorePanel,
-}))
+pluginManager.contributeToExtensionPoint(
+  'Core-extraFeaturePanel',
+  () => ScorePanel, // renders <BaseCard title="Score"> itself
+)
```

A feature panel receives
[`FeaturePanelProps`](/docs/developer_guides/extension_points#core-extrafeaturepanel),
which adds `unformatted` and `depth` and has no `session`; use
`getSession(model)`.

### Points that no longer fire

A callback on one of these is never called, and nothing reports it:

<!-- prettier-ignore -->
| v4 | v5 |
| --- | --- |
| `DotplotView-ImportFormSyntenyOptions`, `LinearSyntenyView-ImportFormSyntenyOptions` | [`SyntenyImportForm-Options`](/docs/developer_guides/extension_points#syntenyimportform-options), fired by every synteny import form. Its props name the row pair `rowIndex`, which was `selectedRow` |
| `Core-customizeAbout` | the [`formatAbout`](/docs/config/formatabout/) slot to reshape the fields, or [`Core-replaceAbout`](/docs/developer_guides/extension_points#core-replaceabout) to wrap the dialog body |

## Names removed from the session and from a plugin's `exports`

A plugin reaches both of these at run time, so no build reports a missing one.

<!-- prettier-ignore -->
| v4 | v5 |
| --- | --- |
| `session.addTrackConf(conf)` | `session.addSessionTrackConf(conf)` for a track your plugin adds for one user, or `session.publishTrackConf(conf)` where an admin adds it for the whole site. The old name is a deprecated alias of the first, so it no longer writes to `config.json` |
| the `SessionWithAddTracks` type | `SessionWithAddSessionTrack`, also from `@jbrowse/core/util`. The `isSessionWithAddTracks` guard still works and is deprecated for `isSessionWithAddSessionTrack` |
| `session.getReferring(conf)` | `session.getReferring(trackId)`. Passed the config object it returns `[]` with no error, so the caller concludes that no view shows the track |
| `session.removeReferring` | none |
| `session.prepareToBreakConnection` | `session.teardownConnection(conf)`, which closes the connection's tracks without a confirmation. `breakConnection` leaves them open |
| `session.hasWidget(widget)` | `session.activeWidgets.has(widget.id)` |
| `view.addToHighlights`, `view.setHighlight` | `session.addHighlight`, `session.setHighlights` |
| `view.removeHighlight`, `view.updateHighlight` | `session.removeHighlight`, `session.updateHighlight` |
| `view.highlight` | `view.highlights`, a read-only getter over `session.highlights` |
| `isSessionWithDialogs`, `SessionWithDialogs`, `SessionWithDialogsType` | none; every session has `queueDialog` and `removeActiveDialog` |
| `DialogQueueSessionMixin` | `BaseSessionModel`, which declares those members, `DialogComponent` and `DialogProps` |
| `TracksManagerSessionMixin`, `SessionWithTracks`, `SessionWithTracksType` | `SessionTracksManagerSessionMixin`, `SessionWithSessionTracks`, `SessionWithSessionTracksType` |

The last three rows are exports of `@jbrowse/product-core`, whose `Session`
barrel now lists its names one by one. A name it omits is gone from the package
even where a module still declares it.

`pluginManager.getPlugin('X').exports` is `undefined` on every plugin.
`AuthenticationPlugin`, `DataManagementPlugin`, `LinearGenomeViewPlugin` and
`WigglePlugin` had one in v4:

<!-- prettier-ignore -->
| v4 `exports` member | v5 |
| --- | --- |
| the base linear display's config schema | the default export of `@jbrowse/display-kit/configSchema`, which the host serves |
| `BaseLinearDisplay`, `BaseLinearDisplayComponent` | the mixins of `@jbrowse/display-kit`; see [](/docs/developer_guides/creating_display#display-foundations). Composing the old one throws during `install`, so the track type never registers. `DisplayMessageComponent` on `BaseDisplayModel` went too |
| `SearchBox`, `ZoomControls`, `AssemblyManager` | none served by the host |

Two types left `@jbrowse/plugin-linear-genome-view`, which breaks a build:
`LayoutRecord`, which `@jbrowse/plugin-breakpoint-split-view` still exports,
with its `LayoutFeatureMetadata` variant, and `Layout`.

## Display types merged

A saved config or session naming an old type loads as the new one, with its
settings migrated. Code that matches the old name, or extends the old class,
stops applying and raises no error.

<!-- prettier-ignore -->
| The v4 display | Now |
| --- | --- |
| `LinearPileupDisplay`, `LinearSNPCoverageDisplay`, `LinearReadArcsDisplay`, `LinearReadCloudDisplay` | `LinearAlignmentsDisplay` |
| `LinearFeatureDisplay` | `LinearBasicDisplay` |
| `MultiLinearVariantDisplay`, `LinearVariantMatrixDisplay` | `LinearVariantDisplay`. Its `drawsGenotypeRows` is true where it draws samples; the v4 feature display's members are not on it |
| `MultiLinearWiggleDisplay` | `LinearWiggleDisplay`, with `rows: 'source'` for a row per source and `rows: ''` for one shared plot |
| `LinearGCContentDisplay`, `LinearGCContentTrackDisplay` | `LinearWiggleDisplay` |
| `LinearArcDisplay`, `LinearPairedArcDisplay` | `LinearMarkDisplay`, with `link` marks |

```diff
-if (element.name === 'MultiLinearVariantDisplay') {
-  element.stateModel = addMyItems(element.stateModel)
-}
+extendDisplayType(pluginManager, 'LinearVariantDisplay', addMyItems)
```

- **`MultiQuantitativeTrack` stays**, and its display defaults to
  `rows: 'source'`, `mark.extent: 'none'` and `height: 200`, so a track with no
  display settings opens as a stack of rows.
- **To retire a display type of your own**, list the old name in the new
  `DisplayType`'s
  [`retiredTypes`](/docs/developer_guides/extension_points#core-preprocesstrackconfig).
- **No longer registered, with no migration**: `SNPCoverageAdapter`,
  `LinearComparativeDisplay`, `BasicTrack` and `LinearBareDisplay`.

### `PairwiseIndexedPAFAdapter` is `PIFAdapter`

A config with the old name loads as the new one. A plugin that imports the class
or matches the name needs the new one. `PIFAdapter` and `PAFAdapter` read
sequence names by their PanSN prefix (`sample#haplotype#contig`) when the config
lists three or more assemblies or sets `assemblyNameToPanSN`. Two assemblies and
no mapping read by column, as in v4.

## Config slots moved

A v4 `config.json` or session converts as it loads, and
[](/docs/config_guides/v4_config_migration) lists every key. Plugin code does
not: a `getConf` or a write by the v4 name has to change, as does a check on a
saved snapshot.

```diff
-getConf(self, 'color1')
+getConf(self, ['encoding', 'color', 'value'])

-self.configuration.height.set(150)
+setConf(self, 'height', 150)
```

A slot cannot have `defaultValue: null`, which throws as the schema is defined
and so stops the whole plugin from loading. Use a `maybe` type, as `maybeFrozen`
for `frozen`, with `defaultValue: undefined`.

A slot is no longer an MST node with a `set` method. `setConf`, from
`@jbrowse/core/configuration`, checks the slot name as `getConf` does.

### The value scale is one `encoding.y` object

The wiggle and mark displays (Manhattan is one of the latter) hold their value
axis at [`encoding.y`](/docs/config/ychannel). The coverage band of the
alignments, LGVSynteny and MAF displays holds it at `coverage.encoding.y`.

<!-- prettier-ignore -->
| v4 slot | v5, under `encoding.y` |
| --- | --- |
| `scaleType` | `scale.type` |
| `minScore`, `maxScore` | `scale.domainMin`, `scale.domainMax`. Unset means autoscale; the `Number.MIN_VALUE` and `Number.MAX_VALUE` sentinels are gone |
| `autoscale: 'localpercentile'` | `scale.fenceQuantile: 0.99` |
| any other `autoscale` | `scale.fenceQuantile: 1`, the extremes |
| `displayCrossHatches` | `axis.grid` |
| `minimalTicks`, `numStdDev`, `inverted` | none |

### The wiggle plot

<!-- prettier-ignore -->
| v4 | v5 |
| --- | --- |
| `defaultRendering: 'xyplot'`, `'density'`, `'line'` | `mark: 'bar'`, `'rect'`, `'line'` |
| `defaultRendering: 'multirowxy'`, `'multirowdensity'`, `'multirowline'` on `MultiLinearWiggleDisplay` | the same three marks, with `rows: 'source'` |
| `defaultRendering: 'xyplot'`, `'multiline'` on `MultiLinearWiggleDisplay` | `mark: 'bar'`, `'line'`, with `rows: ''` |
| `summaryScoreMode: 'avg'`, `'min'`, `'max'` | `encoding.y.field: 'score'`, `'minScore'`, `'maxScore'`, with `mark.extent: 'none'` |
| `summaryScoreMode: 'whiskers'` | `encoding.y.field: 'score'` with `mark.extent: 'min-max'` |
| `posColor`, `negColor` | `encoding.color: { scale: { range: [neg, pos] } }` |
| a `jexl:` callback in `color`, `posColor` or `negColor`, which does not migrate | `encoding.color: { scale: { type: 'threshold', domain: [5], range: ['blue', 'red'] } }` for a color by score. The track opens in its default color, and the console names it |
| `bicolorPivotValue: p`, which does not migrate | `origin: p`, where the two colors split and the bars start |
| `setPosColor`, `setNegColor`, `setColor` | `applyPlot({ encoding: { color } })` |

[](/docs/config/wigglecolor) lists the color's members.

### Hi-C and LD colors

On `LinearHicDisplay` and `LDTrackDisplay`:

<!-- prettier-ignore -->
| v4 | v5 |
| --- | --- |
| Hi-C `colorScheme: 'fall'` | `encoding.color: { scale: { scheme: 'fall' } }` |
| Hi-C `useLogScale: true` | `encoding.color: { scale: { type: 'symlog' } }` |
| Hi-C `setUseLogScale(flag)` | `setLogScale(flag)` |
| Hi-C `setResolution(multiplier)` | `setBinSize(binSize)`. `setResolution(steps)` now takes steps finer than the zoom's pick |
| LD `ldMetric: 'dprime'` | `encoding.color: { field: 'dprime' }`; the other field is `r2` |
| LD `colorScheme`, which does not migrate | `encoding.color: { scale: { scheme } }`. Unset is reds for r² and blues for D', as in v4 |
| LD `ldMetric` and `setLDMetric` on the model | `colorField` and `colorByField` |

[](/docs/config/hiccolor) and [](/docs/config/ldcolor) list the members.

### A row display's arrangement is `rows`

The wiggle, variant, MAF, mark and multi-row feature displays keep their row
order, labels, colors and clustering in [`rows`](/docs/config/rows), a config
slot. An edit is therefore one per track, shared by every view of it, and undo
and reset apply to it.

<!-- prettier-ignore -->
| v4 display member | v5 |
| --- | --- |
| `layout` | `rows.sort` for the order, `rows.labels` and `rows.colors` |
| `clusterTree` | `rows.tree`, a newick string or `{ newick, provenance }` |
| `subtreeFilter` | `rows.kept`. On the variant display a list that names no current row shows none, with a notice |
| `showTree` | [`rows.axis.tree`](/docs/config/rowaxis) |
| `treeAreaWidth` | `rows.axis.width` |
| `showSidebarLabels` | `rows.axis.labels` |
| `sources`, the rows as drawn | `drawnRows`; `display.sources` is `undefined` |
| variant `colorBy` | `rows.color`, a field or `{ field, scale: { domain, range } }`. A row named in `rows.colors` keeps that color |
| variant `renderingMode: 'phased'` or `'alleleCount'` | `rows.field: 'haplotype'` or `'sample'` in a config, `display.rowsField` in code |
| variant `setPhasedMode` | `setRowsField('haplotype')` or `setRowsField('sample')` |

- A haplotype row is named `<sample> HP1`, `<sample> HP2`, counting from 1, and
  a sample's name in `rows` stands for all of its haplotypes.
- The colors in a v4 variant `layout` are dropped, since v4 copied them from the
  `colorBy` palette.
- A session saved with jbrowse-plugin-mafviewer opens with its `subtreeFilter`
  and `treeAreaWidth` moved the same way.
- `rows.axis.grid` draws lines between rows, `encoding.y.axis.grid` draws value
  gridlines, and a view's `axis.grid` draws ruler gridlines.

## Views

### Parts turn off through `show`

A snapshot, a spec or an `addView` call in the v4 spelling converts:
`hideHeader: true` becomes `header: { show: false }`. Code that reads
`hideHeader` off a snapshot or a saved session finds `header.show` instead. On a
live linear genome view:

<!-- prettier-ignore -->
| v4 member | v5 |
| --- | --- |
| `hideHeader`, `hideHeaderOverview`, `hideNoTracksActive`, `showCenterLine`, `showTrackOutlines`, and their setters | unchanged |
| `showCytobands`, whether the bands draw | `effectiveShowCytobands`. `showCytobands` is now the setting |
| `showCytobandsSetting` | `showCytobands` |
| `showGridlines`, `setShowGridlines` | `axisGrid`, `setAxisGrid` |
| `colorByCDS`, `setColorByCDS` | the `translation.frame` setting, `setTranslationFrame` |
| `visibleRegions` with `offsetPx`, `widthPx` or `displayedRegionIndex` | `visibleBlocks` for screen positions in fractional bp, or `dynamicBlocks.contentBlocks` for v4's blocks. `visibleRegions` is now `{ assemblyName, refName, start, end }` in whole bases, and a missing field draws at NaN |
| `navToSearchString({ input, assembly })` | `navToLocString(input, assemblyName)` |
| `setInit(init)`, on the other views too | `setLaunch(launch)`, with the same keys |
| `HeaderComponent`, `MiniControlsComponent`, overridden to change or hide them | none. An override is never called and nothing reports it. `header: { show: false }` on the view hides the header |

The other views:

- **Circular view**: `hideVerticalResizeHandle`, `hideTrackSelectorButton` and
  `disableImportForm` read `undefined`. Use `showResizeHandle`,
  `showTrackSelectorButton` and `offersImportForm`.
- **Spreadsheet view**: `hideVerticalResizeHandle` is `showResizeHandle`.
- **Breakpoint split view**: `showHeader` and `setShowHeader` are unchanged, but
  the view shows its header unless the snapshot has `header: { show: false }`.
  v4 hid it unless `showHeader` was on.

### The LGV viewport is a stored bp window

A linear genome view saves `windowStartBp` and `windowWidthBp`, counted along
its `displayedRegions` laid end to end, so a session reopens on the region its
author framed at any window width.

- `offsetPx` and `bpPerPx` are derived getters under the same names, and
  `scrollTo`, `setNewView` and `moveTo` keep their signatures.
- A snapshot or URL with `bpPerPx` and `offsetPx` still loads as it did in v4.
- `zoomTo(bpPerPx, offset)` lost its third parameter, `centerAtOffset`, so a
  call that passed `true` no longer centers the view on the offset.
- **To frame a region, say it in bp**, with no view width to invent:

```diff
-view.setNewView(refLen / view.width, 0)
+view.setWindow(refLen, 0) // windowWidthBp, windowStartBp
```

A snapshot does the same with `windowWidthBp: refLen`.

### Every setting goes directly on the view object

A view's settings go on the view object in a `defaultSession`, a
`?session=spec-` URL, `addView` and an embedded view alike:

```json
{
  "type": "LinearGenomeView",
  "assembly": "hg38",
  "loc": "chr1:1-100000",
  "tracks": ["genes"]
}
```

- **`init` is deprecated.** v4's `defaultSession` nested these keys under it. v5
  unwraps it and prints
  `LinearGenomeView nests its settings under "init", which is deprecated: write every setting directly on the view object.`
  `jbrowse validate` warns too. Expect it to be read in v5 and not after.
- **Where a key is written both ways, the one on the view wins**, so you can
  migrate one key at a time.
- **`BreakpointSplitView`**: write the panels its `init` array held as `views`.
- **`LinearSyntenyView`**: a session from before synteny levels, with built
  tracks in a top-level `tracks` array, loads them as
  `levels: [{ "tracks": [...] }]`.

### A view reports an unknown key

v4 dropped an undeclared key on a view and drew the default. v5 keeps the key
and names it once in the console. A `?session=spec-` URL also shows an error
notification:

```text
LinearGenomeView ignored unknown key(s): asembly
```

A view whose only key is a typo opens on its import form.

## Sessions and highlights

- **Highlights replace bookmarks.** The session has one list,
  `session.highlights`, drawn by every view on a matching assembly. A v4 view's
  `highlight` list loads onto it.
- **Bookmarks in localStorage, and the `sharedBookmarks` in a v4 share link, are
  not read.** Users bring them over by exporting them from v4, or from the
  browser's storage after the upgrade
  ([how](/docs/user_guides/highlights#bringing-over-bookmarks-from-jbrowse-4)).
- **A dismissed highlight band reappears.** Visibility is now per session, and
  `highlightsVisible`, `labelsVisible` and `bookmarkHighlightsVisible` are
  dropped on load. Turn the bands off again with **Show highlights in all
  views**, or `highlightBands: { show: false }` on the session.
- **A v4 feature track's menu toggles** (labels, descriptions, subfeature
  labels, gene glyph, chevrons) apply to that track in every view. A session
  with two views of one track, only one with labels off, opens with labels off
  in both.
- **The workspace is always on.** `useWorkspaces` is gone, and
  `setUseWorkspaces` does nothing. A session saved with `useWorkspaces: false`
  opens as the stack it showed.

## Data files and connections

### A non-coding BED12 parses as a transcript

Every 12-column BED feature with `thickStart == thickEnd` (an lncRNA, a spliced
EST, any alignment with no CDS) now has type `transcript` and `exon` children.
v4 gave it no `type`, and `block` children.

- The `geneLike` filter field counts it as a gene, and the feature details omit
  the six columns it was built from (`thickStart`, `thickEnd`, `blockCount`,
  `blockSizes`, `blockStarts`, `chromStarts`).
- UCSC `est`, `intronEst`, `mrna` and `xenoMrna` tracks are affected too, since
  BED12 has no column that separates a spliced EST from an lncRNA. No coding
  claim is made: HGVS stays `n.`, and no protein is offered. The drawing is
  unchanged.
- If the blocks are not exons, set `geneHeuristic: { enabled: false }` on the
  adapter, which v4 spelt `disableGeneHeuristic: true`.

### A narrowPeak or broadPeak names its columns

On a file ending in `.narrowPeak` or `.broadPeak`, gzipped or not, the columns
v4 reported as text are numbers with names:

<!-- prettier-ignore -->
| v4 | v5 |
| --- | --- |
| `field6` | `signalValue` |
| `field7` | `pValue` |
| `field8` | `qValue` |
| `field9` | `peak`, absent from a broadPeak |

Change a `scoreColumn: 'field6'` or a jexl `feature.field8` to match. Columns
past the tenth stay `field10` and up, and a track with `columnNames` or
`autoSql` keeps its names.

### A BED row's `.` is missing, and its unnamed columns are kept

- A `.` in the name or score of a BED with fewer than 12 columns leaves the
  attribute unset, as it does in a BED12. v4 read it as text and drew the label
  `.`. A jexl test of `feature.name == '.'` becomes a test for no name.
- Columns past the last one a header, `columnNames` or `autoSql` names are
  attributes called by number, `field6` for the seventh. v4 dropped them. A
  ninth column holding an `R,G,B` color now colors the feature.

### A UCSC hub track's stanza is under `metadata.ucsc`

The trackDb stanza (`type`, `visibility`, `parent`, `bigDataUrl` ...) moved from
`metadata` to `metadata.ucsc`, so a jexl filter or a column config reading
`metadata.<stanza key>` needs `metadata.ucsc.<stanza key>`. Each `subGroups`
entry is a top-level metadata key (`{ "Cell Line": "K562" }`). Track ids are
unchanged.

### An internet account's `domains` matches a whole host

v4 looked for each `domains` entry anywhere in the URL. v5 matches a whole host
or a path, so write `dropbox.com` for `dropbox`. A location's
`internetAccountId` no longer overrides `domains`: add the host of every file
the account opens. Both stop a crafted `sessionTracks` link from sending a
user's token to another server. [](/docs/config_guides/authentication) has the
rules.

## Embedded components

The v5 packages need React 19. v4 also ran on React 18.

### `createViewState` has no `onChange`

v5 ignores the option, with a console warning. To follow where the view is, use
`onLocationChange`. To save the user's layout, use `onSessionChange` on the
component or its `create*` function, which passes a session snapshot after each
change a saved session keeps. To keep the patches, subscribe yourself:

```js
import { onPatch } from '@jbrowse/mobx-state-tree'

const dispose = onPatch(state, (patch, reversePatch) => {
  /* ... */
})
```

### `setMenus` is gone

`viewState.setMenus([])` emptied the app's menu bar in v4, and does not exist in
v5. A call guarded by `typeof viewState.setMenus === 'function'` does nothing,
so the menus come back. Pass `menuBar: { show: false }` to `<JBrowse>`,
`createApp` or `createViewState`, which leaves out the whole bar.

### `createViewState` options and timing

- **Circular**: `createViewState` is async. `createViewStateAsync` is the same
  function.
- **Linear and app**: `createViewState` stays synchronous, and
  `createViewStateAsync` is new.
- **A session that lists a track's `displays`**, as the v4 examples'
  `defaultSession` did, or a view such as the dotplot, loads code on demand. The
  synchronous `createViewState` throws on one. Call
  `await createViewStateAsync(options)` with the same options, or
  `useCreateViewState(options)` in a React component.
- **`useCreateViewState`** returns `undefined` until the view is built. The
  components draw nothing until then, so
  `<JBrowseLinearGenomeView viewState={state} />` needs no change. Code of your
  own that reads `state.session` does: write `state?.session`.
- **`view`** is a new option on the linear and circular packages:
  `createViewState({ assembly, tracks, view: { loc } })`. The linear view's
  `location` and `highlight` options still work.

### An embedded view's track catalog is plain configs

`session.tracks` in `@jbrowse/react-linear-genome-view2` and
`@jbrowse/react-circular-genome-view2` holds each config as written
(`TrackConfigEntry[]`), as JBrowse Web's does. `readConfObject` on an entry is a
compile error, and at run time it returns `undefined` for a slot the config
omits.

<!-- prettier-ignore -->
| To read | Use |
| --- | --- |
| `trackId`, `type` | the entry itself |
| the assemblies | `getConfAssemblyNamesOrNone(entry)`, `[]` where the entry omits them |
| any other slot, with its default or a `jexl:` callback | `hydrateTrackConfig` from `@jbrowse/core/configuration` |

- `getTrackById`, the track selector's `selection` and the `config` handed to
  `Core-extraTrackMenuItems` are `AnyTrackConfig`: an entry, or the live node of
  a sequence track or a connection's track.
- `getTrackById` also resolves a track's `aliases`, so compare against the
  `trackId` it returns.
- An edit to a shown track is kept in the session's `trackConfigDeltas`, so it
  survives a session snapshot.

### Packages no longer published

These v4 packages have no v5 release, and `@next` of one installs an old v5
beta:

<!-- prettier-ignore -->
| v4 package | In v5 |
| --- | --- |
| `@jbrowse/embedded-core` | `@jbrowse/product-core`, which exports `ModalWidget` and `EmbeddedViewContainer` |
| `@jbrowse/web-core` | `@jbrowse/app-core`, which exports `BaseWebSession` and `WebSessionConnectionsMixin` |
| `@jbrowse/text-indexing` | `@jbrowse/text-indexing-core` for `indexGff3`, `indexVcf` and the other parsers, with `writeTrixIndex` to write the index; `indexTracks` has no replacement |
| `@jbrowse/plugin-text-indexing` | none; its RPC method is part of JBrowse Desktop |
| `@jbrowse/plugin-jobs-management` | `AppWidgetsPlugin` from `@jbrowse/app-core`, which registers `JobsListWidget` |
| `@jbrowse/plugin-menus` | `AppWidgetsPlugin` for the About, Help and import session widgets, and `aboutMenuItem`, `helpMenuItem` and `importSessionMenuItem` from `@jbrowse/app-core` for their menu items; the session manager is part of JBrowse Web |
| `@jbrowse/plugin-grid-bookmark` | `AppWidgetsPlugin` for the highlight list, whose entries are `session.highlights` |
| `@jbrowse/plugin-canvas` | `@jbrowse/plugin-features` |
| `@jbrowse/plugin-arc`, `@jbrowse/plugin-lollipop` | `LinearMarkDisplay` in `@jbrowse/plugin-marks`; see [Other removals](#removals-with-no-replacement) |

### `@jbrowse/plugin-canvas` is `@jbrowse/plugin-features`

The plugin that provides `FeatureTrack` and `LinearBasicDisplay` registers as
`FeaturesPlugin`:

```diff
-pluginManager.hasPlugin('CanvasPlugin')
+pluginManager.hasPlugin('FeaturesPlugin')
```

## Other removals {#removals-with-no-replacement}

<!-- prettier-ignore -->
| Removed | What to do |
| --- | --- |
| a plugin entry's `cjsUrl` | Point it at `umdUrl` or `esmUrl`. The entry fails to load, naming the plugin |
| the `lollipop` plugin and `LinearLollipopDisplay` | The display is dropped with a console warning and the track opens on its default. `LinearMarkDisplay` draws a [lollipop plot](/docs/tutorials/tcga_cohort_mutations#count-the-tumors-per-mutation-as-a-lollipop) |
| the `arc` plugin, and its jexl functions `logThickness` and `defaultPairedArcColor` | `LinearArcDisplay` and `LinearPairedArcDisplay` migrate to `LinearMarkDisplay` |
| dockview: `DockviewLayout`, `DockviewContext`, `JBrowseViewTab`, `JBrowseViewPanel`, both header-action components and the `dockview-react` dependency | The layout is a MobX-state-tree model. A session with `dockviewLayout` or `panelViewAssignments` keeps every view and loses the arrangement |
| `textSearchManager` and `assembly` passed to `fetchResults` of `@jbrowse/plugin-linear-genome-view` | Pass `session` and `assemblyName`. A v4 call throws on `session.assemblyManager` |
| `@jbrowse/react-app2/esm/workerPolyfill` and `@jbrowse/react-linear-genome-view2/esm/workerPolyfill` | Delete the import. The package's `esm/rpcWorker` needs no polyfill |
| `getPortableSettings` on a display | Nothing calls it, so a display-type switch keeps no settings. Pass them as `replaceDisplay`'s third argument, or call `applyDisplaySettings` |
| `CircularView.resizeWidth`, `SpreadsheetView.resizeWidth` | Call `setWidth` |
| the breakpoint split view's `matchedTrackFeatures` and `setMatchedTrackFeatures` | A plugin display on a `VariantTrack` draws curves by offering `junctionRecords` (`JunctionSource` in `@jbrowse/core/util/svAlt`) |
| the breakpoint split view's `interactiveOverlay` and `setInteractiveOverlay` | The curves always take a hover and a click |
| the dotplot's `squareViewProportional` | **Square view** puts both axes on the same bp per pixel |
| `LDDisplay`, the LD heatmap of a `VariantTrack` | The track opens on its default display, with a console warning. An [`LDTrack`](/docs/config/ldtrack) draws LD from a precomputed file ([tutorial](/docs/tutorials/ld_human)) |
| the LD display's `showRecombination` | It plotted `1 - r2` between adjacent SNPs, which is not a recombination rate |
| `textSearchAdapterId` on a text search adapter | A config with the key loads and ignores it |
| `validateWithHEAD` on an internet account | A config with the slot loads and ignores it. No request is sent to check a login before it is used |
| `GoogleDriveOAuthInternetAccount`, `DropboxOAuthInternetAccount` | A config naming one opens without it, with a console warning. Open the files from the folder the provider's app syncs, or [add the account in a plugin](/docs/developer_guides/pluggable_elements#other-elements-in-the-tree) |
| `_lineHash` on GFF3 feature data | The adapter makes a stable id. `@gmod/gff-nostream` returns `{ feature, record }` pairs from `parseRecordsLazy` |

## What to check in your own plugin

These changes raise no compile error and no message at load. The first list is
code to change, the second is behavior that differs.

<!-- prettier-ignore -->
| If your code | Then |
| --- | --- |
| calls `getSnapshot`, `getParent` or `isAlive` on `session.assemblyManager` or an assembly | They are plain MobX objects and the call throws. Read the assembly's `configuration` |
| reads `assemblyManager.assemblyNameMap` | `assemblyManager.get(name)`, or `has(name)` for presence |
| calls `readConfObject` or `getSnapshot` on a connection's `tracks` | They are plain configs. Read `trackId` and `type`, or call `hydrateTrackConfig`. `addTrackConf` returns the plain config or `undefined` |
| compares `session.selection.id()` with a feature | A feature id is unique within its track only. Use `display.selectedFeatureId` or `selectedFeatureIdFor(session, trackId)` |
| calls `setSelection(feature)` | `setSelection(feature, trackId)`; without a trackId nothing highlights. `openFeatureWidget` takes `sourceTrackId` |
| calls `deserializeArguments` in an RPC method's `execute` | Drop the call. The base `invoke` makes it, so yours runs twice |
| compares an RPC method's `args.sessionId`, or calls `getAdapter` under `rpcSessionId` | The id is the driver's, `rpc<N>:<id>`. Go through `rpcManager.call` |
| sets `rpcDriverName`, or uses `effectiveRpcDriverName`, `setRpcDriverName` or `parentDisplay` | Removed, with the driver-factory API. A call cannot be pinned to a driver |
| passes a `SerializableFilterChain` as `filters` to a variant RPC | It filters nothing. Pass `FieldPredicate[]` |
| calls `setJexlFilters` or reads `activeFilters` on a feature or variant display | `setFilter`, and `configuredJexlFilters(display)` from `@jbrowse/core/util/jexlFilters` |
| declares a display `filter` slot | `fieldPredicateList({ expressions: true })` offers **Filter by...**; without `expressions` the list refuses a `jexl:` entry |
| reads the `height` slot of an alignments or synteny display | It is unset by default. Read `display.configuredHeight`, or `display.height` as drawn |
| reads cells off a spreadsheet row | `row.cellData[name]` |
| compares a cytoband's refName | Bands hold canonical names. Compare with `assembly.getCanonicalRefName` |
| declares `configurationSchemaUnnamespaced`, or reads `pluginConfigurationUnnamespacedSchemas` | `configurationSchema` or `rootConfigurationSchema` |
| imports `MismatchParser` from the alignments plugin | `@jbrowse/cigar-utils` |
| imports `BreakpointSplitViewChoiceDialog` or `singleLevelFocusedSnapshotFromBreakendFeature` (or its encompassing twin) from `@jbrowse/sv-core` | `launchBreakpointSplitView`, or `navToSingleLevelBreak`, which opens a linear genome view |
| overrides or calls `validateToken` on an internet account | Removed, and an override is never called. A `401` from the server makes the account drop the token, call `getTokenFromUser` and repeat the request, so return a renewed token from there. A `getFetcher` override has to send its requests through `fetchWithToken`: one that calls `fetch` itself never gets a new token |
| sends requests of its own through an account's `getFetcher` | A `401` opens a login prompt, where it returned the response. A `HEAD` request never prompts |
| writes a credential to storage | `storeToken`. A stored value is `{ token, binding }`, so one written directly, or by v4, reads as absent. `getToken` takes `internetAccountPreAuthorization.authInfo.token` only in a worker |
| starts a job with a card | The card offers Cancel only with a `cancelCallback` |
| looks for the `Launch view` submenu by its label | It is `Launch`. Import `LAUNCH_LABEL` from `@jbrowse/core/ui`. `pushLaunchViewMenuItem` keeps its name |

Behavior that differs:

- **A config slot override merges over the base configuration.** A field it
  leaves out (`advanced`, `validate`, `model`) is inherited; state the field to
  replace it. Sub-schemas and constants still replace wholesale.
- **A plugin loaded by url fails alone**, recorded in
  `pluginManager.installFailures`. A throw in `install()` removes what the
  plugin registered. One in an element callback stops its later callbacks and
  `configure()`.
- **A second copy of a plugin is not loaded**, whether the build bundles the
  first or the config lists it twice. Two different plugins whose classes share
  a `name` both load, the later one under its `name` in the config.
- **A display opens the feature widget its track type declares**
  (`VariantTrack`, `AlignmentsTrack`, `SyntenyTrack`), where it opened the
  generic one. Override `featureWidgetType` to choose. On a variant-row or
  `LinearSyntenyDisplay` subclass that also redirects the breakpoint overlay and
  ribbon clicks.
- **A display on `linearBasicDisplayConfigSchemaFactory` draws up to 10 features
  per pixel** (was 0.3), and `labels.description.field` ends in
  `getUnbranched(feature,'product')`. State `maxFeatureScreenDensity` and that
  field to keep the old values.
- **Saved hidden, solo, pinned and expanded feature ids match nothing**, because
  adapters no longer prefix an id with `BaseAdapter.id`. Saved ids on a
  version-1 PIF or a BLAST track stop matching too; `jbrowse make-pif` writes a
  version-2 PIF.
- **`BreakpointAlignmentsWidget` is registered by
  `@jbrowse/plugin-alignments`**, so a host with the breakpoint split view and
  no alignments plugin loses it. Its reads are `read1` and `read2`, and it has
  no `featureData`, `setFeatureData` or `clearFeatureData`. A snapshot with
  `featureData: { feature1, feature2 }` still opens it.

## If you built against a v5 beta

These names existed only in a v5 beta or release candidate.

<!-- prettier-ignore -->
| Beta | v5.0.0 |
| --- | --- |
| `rowColor` on a row display, dropped on load with a console message | [`rows.color`](/docs/config/rowcolor) for `"population"` or `{ "field": "population", "scale": {...} }`. Name pairs go in [`rows.colors`](/docs/config/rows/#slot-colors), as `{ "mom": "#b2182b" }`; `rows.color` refuses a `scale.domain` under `field: "name"` |
| top-level `axis` on a row display, also dropped | `rows.axis` |
| `showBranchLength`, `showRowLabels`, `showRowSeparators` slots | `rows.axis.branchLength`, `rows.axis.labels`, `rows.axis.grid` (not on MAF). The model getters keep their names |
| wiggle `y`, MAF `y` | `encoding.y.field`, `encoding.y` |
| wiggle `useBicolor: false`, `densityColorRamp: 'viridis'`, `bicolorPivot: p`, none of which migrate | `encoding.color` with a `value`, `encoding.color: { scale: { type: 'linear', scheme: 'viridis' } }`, `origin: p` |
| wiggle `defaultRendering: 'scatter'`, `'linecenter'` | `mark: 'point'`, `mark: { type: 'line', interpolate: 'linear' }` |
| `setUseBicolor`, `setBicolorPivot` | `applyPlot({ encoding: { color } })`, `setOrigin` |
| `numQuantile` | none |
| `domainQuantile`, `setDomainQuantile`, `clipQuantile`, `unclippedQuantile` on a model | `fenceQuantile`, `setFenceQuantile`, `clipFenceQuantile`, `unclippedFenceQuantile` |
| `RenderWiggleData` | `RenderMultiWiggleData` |
| `GetCanvasFeatureDetails`, `GetCanvasGroupByCandidates` | `GetBasicFeatureDetails`, `GetBasicGroupByCandidates` |
| `linearCanvasBaseDisplayConfigSchemaFactory` | `linearFeatureBaseDisplayConfigSchemaFactory` |
| `LinearCanvasBaseDisplayModel`, `LinearCanvasBaseDisplayConfigModel`, `CanvasFeatureRenderingBackend` | `LinearFeatureBaseDisplayModel`, `LinearFeatureBaseDisplayConfigModel`, `FeatureRenderingBackend` |
| `treeSidebarConfigSchemaFields`, `rowSeparatorsConfigSchemaFields` | `rowAxisConfigSchema` from `@jbrowse/display-kit/rowAxisConfigSchema`, `rowAxisWithGridConfigSchema` from `@jbrowse/display-kit/rowAxisWithGridConfigSchema` |
| `scalesSchema`, `valueScaleSchema`, `yFieldConfigSchemaFields`, `SCALES_Y_PATHS` in `@jbrowse/wiggle-core`, and the types `ScalesConfigSchema`, `ValueScaleConfigSchema`, `ValueScaleOptions`, `ScoreScaleHost`, `ScoreScaleHostPath` | `yChannelSchema`, `yFieldChannelSchema` or `yEncodingSchema` |
| `ScoreScaleMixin`, `YFieldConfigMixin` with no argument | each takes a `YScalePaths` map; `COVERAGE_Y_PATHS` from `@jbrowse/alignments-core/coverageBandConfigSchema` is the coverage band's |
| `minimalTicks` on `ValueScale` and `computeYTicks` | none |
| `ScoreAxisMixin`, `WiggleScoreConfigMixin` | `ScoreScaleMixin`, `YFieldConfigMixin` |
| `normalizeSnapshot` passed to `AdapterType` | `preProcessSnapshot` on the adapter's config schema |
| `configuredFilters()`, `baseFilters()` on a display, `filters` on `LinearMarkDisplay` | `configuredJexlFilters(display)` |
| `addFeaturePanel`, `addReplaceWidget`, `addWidgetWrapper` | `contributeToExtensionPoint`, `wrapComponent`, with `matchesTrackSelector` |
| `transferableBuffers(a, b)`, which throws "not iterable" | `transferableBuffers([a, b])` |
| `useDockviewController`, `effectiveUseWorkspaces`, `defaultUseWorkspaces`, `setUseWorkspacesPreference`, `resetUseWorkspaces`, `workspacesMenuItem`, `bakeSessionCascades`, `configuration.preferences.useWorkspaces` | none; the workspace is always on |
| the breakpoint split view's `fetchStatus`, `overlayError`, `overlaySvgReady`, `fetchedTracks`, `fetchInert`, `overlayFetchTracks`, `overlayFetchInputs`, `overlayFetchKey`, `overlayLoadedKey`, `reloadCounter`, `commitOverlayFeatures`, `setOverlayError`, `reload` | none; the curves come from each display's `junctionRecords` |
| `coord: { ratio: 1 }` in a view spec, which kept the scale of rows placed by `loc` or `autoDiagonalize` | re-fits the rows on launch; a restored session keeps its window |

The in-tree graph genome viewer, which some betas had, is the external
[`jbrowse-plugin-graphgenomeviewer`](/docs/user_guides/graph_genome_view).

## Report a regression

Open an issue on [GitHub](https://github.com/GMOD/jbrowse-components/issues) or
write to jbrowse2@berkeley.edu.
