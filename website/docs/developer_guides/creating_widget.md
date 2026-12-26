---
title: Widgets and the drawer
description:
  Add a panel of your own to the drawer, open it, and control the drawer
guide_category: Plugins
---

A widget is a panel beside the views: a feature's details, the track selector,
the settings editor. It pairs a state model with a React component, and a plugin
registers it with `pluginManager.addWidgetType`.

## Register a widget

`HelpWidget` is a whole one. Your plugin calls the exported function from
`install()`:

<!-- include: packages/app-core/src/AppWidgets/HelpWidget/index.ts -->

```ts
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { WidgetType } from '@jbrowse/core/pluggableElementTypes'
import { lazyWithPreload } from '@jbrowse/core/util/lazyWithPreload'
import { ElementId } from '@jbrowse/core/util/types/mst'
import { types } from '@jbrowse/mobx-state-tree'

import type PluginManager from '@jbrowse/core/PluginManager'

const configSchema = ConfigurationSchema('HelpWidget', {})

const stateModel = types.model('HelpWidget', {
  id: ElementId,
  type: types.literal('HelpWidget'),
})

export default function HelpWidgetF(pluginManager: PluginManager) {
  pluginManager.addWidgetType(() => {
    return new WidgetType({
      name: 'HelpWidget',
      discardOnClose: true,
      heading: 'Help',
      configSchema,
      stateModel,
      ReactComponent: lazyWithPreload(
        () => import('./components/HelpWidget.tsx'),
      ),
    })
  })
}
```

- **The state model has `id` and `type`.** The `types.literal` tells
  MobX-state-tree which model a saved widget is. Add fields for what your widget
  shows, and pass their values when you open it.
- **`ReactComponent`** receives the state model as `model`. Lazy loading fetches
  its code the first time the widget opens.
- **`heading`** is the title in the drawer. `HeadingComponent` replaces it with
  a component that receives `model`.
- **`helpText`** adds a help button beside the title.
- **`discardOnClose: true`** removes the widget from the session when the user
  closes it. Set it on a widget that shows one result, such as a feature or a
  search. Without it, a closed widget and what it holds are saved with every
  session.

## Opening a widget

`session.openWidget(type, id, initialState)` adds the widget and shows it. This
is how a click on a feature opens the details panel:

<!-- include: packages/core/src/util/openFeatureWidget.ts#openWidget -->

```ts
const session = getSession(node)
if (!isSessionModelWithWidgets(session)) {
  return undefined
}
const track = getContainingTrack(node)
selectFeature(
  node,
  opts.feature ?? new SimpleFeature(featureData),
  opts.sourceTrackId,
)
if (!showsFeatureDetails(node)) {
  return undefined
}
const { type, id } = opts.widget ?? DEFAULT_FEATURE_WIDGET
const widget = session.openWidget(type, id, {
  featureData,
  parentFeature: opts.parentFeature,
  view: getContainingView(node),
  track,
  ...opts.extra,
})
return widget
```

- **Test the session first**, with `isSessionModelWithWidgets`. Not every
  session has a drawer.
- **The `id` is the widget's identity.** Opening a second widget under an id
  already in use replaces the first, as a click on another feature replaces the
  details panel. A search gives each query a separate id, so each result stays
  and the drawer's picker switches between them.
- **`createElementId()`**, from `@jbrowse/core/util/types/mst`, makes an id
  where nothing names the instance.

