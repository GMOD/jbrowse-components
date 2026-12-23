---
id: preferencesconfigschema
title: PreferencesConfigSchema
description: "Sets an admin's or embedder's defaults for user-facing preferences, found on the root config as configuration.preferences."
sidebar_label: Root -> PreferencesConfigSchema
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/configuration/preferencesConfigSchema.ts).

Sets an admin's or embedder's defaults for user-facing preferences, found on
the root config as `configuration.preferences`. Each user's runtime
overrides, kept in localStorage, sit over these defaults at app scope, and
the session's `getPreference` reads the result.

## Related links

- **Used by:** [JBrowseConfiguration](../jbrowseconfiguration), as `configuration.preferences`

## Config slots

Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-configurationpreferencesanimationmode">**configuration.preferences.animationMode**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('system', 'enabled', 'disabled') = <code>'enabled'</code> | controls feature-layout animations: 'enabled' always animates (the default), 'system' respects the OS prefers-reduced-motion setting, 'disabled' never animates |
| <span id="slot-configurationpreferencesscrollzoom">**configuration.preferences.scrollZoom**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | when true, scrolling the mouse wheel over a track zooms in and out without holding Ctrl. Applies globally to all wheel-zoom views. |
| <span id="slot-configurationpreferencesshowbandchips">**configuration.preferences.showBandChips**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | when true (the default), a track drawing several bands (an alignments track's coverage, junctions and reads, a MAF track's conservation) names each band with a chip over its top-left corner, whose × hides the band. Turn it off to draw the bands without chips; the track menu still shows and hides them. An SVG export titles its bands either way. |
| <span id="slot-configurationpreferencesfittrackstowindow">**configuration.preferences.fitTracksToWindow**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | when true (the default), tracks taller than the window has room for draw shorter, so the views fit without scrolling the page. A track keeps the height its config or session gives it, and draws at it again once there is room. No track draws below 40 px to fit, and one resized by hand keeps its size. |
| <span id="slot-configurationpreferencesnumbergrouping">**configuration.preferences.numberGrouping**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | when true (the default), numbers are displayed with thousand separators (`chr1:1,234,567`). Turn it off to display them without separators, for copying coordinates into tools that won't accept the commas. Applies to every displayed number, and takes effect on reload. |
| <span id="slot-configurationpreferencesdevelopermode">**configuration.preferences.developerMode**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | when true, the ordering-contract checks a display or plugin can break report themselves in the app rather than only in a development build. Off by default and deliberately not in the Preferences dialog: the messages are about code, and a reader who cannot change the code cannot act on one. Turn it on for a site that is running a plugin under development; a plugin author needs nothing here, since a plugin served from localhost arms the same channel automatically, as does `localStorage.jbrowseDeveloperMode`. Takes effect on reload. |
