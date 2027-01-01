---
title: Extension points
description: Callbacks registered by producers and consumed across the app
guide_category: Core concepts
---

An extension point is a named list of callbacks. JBrowse, or a plugin, fires the
point at some moment, and every callback registered under that name runs. Find
the point in the [listing](#extension-point-listing), read its shape there, and
register from your plugin's `install()`.

## Registering on a point

The **Shape** column of the listing decides which method to call and what
happens when two plugins register:

<!-- prettier-ignore -->
| Shape | Register with | With several plugins |
| --- | --- | --- |
| `single` | `addToExtensionPoint` | each callback receives what the one before returned, so the last one can overwrite the rest |
| `list` | `contributeToExtensionPoint` | every plugin's entries are kept |
| `notify` | `listenToExtensionPoint` | every callback runs, and nothing reads a return value |
| `ComponentSlot` | [`wrapComponent`](#wrapcomponent-the-one-way-to-fill-a-slot) | wrappers nest |
| `ComponentList` | `contributeToExtensionPoint`, returning a component | every component is drawn |
| `ElementList` | `addExtensionElement` | every element is drawn |

Calling one of the first three methods on a point that belongs to another of
them is a type error. `addToExtensionPoint` does accept a `ComponentSlot`, but
use `wrapComponent` for it. Where an entry below names a helper, such as
`addAdapterGuesser`, call the helper.

### Accumulating points

The callback of `contributeToExtensionPoint` gets the props and returns what to
add: one entry, an array, or `undefined` for none. It never sees the other
plugins' entries. The GC content plugin adds an item to the reference sequence
track's menu through `addExtraTrackMenuItems`, a helper over
`contributeToExtensionPoint`:

<!-- include: plugins/gccontent/src/extraTrackMenuItems.ts -->

```typescript
import { addExtraTrackMenuItems } from '@jbrowse/core/ui/buildExtraTrackMenuItems'
import {
  addAndShowTrack,
  isSessionWithAddSessionTrack,
  makeTrackId,
} from '@jbrowse/core/util'
import { getConfAssemblyNames } from '@jbrowse/core/util/tracks'

import type PluginManager from '@jbrowse/core/PluginManager'

/**
 * Adds "Add GC content track" to the reference sequence track's menu, in the
 * track selector and under the in-view menu's Track actions. The new track
 * reads the sequence of the assembly it is shown against.
 */
export default function GCContentExtraTrackMenuItemsF(
  pluginManager: PluginManager,
) {
  addExtraTrackMenuItems(pluginManager, ({ session, config, view }) =>
    config.type === 'ReferenceSequenceTrack' &&
    isSessionWithAddSessionTrack(session)
      ? {
          label: 'Add GC content track',
          onClick: () => {
            const name = 'GC content'
            addAndShowTrack(
              session,
              {
                trackId: makeTrackId({ name }),
                type: 'GCContentTrack',
                name,
                assemblyNames: getConfAssemblyNames(config),
                adapter: { type: 'GCContentAdapter' },
              },
              view,
            )
          },
        }
      : undefined,
  )
}
```

For an `ElementList` point, `addExtensionElement` also sets the React `key`:

<!-- include: plugins/linear-genome-view/src/LinearGenomeView/components/SequenceFeatureHoverHighlightExtension.tsx -->

```typescript
import { addExtensionElement } from '@jbrowse/core/ui'

import SequenceFeatureHoverHighlight from './SequenceFeatureHoverHighlight.tsx'

import type PluginManager from '@jbrowse/core/PluginManager'

export default function SequenceFeatureHoverHighlightExtensionF(
  pluginManager: PluginManager,
) {
  addExtensionElement(
    pluginManager,
    'LinearGenomeView-TracksContainerComponent',
    SequenceFeatureHoverHighlight,
  )
}
```

### wrapComponent: filling a component slot {#wrapcomponent-the-one-way-to-fill-a-slot}

`wrapComponent`, from `@jbrowse/core/ui`, fills a slot that holds one component.
Your component receives what fills the slot so far as `DefaultComponent`. Render
it to add to the default, or leave it out to replace the default.

<!-- include: packages/core/src/ui/PluggableComponent.test.tsx#wrapComponent -->

```tsx
wrapComponent(pm, 'Core-replaceWidget', ({ DefaultComponent, ...rest }) => (
  <div>
    <div>custom</div>
    <DefaultComponent {...rest} />
  </div>
))
```

Wrappers from different plugins nest. Two callbacks registered by hand with
`addToExtensionPoint` do not, and JBrowse logs a warning naming the slot.

:::caution Declare the wrapper outside the callback, or use `wrapComponent`

<!-- include: packages/core/src/ui/PluggableComponent.test.tsx#inlineComponent -->

```tsx
pm.addToExtensionPoint('Core-replaceWidget', Default => {
  // declared inside the callback, so every evaluation is a new component type
  return function NewWidget(props: ReplaceWidgetProps) {
    return (
      <div>
        <div>custom</div>
        <Default {...props} />
      </div>
    )
  }
})
```

`Core-replaceWidget` is evaluated on every render of the drawer. A component
declared inside the callback is a new type each time, so React remounts the
widget, which loses its scroll position, typed text and expanded panels.
`wrapComponent` builds the component once.

:::

### matchesTrackSelector: which tracks a contribution is for

A track-scoped point fires for every track, so test the track first.
`matchesTrackSelector`, from `@jbrowse/core/ui`, returns whether the props
belong to a track that `select` names. Where it returns false:

- a **wrapper** renders the component it was handed
- a **panel** renders `null`
- a **data transform** returns its argument unchanged

<!-- include: packages/core/src/ui/PluggableComponent.test.tsx#replaceWidget -->

```tsx
function scopedToOneTrack(pm: PluginManager) {
  wrapComponent(pm, 'Core-replaceWidget', ({ DefaultComponent, ...rest }) =>
    matchesTrackSelector({ trackId: 'volvox.inv.vcf' }, rest) ? (
      <div>mine</div>
    ) : (
      <DefaultComponent {...rest} />
    ),
  )
}
```

Every field you give must match, and an empty selector matches everything:

<!-- include: packages/core/src/ui/extensionSelectors.ts#fields -->

```typescript
export interface TrackSelector {
  /** track type, e.g. `'VariantTrack'`, usually what "for my tracks" means */
  trackType?: string | string[]
  /** track id; a plain string also matches the user's copies of that track */
  trackId?: string | RegExp | (string | RegExp)[]
  /** widget model type, e.g. `'AlignmentsFeatureWidget'`, for the slot points */
  widgetType?: string | string[]
}
```

- **`trackType`** is the usual choice, for "my kind of track".
- **A plain-string `trackId`** also matches the copies a user makes with **Copy
  track**, which adds a timestamp to the id. Pass a `RegExp` to control the
  matching yourself.
- **Not `matchTrackId`** from `@jbrowse/core/util`, which tests an id against
  patterns and does not allow for copies.

The props may hold a widget model or, on the About points, a track config. Add
any other test, such as `depth` or the feature's own fields, beside the call.

### Notification points

A point whose shape is `notify` passes its payload in the props and reads
nothing back:

<!-- include: plugins/features/src/index.ts#searchResultSelected -->

```typescript
pluginManager.listenToExtensionPoint(
  'LinearGenomeView-searchResultSelected',
  ({ result, model, assemblyName }) => {
    highlightSearchResultFeature({ result, model, assemblyName })
  },
)
```

If a callback is `async`, JBrowse waits for it, and for every other async
callback on the point.

## Extension point listing

Generated from the `#extensionPoint` tag at each point's fire site.

<!-- BEGIN GENERATED EXTENSION_POINTS_INDEX -->

<!-- prettier-ignore -->
| Extension point | Type | Shape | Description |
| --- | --- | --- | --- |
| `Core-addTrackComponent` | sync | ComponentSlot | Inject a custom React component into the add-track widget |
| `Core-addTrackComponentAdapterTypes` | sync | list | Adapter types whose add-track picker supplies the assembly |
| `Core-describeAssemblies` | async | single | Describe, in one batch, assemblies absent from the session: each one's assembly config and gene adapter, read without connecting anything. Each callback adds to the descriptions the one before it returned |
| `Core-extendPluggableElement` | sync | single | Mutate any pluggable element after it is created |
| `Core-extendSession` | sync | single | Extend the session model with extra state or actions |
| `Core-extendWorker` | sync | single | Take a booted RPC web worker: subscribe to the events it emits, post to it, or wrap its `call`. Fired once per booted worker, not per call |
| `Core-extraAboutPanel` | sync | ComponentList | Add extra panels to a track's About dialog |
| `Core-extraFeaturePanel` | sync | ComponentList | Add extra panels to the feature details widget |
| `Core-extraTrackMenuItems` | sync | list | Add items to a single track's menu |
| `Core-guessAdapterForLocation` | sync | single | Guess an adapter config from a file location |
| `Core-guessTrackTypeForLocation` | sync | single | Guess a track type from a file location |
| `Core-handleUnrecognizedAssembly` | sync | notify | Supply an assembly config when a referenced assembly is unknown. May return a promise settling when the handler has finished trying, so waitForAssembly can stop waiting without a timeout |
| `Core-preferencesDialogPanels` | sync | list | Add tabs to the preferences dialog |
| `Core-preProcessTrackConfig` | sync | single | Rewrite a track config snapshot before it is instantiated |
| `Core-replaceAbout` | sync | ComponentSlot | Replace or wrap a track's About dialog body |
| `Core-replaceWidget` | sync | ComponentSlot | Replace or wrap the component that renders a widget |
| `Desktop-StartScreenLaunchPanel` | sync | ComponentSlot | Replace or wrap the "Launch new session" panel |
| `Desktop-StartScreenMenuItems` | sync | list | Add items to the start screen's Tools menu |
| `Desktop-StartScreenRecentSessionsPanel` | sync | ComponentSlot | Replace or wrap the recent sessions panel |
| `LaunchView-BreakpointSplitView` | async | single | Programmatically launch a breakpoint split view |
| `LaunchView-CircularView` | async | single | Programmatically launch a circular view |
| `LaunchView-DotplotView` | async | single | Programmatically launch a dotplot view |
| `LaunchView-LinearGenomeView` | async | single | Programmatically launch a linear genome view |
| `LaunchView-LinearSyntenyView` | async | single | Programmatically launch a linear synteny view |
| `LaunchView-SpreadsheetView` | async | single | Programmatically launch a spreadsheet view |
| `LaunchView-SvInspectorView` | async | single | Programmatically launch the SV inspector view |
| `LinearGenomeView-HighlightSVGComponent` | sync | ElementList | Add an SVG highlight overlay in the LGV SVG export |
| `LinearGenomeView-OverviewScalebarComponent` | sync | ElementList | Add a component to the overview scalebar |
| `LinearGenomeView-searchResultSelected` | async | notify | Invoked when a search result is selected |
| `LinearGenomeView-TracksContainerComponent` | sync | ElementList | Add a component into the LGV tracks container |
| `SyntenyImportForm-FileFormats` | sync | list | Add synteny file formats to the "New track" panel of every synteny import form |
| `SyntenyImportForm-Options` | sync | list | Add track options beside None / Existing track / New track in every synteny import form |
| `TrackSelector-folderDialog` | sync | ComponentSlot | Replace the dialog shown when a folder category is clicked |
| `TrackSelector-multiTrackMenuItems` | sync | list | Add items to the multi-track (shopping cart) menu |

<!-- END GENERATED EXTENSION_POINTS_INDEX -->

## Elements, the session and workers

### Core-extendPluggableElement

Changes a view, display, adapter or other pluggable element that another plugin
registers.

- **Fires**: once for each element. For a view or display with a lazily loaded
  state model, when that model loads.
- **Receives**: the `PluggableElementType`, and `{ group }`, its kind (`'view'`,
  `'display'`, `'adapter'`, ...).
- **Returns**: the element.

Use a helper where one fits. Each checks the group and the name:

<!-- prettier-ignore -->
| To | Call |
| --- | --- |
| add items to a view's or display's menu | `addViewMenuItems`, `addDisplayMenuItems`; see [](/docs/developer_guides/menus#adding-track-context-menu-items) |
| add state, actions or getters to a view or display | `extendViewType`, `extendDisplayType` |

<!-- include: products/jbrowse-react-linear-genome-view/examples-site/src/examples/DisableZoomAndSideScroll.tsx#extend -->

```tsx
extendViewType(pluginManager, 'LinearGenomeView', stateModel =>
  types.compose(
    stateModel,
    types.model().actions(() => ({
      zoomTo: () => {},
      scrollTo: () => {},
    })),
  ),
)
```

- **An array of names** extends several types at once.
- **The name and `stateModel` are typed** once your program imports the package
  that registers the type. `import type {} from '@jbrowse/plugin-features'` is
  enough when you use nothing else from it.
- **To type your own view or display** for other plugins, declare it beside its
  state model:

<!-- include: plugins/linear-genome-view/src/LinearGenomeView/model.ts#registry -->

```typescript
declare module '@jbrowse/core/PluginManager' {
  interface ViewTypeRegistry {
    LinearGenomeView: LinearGenomeViewStateModel
  }
}
```

A callback that changes a display's `configSchema` has no effect on a lazily
loaded type, because the host reads the schema before the model loads.

### Core-extendSession

Adds state and actions to the session.

- **Fires**: when JBrowse builds the session model. It does not fire in
  `@jbrowse/react-linear-genome-view2` or
  `@jbrowse/react-circular-genome-view2`.
- **Receives**: the session model type (`IAnyModelType`), not an instance.
- **Returns**: the extended model type, which the next callback receives.

```ts
pluginManager.addToExtensionPoint('Core-extendSession', sessionModel =>
  types.compose(
    sessionModel,
    types.model({ pickedGene: types.maybe(types.string) }).actions(self => ({
      setPickedGene(name?: string) {
        self.pickedGene = name
      },
    })),
  ),
)
```

### Core-extendWorker

Reaches the RPC web workers from the main thread.

- **Fires**: once for each worker, after it boots.
- **Receives**: the `WorkerHandle`, to subscribe to the events the worker emits,
  post to it, or wrap its `call`.
- **Returns**: the handle, or one that wraps it.

### Core-handleUnrecognizedAssembly

Supplies an assembly that a view or track names and the session does not have.

- **Fires**: when the lookup fails, once per name and session, and again after a
  view opens or an undo brings one back.
- **Receives**: `{ assemblyName, session }`. `session` is typed `unknown`.
- **Returns**: nothing. Add the assembly to the session yourself. Return a
  promise, and whatever waits for the assembly stops waiting when it settles.

### Core-describeAssemblies

Describes assemblies the session does not have, so a multi-way synteny display
can draw their lanes.

- **Fires**: once for each batch of lanes with no assembly.
- **Receives**: the descriptions so far, keyed by assembly name, and
  `{ assemblyNames, session }`.
- **Returns**: the descriptions with yours added, each
  `{ assembly, geneAdapter }`: an assembly config and the adapter of its gene
  track. The callback may be async. Connect nothing to the session here.

## Adding and configuring tracks

### Core-guessAdapterForLocation

Infers the adapter for a file in the "Add track" form. See the
[add track workflow guide](/docs/developer_guides/creating_addtrack_workflow).

- **Fires**: when JBrowse needs an adapter for a location.
- **Register with**: `addAdapterGuesser`, from `@jbrowse/core/util/tracks`.
- **Your callback receives**: the file, its index file if any, and an adapter
  name to prefer if the user chose one.
- **Returns**: an adapter config, or `undefined` for a file you do not
  recognize. The most recently registered match wins.

JBrowse's own formats are a table in `@jbrowse/add-track-core` that
`jbrowse add-track` reads too, so a file gets one adapter in the app and on the
command line. A row applies only where its adapter is installed.

**Two adapters for one extension.** The guess is one adapter. The other can
offer itself in the form with `alsoReads`, in its registration as
`adapterMetadata: { alsoReads: /\.(tsv|tab|blast|out)(\.gz)?$/i }`, or in the
format table:

<!-- include: packages/add-track-core/src/formats.ts#alsoReads -->

```typescript
{
  spec: {
    kind: 'single',
    adapterType: 'BlastTabularAdapter',
    locField: 'blastTableLocation',
  },
  // blast -outfmt 6 has no settled extension, and `.out` is MashMap's
  alsoReads: /\.(tsv|tab|blast|out)(\.gz)?$/i,
},
```

`alsoReads` changes only what the form offers. It also covers an extension that
no guesser claims.

### Core-guessTrackTypeForLocation

Infers the track type for an adapter in the "Add track" form.

- **Fires**: after the adapter is known.
- **Register with**: `addTrackTypeGuesser`, from `@jbrowse/core/util/tracks`.
- **Your callback receives**: the adapter name and, optionally, the file.
- **Returns**: a track type name, or `undefined`.

A plugin that adds a format registers both guessers. `file` lets one adapter
serve two track types: `BedTabixAdapter` reads both a `.bedmethyl.gz` and a
plain `.bed.gz`.

<!-- include: packages/core/src/CorePlugin.ts#installFormatGuessers -->

```typescript
function installFormatGuessers(pluginManager: PluginManager) {
  addAdapterGuesser(pluginManager, (file, index, adapterHint) => {
    const adapter = guessTrackConfFromTable(file, index, adapterHint)?.adapter
    return adapter && pluginManager.hasAdapterType(adapter.type)
      ? adapter
      : undefined
  })
  addTrackTypeGuesser(pluginManager, (adapterName, file) =>
    pluginManager.hasAdapterType(adapterName)
      ? trackTypeForAdapter(adapterName, file && getFileName(file))
      : undefined,
  )
}
```

### Core-addTrackComponent

Adds the fields an adapter needs to the "Add track" form, below the adapter and
track type selectors.

- **Fires**: each time the form renders.
- **Register with**: `addAddTrackComponent`, from `@jbrowse/core/util`, rather
  than `wrapComponent`.
- **Your component receives**: `{ model }`, the add-track widget's model.

<!-- include: plugins/gwas/src/GWASAddTrackComponent/index.tsx#register -->

```typescript
export default function GWASAddTrackComponentF(pluginManager: PluginManager) {
  addAddTrackComponent(pluginManager, {
    adapterTypes: ['GWASAdapter'],
    component: GWASAddTrackComponent,
  })
}
```

`ownsAssembly: true` hides the form's assembly dropdown, for a component that
asks for the assembly itself. It is also what fills
`Core-addTrackComponentAdapterTypes`, the list of adapters the bulk add form
leaves to the single-track form.

Keep the fields with `useAddTrackFields`, from `@jbrowse/core/util`, which takes
a function from the fields to:

- **`trackConfig`**, merged into the track config the form builds
- **`missing`**, when set, the reason the fields cannot make a track yet. The
  form shows it and holds the Add button

The fields survive the drawer showing another widget, and are withdrawn when the
user picks another adapter.

### Core-preProcessTrackConfig

Rewrites a track config before JBrowse builds the track from it.

- **Fires**: when a track config loads, after retired display types and
  spellings are migrated, and again in `showTrack` and `trackDisplayChoice`
  (behind `trackDisplayType`), which do not migrate first.
- **Receives**: the config snapshot, a copy that nothing has validated.
- **Returns**: a new snapshot, or the one received with your changes.

One config can pass through twice, so return your own output unchanged.

<!-- include: packages/core/src/pluggableElementTypes/models/migrateTrackConfig.ts#registry -->

```typescript
interface DisplayConfigSnapshot {
  type?: string
  [key: string]: unknown
}
export interface TrackConfigSnapshot {
  displays?: DisplayConfigSnapshot[]
  [key: string]: unknown
}

// A data transform, not a component fold: each callback receives the previous
// callback's rewritten snapshot. The snapshot is already a defensive clone at
// every fire site, so a callback may return a mutated `snap` as well as a new
// object.
declare module '../../PluginManager.ts' {
  interface ExtensionPointRegistry {
    'Core-preProcessTrackConfig': {
      args: TrackConfigSnapshot
      result: TrackConfigSnapshot
    }
  }
}
```

A plugin writes `declare module '@jbrowse/core/PluginManager'` where this core
file uses a relative path.

**To rename a setting of your own display, declare it instead.** Each of these
applies to a `displays` entry, the `displayDefaults` shorthand, a session, a
share link and an agent's settings alike.

1. **A renamed slot** goes in the config schema's `retired`, from the old name
   to the settings its value becomes:

<!-- include: plugins/alignments/src/LinearAlignmentsDisplay/retired.ts#retired -->

```typescript
export const retiredConfigSpellings: Record<string, RetiredSpelling> = {
  colorBy: colorSlotsOf,
  jexlFilters: () => ({}),
  pileupDisplay: block => subDisplaySlotsOf(block, 'pileup'),
  snpCoverageDisplay: block => subDisplaySlotsOf(block, 'coverage'),
  defaultRendering: () => ({}),
  colorScheme: () => ({}),
  ...retiredScaleSpellings(COVERAGE_Y_PATHS.members),
  multiTicks: () => ({}),
  jitter: () => ({}),
  lineWidth: v => ({
    readConnections: { encoding: { strokeWidth: { value: v } } },
  }),
  featureHeight: v => ({ pileup: { mark: { height: v } } }),
  maxHeight: v => ({ pileup: { maxLayoutHeight: v } }),
  hideSmallIndels: () => ({}),
  hideMismatches: v => ({ pileup: { mismatches: { show: !v } } }),
  mismatchAlpha: v => ({ pileup: { mismatches: mismatchFadeOf(v) } }),
  hideLargeIndels: () => ({}),
  minSubfeatureWidth: () => ({}),
  // permanent: hosts still write v4's spelling; v4's pileup read none of it
  mouseover: field => ({ tooltip: { field } }),
  // last: where two lifts land on one member the first declared wins, and a
  // display's own featureHeight or mismatchAlpha beats its renderer's
  renderers: rendererSlotsOf,
}
```

2. **A value a slot no longer takes** is rewritten in the schema's
   `preProcessSnapshot`.
3. **A display type you replaced** goes in `retiredTypes` on the new
   `DisplayType`. An entry's optional `migrate` sets what the old type's picture
   needs. `showTrack` and `trackDisplayChoice` do not run it before this point,
   so a callback can still see the old name.
4. **A display property that became a config slot** goes in `retiredState`:
   `keys` names the old properties and `lift` returns the slots they become.

<!-- include: plugins/features/src/LinearBasicDisplay/index.ts#migration -->

```typescript
retiredTypes: [{ type: 'LinearFeatureDisplay' }],
retiredState: retiredBasicState,
```

## Menus and the track selector

### Core-extraTrackMenuItems

Adds items to one track's menu, in the track selector and under the in-view
menu's **Track actions**.

- **Fires**: when the menu is built. The track may not be open in any view.
- **Register with**: `addExtraTrackMenuItems`, from
  `@jbrowse/core/ui/buildExtraTrackMenuItems`.
- **Your callback receives**: `{ session, config, view }`. `config` is the track
  config, and `view` is the view the menu belongs to, if any.
- **Returns**: a `MenuItem`, an array, or `undefined`.

[Accumulating points](#accumulating-points) has an example.

### TrackSelector-multiTrackMenuItems

Adds items to the "shopping cart" menu in the track selector's header, which
acts on the tracks a user has selected.

- **Fires**: when the cart menu is built.
- **Register with**: `addMultiTrackMenuItems`, from
  `@jbrowse/core/ui/multiTrackMenuItems`.
- **Your callback receives**: `{ session, model }`. `model.selection` holds the
  selected track configs.
- **Returns**: a `MenuItem`, an array, or `undefined`.

The wiggle plugin turns a selection into one multi-row track:

<!-- include: plugins/wiggle/src/CreateMultiWiggleExtension/index.ts#register -->

```typescript
export default function CreateMultiWiggleExtensionF(pm: PluginManager) {
  addMultiTrackMenuItems(pm, ({ session, model }) => {
    const tracks = model.selection.filter(t => stackKindOf(t.type))
    const leftOut = model.selection.filter(t => !stackKindOf(t.type))
    // contributing nothing is `undefined`, not an empty array to spread into
    // someone else's — this callback never receives the accumulated items
    return isSessionWithAddSessionTrack(session) && tracks.length > 0
      ? {
          label: 'Create multi-row track...',
          onClick: () => {
            getDialogHost(model).queueDialog(handleClose => [
              CreateMultiRowTrackDialog,
              {
                tracks,
                leftOut,
                assemblyManager: session.assemblyManager,
                onClose: (result?: MakeTrackArg) => {
                  if (result) {
                    makeTrack({ model, arg: result })
                  }
                  handleClose()
                },
              },
            ])
          },
        }
      : undefined
  })
}
```

### TrackSelector-folderDialog

Replaces the table of tracks that opens from a folder category (supertrack) in
the track selector, by a click on the folder or **Open as table...** in its
menu.

- **Fires**: when the dialog opens.
- **Register with**:
  [`wrapComponent`](#wrapcomponent-the-one-way-to-fill-a-slot). Render
  `DefaultComponent` for the categories you leave alone.
- **Your component receives**:

<!-- include: plugins/data-management/src/HierarchicalTrackSelectorWidget/components/tree/TrackCategory.tsx#folderDialogProps -->

```typescript
export interface FolderDialogProps {
  model: HierarchicalTrackSelectorModel
  /** e.g. "Tracks-Wiggle,My Subcategory" */
  categoryId: string
  /** display name of the category */
  title: string
  /** flat list of every track node under this category, recursively */
  subtracks: TreeTrackNode[]
  handleClose: () => void
}
```

`categoryId` is the group's id, a hyphen, then the folder's category path joined
with commas. The group is `Tracks` for the config's own tracks and
`connection-<connectionId>` for a connection's. The folder a track's
`"category": ["Wiggle", "My Subcategory"]` puts it in is
`Tracks-Wiggle,My Subcategory`.

## Widgets and dialogs

### Core-extraFeaturePanel

Adds a panel to the feature details widget, below Attributes and Sequence.

- **Fires**: for every card in every feature details widget, including the
  nested card of each subfeature.
- **Your callback returns**: your component, or `undefined`.
- **Your component receives**:

<!-- include: packages/core/src/PluginManager.ts#featurePanelProps -->

```typescript
export interface FeaturePanelProps {
  /** has `trackId` and `trackType` */
  model: FeatureWidgetModel
  /** snapshot of the feature being shown, as `formatDetails` reshaped it */
  feature: SimpleFeatureSerialized
  /** the same feature before `formatDetails` ran */
  unformatted?: SimpleFeatureSerialized
  /**
   * how far down the subfeature tree this card is: 0 is the feature the user
   * clicked, 1 its subfeatures, and so on. The point fires for every card, so a
   * panel that belongs only on the clicked feature selects on `depth === 0`
   */
  depth: number
}
```

The score-example plugin's panel reports the value its display draws:

<!-- include: example-plugins/score-example/src/ScoreFeaturePanel/index.tsx#register -->

```tsx
export default function ScoreFeaturePanelF(pluginManager: PluginManager) {
  pluginManager.contributeToExtensionPoint(
    'Core-extraFeaturePanel',
    () => ScoreFeaturePanel,
  )
}
```

The panel draws its own card with `BaseCard`, and tests `depth === 0` to appear
only on the feature the user clicked:

<!-- include: example-plugins/score-example/src/ScoreFeaturePanel/index.tsx#panel -->

```tsx
function ScoreFeaturePanel(props: FeaturePanelProps) {
  const { feature, depth } = props
  return depth === 0 &&
    feature.score !== undefined &&
    matchesTrackSelector({ trackType: 'FeatureTrack' }, props) ? (
    <BaseCard title="Score">
      <div>{String(feature.score)}</div>
    </BaseCard>
  ) : null
}
```

- Scope it by `trackType`. The widget's type varies by track type, so
  `widgetType` does not help here.
- `getSession(model)` gives the session.
- `model.track` is `undefined` if the user closed the track. `model.trackId` and
  `model.trackType` stay defined.

### Core-replaceWidget

Replaces or wraps the component of a widget you do not own, in the drawer or a
modal. To name the feature details widget of your own track type, set
`featureWidget` on its `TrackType`, or override a display's `featureWidgetType`
getter.

- **Fires**: whenever any widget renders, so scope it with
  [`matchesTrackSelector`](#matchestrackselector-which-tracks-a-contribution-is-for).
- **Register with**:
  [`wrapComponent`](#wrapcomponent-the-one-way-to-fill-a-slot).
- **Your component receives**:

<!-- include: packages/core/src/PluginManager.ts#replaceWidgetProps -->

```typescript
export interface ReplaceWidgetProps {
  session: AbstractSessionModel
  /** has `type`; feature detail widgets also have `trackId` and `trackType` */
  model: WidgetModel
  toolbarHeight?: number
}
```

To add a panel to a feature details widget, use
[`Core-extraFeaturePanel`](#core-extrafeaturepanel).

### Core-replaceAbout

Replaces or wraps the "About this track" dialog. For a track you own, set its
[`formatAbout`](/docs/config/formatabout/) slot instead.

- **Fires**: when the dialog opens, for any track.
- **Register with**:
  [`wrapComponent`](#wrapcomponent-the-one-way-to-fill-a-slot).
- **Your component receives**: `AboutPanelProps`, from
  `@jbrowse/core/ui/aboutPanels`:

<!-- include: packages/core/src/ui/aboutPanels.ts#aboutPanelProps -->

```typescript
export interface AboutPanelProps {
  session: AbstractSessionModel
  /** the track's config, hydrated by the dialog before any panel sees it */
  config: TrackConfigModel
}
```

This gives one track a new dialog:

<!-- include: packages/product-core/src/ui/aboutExtensionPoints.test.tsx#replaceAbout -->

```typescript
function addReplaceAbout(pluginManager: PluginManager) {
  wrapComponent(
    pluginManager,
    'Core-replaceAbout',
    ({ DefaultComponent, ...rest }) =>
      matchesTrackSelector({ trackId: 'volvox_sv_test' }, rest) ? (
        <div>my about dialog</div>
      ) : (
        <DefaultComponent {...rest} />
      ),
  )
}
```

### Core-extraAboutPanel

Adds a panel to the "About this track" dialog, below the Configuration and
Metadata cards.

- **Fires**: when the dialog opens, for any track.
- **Your callback returns**: your component, or `undefined`.
- **Your component receives**: `AboutPanelProps`, as above.

<!-- include: packages/product-core/src/ui/aboutExtensionPoints.test.tsx#extraAboutPanel -->

```tsx
function ExtraAboutPanel(props: AboutPanelProps) {
  return matchesTrackSelector({ trackId: 'volvox_sv_test' }, props) ? (
    <BaseCard title="Extra">…</BaseCard>
  ) : null
}

function addExtraAboutPanel(pluginManager: PluginManager) {
  pluginManager.contributeToExtensionPoint(
    'Core-extraAboutPanel',
    () => ExtraAboutPanel,
  )
}
```

- **Declare the panel at module scope.** One declared in the callback remounts
  and loses its state at each evaluation.
- **`BaseCard`**, the default export of
  `@jbrowse/core/BaseFeatureWidget/BaseFeatureDetail/BaseCard`, draws a titled
  section.
- `React.lazy` works, since panels render inside a `<Suspense>`.

### Core-preferencesDialogPanels

Adds a tab to the Preferences dialog.

- **Fires**: when the dialog renders.
- **Your callback receives**: `{ session }`, typed `unknown`.
- **Returns**: a `PreferencesPanelDescriptor`, from
  `@jbrowse/core/ui/preferencesPanels`. `name` labels the tab, `Component`
  receives `{ session }`, and the optional `resettable` lists preferences that
  "Reset to defaults" should revert.

Register it with
`pluginManager.contributeToExtensionPoint('Core-preferencesDialogPanels', () => ({ name: 'My plugin', Component: MyPreferencesPanel }))`.

## Views

### LaunchView points

Open a view from a session spec. There is one point per view type, named
`LaunchView-` plus the type.

- **Fires**: when `loadSessionSpec` reads a view of that type. A type with no
  registered point cannot be launched from a spec, and JBrowse reports it by
  name.
- **Receives**: the spec's view object plus `session`. `type` is left out, since
  it chose the point. `displayName` is left out too: `loadSessionSpec` applies
  it to whatever view the launch created.
- **Returns**: the args it received. The callback may be async, and one that
  throws reaches the user as an error.

Register one to make your own view type launchable; see
[](/docs/developer_guides/creating_view). A second callback on a built-in point
receives the launch args, not the view the first one created.

<!-- BEGIN GENERATED LAUNCH_VIEW_POINTS -->

<!-- prettier-ignore -->
| Extension point | Spec fields | Args type |
| --- | --- | --- |
| `LaunchView-BreakpointSplitView` | [Breakpoint split view](/docs/urlparams#breakpoint-split-view) | [`LaunchBreakpointSplitViewArgs`](https://github.com/GMOD/jbrowse-components/blob/main/plugins/breakpoint-split-view/src/LaunchBreakpointSplitView/index.ts) |
| `LaunchView-CircularView` | [Circular view](/docs/urlparams#circular-view) | [`LaunchCircularViewArgs`](https://github.com/GMOD/jbrowse-components/blob/main/plugins/circular-view/src/LaunchCircularView/index.ts) |
| `LaunchView-DotplotView` | [Dotplot view](/docs/urlparams#dotplot-view) | [`LaunchDotplotViewArgs`](https://github.com/GMOD/jbrowse-components/blob/main/plugins/dotplot-view/src/LaunchDotplotView.ts) |
| `LaunchView-LinearGenomeView` | [Linear genome view](/docs/urlparams#linear-genome-view) | [`LaunchLinearGenomeViewArgs`](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-genome-view/src/LaunchLinearGenomeView/index.ts) |
| `LaunchView-LinearSyntenyView` | [Linear synteny view](/docs/urlparams#linear-synteny-view) | [`LaunchLinearSyntenyViewArgs`](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/LaunchLinearSyntenyView.ts) |
| `LaunchView-SpreadsheetView` | [Spreadsheet view](/docs/urlparams#spreadsheet-view) | [`LaunchSpreadsheetViewArgs`](https://github.com/GMOD/jbrowse-components/blob/main/plugins/spreadsheet-view/src/LaunchSpreadsheetView/index.ts) |
| `LaunchView-SvInspectorView` | [SV inspector](/docs/urlparams#sv-inspector) | [`LaunchSvInspectorViewArgs`](https://github.com/GMOD/jbrowse-components/blob/main/plugins/sv-inspector/src/LaunchSvInspectorView/index.ts) |

<!-- END GENERATED LAUNCH_VIEW_POINTS -->

Every launcher above honors `id`.

### LinearGenomeView-TracksContainerComponent

Draws an overlay over the tracks of a linear genome view, such as a full-height
highlight.

- **Fires**: when the tracks area renders.
- **Register with**: `addExtensionElement`; see
  [Accumulating points](#accumulating-points).
- **Your component receives**:

<!-- include: plugins/linear-genome-view/src/LinearGenomeView/index.ts#tracksContainer -->

```typescript
/** #extensionPoint LinearGenomeView-TracksContainerComponent | sync | Add a component into the LGV tracks container */
'LinearGenomeView-TracksContainerComponent': ElementList<{
  model: LinearGenomeViewModel
}>
```

### LinearGenomeView-OverviewScalebarComponent

Draws an overlay in the overview scalebar.

- **Fires**: when the scalebar renders.
- **Register with**: `addExtensionElement`.
- **Your component receives**:

<!-- include: plugins/linear-genome-view/src/LinearGenomeView/index.ts#overviewScalebar -->

```typescript
/** #extensionPoint LinearGenomeView-OverviewScalebarComponent | sync | Add a component to the overview scalebar */
'LinearGenomeView-OverviewScalebarComponent': ElementList<{
  model: LinearGenomeViewModel
  overview: ViewLayout
}>
```

### LinearGenomeView-HighlightSVGComponent

Draws the same kind of overlay in the view's SVG export.

- **Fires**: during an SVG export.
- **Register with**: `addExtensionElement`.
- **Your component receives**: `{ model, height }`, and returns SVG elements.

### LinearGenomeView-searchResultSelected

Reacts to a search result, for example by selecting the matching feature.

- **Fires**: when a user picks a result in the search box, after navigation if
  the result has a location.
- **Register with**: `listenToExtensionPoint`; see
  [Notification points](#notification-points) for the features plugin's
  callback.
- **Your callback receives**:

<!-- include: plugins/linear-genome-view/src/searchUtils.ts#searchResultSelected -->

```typescript
'LinearGenomeView-searchResultSelected': {
  // nothing to accumulate: the point exists to react to the selection
  args: undefined
  result: undefined | Promise<void>
  props: {
    session: AssemblyHost & NotificationSink & TrackCatalog
    /** the search result that was selected */
    result: BaseResult
    model: LinearGenomeViewModel
    assemblyName: string
  }
}
```

## Synteny import forms

### SyntenyImportForm-Options

Adds a choice beside **None**, **Existing track** and **New track** in the
linear synteny, dotplot and circular import forms.

- **Fires**: when the form renders, for each pair of rows.
- **Your callback receives**: `SyntenyImportFormOptionProps`. `model.type` names
  the view. `rowIndex` is the row pair, above 0 only in a linear synteny view.
- **Returns**: a `SyntenyImportFormOption`:

<!-- include: packages/synteny-core/src/SelectorTypes.ts#option -->

```typescript
export interface SyntenyImportFormOption {
  /** unique identifier for the radio option */
  value: string
  /** display text for the radio option */
  label: string
  ReactComponent: React.FC<SyntenyImportFormOptionProps>
}
```

The component gets the same props and writes its track with
`model.setImportFormSyntenyTrack(rowIndex, ...)`. This option loads from a
server:

<!-- include: packages/synteny-core/src/syntenyImportFormOptions.test.tsx#register -->

```typescript
function addSyntenyOption(pluginManager: PluginManager) {
  pluginManager.contributeToExtensionPoint(
    'SyntenyImportForm-Options',
    ({ model, assembly1, assembly2, rowIndex }) => ({
      value: `my-server-${assembly1}-${assembly2}`,
      label:
        model.type === 'LinearSyntenyView'
          ? `Load rows ${rowIndex + 1} and ${rowIndex + 2} from my server`
          : 'Load from my server',
      ReactComponent: MySyntenyServerComponent,
    }),
  )
}
```

### SyntenyImportForm-FileFormats

Adds a file format to the "New track" panel of those forms and of the synteny
view's Add row dialog.

- **Fires**: when the panel renders. The built-in formats (`.paf`, `.delta`,
  `.out`, `.chain`, `.anchors`, `.anchors.simple`, `.pif.gz`) come first.
- **Returns**: a `SyntenyFileFormatOption`:

<!-- include: packages/synteny-core/src/SelectorTypes.ts#fileFormatOption -->

```typescript
export interface SyntenyFileFormatOption {
  /** label and radio button value, e.g. '.maf' */
  extension: string
  /**
   * the tool that emits this format, e.g. 'minimap2'. Shown under the radio, so
   * a user who knows what produced their file can find it without matching
   * extensions. Optional: a format nobody would name by tool just omits it.
   */
  producer?: string
  Component: React.FC<{
    assembly1: string
    assembly2: string
    /** for the file selectors' internet accounts */
    rootModel: AbstractRootModel | undefined
    onAdapterChange: (r: { adapter: object; name: string } | undefined) => void
  }>
}
```

Register it with
`pluginManager.contributeToExtensionPoint('SyntenyImportForm-FileFormats', () => myFormat)`.
This helper builds four of the built-in formats:

<!-- include: packages/synteny-core/src/defaultSyntenyFileFormats.tsx#simpleFormat -->

```typescript
function makeSimpleFormat(
  extension: string,
  adapterType: string,
  locationKey: string,
  producer: string,
): SyntenyFileFormatOption {
  const Component = observer(function SyntenyFormat({
    assembly1,
    assembly2,
    rootModel,
    onAdapterChange,
  }: FormatProps) {
    const [fileLocation, setFileLocation] = useState<FileLocation>()
    const [swap, setSwap] = useState(false)

    const buildAdapter = (loc: FileLocation, sw: boolean) => ({
      type: adapterType,
      [locationKey]: loc,
      queryAssembly: sw ? assembly2 : assembly1,
      targetAssembly: sw ? assembly1 : assembly2,
    })

    return (
      <StandardFormatSelector
        rootModel={rootModel}
        radioOption={extension}
        fileLocation={fileLocation}
        assembly1={assembly1}
        assembly2={assembly2}
        swap={swap}
        setFileLocation={loc => {
          setFileLocation(loc)
          onAdapterChange({
            name: resolvedName(loc),
            adapter: buildAdapter(loc, swap),
          })
        }}
        setSwap={sw => {
          setSwap(sw)
          if (fileLocation) {
            onAdapterChange({
              name: resolvedName(fileLocation),
              adapter: buildAdapter(fileLocation, sw),
            })
          }
        }}
      />
    )
  })
  return { extension, producer, Component }
}
```

- **Call `onAdapterChange` on every change**, including the swap toggle after a
  file is chosen, with the adapter config, or `undefined` when the selection is
  cleared. Otherwise the form keeps an adapter with the assemblies the wrong way
  round.
- **`StandardFormatSelector`** is exported from `@jbrowse/synteny-core`, so your
  format gets the same file and swap controls.

## JBrowse Desktop's start screen

The start screen opens before any session, so these points fire only for
**Global plugins**. A plugin listed only in a config is not loaded yet.

### Desktop-StartScreenMenuItems

Adds items to the start screen's Tools menu.

- **Fires**: when the start screen renders.
- **Your callback receives**:
  `{ pluginManager, setPluginManager, loadPluginManager }`.
  `loadPluginManager(configPath)` builds a session's plugin manager, and
  `setPluginManager` hands it to the app, which opens the session.
- **Returns**: a `MenuItem`, an array, or `undefined`.

<!-- include: products/jbrowse-desktop/src/components/StartScreen/startScreenExtensionPoints.test.ts#register -->

```typescript
function addStartScreenMenuItem(
  pluginManager: PluginManager,
  configPath: string,
) {
  pluginManager.contributeToExtensionPoint(
    'Desktop-StartScreenMenuItems',
    ({ setPluginManager, loadPluginManager }) => ({
      label: 'Open my thing...',
      onClick: () => {
        loadPluginManager(configPath)
          .then(setPluginManager)
          .catch(console.error)
      },
    }),
  )
}
```

If your callback throws, your items are missing and the other plugins' items
still appear.

### Desktop-StartScreenLaunchPanel

Replaces or wraps the "Launch new session" panel.

- **Fires**: when the start screen renders.
- **Register with**:
  [`wrapComponent`](#wrapcomponent-the-one-way-to-fill-a-slot).
- **Your component receives**: `StartScreenPanelProps`, from
  `@jbrowse/core/ui/startScreenPanels`:
  `{ setPluginManager, loadPluginManager }`.

If your component throws, the start screen draws the built-in panel with an
error above it.

### Desktop-StartScreenRecentSessionsPanel

Replaces or wraps the recent sessions panel, in the same way as
`Desktop-StartScreenLaunchPanel`.

## Adding your own extension points

Fire any name, with a prefix of your own to avoid collisions, and let other code
register on it.

### Using extension points

Fire the point with a starting value:

<!-- include: packages/core/src/extensionPointChaining.test.ts#fire -->

```typescript
const ret = pluginManager.evaluateExtensionPoint('ExtensionPointName', {
  value: 1,
})
```

Each callback receives what the one before it returned:

<!-- include: packages/core/src/extensionPointChaining.test.ts#register -->

```typescript
pluginManager.addToExtensionPoint(
  'ExtensionPointName',
  (arg: { value: number }) => {
    return { value: arg.value + 1 }
  },
)
```

With two of these registered, `ret` is `{ value: 3 }`.

### API

```typescript
// props is an extra context object your callbacks receive, required for the
// points that declare one and omitted for the points that don't
pluginManager.evaluateExtensionPoint(extensionPointName, args, props)
pluginManager.evaluateAsyncExtensionPoint(extensionPointName, args, props)

pluginManager.addToExtensionPoint(extensionPointName, args => {
  return newArgs // passed as args to the next callback in the chain
})

// points whose args are an array take contributions instead, and never hand
// you the array — see "Accumulating points" above
pluginManager.contributeToExtensionPoint(extensionPointName, props => {
  return myEntry // or [myEntry, ...], or undefined to contribute nothing
})

// points whose args are `undefined` carry everything in props and read nothing
// back — see "Notification points" above
pluginManager.listenToExtensionPoint(extensionPointName, props => {
  react(props) // returns nothing; an async callback's promise reaches the producer
})

// a producer whose point resolves to UI fires it as JSX instead. One component
// per shape — see "Firing a point that renders" below
<PluggableComponent name={extensionPointName} component={Default} props={props} pluginManager={pluginManager} />
<PluggableComponents name={extensionPointName} props={props} pluginManager={pluginManager} />
<PluggableElements name={extensionPointName} props={props} pluginManager={pluginManager} />
```

- **A callback that throws is logged, and the others still run.**
  `evaluateAsyncExtensionPointStrict` passes the error to the producer instead;
  every `LaunchView-` point is fired with it.
- **`evaluateAsyncExtensionPoint` awaits each callback in turn.** With the sync
  runner, a notification point's async callbacks are joined into one promise
  that the producer can await, as `Core-handleUnrecognizedAssembly` does.

### TypeScript types for extension points

Declare the point in `ExtensionPointRegistry`, and `addToExtensionPoint` and the
evaluate methods check its `args`, `props` and return type. The spreadsheet
view's launcher:

<!-- include: plugins/spreadsheet-view/src/LaunchSpreadsheetView/index.ts#registry -->

```typescript
export interface LaunchSpreadsheetViewArgs
  extends
    Omit<
      SnapshotIn<SpreadsheetViewStateModel>,
      | 'type'
      | 'init'
      | 'launch'
      | 'spreadsheet'
      | 'importWizard'
      | keyof SpreadsheetViewCommands
    >,
    SpreadsheetViewCommands {
  session: AbstractViewContainer
}

declare module '@jbrowse/core/PluginManager' {
  interface ExtensionPointRegistry {
    'LaunchView-SpreadsheetView': {
      args: LaunchSpreadsheetViewArgs
      result: LaunchSpreadsheetViewArgs
    }
  }
}
```

- **`args` and `result`** are the same type on a point that passes one value
  along, an array on one that accumulates, and `undefined` on one that notifies.
- **`props`**, optional, is the context object passed unchanged to every
  callback.
- **Put the `declare module` block** beside the registration, in any file your
  plugin compiles.

### Points that resolve to UI

A point that yields components or elements is declared with one of three types,
as `'Core-extraFeaturePanel': ComponentList<FeaturePanelProps>`:

<!-- include: packages/core/src/PluginManager.ts#uiShapes -->

```typescript
/**
 * A point that resolves to one component — a slot with a default, which a
 * plugin wraps or replaces. Declared as
 * `'Core-replaceWidget': ComponentSlot<ReplaceWidgetProps>`, produced by
 * {@link PluggableComponent}, registered on with `wrapComponent`.
 */
export interface ComponentSlot<P> {
  args: ComponentType<P>
  result: ComponentType<P>
  props: P
  /**
   * Type-only: never present at runtime, and what makes the shape *declared*
   * rather than guessed. Reading it off the value cannot work — a
   * `TrackTypeGuesser` takes an argument and returns a string, which is also
   * what a function component does, so a structural test admits it as a slot.
   */
  kind: 'componentSlot'
}

/**
 * A point that accumulates an array of components — the panel points. Produced
 * by {@link PluggableComponents}, registered on with
 * {@link PluginManager.contributeToExtensionPoint}; each panel scopes itself
 * and draws its own chrome.
 */
export interface ComponentList<P> {
  args: ComponentType<P>[]
  result: ComponentType<P>[]
  props: P
  /** type-only, see {@link ComponentSlot.kind} */
  kind: 'componentList'
}

/**
 * A point that accumulates already-rendered elements — the overlay points.
 * Produced by {@link PluggableElements}, registered on with
 * `addExtensionElement`, which fixes the React key at registration time.
 */
export interface ElementList<P> {
  args: ReactNode[]
  result: ReactNode[]
  props: P
  /** type-only, see {@link ComponentSlot.kind} */
  kind: 'elementList'
}
```

The type is required. A UI point written out as `args`, `result` and `props` has
no `kind`, and the components below do not accept it.

### Firing a point that renders

Fire a UI point as JSX from `@jbrowse/core/ui`:

- **`PluggableComponent`** for a `ComponentSlot`. `component` is the default.
- **`PluggableComponents`** for a `ComponentList`. Each entry renders in its own
  `<Suspense>`, so it can be `React.lazy`.
- **`PluggableElements`** for an `ElementList`.

All three are observers, so a contributor that reads an observable is evaluated
again when it changes. Put the `#extensionPoint` docs tag of such a point on its
`ExtensionPointRegistry` entry, since it has no string-literal call site.

## See also

- [](/docs/developer_guides/pluggable_elements)
- [](/docs/developer_guides/creating_view)
- [](/docs/developer_guides/menus)
- [](/docs/developer_guides/creating_addtrack_workflow)
