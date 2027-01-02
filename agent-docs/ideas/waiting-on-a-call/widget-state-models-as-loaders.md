---
name: widget-state-models-as-loaders
description: "Views and displays register their state model as a loader and widgets cannot, so every page and RPC worker loads the track selector's and the add-track form's models: up to 8 KB gzipped. `session.addWidget` returns the model synchronously and plugins call it, so this is an API change."
---

# Widget state models as loaders

`WidgetType` takes a built `stateModel`, where `ViewType` and `DisplayType` extend
`LazyStateModelElement` and take `() => import(...)`. On a page that opens no drawer,
the track selector's model and what it alone imports leave 6.0 KB gzipped unrun and
`AddTrackWidget`'s 1.7 KB (`probe-unused-bytes.ts fourTracks`). An empty page opens
the selector anyway, so it saves only the second.

The call: `session.addWidget` and `showWidget` are synchronous and return the model,
which plugins and `activateTrackSelector` read at once. Loading it late makes
`addWidget` throw on an unloaded type, as `addView` does, or adds a launcher.
