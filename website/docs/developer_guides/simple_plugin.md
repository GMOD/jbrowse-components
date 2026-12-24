---
title: Writing a plugin
description: Scaffold a plugin from an official template
guide_category: Getting started
---

Clone an official template, follow its README, and copy from its worked example.
Templates ship a working build and a local JBrowse instance to test against.

Plugins add new pluggable elements (views, tracks, displays, adapters, widgets,
etc.) and can modify application behavior by watching state. See
[pluggable elements](/docs/developer_guides/pluggable_elements) for the full
list of element types you can register.

## Official templates

| Template                                                                                   | Bundler |
| ------------------------------------------------------------------------------------------ | ------- |
| [jbrowse-plugin-esbuild-template](https://github.com/GMOD/jbrowse-plugin-esbuild-template) | esbuild |
| [jbrowse-plugin-template](https://github.com/GMOD/jbrowse-plugin-template)                 | rollup  |

They are otherwise the same: pnpm, vitest unit tests, and Puppeteer end-to-end
tests against a nightly JBrowse build. Pick esbuild for faster builds; rollup is
older and more widely referenced in existing examples.

Each template ships a custom **view** (`src/HelloView`) as its worked example.
For a custom track/display, scaffold from a template and then follow
[](/docs/developer_guides/plotting_features). Every code block in that guide is
generated from the complete plugin in `example-plugins/score-example/`.

The templates pin `@jbrowse/core` 4.x, whose re-export list names neither
`@jbrowse/display-kit` nor `@jbrowse/render-core`, so the imports in that guide
do not resolve in a template as cloned. Until 5.0.0 ships, a v5 display plugin
installs the three packages, and `@jbrowse/plugin-linear-genome-view` for its
types, from npm's `next` tag (their `latest` is not v5):

```bash
pnpm add -D @jbrowse/core@next @jbrowse/display-kit@next @jbrowse/render-core@next @jbrowse/plugin-linear-genome-view@next
```

Then set `mobx`, `mobx-react` and `@jbrowse/mobx-state-tree` to the ranges
`npm view @jbrowse/core@next dependencies` prints. A plugin that keeps the
template's older ranges gets a second copy of each, and its typecheck fails with
errors that name neither package.

## What's in a plugin

A plugin is a class extending `Plugin`. `name` is the only required member, and
JBrowse loads one plugin per name, so rename the plugin everywhere the template
README's "Renaming the plugin" section lists:

- the `name` field in `package.json`
- the class and its `name` field in `src/index.ts`
- the bundle's global and output file: `globalName` and `outfile` in
  `esbuild.mjs`, or the output `name` and file names in `rollup.config.mjs`
- the plugin's `name` and `url` in `config.json`, where `name` is the global
  minus its `JBrowsePlugin` prefix (`Template` for the template's global,
  JBrowsePluginTemplate)

The rest you implement as needed:

- **`install()`** — registers pluggable elements against the `pluginManager`.
- **`configure()`** — runs afterwards, typically to set up mobx autoruns over
  application state.
- **The bundle, `install()` and `configure()` also run in each RPC worker**,
  where `pluginManager.rootModel` is undefined and there is no `window` or
  `document`. A bundle that reads the DOM at module scope fails the worker's
  plugin load, and every track shows an error naming the plugin. Guard
  main-thread work on `pluginManager.rootModel`, as the
  [no-build plugin's menu item](/docs/developer_guides/no_build_plugin#adding-a-global-menu-item)
  does.
- **`version`** — what the plugin store shows beside the name.

On the main thread, a plugin loaded by url that throws fails alone: a throw from
`install()`, from a function given to `addViewType` or its siblings, or from
`configure()` leaves the plugin out, or partly registered (the elements it
created before the throw stay), and the session opens with a notice naming it.
In the RPC worker, a bundle that throws at module scope fails the worker's
plugin load, and every RPC call with it.

The element-specific guides walk through each type:

<!-- doclist:developer_guides category="Plugins" -->

A plugin can also add **configuration slots**, through one of two class members
that differ only in where they put the slots:

- `configurationSchema` nests them under the plugin's own `name`, so a slot
  reads as `configuration.MyPlugin.mySlot`. This is the one to reach for, since
  the slots are in a namespace named for the plugin.
- `rootConfigurationSchema` is a function of the plugin manager whose result is
  spread into the root config, for a schema that has to be built against what is
  registered.

In TypeScript, `session.configuration` names only the root slots core and the
app declare, so read a plugin namespace through a config typed
`AnyConfigurationModel`, as plugin-linear-genome-view's `sessionTrackLabels`
does.

For plugins that don't need a build step (e.g. jexl callbacks or small behavior
tweaks), see
[writing a no-build plugin](/docs/developer_guides/no_build_plugin).

## See also

- [](/docs/developer_guides/pluggable_elements)
- [](/docs/developer_guides/no_build_plugin)
- [](/docs/developer_guides/testing_plugins)
- [](/docs/developer_guides/imports_and_reexports)
