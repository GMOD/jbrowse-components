---
id: yfieldconfigmixin
title: YFieldConfigMixin
description: "WiggleScoreConfigMixin plus encoding.y.field, for a display that plots one configured feature field through a yFieldChannelSchema: the wiggle display."
sidebar_label: Mixin -> YFieldConfigMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/wiggle-core/src/YFieldConfigMixin.ts).

`WiggleScoreConfigMixin` plus `encoding.y.field`, for a display that plots
one configured feature field through a `yFieldChannelSchema`: the wiggle
display. `LinearMarkDisplay` names a field per mark and composes the base
instead.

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
| <span id="getter-yfield">**yField**</span><br><code>string</code> | The feature field the worker plots on the value axis, `encoding.y.field`, `score` by default. A fetch input: every composing display includes it in its `rpcProps()`, since the field is read where the features are. |
| <span id="getter-summaryfield">**summaryField**</span><br><code>"maxScore" &#124; "minScore" &#124; "score"</code> | The stored summary the plot reads: the field where it names one, else `score`, which a field outside the three holds after the worker reads it. |

<details class="inherited-members" data-pagefind-ignore>
<summary>27 inherited getters from 3 models</summary>

From [WiggleScoreConfigMixin](../wigglescoreconfigmixin): <span id="getter-isdensitymode">[`isDensityMode`](../wigglescoreconfigmixin#getter-isdensitymode)</span>, <span id="getter-axisreacheszero">[`axisReachesZero`](../wigglescoreconfigmixin#getter-axisreacheszero)</span>, <span id="getter-scoreaxislabel">[`scoreAxisLabel`](../wigglescoreconfigmixin#getter-scoreaxislabel)</span>

From [ScoreScaleMixin](../scorescalemixin): <span id="getter-scaletype">[`scaleType`](../scorescalemixin#getter-scaletype)</span>, <span id="getter-scalezero">[`scaleZero`](../scorescalemixin#getter-scalezero)</span>, <span id="getter-fencequantile">[`fenceQuantile`](../scorescalemixin#getter-fencequantile)</span>, <span id="getter-clipfencequantile">[`clipFenceQuantile`](../scorescalemixin#getter-clipfencequantile)</span>, <span id="getter-symlogconstant">[`symlogConstant`](../scorescalemixin#getter-symlogconstant)</span>, <span id="getter-domainmin">[`domainMin`](../scorescalemixin#getter-domainmin)</span>, <span id="getter-domainmax">[`domainMax`](../scorescalemixin#getter-domainmax)</span>, <span id="getter-autoscalegroup">[`autoscaleGroup`](../scorescalemixin#getter-autoscalegroup)</span>, <span id="getter-scaletitle">[`scaleTitle`](../scorescalemixin#getter-scaletitle)</span>, <span id="getter-grid">[`grid`](../scorescalemixin#getter-grid)</span>, <span id="getter-showaxis">[`showAxis`](../scorescalemixin#getter-showaxis)</span>, <span id="getter-scorerulesdrawn">[`scoreRulesDrawn`](../scorescalemixin#getter-scorerulesdrawn)</span>, <span id="getter-scorerules">[`scoreRules`](../scorescalemixin#getter-scorerules)</span>, <span id="getter-axisguide">[`axisGuide`](../scorescalemixin#getter-axisguide)</span>

From [ScoreAxisMixin](../scoreaxismixin): <span id="getter-defaultscoredomain">[`defaultScoreDomain`](../scoreaxismixin#getter-defaultscoredomain)</span>, <span id="getter-valuescales">[`valueScales`](../scoreaxismixin#getter-valuescales)</span>, <span id="getter-autoscalerange">[`autoscaleRange`](../scoreaxismixin#getter-autoscalerange)</span>, <span id="getter-resolveddomainmin">[`resolvedDomainMin`](../scoreaxismixin#getter-resolveddomainmin)</span>, <span id="getter-resolveddomainmax">[`resolvedDomainMax`](../scoreaxismixin#getter-resolveddomainmax)</span>, <span id="getter-autoscaleddomain">[`autoscaledDomain`](../scoreaxismixin#getter-autoscaleddomain)</span>, <span id="getter-pinsdomain">[`pinsDomain`](../scoreaxismixin#getter-pinsdomain)</span>, <span id="getter-followsdata">[`followsData`](../scoreaxismixin#getter-followsdata)</span>, <span id="getter-zeroapplies">[`zeroApplies`](../scoreaxismixin#getter-zeroapplies)</span>, <span id="getter-axes">[`axes`](../scoreaxismixin#getter-axes)</span>

</details>

## Actions

<details class="inherited-members" data-pagefind-ignore open>
<summary>11 inherited actions from one model</summary>

From [ScoreScaleMixin](../scorescalemixin): <span id="action-setscaletype">[`setScaleType`](../scorescalemixin#action-setscaletype)</span>, <span id="action-setscalezero">[`setScaleZero`](../scorescalemixin#action-setscalezero)</span>, <span id="action-setfencequantile">[`setFenceQuantile`](../scorescalemixin#action-setfencequantile)</span>, <span id="action-setdomainmin">[`setDomainMin`](../scorescalemixin#action-setdomainmin)</span>, <span id="action-setdomainmax">[`setDomainMax`](../scorescalemixin#action-setdomainmax)</span>, <span id="action-setminscore">[`setMinScore`](../scorescalemixin#action-setminscore)</span>, <span id="action-setmaxscore">[`setMaxScore`](../scorescalemixin#action-setmaxscore)</span>, <span id="action-setautoscalegroup">[`setAutoscaleGroup`](../scorescalemixin#action-setautoscalegroup)</span>, <span id="action-setgrid">[`setGrid`](../scorescalemixin#action-setgrid)</span>, <span id="action-setscorerules">[`setScoreRules`](../scorescalemixin#action-setscorerules)</span>, <span id="action-resetyscale">[`resetYScale`](../scorescalemixin#action-resetyscale)</span>

</details>
