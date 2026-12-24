---
id: scorescalemixin
title: ScoreScaleMixin
description: "Value scale, read and written at a YScalePaths map's paths (encoding.y, the coverage band's coverage.encoding.y). yChannelSchema / yFieldChannelSchema."
sidebar_label: Mixin -> ScoreScaleMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/wiggle-core/src/ScoreScaleMixin.ts).

Value scale, read and written at a `YScalePaths` map's paths (`encoding.y`, the coverage band's `coverage.encoding.y`). `yChannelSchema` / `yFieldChannelSchema`. Brings `ScoreAxisMixin` plus `scaleType` / `scaleZero` / `fenceQuantile` / `clipFenceQuantile` / `symlogConstant` / `manual*` and their setters, i.e. the whole `ScoreScaleModel` interface the Y axis row and its drawer widget consume

The value scale of every quantitative display: wiggle and the mark
display, Manhattan among them, declare `encoding.y`, and the alignments,
LGVSynteny and MAF coverage band `coverage.encoding.y`, each through
yChannelSchema; each composes this with the map to its members. It
backs
ScoreAxisMixin's three overridable members off that object and adds
the setters that write it, so composing this is how a display satisfies
ScoreScaleModel in `scoreMenuItems.ts` — the interface the Y axis
row and its drawer widget consume.

Deliberately just the scale and the guides it owns. Colors, `resolution`
and the autoscale *computation* stay in `WiggleScoreConfigMixin` and
`LinearWiggleDisplay` — the alignments coverage band shares this scale but
none of the rest.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-unclippedfencequantile">**unclippedFenceQuantile**</span><br><code>number &#124; undefined</code> |  |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-scaletype">**scaleType**</span><br><code>"linear" &#124; "log" &#124; "symlog"</code> |  |
| <span id="getter-scalezero">**scaleZero**</span><br><code>boolean</code> | The y scale's `zero`: whether an autoscaled linear or symlog axis reaches 0. |
| <span id="getter-fencequantile">**fenceQuantile**</span><br><code>number</code> | The y scale's fence quantile: what an unpinned end follows, 1 the extremes and below it that quantile of each sign. |
| <span id="getter-clipfencequantile">**clipFenceQuantile**</span><br><code>number</code> | The quantile "Clip extreme outliers" fences at: the one an untick this session wrote over, else the scale's own default where that is below 1, else 0.99. |
| <span id="getter-symlogconstant">**symlogConstant**</span><br><code>number</code> | Raw slot; `0` means "derive from the domain". Resolve it with `resolveSymlogConstant` once the domain is known. |
| <span id="getter-domainmin">**domainMin**</span><br><code>number &#124; undefined</code> | The lower bound the config pins, `undefined` where it pins none. |
| <span id="getter-domainmax">**domainMax**</span><br><code>number &#124; undefined</code> | The upper bound the config pins, `undefined` where it pins none. |
| <span id="getter-autoscalegroup">**autoscaleGroup**</span><br><code>string &#124; undefined</code> | The y scale's `share`, `undefined` while it names none. |
| <span id="getter-scaletitle">**scaleTitle**</span><br><code>string</code> | The y axis title, `''` while unset |
| <span id="getter-grid">**grid**</span><br><code>boolean</code> | The y axis grid |
| <span id="getter-showaxis">**showAxis**</span><br><code>boolean</code> | Whether the y axis draws, `axis.show` |
| <span id="getter-scorerulesdrawn">**scoreRulesDrawn**</span><br><code>boolean</code> | Whether this display draws the y scale's rules, which is whether the Y axis panel offers Include 0 and the reference lines: a scale it places y through rules a band for them to cross, which a density plot's color-mapped rows and a color ramp do not. |
| <span id="getter-scorerules">**scoreRules**</span><br><code>ValueScaleRule[]</code> | The y scale's rules, read off the live nodes. |
| <span id="getter-axisguide">**axisGuide**</span><br><code>Pick&lt;ValueScale, "caption" &#124; "grid" &#124; "rules" &#124; "showAxis"&gt;</code> | What the y channel's `axis` and `rules` say of a value scale, which each display spreads onto the scales it declares. |

<details class="inherited-members" data-pagefind-ignore>
<summary>12 inherited getters from one model</summary>

From [ScoreAxisMixin](../scoreaxismixin): <span id="getter-scoreaxislabel">[`scoreAxisLabel`](../scoreaxismixin#getter-scoreaxislabel)</span>, <span id="getter-defaultscoredomain">[`defaultScoreDomain`](../scoreaxismixin#getter-defaultscoredomain)</span>, <span id="getter-valuescales">[`valueScales`](../scoreaxismixin#getter-valuescales)</span>, <span id="getter-autoscalerange">[`autoscaleRange`](../scoreaxismixin#getter-autoscalerange)</span>, <span id="getter-axisreacheszero">[`axisReachesZero`](../scoreaxismixin#getter-axisreacheszero)</span>, <span id="getter-resolveddomainmin">[`resolvedDomainMin`](../scoreaxismixin#getter-resolveddomainmin)</span>, <span id="getter-resolveddomainmax">[`resolvedDomainMax`](../scoreaxismixin#getter-resolveddomainmax)</span>, <span id="getter-autoscaleddomain">[`autoscaledDomain`](../scoreaxismixin#getter-autoscaleddomain)</span>, <span id="getter-pinsdomain">[`pinsDomain`](../scoreaxismixin#getter-pinsdomain)</span>, <span id="getter-followsdata">[`followsData`](../scoreaxismixin#getter-followsdata)</span>, <span id="getter-zeroapplies">[`zeroApplies`](../scoreaxismixin#getter-zeroapplies)</span>, <span id="getter-axes">[`axes`](../scoreaxismixin#getter-axes)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setscaletype">**setScaleType**</span><br><code>(scaleType: "linear" &#124; "log" &#124; "symlog") =&gt; void</code> |  |
| <span id="action-setscalezero">**setScaleZero**</span><br><code>(zero: boolean) =&gt; void</code> |  |
| <span id="action-setfencequantile">**setFenceQuantile**</span><br><code>(quantile: number) =&gt; void</code> |  |
| <span id="action-setdomainmin">**setDomainMin**</span><br><code>(val?: number) =&gt; void</code> |  |
| <span id="action-setdomainmax">**setDomainMax**</span><br><code>(val?: number) =&gt; void</code> |  |
| <span id="action-setminscore">**setMinScore**</span><br><code>(val?: number) =&gt; void</code> | v4's name for `setDomainMin`. |
| <span id="action-setmaxscore">**setMaxScore**</span><br><code>(val?: number) =&gt; void</code> | v4's name for `setDomainMax`. |
| <span id="action-setautoscalegroup">**setAutoscaleGroup**</span><br><code>(group?: string) =&gt; void</code> |  |
| <span id="action-setgrid">**setGrid**</span><br><code>(grid: boolean) =&gt; void</code> |  |
| <span id="action-setscorerules">**setScoreRules**</span><br><code>(rules: (number &#124; ValueScaleRule)[]) =&gt; void</code> | Replaces the y scale's rules whole, each entry in a form the config takes: a number, or `{ value, color, label }`. |
| <span id="action-resetyscale">**resetYScale**</span><br><code>() =&gt; void</code> | Back to what the config.json says, or to what a session-owned track was added with, so an admin's declared axis survives a reset; slots the base leaves unset take their defaults. |
