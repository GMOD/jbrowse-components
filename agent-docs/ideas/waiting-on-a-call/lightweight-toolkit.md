---
name: lightweight-toolkit
description: Someone who wants the JBrowse engine without the app has nothing to install, since bring-your-own is a docs site. Covers the silent failures on the way to one track and the session interface that blocks a small host.
---

# JBrowse as a lightweight toolkit

The question: someone starts a genome browser today with an LLM at their elbow.
Can JBrowse empower them, or only be their whole app? `jbrowse-build-your-own`
is a documentation site; a reader assembles `createViewState` from a product
package, deep `@jbrowse/core` subpaths and `@jbrowse/display-ui`.
`display-ui/embed` (`Track`, `TrackStack`, `ViewStatus`, `EmbedProvider`)
closed the silent failures on the way to one track; the root-model nouns
(`createViewState` → `.session` → `view`) are what is left of them. Writing your
own display is `plotting_features.md`. Not a bundle-size argument
([EAGER_BUNDLE](../../reference/EAGER_BUNDLE.md) owns that).

## Open work

- **Name the engine.** The plugin manager, root model, session and config
  schema compose only inside `products/jbrowse-react-linear-genome-view/src/`,
  over a fixed `corePlugins` list its `plugins` option can only add to. Move
  the composition somewhere whose subject is the headless engine, with the
  plugin set an argument, and make the product a preset over it. The bundle-size
  half is
  [host-chosen-plugin-sets-for-embedded-products](../waiting-on-a-number/host-chosen-plugin-sets-for-embedded-products.md).
- **`queueDialog` is the application leaking downward.** Nearly every call is a
  display saying "the user wants to configure this", as
  `[SomeDialog, { model: self, handleClose }]`, so a host drawing its own UI gets
  JBrowse's Material dialog or nothing. The shape to try is
  `requestSettings(self, schema)` whose default implementation is today's
  `queueDialog`. One site is data already: `view.searchPicker`, which the
  Material view and `display-ui/embed` each draw their way and which dies with
  its view.
- **`render-core` alone** (the HAL, backend ladder, hpmath, context-loss
  recovery) is on npm with the right dependency shape; offering it is packaging
  and naming.

## Keeping the session interface split

`getSession(self)` hands a caller the whole application. The slices in
`util/types/services.ts` (`RpcHost`, `PaletteHost`, `NotificationSink`,
`DialogHost`) and `renderingServices.ts` (`AssemblyHost`) let a display name what
it needs, and `scripts/moduleClosure.test.ts` holds the type closures.

- **Cheap and dear slices live in separate files.** `AssemblyManager` and
  `TrackCatalog` drag ~370 files into any caller's type graph; the other four
  cost nothing.
- **Displays and menus name `AbstractSessionModel` again**: the Hi-C comparison
  menu, the multi-way display's `afterAttach.ts` and `laneHolders.ts`,
  `trackTableModel.ts`, `TrackLabelRefNameWarning.tsx`. Each wants a member or
  two. A lint rule refusing the name outside an allow-list is what keeps it from
  leaking; the administration UI is correctly on that list.
- **The `SessionWithX` family still `extends AbstractSessionModel`**, so naming
  one names the application. Cutting the base gave 44 errors, all in
  `packages/app-core`, which uses `SessionWithDrawerWidgets` for the whole
  session; the fix belongs there.
