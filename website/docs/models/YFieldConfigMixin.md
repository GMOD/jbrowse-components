---
id: yfieldconfigmixin
title: YFieldConfigMixin
description: "ScoreScaleMixin plus encoding.y.field, for a display that plots one configured feature field through a yFieldChannelSchema and can map it to color instead of height: the wiggle display."
sidebar_label: Mixin -> YFieldConfigMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/wiggle-core/src/YFieldConfigMixin.ts).

`ScoreScaleMixin` plus `encoding.y.field`, for a display that plots one
configured feature field through a `yFieldChannelSchema` and can map it to
color instead of height: the wiggle display. `LinearMarkDisplay` names a
field per mark and composes `ScoreScaleMixin` instead.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Volatiles

<details class="inherited-members" data-pagefind-ignore open>
<summary>1 inherited volatile from one model</summary>

From [ScoreScaleMixin](../scorescalemixin): <span id="volatile-unclippedfencequantile">[`unclippedFenceQuantile`](../scorescalemixin#volatile-unclippedfencequantile)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-isdensitymode">**isDensityMode**</span><br><code>boolean</code> | Whether score maps to color instead of height; a display overrides it. |
| <span id="getter-axisreacheszero">**axisReachesZero**</span><br><code>boolean</code> | A density row maps score to color and has no axis to start at 0, so its domain spans the values whatever the y scale's `zero` says. |
| <span id="getter-scoreaxislabel">**scoreAxisLabel**</span><br><code>string</code> |  |
| <span id="getter-yfield">**yField**</span><br><code>string</code> | The feature field the worker plots on the value axis, `encoding.y.field`, `score` by default. A fetch input: every composing display includes it in its `rpcProps()`, since the field is read where the features are. |
| <span id="getter-summaryfield">**summaryField**</span><br><code>"maxScore" &#124; "minScore" &#124; "score"</code> | The stored summary the plot reads: the field where it names one, else `score`, which a field outside the three holds after the worker reads it. |

<details class="inherited-members" data-pagefind-ignore>
<summary>24 inherited getters from one model</summary>

From [ScoreScaleMixin](../scorescalemixin): <span id="getter-defaultscoredomain">[`defaultScoreDomain`](../scorescalemixin#getter-defaultscoredomain)</span>, <span id="getter-valuescales">[`valueScales`](../scorescalemixin#getter-valuescales)</span>, <span id="getter-autoscalerange">[`autoscaleRange`](../scorescalemixin#getter-autoscalerange)</span>, <span id="getter-scaletype">[`scaleType`](../scorescalemixin#getter-scaletype)</span>, <span id="getter-scalezero">[`scaleZero`](../scorescalemixin#getter-scalezero)</span>, <span id="getter-fencequantile">[`fenceQuantile`](../scorescalemixin#getter-fencequantile)</span>, <span id="getter-clipfencequantile">[`clipFenceQuantile`](../scorescalemixin#getter-clipfencequantile)</span>, <span id="getter-symlogconstant">[`symlogConstant`](../scorescalemixin#getter-symlogconstant)</span>, <span id="getter-domainmin">[`domainMin`](../scorescalemixin#getter-domainmin)</span>, <span id="getter-domainmax">[`domainMax`](../scorescalemixin#getter-domainmax)</span>, <span id="getter-autoscalegroup">[`autoscaleGroup`](../scorescalemixin#getter-autoscalegroup)</span>, <span id="getter-scaletitle">[`scaleTitle`](../scorescalemixin#getter-scaletitle)</span>, <span id="getter-grid">[`grid`](../scorescalemixin#getter-grid)</span>, <span id="getter-showaxis">[`showAxis`](../scorescalemixin#getter-showaxis)</span>, <span id="getter-scorerules">[`scoreRules`](../scorescalemixin#getter-scorerules)</span>, <span id="getter-axisguide">[`axisGuide`](../scorescalemixin#getter-axisguide)</span>, <span id="getter-scorerulesdrawn">[`scoreRulesDrawn`](../scorescalemixin#getter-scorerulesdrawn)</span>, <span id="getter-resolveddomainmin">[`resolvedDomainMin`](../scorescalemixin#getter-resolveddomainmin)</span>, <span id="getter-resolveddomainmax">[`resolvedDomainMax`](../scorescalemixin#getter-resolveddomainmax)</span>, <span id="getter-autoscaleddomain">[`autoscaledDomain`](../scorescalemixin#getter-autoscaleddomain)</span>, <span id="getter-pinsdomain">[`pinsDomain`](../scorescalemixin#getter-pinsdomain)</span>, <span id="getter-followsdata">[`followsData`](../scorescalemixin#getter-followsdata)</span>, <span id="getter-zeroapplies">[`zeroApplies`](../scorescalemixin#getter-zeroapplies)</span>, <span id="getter-axes">[`axes`](../scorescalemixin#getter-axes)</span>

</details>

## Actions

<details class="inherited-members" data-pagefind-ignore open>
<summary>11 inherited actions from one model</summary>

From [ScoreScaleMixin](../scorescalemixin): <span id="action-setscaletype">[`setScaleType`](../scorescalemixin#action-setscaletype)</span>, <span id="action-setscalezero">[`setScaleZero`](../scorescalemixin#action-setscalezero)</span>, <span id="action-setfencequantile">[`setFenceQuantile`](../scorescalemixin#action-setfencequantile)</span>, <span id="action-setdomainmin">[`setDomainMin`](../scorescalemixin#action-setdomainmin)</span>, <span id="action-setdomainmax">[`setDomainMax`](../scorescalemixin#action-setdomainmax)</span>, <span id="action-setminscore">[`setMinScore`](../scorescalemixin#action-setminscore)</span>, <span id="action-setmaxscore">[`setMaxScore`](../scorescalemixin#action-setmaxscore)</span>, <span id="action-setautoscalegroup">[`setAutoscaleGroup`](../scorescalemixin#action-setautoscalegroup)</span>, <span id="action-setgrid">[`setGrid`](../scorescalemixin#action-setgrid)</span>, <span id="action-setscorerules">[`setScoreRules`](../scorescalemixin#action-setscorerules)</span>, <span id="action-resetyscale">[`resetYScale`](../scorescalemixin#action-resetyscale)</span>

</details>
