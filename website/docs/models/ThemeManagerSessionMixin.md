---
id: thememanagersessionmixin
title: ThemeManagerSessionMixin
description: "Adds the UI theme to a session: the selected theme, light or dark mode or following the OS, and the themes an admin adds through extraThemes."
sidebar_label: Mixin -> ThemeManagerSessionMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/product-core/src/Session/Themes.ts).

Adds the UI theme to a session: the selected theme, light or dark mode or
following the OS, and the themes an admin adds through `extraThemes`.

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-systemprefersdark">**systemPrefersDark**</span><br><code>boolean</code> |  |
| <span id="volatile-darkreaderdark">**darkReaderDark**</span><br><code>boolean</code> |  |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-trustsconfigthemes">**trustsConfigThemes**</span><br><code>boolean</code> | Whether the config's themes may set component props. False for a config file; an embedded app's config is its page's own code, which says where a popup mounts this way. |
| <span id="getter-configthemes">**configThemes**</span><br><code>{ theme: ThemeOptions; extraThemes: ThemeMap; }</code> | The config's `theme` and `extraThemes`, as every theme here reads them. |
| <span id="getter-themename">**themeName**</span><br><code>string</code> | Which palette is in effect. A stored name whose theme an admin has since dropped reads as `default` without the stored value being touched, so it comes back if the plugin supplying it loads again. |
| <span id="getter-thememode">**themeMode**</span><br><code>ThemeModeSelection</code> | Light, dark, or following the OS — the axis the palette is drawn along, and what the mode picker shows. `effectiveThemeMode` is the one to read for a color decision. |
| <span id="getter-selectedthememode">**selectedThemeMode**</span><br><code>PaletteMode</code> | Light or dark as the reader chose it, `system` resolved against the OS or the toolbar's hold. What a file leaves the session in, since Dark Reader never touches the file. |
| <span id="getter-effectivethememode">**effectiveThemeMode**</span><br><code>PaletteMode</code> | `selectedThemeMode`, but dark while Dark Reader darkens the page. |
| <span id="getter-themeisdark">**themeIsDark**</span><br><code>boolean</code> | Whether what is drawn right now is dark. Read off the resolved palette rather than the mode, so a palette pinned to one mode — an `extraThemes` entry declaring `mode: 'dark'` — answers for itself. |
| <span id="getter-themeoptions">**themeOptions**</span><br><code>SerializableThemeArgs</code> |  |
| <span id="getter-palette">**palette**</span><br><code>JBrowsePalette</code> | Every color JBrowse renders, resolved to plain strings. This is what rendering reads: it needs no React context, it crosses the RPC worker boundary as itself, and it costs no UI toolkit. Prefer it over `theme` anywhere the answer wanted is a color rather than a Material UI component style. |
| <span id="getter-styletheme">**styleTheme**</span><br><code>JBrowseStyleTheme</code> | The palette plus the sizing tokens `makeStyles` reads — spacing, corner radius, type scale. A product mounts this on `StyleThemeProvider`; it needs no UI toolkit, and it is derived from the same `themeOptions` as `theme`, so a config `theme` that sets `spacing` moves JBrowse's own styles and its Material components together. |
| <span id="getter-theme">**theme**</span><br><code>Theme</code> | The Material UI theme, for the components that are Material UI. Its palette is spliced from the same `resolvePalette` call as `palette` above, so the two cannot disagree. |

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-allthemes">**allThemes**</span><br><code>() =&gt; ThemeMap</code> |  |
| <span id="method-getactivethemeoptions">**getActiveThemeOptions**</span><br><code>(name?: string) =&gt; ThemeOptions</code> | Raw `ThemeOptions` for the active theme, or a named override (used by the SVG-export theme picker). Unlike `theme` (a built, non-serializable MUI theme), this is the plain options object every view's SVG export threads into each display's `renderSvg`, which rebuilds the theme via `createJBrowseTheme` outside React context.<br><br>The `default` entry is merged with the config `theme` slot, because the picker labels it "Default (from config)" and `resolvePalette` merges the preset with the slot for every other consumer. The bare preset would make `view.exportSvg()` drop a host's configured palette: a config setting `primary.main` would draw `#123456` on screen and export the stock `#0D233F`, while the export dialog named the default theme. Every other named theme is a fixed preset that ignores config.<br><br>**The mode is spliced in here**, because a palette no longer holds a mode and this is the last point before the export leaves the session: every caller hands `renderSvg` these options and nothing else, so a figure exported from a dark session comes out dark. A palette pinned to one mode, or a `name` from before the axis, already contains the mode and keeps it. |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setthemename">**setThemeName**</span><br><code>(name: string) =&gt; void</code> | Pick a palette. A name from before light and dark were an axis sets the mode it spelled as well, so an old share link or a saved figure spec still means what it said. A palette pinned to one mode also drops a held mode, which would otherwise resurface on the next palette change. |
| <span id="action-notedarkreader">**noteDarkReader**</span><br><code>() =&gt; void</code> |  |
| <span id="action-setsystemprefersdark">**setSystemPrefersDark**</span><br><code>(dark: boolean) =&gt; void</code> |  |
| <span id="action-setsystemthemeoverride">**setSystemThemeOverride**</span><br><code>(mode?: PaletteMode) =&gt; void</code> | Hold a session on the mode its setting is not asking for, or `undefined` to return to the setting. The toolbar's sun/moon writes this, so it stays in the toolbar after a click. The OS flipping clears it, since by then the OS has come round to the held mode. The palette is untouched: a reader on Minimal who does this keeps Minimal. |
| <span id="action-setthememode">**setThemeMode**</span><br><code>(mode: ThemeModeSelection) =&gt; void</code> | Draw the session light or dark, leaving the palette alone. `system` follows the OS preference. Satisfies `ThemeModeSession`, so `useSessionPalette` works against an app session and an embedded one alike, and a host that tracks dark mode itself calls this.<br><br>`themeOptions` includes the mode for the RPC worker, so the labels baked into a rendered image follow it along with what React draws. |
