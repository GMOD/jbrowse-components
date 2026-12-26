---
id: scorescalemixin
title: ScoreScaleMixin
description: "Value scale, read and written at a YScalePaths map's paths (encoding.y, the coverage band's coverage.encoding.y). yChannelSchema / yFieldChannelSchema."
sidebar_label: Mixin -> ScoreScaleMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/wiggle-core/src/ScoreScaleMixin.ts).

Value scale, read and written at a `YScalePaths` map's paths (`encoding.y`, the coverage band's `coverage.encoding.y`). `yChannelSchema` / `yFieldChannelSchema`. Brings the derived bounds, autoscaled domain and axes, plus `scaleType` / `scaleZero` / `fenceQuantile` / `clipFenceQuantile` / `symlogConstant` / `manual*` and their setters, i.e. the whole `ScoreScaleModel` interface the Y axis row and its drawer widget consume

The value scale of every quantitative display: wiggle and the mark
display, Manhattan among them, declare `encoding.y`, and the alignments,
LGVSynteny and MAF coverage band `coverage.encoding.y`, each through
yChannelSchema; each composes this with the map to its members.
It reads the scale off that object, derives the bounds, the autoscaled domain
and the axes, and adds the setters, so composing this is how a display satisfies
ScoreScaleModel in `scoreMenuItems.ts` — the interface the Y axis
row and its drawer widget consume.

Deliberately just the scale and the guides it owns. Colors, `resolution`
and the autoscale *computation* stay in
`LinearWiggleDisplay` — the alignments coverage band shares this scale but
none of the rest.

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-unclippedfencequantile">**unclippedFenceQuantile**</span><br><code>number &#124; undefined</code> |  |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-scoreaxislabel">**scoreAxisLabel**</span><br><code>string</code> | Overridable: what the track menu's row and the axis drawer's heading call this scale. |
| <span id="getter-defaultscoredomain">**defaultScoreDomain**</span><br><code>[number &#124; undefined, number &#124; undefined]</code> | Overridable hook: what each end of the domain falls back to where the config leaves its bound unset. `[undefined, undefined]` — the default — means autoscale both ends, which is right for a track whose scores have no absolute meaning (a bigwig's units depend on the dataset).<br><br>A display whose scores are bounded *by construction* overrides it, so the axis stops being a function of what happens to be on screen: GC content is a fraction, so 0 and 1 are its real limits and mean the same thing at every locus. Autoscaled, the same GC value would draw at different heights depending on where the user had panned, and the track could not be read across loci.<br><br>A hook rather than a config default because the answer can depend on the data — the wiggle display reads the bounds its adapter declares, a GC content track's [0, 1] — and rather than each display re-resolving the sentinels, which is the one thing that must not be duplicated: config bounds still win, precisely because they are checked before this is consulted. |
| <span id="getter-valuescales">**valueScales**</span><br><code>ValueScale[]</code> | Overridable hook (default none): the scales this display draws its y through. A display that answers it gets an axis per band of each, with its cross-hatches, placed by `DisplayChrome` and the SVG export, and the ticks derived below. |
| <span id="getter-autoscalerange">**autoscaleRange**</span><br><code>[number, number] &#124; undefined</code> | Overridable: what this display's own data spans, before any bound, nice-rounding or group widens it; what a group unions. |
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
| <span id="getter-scorerules">**scoreRules**</span><br><code>ValueScaleRule[]</code> | The y scale's rules, read off the live nodes. |
| <span id="getter-axisguide">**axisGuide**</span><br><code>Pick&lt;ValueScale, "caption" &#124; "grid" &#124; "rules" &#124; "showAxis"&gt;</code> | What the y channel's `axis` and `rules` say of a value scale, which each display spreads onto the scales it declares. |
| <span id="getter-scorerulesdrawn">**scoreRulesDrawn**</span><br><code>boolean</code> | Whether this display draws the y scale's rules, which is whether the Y axis panel offers Include 0 and the reference lines: a scale it places y through rules a band for them to cross, which a density plot's color-mapped rows and a color ramp do not. |
| <span id="getter-axisreacheszero">**axisReachesZero**</span><br><code>boolean</code> | Overridable: whether the autoscaled domain reaches 0, `scaleZero` unless the display maps its score to something with no axis. |
| <span id="getter-resolveddomainmin">**resolvedDomainMin**</span><br><code>number &#124; undefined</code> | Resolved lower bound; `undefined` means autoscale this end. |
| <span id="getter-resolveddomainmax">**resolvedDomainMax**</span><br><code>number &#124; undefined</code> | Resolved upper bound; `undefined` means autoscale this end. |
| <span id="getter-autoscaleddomain">**autoscaledDomain**</span><br><code>[number, number] &#124; undefined</code> | The domain an autoscaled axis draws: `autoscaleRange`, widened to every range its `autoscaleGroup` holds, nice-rounded inside this display's own `resolvedDomainMin`/`resolvedDomainMax`. Each member unions the others' own ranges and never their domains, so a pinned end stays the display's that pinned it. `undefined` while this display has no `autoscaleRange`. |
| <span id="getter-pinsdomain">**pinsDomain**</span><br><code>boolean</code> | Whether the user has pinned either end, which is a different question from whether either end resolved to a number: `defaultScoreDomain` fills the unset ends in, so a GC content track answers yes to the second with nothing configured. The score menu asks this one — it captions the min/max row with the range in force, and a caption off the resolved pair named a range on every freshly opened GC content track. |
| <span id="getter-followsdata">**followsData**</span><br><code>boolean</code> | Whether the data in view moves either end of the axis, which is what an outlier fence acts on. |
| <span id="getter-zeroapplies">**zeroApplies**</span><br><code>boolean</code> | Whether `zero` has an end to move: not where the config pins both, nor where the scores are bounded at both (`defaultScoreDomain`), a GC content track's 0 and 1. Apart from `followsData` because a coverage band's bottom is resolved by `zero` itself. |
| <span id="getter-axes">**axes**</span><br><code>YAxis[]</code> | The axes of the declared scales (`valueScaleAxes`). |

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
