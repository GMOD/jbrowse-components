---
id: rowarrangementwidget
title: RowArrangementWidget
description: "Drawer widget editing one row display's rows live: which rows show, their order, labels and colors."
sidebar_label: Widget -> RowArrangementWidget
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/tree-sidebar/src/rowArrangementDrawer/stateModel.ts).

Drawer widget editing one row display's `rows` live: which rows show, their
order, labels and colors. The display is a safe reference, so hiding its
track empties the drawer rather than leaving it writing to a dead node.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-id">**id**</span><br><code>string</code> · default <code>createElementId()</code> | The identifier references to this node resolve through. A snapshot that leaves it out gets a generated one. |
| <span id="property-type">**type**</span><br><code>"RowArrangementWidget"</code> | Always `"RowArrangementWidget"`, the name a snapshot selects this model by. |
| <span id="property-display">**display**</span><br><code>object &#124; undefined</code> |  |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-hidden">**hidden**</span><br><code>readonly string[]</code> | The `rows.hidden` the checkboxes show: the pending hides while the display's own has not moved since they were made, else its own. |
| <span id="getter-hiddenset">**hiddenSet**</span><br><code>ReadonlySet&lt;string&gt;</code> |  |

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-livedisplay">**liveDisplay**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>() =&gt; (STNValue&lt;…&gt; &amp; RowArrangementDisplay) &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>() =&gt; (STNValue&lt;T["TypeWithoutSTN"], IMaybe&lt;IReferenceType&lt;T&gt;&gt;&gt; &amp; RowArrangementDisplay) &#124; undefined</code></pre></dialog></span> | The display, where it is alive and one the drawer edits; a method, so a display dying mid-action is never answered from a cache. |
| <span id="method-drawermenuitems">**drawerMenuItems**</span><br><code>() =&gt; { label: string; onClick: () =&gt; void; }[]</code> | The drawer header ⋮ menu's own rows: "Reset to defaults" while the rows, or a lone plot's color, differ from the config's, and "Edit plot..." where the display has a plot dialog. |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-flushhidden">**flushHidden**</span><br><code>() =&gt; void</code> | Write the pending hides to `rows.hidden` once, where the display's own has not moved since they were made. |
| <span id="action-drophidden">**dropHidden**</span><br><code>() =&gt; void</code> | Drop the pending hides unwritten. |
| <span id="action-edithidden">**editHidden**</span><br><code>(names: readonly string[]) =&gt; void</code> | Hide `names`, written to `rows.hidden` once the clicks pause: a hide is a fetch input on the variant and MAF displays. |
| <span id="action-showall">**showAll**</span><br><code>() =&gt; void</code> | "Show all": the pending hides go, then the display's `showAllRows`. |
| <span id="action-showonly">**showOnly**</span><br><code>(name: string) =&gt; void</code> | The row's "Show only this row", after the pending hides land. |
| <span id="action-togglehidden">**toggleHidden**</span><br><code>(name: string) =&gt; void</code> | Show or hide one row, by name. A row hidden through the row it answers to shows by that name giving way: to its other rows' own where it names no row (a haplotype under its sample's name), and to nothing where it does (a MAF copy row under its species'), so the whole species shows. |
| <span id="action-reset">**reset**</span><br><code>() =&gt; void</code> | "Reset to defaults": the pending hides go, then every `rows` member returns to the config's, pins and the Color by choice included, and the plot color with them, which Color by clears. Where the drawer shows the plot color alone, only that. |
