---
name: small-fixes-in-plugin-loading
description: "Three plugin loading faults: a second tab opened during a load blames a healthy plugin, a plugin whose constructor throws takes the app down, and on Desktop one failed reload stops later plugin changes."
---

# Small fixes in plugin loading

Found in the 2027-01-02 review and rechecked against main that day.

## Two tabs loading at once put the second in safe mode

`createPluginCrashMarker` (`packages/app-core/src/pluginCrashMarker.ts`) keeps one
`localStorage` key with no tab identity, so a second tab reads the first's marker
as a crash and names a healthy plugin. Reproduced with a test. Hold a Web Lock for
the length of an armed load, and read a marker whose lock is held as a load still
running.

## A plugin whose constructor throws takes down the app

`runtimePluginRecords` (`packages/core/src/PluginManager.ts`) rethrows, naming the
plugin, where one that throws from `install()` is left out and reported. Desktop
has saved the plugin into the session file by then. From reading. Report it in
`installFailures` with the rest.

## On Desktop one failed plugin reload stops the later ones

`pluginsUpdated` (`packages/app-core/src/PluginsUpdated/index.ts`) latches,
because a rebuild replaces the root that holds it. When the rebuild fails the root
stays, and later plugin changes do nothing. Reproduced with a test.
