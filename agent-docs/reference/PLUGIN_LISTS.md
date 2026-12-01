---
name: plugin-lists
description: Which list does a plugin live in, what survives a session, and what breaks silently in the plugin store? The four lists, the list keys, the crash marker and the trust gate. Read before touching globalPlugins.ts, permanentPlugins.ts or the plugin store.
kind: spec
---

# Plugin lists

| List                       | Product     | Lives in                       | Gone when                                     |
| -------------------------- | ----------- | ------------------------------ | --------------------------------------------- |
| `jbrowse.plugins[]`        | both        | the config                     | the administrator removes it                  |
| `session.sessionPlugins[]` | both        | the session                    | that session ends                             |
| `globalPlugins.json`       | Desktop     | `userData` on disk             | the user removes it                           |
| permanent plugins          | jbrowse-web | localStorage, keyed per config | the user removes it or the browser is cleared |

- The web list's key is the resolved config url (`configKey()`). Not the origin,
  since jbrowse.org serves every pinned version from one and a plugin would load
  into builds of another ABI; not the raw `?config=`, which is relative; nothing
  else from the query, where `adminKey` and `password` live.
- Only a click (the plugin store's Installed list, or Desktop's global plugins
  dialog) writes a permanent or global list, which is
  why it skips the trust gate. A new way to write it from a url must bring the
  gate, since the plugin then runs on every visit.
- Crash marker (`createPluginCrashMarker`, called at module scope): arm it after
  the read and only for a non-empty enabled list, or a user with no plugins is
  told they failed. Never clear it during a safe-mode boot, which re-arms the
  plugins so the app works every other launch.
- After an install the replacement app restores from the snapshot passed to the
  callback, not from sessionStorage. Keep the reload request outside the
  mirror's `try`, or an exceeded quota eats it.
- That snapshot's `sessionPlugins` go through the trust gate again, except urls
  the replaced app had loaded (`previouslyLoadedPlugins`). Being in the
  live session is not being vetted: the dedupe drops a shadowed entry unvetted.
- `newPluginHome` answers where a new install goes, not where an existing one
  is. Ask `installedPluginInfo(...).home` (the list the loader recorded, since
  contents cannot say it) and edit through `addPluginTo` / `removePluginFrom`.
  The wrong list fails silently, and an update adds a second copy under one UMD
  name.
- Uninstall through `uninstallPlugin`, which also removes a session copy the
  loader shadowed; that copy would load on the rebuild.
- Compare definitions with `samePlugin` (store name, name, then url),
  `holdsPlugin` or `isPluginUrl`, and key a trust decision on
  `resolvedPluginUrl`, since a relative url names another file per config. Never
  compare `pluginUrl`, whose `'unknown url'` makes every unloadable definition
  one plugin.
