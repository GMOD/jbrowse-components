---
id: colorwritesmixin
title: ColorWritesMixin
description: "The writes a display's encoding.color channel takes from a menu row or a picker: the field it paints by (colorByField) and the constant every feature paints (setColorValue)."
sidebar_label: Mixin -> ColorWritesMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/display-kit/src/ColorWritesMixin.ts).

The writes a display's `encoding.color` channel takes from a menu row or a picker: the field it paints by (`colorByField`) and the constant every feature paints (`setColorValue`). Each rewrites the object as written, so what a pick leaves alone stays as it was, and a pick of what already paints writes nothing, since every color tier keys on the object's arrays. A pick away from a field parks it (`ParkedColorMixin`), so picking it again keeps its domain, range and key names. A dialog's Apply button writes the whole object through `applyPlot`, which rebuilds the display's config for the draft, too dear for a picker writing once per drag frame

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<details class="inherited-members" data-pagefind-ignore open>
<summary>1 inherited property from one model</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="property-parkedcolors">[`parkedColors`](../parkedcolormixin#property-parkedcolors)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-writtencolor">**writtenColor**</span><br><code>ColorSlots</code> | The `encoding.color` channel as these writes and an Apply button read it, `writtenColorOf`. |

<details class="inherited-members" data-pagefind-ignore>
<summary>2 inherited getters from one model</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="getter-parkedcolor">[`parkedColor`](../parkedcolormixin#getter-parkedcolor)</span>, <span id="getter-parkedidentity">[`parkedIdentity`](../parkedcolormixin#getter-parkedidentity)</span>

</details>

## Methods

<details class="inherited-members" data-pagefind-ignore open>
<summary>1 inherited method from one model</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="method-parkedcolorof">[`parkedColorOf`](../parkedcolormixin#method-parkedcolorof)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-colorbyfield">**colorByField**</span><br><code>(field: string &#124; undefined) =&gt; void</code> | Paint by `field`, keeping its domain, range and key names while it is the field already painting or the one parked; undefined paints `value` and parks the field. |
| <span id="action-setcolorvalue">**setColorValue**</span><br><code>(value: string &#124; undefined) =&gt; void</code> | Paint every feature `value`, a CSS color or a `jexl:` callback, parking the field; undefined lets each feature's own color paint. |
| <span id="action-colorbyidentity">**colorByIdentity**</span><br><code>() =&gt; void</code> | Paint each feature its file's own color through a fieldless identity scale, parking the field and taking back a parked key. |
| <span id="action-colorbyscheme">**colorByScheme**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(scheme, fieldScheme?) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(scheme: "blues" &#124; "cividis" &#124; "fall" &#124; "inferno" &#124; "juicebox" &#124; "magma" &#124; "purpleorange" &#124; "redblue" &#124; "redgreyblue" &#124; "reds" &#124; "redyellowblue" &#124; "viridis", fieldScheme?: string) =&gt; void</code></pre></dialog></span> | Paint along `scheme`, with `reverse` back to unset so it follows the scheme and a written `scale.range`, which would win over it, cleared; `fieldScheme`, the painted field's own scheme, is written unset so the channel keeps following the field. |
| <span id="action-pickdefaultcolor">**pickDefaultColor**</span><br><code>() =&gt; void</code> | Color by's Default: no field, no constant and no identity scale, so the track's own color paints, a `jexl:` expression included. |
| <span id="action-picksolidcolor">**pickSolidColor**</span><br><code>() =&gt; void</code> | Color by's Solid color...: paints the constant kept beside a painting field, where there is one, and opens the display's picker. |

<details class="inherited-members" data-pagefind-ignore>
<summary>2 inherited actions from one model</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="action-parkcolor">[`parkColor`](../parkedcolormixin#action-parkcolor)</span>, <span id="action-unparkcolor">[`unparkColor`](../parkedcolormixin#action-unparkcolor)</span>

</details>
