# @jbrowse/app-core

- **Treat `session` as constant inside a mounted `<App>`**: products key it on
  `session.id`, so a session swap remounts. Undo (`applySnapshot` on the same
  node) keeps the id and does not remount.

## Plugin lists

- **The permanent list's key is the resolved config url** (`configKey()`): not
  the origin, which jbrowse.org shares across pinned versions; not the raw
  `?config=`, which is relative; nothing else from the query, where `adminKey`
  lives.
- **Only a click writes a permanent or global list**, which is why it skips the
  trust gate. A new way to write one from a url must bring the gate.
- Arm the crash marker after the read and only for a non-empty enabled list, and
  never clear it during a safe-mode boot, which re-arms the plugins.
- After an install, the snapshot's `sessionPlugins` go through the trust gate
  again except `previouslyLoadedPlugins`; keep the reload request outside the
  mirror's `try`, or an exceeded quota eats it.
- Ask `installedPluginInfo(...).home` where a plugin is, not `newPluginHome`,
  and edit through `addPluginTo` / `removePluginFrom`; the wrong list adds a
  second copy under one UMD name. Uninstall through `uninstallPlugin`.
- Compare with `samePlugin`, `holdsPlugin` or `isPluginUrl`, and key trust on
  `resolvedPluginUrl`, never `pluginUrl`, whose `'unknown url'` merges every
  unloadable definition.
