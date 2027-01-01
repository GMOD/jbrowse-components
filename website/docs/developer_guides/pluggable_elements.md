---
title: Pluggable elements
description: Overview of all element types a plugin can register
guide_category: Getting started
---

A plugin adds to JBrowse by registering pluggable elements from its `install()`
method. Pick the element by what you want to add:

<!-- prettier-ignore -->
| To add | Register | Guide |
| --- | --- | --- |
| a file format or data source | an adapter | [](/docs/developer_guides/creating_adapter) |
| a new way to draw a track | a display, and a track type if none fits | [](/docs/developer_guides/creating_display) |
| a panel beside the genome view, such as an alignment or a table | a view | [](/docs/developer_guides/creating_view) |
| a side panel or dialog | a widget | [](/docs/developer_guides/creating_widget) |
| a form in the "Add track" panel | an add-track workflow | [](/docs/developer_guides/creating_addtrack_workflow) |
| many tracks at once, from a hub or a server | a connection | [](/docs/developer_guides/creating_connection) |
| a source of names for the search box | a text search adapter | [](/docs/developer_guides/creating_text_search_adapter) |
| work that runs in a web worker | an RPC method | [](/docs/developer_guides/rpc_workers) |
| credentials for a data source | an internet account | [Internet account slots](/docs/config/baseinternetaccount) |
| a menu item, or a change to an element another plugin owns | an extension point callback | [](/docs/developer_guides/menus), [](/docs/developer_guides/extension_points) |

[](/docs/developer_guides/simple_plugin) covers the plugin class and how to load
it. Only one version of a plugin can be loaded on a page, even when several
products use it.

## Registration order

The plugin manager creates elements in this order, after every plugin's
`install()` has run:

<!-- BEGIN GENERATED ELEMENT_PHASES -->

<!-- prettier-ignore -->
| Phase | Element type | Registered with |
| --- | --- | --- |
| 1 | Adapter types | <code>pluginManager.addAdapterType()</code> |
| 2 | Text search adapter types | <code>pluginManager.addTextSearchAdapterType()</code> |
| 3 | Display types | <code>pluginManager.addDisplayType()</code> |
| 4 | Track types | <code>pluginManager.addTrackType()</code> |
| 5 | Connection types | <code>pluginManager.addConnectionType()</code> |
| 6 | View types | <code>pluginManager.addViewType()</code> |
| 7 | Widget types | <code>pluginManager.addWidgetType()</code> |
| 8 | RPC method types | <code>pluginManager.addRpcMethod()</code> |
| 9 | Internet account types | <code>pluginManager.addInternetAccountType()</code> |
| 10 | Add track workflow types | <code>pluginManager.addAddTrackWorkflowType()</code> |

<!-- END GENERATED ELEMENT_PHASES -->

An element can look up only what an earlier phase built. A track type, for
example, can look up a display type by name.

## Views, tracks and displays

- A **view** is a container that usually holds tracks.
- A **track** pairs data, read by an adapter, with one or more displays.
- A **display** draws the track in one type of view, so one track can appear in
  several view types.

## View types

- `LinearGenomeView` - the linear view of a genome
- `CircularView` - a Circos-like whole genome view
- `DotplotView` - a comparative 2-D view of two genomes
- `LinearSyntenyView` - two or more linear views stacked, with synteny drawn
  between them
- `BreakpointSplitView` - two linear views on the two sides of a structural
  variant
- `SpreadsheetView` - a table of a feature file
- `SvInspectorView` - holds a `CircularView` and a `SpreadsheetView`

Each has a state-model page under [](/docs/models).

## Adapters

An adapter parses a data format. `BamAdapter` wraps `@gmod/bam`, and
`CramAdapter` wraps `@gmod/cram` and reads its reference sequence from the
assembly. One adapter can wrap others, as `MultiWiggleAdapter` does with its
`subadapters`. [](/docs/config_guides/file_types) maps each format to its
adapter.

## Track types

- `AlignmentsTrack` (from `@jbrowse/plugin-alignments`) - reads and their
  coverage, drawn by `LinearAlignmentsDisplay`
- `VariantTrack` (from `@jbrowse/plugin-variants`) - variants
- `FeatureTrack` (from `@jbrowse/plugin-features`) - genes and other features

A track type can add formats to **Save track data** and name the widget a
feature click opens, with `featureWidget`. Most of its menu comes from its
displays' `trackMenuItems()`.

## Displays

A display decides what the track draws and which regions it fetches: the view's
`staticBlocks`, which stay the same while scrolling, or its `dynamicBlocks`,
which follow the view. [](/docs/config_guides/tracks#configuring-displays) lists
the displays of each track type.

## Rendering

- **The worker** fetches features through an RPC method and returns typed
  arrays, in absolute genomic coordinates.
- **The main thread** draws them with WebGPU, or WebGL2, or Canvas2D. Every
  built-in display has a Canvas2D draw function, and SVG export runs it, so the
  export matches the screen.
- **`DisplayChrome`** wraps every canvas display. It draws the loading scrim,
  the error banner, the "region too large" message and the retry after a render
  error, from one getter,
  [`displayPhase`](/docs/models/multiregiondisplaymixin#getter-displayphase):
  `loading`, `canceled`, `error`, `tooLarge`, `renderError` or `ready`.

A new display gets that getter from the
[foundation mixin](/docs/developer_guides/creating_display#display-foundations)
it composes. [](/docs/developer_guides/creating_gpu_display) builds one.

## Widgets

Most of the app's own panels are widgets, the plugin store and the track
selector included. Plugin authors meet these first:

- `BaseFeatureWidget` - the feature details panel, which
  `AlignmentsFeatureWidget` extends for reads
- `ConfigurationEditorWidget` - the settings editor of a track
- `AddTrackWidget` and `AddConnectionWidget` - the two add forms

## Other elements in the tree

- **Connections**: `UCSCTrackHubConnection`, `JB2TrackHubConnection` and
  `JBrowse1Connection`.
- **RPC methods**: the wiggle plugin's `RenderMultiWiggleData` and
  `MultiWiggleClusterScoreMatrix`.
- **Internet accounts**: three in `@jbrowse/plugin-authentication`, for an OAuth
  server, HTTP basic auth and a bearer token. A cloud drive's account extends
  the OAuth one, from
  `pluginManager.getInternetAccountType('OAuthInternetAccount')`: it overrides
  `getFetcher` to call the provider's API through `fetchWithToken`, which renews
  an expired token, and `browseLabel` and `chooseLocation` put its file picker
  in the Add Track form.
  [`pluginAccount.test.ts`](https://github.com/GMOD/jbrowse-components/blob/main/plugins/authentication/src/pluginAccount.test.ts)
  builds one.

## See also

- [](/docs/developer_guides/simple_plugin)
- [](/docs/developer_guides/configuration_schema)
