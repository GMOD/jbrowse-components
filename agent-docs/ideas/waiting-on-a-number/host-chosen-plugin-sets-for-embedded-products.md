---
name: host-chosen-plugin-sets-for-embedded-products
description: A bring-your-own host cannot ship only the plugins it uses: createModel concatenates its plugins onto a hardcoded corePlugins array, and a runtime allowlist saves zero bytes. The minimal change is a parameter; measure what the one BYO page that swaps product plugins would save first.
---

# Host-chosen plugin sets for embedded products

A bring-your-own host cannot ship only the plugins it uses: `createModel`
concatenates its `runtimePlugins` onto a static `corePlugins` list. A runtime allowlist
saves zero bytes, since size is the static module graph.

The change is a parameter: an optional core-plugin array on `createModel`, and
`createSessionModel` / `createConfigModel` published from the package entry. The
worker half is open already (`initializeWorker(corePlugins, opts)`), and
`createEmbeddedRootModel` takes a `pluginManager`.

Decide first: a session naming an omitted track type fails at hydrate, so the
error must name the plugin; the two factories then ossify
([PLUGIN_ABI_STABILITY](../../reference/PLUGIN_ABI_STABILITY.md)).

**Measure first.** `Synteny.tsx`, the one page on `react-app2`, is 697 KB gzip
against 514-559 with ten fewer plugins: ~15-18 KB a plugin, a correlation on one
page. Build the `ultraminimal` page against a hand-cut array and run that site's
`measureEagerBundle.mjs`.
