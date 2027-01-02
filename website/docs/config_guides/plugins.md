---
title: Plugins
description: Adding first- and third-party plugins via config.json
guide_category: Core configuration
---

In jbrowse-web and jbrowse-desktop, the top-level `plugins` array lists what to
load: a published plugin by its plugin-store entry, and a plugin you host
yourself by its url.

```json
{
  "plugins": [
    { "storePlugin": "MsaView" },
    {
      "name": "MyPlugin",
      "url": "https://example.com/plugins/myplugin.umd.js"
    },
    {
      "name": "MyLocalPlugin",
      "umdLoc": { "uri": "myplugin.umd.js" }
    }
  ]
}
```

- **`storePlugin` is the name the [plugin store](/plugin_store/) lists it
  under.** When the config loads, JBrowse picks a build published for its own
  version, and checks a UMD build's integrity hash. The config pins no url or
  version, so use this form in a config that will be read for years, such as a
  track hub.
- **`name` must match a UMD build's global**, `JBrowsePlugin<name>`, which the
  bundler sets (esbuild's `globalName`, rollup's `output.name`). The plugin
  templates build `JBrowsePluginTemplate`, so their config gives
  `"name": "Template"`. An ESM build or a store entry supplies its own name.
- **Embedded components load plugins inline**; see the
  [inline plugins example](https://jbrowse.org/storybook/lgv/inline-plugin/).
- **A plugin from the config has a lock icon** under **Installed plugins** in
  the plugin store, and only an edit to the config removes it.

<Figure src="/img/plugin_store.png" caption="The plugin store, opened from the Tools menu."/>

## Naming a build directly

`url` is the simplest field and equals `umdUrl`. The others differ in module
format and in what the path resolves against:

| Field    | Module format | Path resolved relative to |
| -------- | ------------- | ------------------------- |
| `url`    | UMD           | index.html                |
| `umdUrl` | UMD           | index.html                |
| `umdLoc` | UMD           | config.json               |
| `esmUrl` | ESM           | index.html                |
| `esmLoc` | ESM           | config.json               |

`umdLoc`/`esmLoc` suit a plugin file that lives beside config.json. Both formats
load on the main thread and in the RPC workers. An ESM build can split into
chunks that load when first used, which a UMD build cannot; see
[](/docs/developer_guides/plugin_load_cost).

Add `integrity` beside a UMD url to have the browser check the bytes against the
hash before running them; the store publishes one for each UMD build.

A url pins the build chosen when the config was written, and `storePlugin`
resolves the build at load time. A config can give both: the ref for a JBrowse
that resolves it, the url for one that does not, and as the fallback when the
store cannot be reached:

```json
{
  "plugins": [
    {
      "storePlugin": "MsaView",
      "name": "MsaView",
      "url": "https://jbrowse.org/plugins/jbrowse-plugin-msaview/3.10.0/dist/jbrowse-plugin-msaview.umd.production.min.js"
    }
  ]
}
```

An `integrity` hash in such an entry covers only the fallback url. Beside a
`storePlugin` with no url, it is not read, and `jbrowse validate` reports it.

## `cjsUrl`

A plugin entry naming `cjsUrl` fails that plugin by name, and the config opens
without it. Use `url`/`umdUrl` or `esmUrl`.

## See also

- [](/docs/user_guides/plugin_store)
- [](/docs/developer_guide/)
- [No-build plugin](/docs/developer_guides/no_build_plugin)
- [Simple plugin tutorial](/docs/developer_guides/simple_plugin)
- [Listing a plugin in the store](https://github.com/GMOD/jbrowse-plugin-list)
