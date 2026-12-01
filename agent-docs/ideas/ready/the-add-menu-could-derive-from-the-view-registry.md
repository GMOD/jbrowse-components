---
name: the-add-menu-could-derive-from-the-view-registry
description: The empty-session ViewLauncher lists the view registry while the Add menu is hand-appended per plugin, so the two drifted until Breakpoint split view was missing from Add; deriving Add from the registry double-lists every outside plugin's own appendToMenu('Add') row.
---

# The Add menu could derive from the view registry

**Ruling**: land the cross-surface test now (stock plugins, Add's labels against
non-hidden registry entries). Deriving Add comes later and skips a view type some
plugin already appended.

`ViewLauncher` lists `getViewElements()` minus `hiddenFromGUI`; File > Add is
whatever each view plugin pushed with `appendToMenu('Add', …)`, and they drifted
once. Deriving is not one line:

- An outside view plugin's own row would list its view twice.
- Renaming Add sends every existing `appendToMenu('Add', …)` through
  `findOrCreateMenu` into a stray menu.
- Each row picks its own icon and label; `displayName` is not always the wording,
  so `viewMetadata` needs an icon.

`reference/PLUGIN_ABI_STABILITY.md` is the ledger it would land in.
