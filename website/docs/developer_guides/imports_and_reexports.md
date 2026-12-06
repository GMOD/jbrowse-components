---
title: Dependencies and re-exports
description:
  What JBrowse provides as shared libraries (re-exports) versus what your plugin
  bundles itself from npm, and how to import each
guide_category: Core concepts
---

Your plugin runs _inside_ the host JBrowse app, sharing its JavaScript runtime,
so an import resolves one of two ways:

- Re-exports are a fixed set of libraries the host already loaded. Your plugin
  must use the host's copy instead of bundling one.
- Everything else is any other npm package. Your plugin bundles it normally.

Import React, MobX, MST, MUI and the `@jbrowse` packages listed below normally
(the plugin template externalizes whichever of them its installed
`@jbrowse/core` lists to the host's copy); everything else gets bundled into
your plugin.

## Why re-exports exist

Some libraries break if two copies load at once. If your plugin bundled its own
React or MobX, the host's instance and yours would run side by side:

- React - "Invalid hook call" errors and broken context; hooks only work against
  the React instance that rendered the tree.
- mobx / mobx-state-tree - observability and type identity are per-instance. Two
  MobX copies means reactions don't fire across the boundary; two MST copies
  means snapshots, references, and `types` identity don't line up.
- MUI / emotion - theming and style injection rely on a shared context and style
  cache.
- `@jbrowse/core` - pluggable-element base classes, the configuration system,
  and shared model types must be the same objects the host registers against.

JBrowse therefore loads one copy of each and **re-exports** it to plugins.

## What is re-exported

The list is in
[`packages/core/src/ReExports/list.ts`](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/ReExports/list.ts),
generated from the `exports` map of each package, and the table below is
generated from the same run. The categories:

- Framework singletons - `react` (with `react/jsx-runtime`), `react-dom` (with
  `react-dom/client`), `mobx`, `mobx-react`, and `@jbrowse/mobx-state-tree`, our
  internal MST fork, which is also aliased from plain `mobx-state-tree`.
- Styling - `@mui/material` and its per-component subpaths (e.g.
  `@mui/material/Button`), `@mui/material/styles`, `tss-react`,
  `@mui/x-data-grid`.
- `@jbrowse/core` and the display toolkit (`@jbrowse/display-kit`,
  `@jbrowse/render-core`, `@jbrowse/display-ui`), at every subpath their
  `exports` maps publish. Your editor's completion on these is the list of what
  you can import.

Every other `@jbrowse` package is bundled into your plugin. A helper package
such as `@jbrowse/cigar-utils` is bundled like any npm dependency, and another
plugin's package (`@jbrowse/plugin-linear-genome-view`, ...) is not something a
plugin imports at runtime: bundling one gives your plugin a second copy of that
plugin's models.

A plugin's one bundle is evaluated on the main thread and again in the RPC
worker, where nothing renders. The worker serves a module for real unless the
module reaches react-dom, a Material UI component, the data grid or floating-ui,
in which case it serves a stub that lists the module's export names, so your
bundle still evaluates there. The stub is inert — every read and call on it
returns another stub, so a number taken off one is 0 and a list is empty — and
it reports nothing when that happens. Put anything the worker has to compute on
a subpath the worker serves for real. The last column shows how much of each
package that is; an adapter, an RPC method or a state-model mixin is always real
in both realms.

<!-- BEGIN GENERATED REEXPORT_MODULES -->

<!-- prettier-ignore -->
| Package | What it provides | Subpaths | Real in the RPC worker |
| --- | --- | --- | --- |
| [`@jbrowse/core`](/docs/api/core) | JBrowse 2 core libraries used by plugins | 308 | 257 of 308 subpaths; the rest stubbed |
| `@jbrowse/display-kit` | The display integration layer a track type is built on: the fetch foundations, the byte gate, the display chrome, SVG export, and the RegionHost view contract | 110 | 88 of 110 subpaths; the rest stubbed |
| [`@jbrowse/display-ui`](/docs/api/display-ui) | The UI a display draws that is not data: the swappable chrome contract, its toolkit-free implementations, and the track overlay layer | 5 | 3 of 5 subpaths; the rest stubbed |
| `@jbrowse/render-core` | GPU/Canvas2D rendering primitives for JBrowse displays: the HAL, the draw-lifecycle mixin, per-region/global backend bases, and the React backend hooks | 42 | all of it |

<!-- END GENERATED REEXPORT_MODULES -->

## Bundled dependencies

Anything not in that list (`d3`, `lodash-es`, a file-format parser, your own
helpers): `import` it normally and your bundler includes it in your plugin's
output. These libraries tolerate more than one copy, so they are not shared.

A `@jbrowse` subpath the exports map does not publish is not importable at all,
so a plugin bundles no served module. Every JBrowse product serves the same four
packages, so a host lacks a module or a name only when it is a different release
from the `@jbrowse/core` the plugin was built against: an older one that
predates the name, or a newer one that removed it. A bundle that reads a module
the host does not serve throws when it is evaluated, naming the module, so the
failure is one notification rather than an `undefined is not a function`
somewhere later. A missing name inside a served module is covered under
[Checking imports against the host](#checking-imports-against-the-host).

## Standalone helper packages

JBrowse publishes several helper packages to npm alongside `@jbrowse/core`, so
the parsing and scale math is already written. The third column says whether the
host serves a package or your build bundles it.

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

A bundled helper package keeps one copy of core: its own imports of
`@jbrowse/core` and the React/MobX stack are served keys, so the plugin build
leaves them external and they resolve to the host's copies. A no-build plugin
has no bundler, so it can use a served package only.

The exported functions for each are documented on the linked API pages and
mirrored into the package's README on npm.

## How to import, by plugin type

### Build-step plugins (template)

Import everything normally. `LinearScoreDisplay`, from the
[worked example plugin](/docs/developer_guides/plotting_features), imports both
kinds without distinguishing them:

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

The [plugin templates](/docs/developer_guides/simple_plugin) mark the re-export
list as **external**. Their build configs read `ReExports/list.ts` from the
installed `@jbrowse/core`, so you do not maintain the set yourself, and a
dependency that is not on the list — `d3-scale`, say — is bundled into the
plugin. The templates pin `@jbrowse/core` 4.x, whose list names neither
`@jbrowse/display-kit` nor `@jbrowse/render-core`. With the three packages
installed from the `next` tag, as
[](/docs/developer_guides/simple_plugin#official-templates) describes, the list
names every subpath the four served packages publish except core's
`ReExports/*`, render-core's `shaders/*` and display-kit's `conformance/*`, and
every import above resolves to the host's copy at runtime. A plugin rebuilt
against a newer `@jbrowse/core` externalizes whatever that version's list names,
and needs a host at least that new.

Leave `"type": "module"` out of the plugin's `package.json`, as the templates
do. With it, an esbuild build that maps the host's modules to globals, as the
esbuild template's build does, hands a default import of a served module that
also has named exports, such as
`@jbrowse/core/pluggableElementTypes/RpcMethodType`, the module object instead
of its default, and the plugin fails where it extends or calls that import.
Where the module has a named export, importing that works either way.

### Checking imports against the host

`@jbrowse/core/ReExports/hostShim` is an esbuild plugin that does the
externalizing and checks each import by name:

- importing a name the installed `@jbrowse/core` does not serve fails the build
  at that line
- on an older host that lacks a name, the plugin receives a function in its
  place that throws an error naming it when called, constructed or rendered; a
  missing name that is a value, such as an object of constants, reads as that
  function too, so a property read off it is `undefined` and nothing throws

Pass `hostShim({ pluginName: 'MyPlugin' })` in esbuild's `plugins`;
[BLAT's UMD build](https://github.com/GMOD/jbrowse-plugin-blat/blob/main/scripts/umdBuild.ts)
is a working one.

The installed `@jbrowse/core` is the oldest host the plugin supports. To find an
import a newer host dropped, build with `write: false` against that host's
names: `hostShim({ pluginName, names: await fetchHostNames('main') })`.

### What your tsconfig needs

`@jbrowse/core` addresses its subpaths through an `exports` map, which
TypeScript reads under `moduleResolution` `bundler`, `node16` or `nodenext`.
Under the older `"node"` setting it reads no `exports` map at all, so every
subpath import fails with `TS2307: Cannot find module '@jbrowse/core/util'` and
a note naming the resolution setting. The published package is intact; the one
line to change is in your own tsconfig:

```json
{
  "compilerOptions": {
    "moduleResolution": "bundler"
  }
}
```

The [plugin templates](/docs/developer_guides/simple_plugin) already set it, so
a plugin started from one never meets this. Leaving `moduleResolution` out
entirely also works, because TypeScript now defaults to `bundler`. The error
appears only with a tsconfig that sets `"node"` explicitly, which was the
default years ago and which older plugins still set. TypeScript 6 deprecates
that setting and TypeScript 7 removes it.

### No-build plugins

A [no-build plugin](/docs/developer_guides/no_build_plugin) has no bundler to
externalize anything, so it pulls re-exported modules at runtime with
`pluginManager.jbrequire`:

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

`jbrequire` resolves only the modules on the re-export list. Requesting anything
else throws:

```text
No jbrequire re-export defined for 'd3-scale'. The host serves what
@jbrowse/core/ReExports/list names: the framework singletons, Material UI, and
subpaths of @jbrowse/core, @jbrowse/display-kit, @jbrowse/display-ui and
@jbrowse/render-core. Anything else, bundle into the plugin.
```

With no bundler, a non-re-exported dependency has to be loaded another way:
inline it into your single file, or switch to a build-step plugin.

## Quick reference

| You need                                   | Build-step plugin                         | No-build plugin                           |
| ------------------------------------------ | ----------------------------------------- | ----------------------------------------- |
| React, MobX, MST, MUI, tss-react           | `import` normally (template externalizes) | `pluginManager.jbrequire('react')`        |
| `@jbrowse/*` packages (in the table above) | `import` from `@jbrowse/...`              | `pluginManager.jbrequire('@jbrowse/...')` |
| Any other npm package                      | `import` normally (gets bundled)          | inline it, or use a build-step plugin     |

## A second copy of `@jbrowse/core` is the failure to avoid {#jbrowsecore-paths-not-in-the-list}

A build-step plugin that imports a core subpath missing from its host list, or
imports `@jbrowse/display-kit`, which reaches 33 of them, bundles a copy of that
code beside the host's. A plugin built against a list older than the generated
one, which named 25 of core's subpaths, can do this. One published plugin
bundled 84 files of core that way, including the blob map JBrowse uses to send a
locally opened file to the worker and a React context the host's provider never
reaches. From v5, every published subpath a plugin's code imports is served (the
exceptions are the host's own registry modules, shader sources and test
helpers), so a plugin built against a v5 `@jbrowse/core` cannot, and rebuilding
an older one against it fixes it. The templates' pinned 4.x core still has the
older list.

## See also

- [](/docs/developer_guides/simple_plugin)
- [](/docs/developer_guides/no_build_plugin)
- [](/docs/developer_guides/pluggable_elements)
- [PLUGIN_ABI_STABILITY.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/PLUGIN_ABI_STABILITY.md)
  — why a shipped name stays, and what removing one breaks
