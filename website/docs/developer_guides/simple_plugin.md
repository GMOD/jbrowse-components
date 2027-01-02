---
title: Writing a plugin
description: Scaffold a plugin from an official template
guide_category: Getting started
---

A plugin adds views, tracks, displays, adapters, widgets and other
[pluggable elements](/docs/developer_guides/pluggable_elements) to JBrowse, and
can change how the app behaves. Start from an official template, which builds,
tests and serves a working plugin. For a jexl function or a menu item with no
build step, write a [no-build plugin](/docs/developer_guides/no_build_plugin)
instead.

## Official templates

| Template                                                                                   | Bundler                       |
| ------------------------------------------------------------------------------------------ | ----------------------------- |
| [jbrowse-plugin-esbuild-template](https://github.com/GMOD/jbrowse-plugin-esbuild-template) | esbuild, faster builds        |
| [jbrowse-plugin-template](https://github.com/GMOD/jbrowse-plugin-template)                 | rollup, used by older plugins |

They are otherwise the same: pnpm, vitest unit tests, and Puppeteer end-to-end
tests against a nightly JBrowse. Each has a custom **view**, `src/HelloView`, as
its worked example.

### Load the template in JBrowse

1. Copy the template and serve it on port 9000. `pnpm dev` rebuilds when a file
   changes:

   ```bash
   git clone https://github.com/GMOD/jbrowse-plugin-esbuild-template jbrowse-plugin-my-project
   cd jbrowse-plugin-my-project
   rm -rf .git && git init
   pnpm install
   pnpm dev
   ```

2. In a second terminal, download JBrowse Web and serve it on port 3000:

   ```bash
   npx @jbrowse/cli create jbrowse2
   npx serve --listen 3000 jbrowse2
   ```

3. Open `http://localhost:3000/?config=http://localhost:9000/config.json`.
   JBrowse asks before it loads a plugin that is not in the plugin store: click
   **Yes, I trust it**.

The template's `config.json` names the plugin and opens its Hello view. Reload
the page after an edit.

### Name it

JBrowse loads one plugin per name, so rename it everywhere the name appears:

- the `name` field in `package.json`
- the class and its `name` field in `src/index.ts`
- the bundle's global and output file: `globalName` and `outfile` in
  `esbuild.mjs`, or the output `name` and file names in `rollup.config.mjs`
- the plugin's `name` and `url` in `config.json`, where `name` is the global
  minus its `JBrowsePlugin` prefix (`Template` for the template's global,
  JBrowsePluginTemplate)

### Draw on a track with v5

[](/docs/developer_guides/plotting_features) builds a custom track display. The
templates pin `@jbrowse/core` 4.x, which does not serve the packages it imports.
Until 5.0.0 ships, install the v5 packages from npm's `next` tag (their `latest`
is not v5), with `@jbrowse/plugin-linear-genome-view` for its types:

```bash
pnpm add -D @jbrowse/core@next @jbrowse/display-kit@next @jbrowse/render-core@next @jbrowse/plugin-linear-genome-view@next
```

Then set `mobx`, `mobx-react` and `@jbrowse/mobx-state-tree` to the ranges
`npm view @jbrowse/core@next dependencies` prints. With the template's older
ranges a plugin gets a second copy of each, and its typecheck fails with errors
that name neither package.

### Put it on your own JBrowse

`pnpm build` writes the bundle to `dist/`. Copy it where your JBrowse can fetch
it, or publish the package to npm, and add it to the
[`plugins` array](/docs/config_guides/plugins) of your `config.json`.

## What's in a plugin

A plugin is a class extending `Plugin`, and `name` is its only required member:

- **`install(pluginManager)`** registers pluggable elements and extension point
  callbacks.
- **`configure(pluginManager)`** runs after every plugin has installed. Add menu
  items and MobX autoruns here.
- **`version`** is what the plugin store shows beside the name.
- **`configurationSchema`** adds configuration slots under the plugin's `name`,
  as `configuration.MyPlugin.mySlot`.
- **`rootConfigurationSchema`** is a function of the plugin manager, whose
  result is spread into the root config. Use it for a schema built from what is
  registered.

In TypeScript, `session.configuration` types only the slots of core and the app.
Read your own through a config typed `AnyConfigurationModel`, as
plugin-linear-genome-view's `sessionTrackLabels` does.

### The bundle also runs in the RPC workers

JBrowse evaluates the bundle, `install()` and `configure()` in each RPC worker
too, where `pluginManager.rootModel` is undefined and there is no `window` or
`document`.

- **Guard main-thread work** on `pluginManager.rootModel`, as the
  [no-build plugin's menu item](/docs/developer_guides/no_build_plugin#adding-a-global-menu-item)
  does.
- **Read the DOM inside a function**, never at module scope. A bundle that
  throws at module scope is left out of the worker, and a track that needs it
  there shows an error naming the plugin. An embedded component with a worker
  moves to the main thread instead.

### When a plugin throws

On the main thread, a plugin loaded by url that throws fails alone, and the
session opens with a notice naming it. A throw from `install()` leaves the
plugin out. One from a function given to `addViewType` or its siblings, or from
`configure()`, leaves it partly registered, with the elements it created before
the throw.

## Guides for each element type

<!-- doclist:developer_guides category="Plugins" -->

## See also

- [](/docs/developer_guides/pluggable_elements)
- [](/docs/developer_guides/no_build_plugin)
- [](/docs/developer_guides/testing_plugins)
- [](/docs/developer_guides/imports_and_reexports)
