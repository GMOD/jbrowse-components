---
id: syntenyfeaturewidget
title: SyntenyFeatureWidget
description: "The feature-details widget a synteny feature opens, which is BaseFeatureWidget plus the band that was clicked."
sidebar_label: Widget -> SyntenyFeatureWidget
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/SyntenyFeatureDetail/index.ts).

The feature-details widget a synteny feature opens, which is
`BaseFeatureWidget` plus the band that was clicked.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-type">**type**</span><br><code>"SyntenyFeatureWidget"</code> | Always `"SyntenyFeatureWidget"`, the name a snapshot selects this model by. |
| <span id="property-stretch">**stretch**</span><br><code>SimpleFeatureSerialized &#124; undefined</code> | the feature cut to the stretch of matches that was clicked, where the ribbon is drawn as several |
| <span id="property-lodtier">**lodTier**</span><br><code>LodTier &#124; undefined</code> | the level of detail a clicked ribbon was fetched at, which finds its record again. Unset where the feature came with its whole record |

<details class="inherited-members" data-pagefind-ignore>
<summary>9 inherited properties from one model</summary>

From [BaseFeatureWidget](../basefeaturewidget): <span id="property-id">[`id`](../basefeaturewidget#property-id)</span>, <span id="property-unformattedfeaturedata">[`unformattedFeatureData`](../basefeaturewidget#property-unformattedfeaturedata)</span>, <span id="property-view">[`view`](../basefeaturewidget#property-view)</span>, <span id="property-track">[`track`](../basefeaturewidget#property-track)</span>, <span id="property-trackid">[`trackId`](../basefeaturewidget#property-trackid)</span>, <span id="property-tracktype">[`trackType`](../basefeaturewidget#property-tracktype)</span>, <span id="property-sequencefeaturedetails">[`sequenceFeatureDetails`](../basefeaturewidget#property-sequencefeaturedetails)</span>, <span id="property-descriptions">[`descriptions`](../basefeaturewidget#property-descriptions)</span>, <span id="property-parentfeature">[`parentFeature`](../basefeaturewidget#property-parentfeature)</span>

</details>

## Volatiles

<details class="inherited-members" data-pagefind-ignore open>
<summary>1 inherited volatile from one model</summary>

From [BaseFeatureWidget](../basefeaturewidget): <span id="volatile-sequencehoverposition">[`sequenceHoverPosition`](../basefeaturewidget#volatile-sequencehoverposition)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-level">**level**</span><br><code>number &#124; undefined</code> | The band the feature was clicked in, read off the widget's own track so it follows the band when rows are added or removed. Undefined for a synteny track open in a plain linear genome view. |

<details class="inherited-members" data-pagefind-ignore>
<summary>8 inherited getters from one model</summary>

From [BaseFeatureWidget](../basefeaturewidget): <span id="getter-trackconfiguration">[`trackConfiguration`](../basefeaturewidget#getter-trackconfiguration)</span>, <span id="getter-viewassemblyname">[`viewAssemblyName`](../basefeaturewidget#getter-viewassemblyname)</span>, <span id="getter-formatdetailstiers">[`formatDetailsTiers`](../basefeaturewidget#getter-formatdetailstiers)</span>, <span id="getter-formatted">[`formatted`](../basefeaturewidget#getter-formatted)</span>, <span id="getter-canonicaltranscripts">[`canonicalTranscripts`](../basefeaturewidget#getter-canonicaltranscripts)</span>, <span id="getter-maxdepth">[`maxDepth`](../basefeaturewidget#getter-maxdepth)</span>, <span id="getter-featuredata">[`featureData`](../basefeaturewidget#getter-featuredata)</span>, <span id="getter-error">[`error`](../basefeaturewidget#getter-error)</span>

</details>

## Actions

<details class="inherited-members" data-pagefind-ignore open>
<summary>3 inherited actions from one model</summary>

From [BaseFeatureWidget](../basefeaturewidget): <span id="action-setsequencehoverposition">[`setSequenceHoverPosition`](../basefeaturewidget#action-setsequencehoverposition)</span>, <span id="action-setfeaturedata">[`setFeatureData`](../basefeaturewidget#action-setfeaturedata)</span>, <span id="action-clearfeaturedata">[`clearFeatureData`](../basefeaturewidget#action-clearfeaturedata)</span>

</details>