To replace or wrap a widget you do not own, use
[`Core-replaceWidget`](/docs/developer_guides/extension_points#core-replacewidget).

## Control the drawer

These are session actions, called as `session.setDrawerPosition('left')`:

<!-- prettier-ignore -->
| Action | Does |
| --- | --- |
| [`showWidget(widget)`](/docs/models/drawerwidgetsessionmixin#action-showwidget) | shows a widget and restores a minimized drawer |
| [`hideWidget(widget)`](/docs/models/drawerwidgetsessionmixin#action-hidewidget) | closes a widget, and removes it if its type sets `discardOnClose` |
| [`minimizeWidgetDrawer()`](/docs/models/drawerwidgetsessionmixin#action-minimizewidgetdrawer), [`showWidgetDrawer()`](/docs/models/drawerwidgetsessionmixin#action-showwidgetdrawer) | minimizes the drawer, keeping every widget, and restores it |
| [`setDrawerPosition('left')`](/docs/models/drawerwidgetsessionmixin#action-setdrawerposition) | moves the drawer to a side; the default is `'right'` |
| `updateDrawerWidth(500)` | sets the width in CSS pixels, 384 by default, and returns the width applied. The drawer is at least 128 px and leaves the views at least 150 px |
| `resizeDrawer(distance)` | moves the edge as a drag does, and returns the distance that fitted |

The last two bound the drawer by the window. In an embedded view, pass the width
of its container as a second argument.

The width is saved with the session. The side is a preference in the browser's
localStorage, so a session cannot set it: call `setDrawerPosition` after load.

## The drawer in an embedded view

`@jbrowse/react-linear-genome-view2` has the same drawer. Set `tracklist: true`
in the `view` prop to open the track selector in it. `height` bounds the view
and lets the drawer scroll:

<!-- include: products/jbrowse-react-linear-genome-view/examples-site/src/examples/FixedHeight.tsx -->

```tsx
import { LinearGenomeView } from '@jbrowse/react-linear-genome-view2'

export default function FixedHeight() {
  return (
    <LinearGenomeView
      height="400px"
      assembly={{
        name: 'volvox',
        uri: 'https://jbrowse.org/genomes/volvox/volvox.2bit',
      }}
      tracks={[
        {
          trackId: 'volvox_gff3',
          name: 'Volvox genes',
          uri: 'https://jbrowse.org/code/jb2/main/test_data/volvox/volvox.sort.gff3.gz',
        },
        {
          trackId: 'volvox_microarray',
          name: 'Microarray (BigWig)',
          uri: 'https://jbrowse.org/code/jb2/main/test_data/volvox/volvox_microarray.bw',
          displayDefaults: { height: 150 },
        },
        {
          trackId: 'volvox-long-reads-sv-bam',
          name: 'volvox-long reads with SV',
          uri: 'https://jbrowse.org/code/jb2/main/test_data/volvox/volvox-long-reads-sv.bam',
          displayDefaults: { height: 200 },
        },
      ]}
      view={{
        loc: 'ctgA:1..50,000',
        tracks: [
          'volvox_gff3',
          'volvox_microarray',
          'volvox-long-reads-sv-bam',
        ],
        tracklist: true,
      }}
      disableAddTracks
    />
  )
}
```

[Fixed height](https://jbrowse.org/storybook/lgv/fixed-height/) runs this
example. To open a widget from your own code you need the session, as
`state.session` from `useCreateViewState`; see
[Your own track list](https://jbrowse.org/storybook/lgv/track-list/). Then
`state.session.openWidget('MyWidget', 'myWidgetId', {})` opens a widget your
plugin registered.

### Keys the `view` prop takes {#what-the-view-prop-takes}

The keys of `InitState` are resolved once, as the view loads. The rest are
settings of the view, which are saved with the session:

<!-- include: plugins/linear-genome-view/src/LinearGenomeView/types.ts#initState -->

```typescript
export interface InitState {
  /**
   * A locstring, or several separated by spaces to open a discontinuous view:
   * `'chr3:25,325,000-25,361,000 chr10:58,716,500-58,718,500'`. Multiple
   * regions are the only declarative way to frame something spread across loci
   * (a derivative allele against its sources, a gene's partners in a fusion) --
   * `regions` takes whole chromosomes, not intervals.
   */
  loc?: string
  // fractional zoom-out applied around `loc` for context (passed to
  // navToLocString's `grow`), e.g. 0.2 pads a region by 20% on each side.
  // Ignored without `loc`.
  grow?: number
  // whether a `loc` that is a searched name also opens the track the name was
  // found in. Defaults to true only when `tracks` is empty; a host that opens
  // its own tracks outside the launch says false here.
  showHitTrack?: boolean
  assembly: string
  // restrict a whole-genome view to these assembly refNames (whole
  // chromosomes), in the order given. Names resolve through the assembly's
  // aliases, and may be globs or `genome` (see selectNamedRegions).
  // Ignored when `loc` is set (which navigates to a single region instead).
  regions?: string[]
  tracks?: TrackInit[]
  tracklist?: boolean
  nav?: boolean
  // a string entry is a locstring or a JSON-encoded HighlightType (the URL
  // wire-format); programmatic callers (createViewState/session JSON) can pass
  // an object directly. Each entry lands on the session's highlight list
  highlight?: (string | HighlightInput)[]
}

// Plain persisted view props a launch spec may set beside the launch keys.
// Unlike InitState these need no resolution — they stay on the view snapshot,
// where MST restores and validates them natively.
//
// Every declared property of the view, derived, minus the init keys (which mean
// something else here: `tracks` is trackIds to open, not built track models)
// and the view's identity. Nothing is listed, so a property is settable from a
// spec — and type-checked — from the line that declares it.
//
// That includes `header`, `emptyMessage`, `scalebarOnly`, `cytobands`, `axis`
// and `trackOutlines`, which are settable from the menu and are most of what a
// figure or an embed wants to say. The partition reads the same set off the
// model at wrap time.
export type LinearGenomeViewLaunchProps = Partial<
  Omit<
    SnapshotIn<LinearGenomeViewStateModel>,
    keyof InitState | 'id' | 'type' | 'launch'
  >
>
```

## See also

- [](/docs/developer_guides/extension_points)
- [](/docs/developer_guides/configuration_schema)
- [](/docs/developer_guides/pluggable_elements)
- [](/docs/embedded_components)
