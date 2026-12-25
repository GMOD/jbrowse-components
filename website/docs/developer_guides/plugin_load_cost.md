---
title: What your plugin costs at load
description:
  A config that names your plugin downloads and evaluates all of it before
  anything draws — how to make that cost your registration rather than your
  whole bundle
guide_category: Plugins
sidebar_label: Load cost
---

JBrowse downloads and evaluates every plugin a config names before it draws
anything, and evaluates it again in each RPC worker. To load only what
registration needs:

1. Register state models and components lazily.
2. Build to several files, so the lazy parts are separate downloads.
3. Leave out of the bundle everything JBrowse already has.

## Register lazily

A view or display type accepts a function that imports its state model:

<!-- include: test_data/split_plugin/index.js#register -->

```js
pluginManager.addViewType(() => {
  return new ViewType({
    name: 'SplitView',
    // A thunk, so this module's graph does not name ./viewModel.js and the
    // bundler is free to put it in another chunk. Passing
    // `stateModelFactory()` here instead would register the same view and
    // cost the whole chunk at install.
    stateModel: () => import('./viewModel.js').then(f => f.default()),
    ReactComponent: () => null,
  })
})
```

Wrap `ReactComponent` in `lazy()` in the same way.

- **Open your view with
  [`launchView`](/docs/models/multipleviewssessionmixin#action-launchview)**,
  from your menu items and extension points too. It loads the model and then
  adds the view. `session.addView('MyView')` throws while the model is not
  loaded.
- **Saved sessions need no change.** JBrowse loads the types a session names
  before it opens it.
- **The config schema still loads at registration.** The config editor needs it
  before any model exists.

## Split the bundle, or the thunk defers nothing

Both official templates build one UMD file, with every lazy import inlined in
it. To get separate files from esbuild, change four settings and leave the rest,
including the `globalExternals` plugin, as it is:

- set `format: 'esm'`
- set `splitting: true`
- replace `outfile` with `outdir`
- publish the entry as `esmUrl`, with the whole `dist/` directory beside it,
  since the other files load relative to it

Before you move a published plugin off UMD:

- **An ESM build cannot have an integrity hash**, because dynamic import takes
  no integrity attribute.
- **One static import undoes the split.**
  `import { thing } from 'heavy-library'` at the top of a file the entry reaches
  puts the library back in the entry, and no compiler, linter or test reports
  it. Read your bundler's metafile to check.

## Externalize everything the host serves

`@jbrowse/core/ReExports/list` names every module JBrowse hands to plugins:
core, the display packages, React, MobX and Material UI. A module your build
does not externalize is a second copy of one already on the page.

Take the list from the newest `@jbrowse/core` you support. An older list is
shorter, so the build bundles the modules it leaves out, with everything they
import. If older hosts need a build of their own, publish it as a separate
version: the plugin store records a `jbrowseRange` for each.

## See also

- [](/docs/developer_guides/optimizations)
- [](/docs/developer_guides/simple_plugin)
- [](/docs/developer_guides/imports_and_reexports)
- [The measured version of this page](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/EAGER_BUNDLE.md),
  taking one published plugin through all three
