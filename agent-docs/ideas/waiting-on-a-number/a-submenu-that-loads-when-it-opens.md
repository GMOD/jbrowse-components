---
name: a-submenu-that-loads-when-it-opens
description: "Let a submenu's function form return a promise, so our own large submenus load when opened. It breaks no plugin that extends a menu, unlike async menu items, and can follow v5. Waits on what it saves: 20 KB gzipped of menu builders never run on the four-track page, and only part sits behind a submenu."
---

# A submenu that loads when it opens

`SubMenuItem.subMenu` may already be a function, called when the submenu opens
(`resolveSubMenu`, `packages/core/src/ui/MenuTypes.ts`). Letting it return a promise
leaves every top-level menu synchronous, which plugins need
([EAGER_BUNDLE](../../reference/EAGER_BUNDLE.md)).

The number: move one builder, `groupByMenu.ts` (3.4 KB never run), behind an `import()`
and read `measure-web-bundle` on four tracks. Display models import its plot helpers
too, so those split out first. Under about 10 KB for all of them, delete this.

The costs: `SubMenuList` needs a loading row, and every caller of `resolveSubMenu` that
flattens a menu has to await.
