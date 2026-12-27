---
id: dotplot1dview
title: Dotplot1DView
description: "Holds one axis of a dotplot: its displayed regions, zoom and scroll offset, and the ticks and labels drawn along it."
sidebar_label: General -> Dotplot1DView
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `dotplot-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/dotplot-view/src/DotplotView/1dview.ts).

Holds one axis of a dotplot: its displayed regions, zoom and scroll offset,
and the ticks and labels drawn along it.

Its page sits under General because it is not a pluggable view type.
ref https://mobx-state-tree.js.org/concepts/volatiles on volatile state used here

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-dynamicblocks">**dynamicBlocks**</span><br><code>BlockSet</code> | this uses padding=false and elision=false |
| <span id="getter-fetchleftpx">**fetchLeftPx**</span><br><code>number</code> | Left edge, in px, of what a fetch along this axis asks for. This and `fetchRightPx` are numbers so that `fetchRegions`, a list of every contig in the window, is rebuilt once per buffer panned and not per frame. |
| <span id="getter-fetchrightpx">**fetchRightPx**</span><br><code>number</code> | Right edge, in px, of what a fetch along this axis asks for |
| <span id="getter-fetchregions">**fetchRegions**</span><br><code>Region[]</code> | What a fetch along this axis asks for, one list for every track on the plot |
| <span id="getter-fitbpperpx">**fitBpPerPx**</span><br><code>number</code> | The zoom that fits this axis' whole genome, with a tenth of the axis to spare. Its own getter, separate from `maxBpPerPx`, because on a locked plot the two differ — see `DotplotHView`. |
| <span id="getter-maxbpperpx">**maxBpPerPx**</span><br><code>number</code> |  |
| <span id="getter-minbpperpx">**minBpPerPx**</span><br><code>number</code> |  |
| <span id="getter-assemblydisplaynames">**assemblyDisplayNames**</span><br><code>string[]</code> | The axis' assemblies by the names the session shows for them, the config's `displayName` where it sets one, which the axis title prints. |
| <span id="getter-refnamelabels">**refNameLabels**</span><br><code>Map&lt;string, string&gt;</code> | refName -> the string the axis prints for it. Off displayedRegions rather than the visible blocks, so panning and zooming can't change a label, and handed to `labelMarginPx` so the margin is sized against the very strings drawn. |
| <span id="getter-ticks">**ticks**</span><br><code>Tick[]</code> |  |
| <span id="getter-visibletickpositions">**visibleTickPositions**</span><br><code>VisibleTick[]</code> | The ticks inside the drawn axis, thinned to what can be read and flagged for labelling. Clipped before thinning: spacing is a question about what is on screen, and offscreen ticks (staticBlocks run a screen past each edge) would otherwise claim slots from visible ones. |
| <span id="getter-regionsignature">**regionSignature**</span><br><code>string</code> | Signature of the displayed-region order and orientation, which a diagonalize reorder/flip changes and a zoom or pan does not. Its own primitive-valued computed so every display's fetch key reads it without rebuilding a string per region on each wheel step. |
| <span id="getter-blocklabelkeystohide">**blockLabelKeysToHide**</span><br><code>Set&lt;string&gt;</code> | Block-label keys whose labels would overlap, and are hidden |
| <span id="getter-refnamelabelstartspx">**refNameLabelStartsPx**</span><br><code>number[]</code> | Where each drawn refName label starts along the axis, which no tick label prints over |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-center">**center**</span><br><code>() =&gt; void</code> |  |
| <span id="action-editdisplayedregions">**editDisplayedRegions**</span><br><code>(edit: RegionEdit) =&gt; void</code> | Replace the regions, leaving the locus at the axis' center where it was. No blank opens up past either end, which the axis' own scroll limits allow, and an axis showing everything it has does not move. |
