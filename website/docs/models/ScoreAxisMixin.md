---
id: scoreaxismixin
title: ScoreAxisMixin
description: "ScoreScaleMixin is the one composer of this mixin, and a display takes the axis by taking that."
sidebar_label: Mixin -> ScoreAxisMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/wiggle-core/src/ScoreAxisMixin.ts).

ScoreScaleMixin is the one composer of this mixin, and a display
takes the axis by taking that. The mixins stay separate because they answer
different questions: this one derives the axis, and the other holds where the
declaration is written.

The axis contract apart from where it is written down. `scaleType`,
`domainMin` and `domainMax` are declared here with neutral answers
and a composing display overrides them, so the bounds, the "is anything
pinned" question, the ticks and the cross-hatches derive the same way
wherever the declaration lives. ScoreScaleMixin is the one composer
in the tree, backing them with the `encoding.y` object every quantitative
display declares; the split stays because the derived half is what a display
writing its scale down somewhere else would answer.

The setters are not here. A display cannot set what it has not said where to
put, so `setScaleType`/`setDomainMin`/`setDomainMax` belong to whichever
composer owns the declaration — one owner, whichever it is.

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-scoreaxislabel">**scoreAxisLabel**</span><br><code>string</code> | Overridable: what the track menu's row and the axis drawer's heading call this scale. |
| <span id="getter-scaletype">**scaleType**</span><br><code>"linear" &#124; "log" &#124; "symlog"</code> | Overridable: where this display's scale type is written down. |
| <span id="getter-scalezero">**scaleZero**</span><br><code>boolean</code> | Overridable: where the y scale's `zero` is written down, whether an autoscaled linear or symlog axis reaches 0. |
| <span id="getter-domainmin">**domainMin**</span><br><code>number &#124; undefined</code> | Overridable: the lower bound the config really pins, `undefined` where nothing does. |
| <span id="getter-domainmax">**domainMax**</span><br><code>number &#124; undefined</code> | Overridable: the upper bound the config really pins. |
| <span id="getter-defaultscoredomain">**defaultScoreDomain**</span><br><code>[number &#124; undefined, number &#124; undefined]</code> | Overridable hook: what each end of the domain falls back to where the config leaves its bound unset. `[undefined, undefined]` — the default — means autoscale both ends, which is right for a track whose scores have no absolute meaning (a bigwig's units depend on the dataset).<br><br>A display whose scores are bounded *by construction* overrides it, so the axis stops being a function of what happens to be on screen: GC content is a fraction, so 0 and 1 are its real limits and mean the same thing at every locus. Autoscaled, the same GC value would draw at different heights depending on where the user had panned, and the track could not be read across loci.<br><br>A hook rather than a config default because the answer can depend on the data — the wiggle display reads the bounds its adapter declares, a GC content track's [0, 1] — and rather than each display re-resolving the sentinels, which is the one thing that must not be duplicated: config bounds still win, precisely because they are checked before this is consulted. |
| <span id="getter-valuescales">**valueScales**</span><br><code>ValueScale[]</code> | Overridable hook (default none): the scales this display draws its y through. A display that answers it gets an axis per band of each, with its cross-hatches, placed by `DisplayChrome` and the SVG export, and the ticks derived below. |
| <span id="getter-autoscalegroup">**autoscaleGroup**</span><br><code>string &#124; undefined</code> | Overridable: the group this display's unpinned ends autoscale in, beside every display in its view naming the same one. |
| <span id="getter-autoscalerange">**autoscaleRange**</span><br><code>[number, number] &#124; undefined</code> | Overridable: what this display's own data spans, before any bound, nice-rounding or group widens it; what a group unions. |
| <span id="getter-axisreacheszero">**axisReachesZero**</span><br><code>boolean</code> | Overridable: whether the autoscaled domain reaches 0, `scaleZero` unless the display maps its score to something with no axis. |
| <span id="getter-resolveddomainmin">**resolvedDomainMin**</span><br><code>number &#124; undefined</code> | Resolved lower bound; `undefined` means autoscale this end. |
| <span id="getter-resolveddomainmax">**resolvedDomainMax**</span><br><code>number &#124; undefined</code> | Resolved upper bound; `undefined` means autoscale this end. |
| <span id="getter-autoscaleddomain">**autoscaledDomain**</span><br><code>[number, number] &#124; undefined</code> | The domain an autoscaled axis draws: `autoscaleRange`, widened to every range its `autoscaleGroup` holds, nice-rounded inside this display's own `resolvedDomainMin`/`resolvedDomainMax`. Each member unions the others' own ranges and never their domains, so a pinned end stays the display's that pinned it. `undefined` while this display has no `autoscaleRange`. |
| <span id="getter-pinsdomain">**pinsDomain**</span><br><code>boolean</code> | Whether the user has pinned either end, which is a different question from whether either end resolved to a number: `defaultScoreDomain` fills the unset ends in, so a GC content track answers yes to the second with nothing configured. The score menu asks this one — it captions the min/max row with the range in force, and a caption off the resolved pair named a range on every freshly opened GC content track. |
| <span id="getter-followsdata">**followsData**</span><br><code>boolean</code> | Whether the data in view moves either end of the axis, which is what an outlier fence acts on. |
| <span id="getter-zeroapplies">**zeroApplies**</span><br><code>boolean</code> | Whether `zero` has an end to move: not where the config pins both, nor where the scores are bounded at both (`defaultScoreDomain`), a GC content track's 0 and 1. Apart from `followsData` because a coverage band's bottom is resolved by `zero` itself. |
| <span id="getter-axes">**axes**</span><br><code>YAxis[]</code> | The axes of the declared scales (`valueScaleAxes`). |
