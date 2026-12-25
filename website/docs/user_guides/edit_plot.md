---
title: Editing a track's plot as text
description:
  Advanced → Edit plot... in a track's menu shows the track's color, grouping,
  rows, axis scales and filters as text, the way a config file writes them, with
  worked examples and a check of what you type
guide_category: General usage
---

**Advanced → Edit plot...** in the track menu opens a track's color, grouping,
rows, axis and filter settings as text, in the format of a config file. Use it
for what the menus cannot set:

- a color ramp, or several cut points
- sections in an order you type
- a filter expression

The Group by, Color by attribute and color dialogs have a button that opens it
with the choice you made there filled in and not yet applied.

## Contents of the text box

<Figure src="/img/edit_plot/dialog.png" caption="Edit plot on a gene track with the help open: each setting linked to the config reference, the example buttons, and the plot as text." />

The text holds every setting that is not at its default. The settings a track
has depend on its display:

<!-- BEGIN GENERATED PLOT_SETTINGS -->

| Display                                              | Settings                                                                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Alignments display (`LinearAlignmentsDisplay`)       | `unit`, `filter`, `facet`, `sort`, `encoding`, `legend`, `coverage`, `pileup`, `readConnections`, `junctions` |
| Chord synteny display (`ChordSyntenyDisplay`)        | `mark`                                                                                                        |
| Chord variant display (`ChordVariantDisplay`)        | `mark`, `encoding`                                                                                            |
| Custom marks display (`LinearMarkDisplay`)           | `marks`, `transform`, `facet`, `rows`, `encoding`, `origin`, `legend`, `filter`                               |
| Feature display (`LinearBasicDisplay`)               | `filter`, `legend`, `encoding`, `mark`, `facet`, `labels`                                                     |
| Hi-C contact matrix display (`LinearHicDisplay`)     | `encoding`, `legend`, `filter`                                                                                |
| LD heatmap display (`LDTrackDisplay`)                | `connectors`, `encoding`, `legend`, `labels`                                                                  |
| MAF display (`LinearMafDisplay`)                     | `encoding`, `rows`, `legend`, `coverage`, `alignments`, `conservation`                                        |
| Manhattan plot display (`LinearManhattanDisplay`)    | `marks`, `transform`, `facet`, `rows`, `encoding`, `origin`, `legend`, `filter`                               |
| Multi-row display (`LinearMultiRowFeatureDisplay`)   | `marks`, `transform`, `facet`, `rows`, `encoding`, `origin`, `legend`, `filter`                               |
| Multi-way synteny display (`MultiWaySyntenyDisplay`) | `encoding`, `rows`, `ribbons`, `legend`, `labels`, `laneTracks`                                               |
| Synteny alignments display (`LGVSyntenyDisplay`)     | `unit`, `filter`, `facet`, `sort`, `encoding`, `legend`, `coverage`, `pileup`, `readConnections`              |
| Variant display (`LinearVariantDisplay`)             | `connectors`, `filter`, `rows`, `encoding`, `legend`, `facet`, `records`, `genotypes`                         |
| Wiggle display (`LinearWiggleDisplay`)               | `mark`, `rows`, `encoding`, `origin`, `legend`                                                                |

<!-- END GENERATED PLOT_SETTINGS -->

Two of them split a track by a field: `facet` stacks labelled sections, one per
value, and `rows` draws one row per value, which a tree can order.

In the circular view, **Edit plot...** is under the view menu's Tracks entry.

## Examples

An example button puts an example into the text, and nothing changes until you
apply it. This one, for a feature track, makes a section per strand and colors
each feature by its type:

```json
{ "facet": "strand", "encoding": { "color": "type" } }
```

## Writing and applying

- The text is the whole plot, so a setting you delete from it returns to its
  default. An example button changes only what the example names.
- A string is short for a setting with one value: `"facet": "strand"` is
  `"facet": { "field": "strand" }`.
- The line under the text lists what **Apply** would set or reset. While the
  text is something the config would refuse, it says why and **Apply** is
  disabled.
- The session saves what you apply. **Track actions → Reset track settings**
  returns the track to its config.

## From an agent or a script

Read `display.plot`, edit a copy, check it with `display.plotProblems(draft)`,
and write it with `track.applyDisplaySettings(draft)`. Unlike the text box, a
draft changes only the settings it names, and `null` resets one. See
[Agents and the live model](/docs/agents_live_model).
