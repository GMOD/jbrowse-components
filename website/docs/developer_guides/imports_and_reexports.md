---
title: Dependencies and re-exports
description:
  What JBrowse provides as shared libraries (re-exports) versus what your plugin
  bundles itself from npm, and how to import each
guide_category: Core concepts
---

Your plugin runs inside the JBrowse app and shares its JavaScript runtime, so
what you import falls in two groups:

- **Re-exports** are libraries JBrowse has already loaded: React, MobX,
  `@jbrowse/mobx-state-tree`, Material UI and
  [four `@jbrowse` packages](#what-is-re-exported). Your plugin uses JBrowse's
  copy.
- **Everything else** is bundled into your plugin.

Write an ordinary `import` for both. The plugin template's build leaves the
re-exports out of the bundle. [Quick reference](#quick-reference) has the
no-build form.

## Why re-exports exist

Some libraries break when two copies are loaded:

- **React**: "Invalid hook call" errors, and contexts that read as empty.
- **MobX and MobX-state-tree**: a reaction in one copy does not see a change in
  the other, and snapshots, references and `types` do not match.
- **Material UI and emotion**: the theme and the style cache are not shared.
- **`@jbrowse/core`**: the base classes, the configuration system and the model
  types have to be the objects JBrowse registers against.

## What is re-exported

- **Frameworks**: `react` (with `react/jsx-runtime`), `react-dom` (with
  `react-dom/client`), `mobx`, `mobx-react`, and `@jbrowse/mobx-state-tree`, our
  fork, which is also served as `mobx-state-tree`.
- **Styling**: `@mui/material` and its component subpaths such as
  `@mui/material/Button`, `@mui/material/styles`, `tss-react` and
  `@mui/x-data-grid`.
- **`@jbrowse/core`, `@jbrowse/display-kit`, `@jbrowse/render-core` and
  `@jbrowse/display-ui`**, at every subpath they publish. Your editor completes
  these.

The full list is
[`packages/core/src/ReExports/list.ts`](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/ReExports/list.ts).

Your build bundles every other `@jbrowse` package. A helper such as
`@jbrowse/cigar-utils` is fine to bundle. Do not import another plugin's
package, such as `@jbrowse/plugin-linear-genome-view`, except for its types: the
bundle would hold a second copy of that plugin's models.

**In the RPC worker, part of the list is a stub.** Your bundle runs there too,
where nothing renders, so a module that reaches react-dom, a Material UI
component, the data grid or floating-ui is replaced by a stub.

- Reading a stub gives a zero, an empty list or another stub, with no error.
- Import what the worker computes with from a subpath that is real there.
  Adapters, RPC methods and state-model mixins always are.

<!-- BEGIN GENERATED REEXPORT_MODULES -->

<!-- prettier-ignore -->
| Package | What it provides | Subpaths | Real in the RPC worker |
| --- | --- | --- | --- |
| [`@jbrowse/core`](/docs/api/core) | JBrowse 2 core libraries used by plugins | 314 | 263 of 314 subpaths; the rest stubbed |
| `@jbrowse/display-kit` | The display integration layer a track type is built on: the fetch foundations, the byte gate, the display chrome, SVG export, and the RegionHost view contract | 111 | 86 of 111 subpaths; the rest stubbed |
| [`@jbrowse/display-ui`](/docs/api/display-ui) | The UI a display draws that is not data: the swappable chrome contract, its toolkit-free implementations, and the track overlay layer | 5 | 3 of 5 subpaths; the rest stubbed |
| `@jbrowse/render-core` | GPU/Canvas2D rendering primitives for JBrowse displays: the HAL, the draw-lifecycle mixin, per-region/global backend bases, and the React backend hooks | 42 | all of it |

<!-- END GENERATED REEXPORT_MODULES -->

## Bundled dependencies

Import anything else (`d3`, `lodash-es`, a file parser, your own helpers) as
usual, and your bundler includes it.

A module or a name can be missing only when JBrowse is a different release from
the `@jbrowse/core` you built against:

- **A missing module** throws as the bundle loads, naming the module, and
  JBrowse shows one notification.
- **A missing name** in a module that is served reads as `undefined`.
  [Checking imports against the host](#checking-imports-against-the-host)
  catches both at build time.

## Standalone helper packages

JBrowse publishes these packages of parsing and scale code to npm:

<!-- BEGIN GENERATED HELPER_PACKAGES -->

<!-- prettier-ignore -->
| Package | What it provides | How to use it |
| --- | --- | --- |
| [`@jbrowse/display-ui`](/docs/api/display-ui) | The UI a display draws that is not data: the swappable chrome contract, its toolkit-free implementations, and the track overlay layer | Served by the host; a plugin build externalizes it |
| [`@jbrowse/cigar-utils`](/docs/api/cigar-utils) | Pure CIGAR, cs and mismatch parsers and types — no rendering or framework deps | Bundled into your plugin; it imports no framework and not `@jbrowse/core` |
| [`@jbrowse/modifications-utils`](/docs/api/modifications-utils) | Pure MM/ML base-modification tag parsers (methylation, etc.) | Bundled into your plugin; it imports no framework and not `@jbrowse/core` |
| [`@jbrowse/sv-core`](/docs/api/sv-core) | Breakpoint split view launchers, the breakend chain walk, and connector drawing constants shared by the alignments and split-view plugins | Bundled into your plugin; its imports of `@jbrowse/core`, `@jbrowse/mobx-state-tree`, `mobx`, `mobx-react`, `react`, `react-dom` stay external and resolve to the host's copies |
| [`@jbrowse/synteny-core`](/docs/api/synteny-core) | Shared utilities for synteny and dotplot rendering | Bundled into your plugin; its imports of `@jbrowse/core`, `@jbrowse/mobx-state-tree`, `mobx`, `mobx-react`, `react`, `react-dom` stay external and resolve to the host's copies |
| [`@jbrowse/tree-sidebar`](/docs/api/tree-sidebar) | Shared tree sidebar component for multi-sample displays | Bundled into your plugin; its imports of `@jbrowse/core`, `@jbrowse/mobx-state-tree`, `mobx`, `mobx-react`, `react`, `react-dom` stay external and resolve to the host's copies |
| [`@jbrowse/wiggle-core`](/docs/api/wiggle-core) | Score-axis scale, autoscale, config mixins and plot chrome shared by wiggle, Manhattan, mark and coverage displays | Bundled into your plugin; its imports of `@jbrowse/core`, `@jbrowse/mobx-state-tree`, `mobx`, `mobx-react`, `react`, `react-dom` stay external and resolve to the host's copies |

<!-- END GENERATED HELPER_PACKAGES -->

A bundled helper still uses JBrowse's copy of core and React, because the build
leaves those imports out. A no-build plugin has no bundler, so it can use only a
served package. The linked API pages list each package's functions.

## How to import, by plugin type

### Build-step plugins (template)

`LinearScoreDisplay`, from the
[worked example plugin](/docs/developer_guides/plotting_features), imports both
kinds the same way:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/model.ts#imports -->

```ts
import { ConfigurationReference, getConf } from '@jbrowse/core/configuration'
import { BaseDisplay } from '@jbrowse/core/pluggableElementTypes/models'
import { getContainingView } from '@jbrowse/core/util'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import MultiRegionDisplayMixin from '@jbrowse/display-kit/MultiRegionDisplayMixin'
import StoredHoverMixin from '@jbrowse/display-kit/StoredHoverMixin'
import TrackHeightMixin from '@jbrowse/display-kit/TrackHeightMixin'
import { fetchEachRegion } from '@jbrowse/display-kit/fetchEachRegion'
import { types } from '@jbrowse/mobx-state-tree'
import { installUpload } from '@jbrowse/render-core/installUpload'
import { inkOfInstances } from '@jbrowse/render-core/marks'

import { SCORE_MARKS } from './scoreMarks.ts'
```

- **The template reads the list from the installed `@jbrowse/core`**, so you do
  not keep it yourself. A package that is not on it, such as `d3-scale`, is
  bundled.
- **The templates pin `@jbrowse/core` 4.x**, whose list has neither
  `@jbrowse/display-kit` nor `@jbrowse/render-core`. For a v5 display, install
  the packages from the `next` tag, as
  [](/docs/developer_guides/simple_plugin#draw-on-a-track-with-v5) describes.
- **Three kinds of subpath are published but not served**: core's `ReExports/*`,
  render-core's `shaders/*` and display-kit's `conformance/*`.
- **A plugin needs a JBrowse at least as new as the `@jbrowse/core` it was built
  with.**
- **Leave `"type": "module"` out of `package.json`**, as the templates do. With
  it, the esbuild template's build gives a default import of some modules, such
  as `@jbrowse/core/pluggableElementTypes/RpcMethodType`, the module object
  instead of its default, and the plugin fails where it extends or calls it. A
  named import works either way.

### Checking imports against the host

`@jbrowse/core/ReExports/hostShim` is an esbuild plugin that leaves the
re-exports out of the bundle and checks each import by name. Pass
`hostShim({ pluginName: 'MyPlugin' })` in esbuild's `plugins`, as
[BLAT's UMD build](https://github.com/GMOD/jbrowse-plugin-blat/blob/main/scripts/umdBuild.ts)
does.

- **At build time**, importing a name the installed `@jbrowse/core` does not
  serve is an error at that line. The installed version is therefore the oldest
  JBrowse the plugin supports.
- **In an older JBrowse that lacks a name**, the plugin gets a function that
  throws an error naming it when called, constructed or rendered. A missing
  constant is that function too, so a property read off it is `undefined` and
  nothing throws.
- **To find an import a newer JBrowse dropped**, build with `write: false`
  against its names:
  `hostShim({ pluginName, names: await fetchHostNames('main') })`.

### What your tsconfig needs

If every subpath import fails with
`TS2307: Cannot find module '@jbrowse/core/util'`, your tsconfig sets
`moduleResolution` to `"node"`, which does not read a package's `exports` map.
Set it to `bundler`, `node16` or `nodenext`:

```json
{
  "compilerOptions": {
    "moduleResolution": "bundler"
  }
}
```

The templates set it, and leaving it out also works, since `bundler` is
TypeScript's default now. TypeScript 6 deprecates `"node"` and TypeScript 7
removes it.

### No-build plugins

A [no-build plugin](/docs/developer_guides/no_build_plugin) gets a re-exported
module at run time with `pluginManager.jbrequire`:

<!-- include: test_data/no_build_plugin/esmplugin.js#jbrequire -->

<!-- prettier-ignore -->
```js
const { ConfigurationSchema } = pluginManager.jbrequire(
  '@jbrowse/core/configuration',
)
const WidgetType = pluginManager.jbrequire(
  '@jbrowse/core/pluggableElementTypes/WidgetType',
)
const { ElementId } = pluginManager.jbrequire(
  '@jbrowse/core/util/types/mst',
)
const { types } = pluginManager.jbrequire('@jbrowse/mobx-state-tree')

const React = pluginManager.jbrequire('react')
```

A module that is not on the list throws:

```text
No jbrequire re-export defined for 'd3-scale'. The host serves what
@jbrowse/core/ReExports/list names: the framework singletons, Material UI, and
subpaths of @jbrowse/core, @jbrowse/display-kit, @jbrowse/display-ui and
@jbrowse/render-core. Anything else, bundle into the plugin.
```

Paste such a dependency into your file, or switch to a build-step plugin.

## Quick reference

| You need                                   | Build-step plugin                         | No-build plugin                           |
| ------------------------------------------ | ----------------------------------------- | ----------------------------------------- |
| React, MobX, MST, MUI, tss-react           | `import` normally (template externalizes) | `pluginManager.jbrequire('react')`        |
| `@jbrowse/*` packages (in the table above) | `import` from `@jbrowse/...`              | `pluginManager.jbrequire('@jbrowse/...')` |
| Any other npm package                      | `import` normally (gets bundled)          | inline it, or use a build-step plugin     |

## A second copy of `@jbrowse/core` is the failure to avoid {#jbrowsecore-paths-not-in-the-list}

A 4.x `@jbrowse/core` lists only some of core's subpaths, so a plugin built
against it bundles its own copy of any other one it imports. With two copies, a
file opened from the user's computer may not reach the worker, and a React
context reads as empty.

A v5 core serves every subpath a plugin's code imports. Rebuild against it to
fix this.

## See also

- [](/docs/developer_guides/simple_plugin)
- [](/docs/developer_guides/no_build_plugin)
- [](/docs/developer_guides/pluggable_elements)
- [PLUGIN_ABI_STABILITY.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/PLUGIN_ABI_STABILITY.md)
  — why a shipped name stays, and what removing one breaks
