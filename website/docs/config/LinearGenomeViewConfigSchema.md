---
id: lineargenomeviewconfigschema
title: LinearGenomeViewConfigSchema
description: "Sets defaults for every linear genome view, on the root config under configuration.LinearGenomeViewPlugin."
sidebar_label: Root -> LinearGenomeViewConfigSchema
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-genome-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-genome-view/src/index.ts).

Sets defaults for every linear genome view, on the root config under
`configuration.LinearGenomeViewPlugin`.

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-configurationlineargenomeviewplugintracklabels">**configuration.LinearGenomeViewPlugin.trackLabels**</span><br>[`string`](/docs/config_guides/slot_types#string) ('offset', 'overlapping', 'hidden') = <code>'offset'</code> | The placement of a track's name: `offset` puts it on a line above the data, `overlapping` floats it over the top of the data to save vertical space, `hidden` omits it. The view menu's "Track labels" submenu sets the same thing per session |
