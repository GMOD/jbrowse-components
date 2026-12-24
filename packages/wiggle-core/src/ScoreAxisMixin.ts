import { types } from '@jbrowse/mobx-state-tree'
import { scaleTypeCode } from '@jbrowse/render-core/scoreScale'

import { autoscaleGroupMembers, unionRanges } from './autoscaleGroup.ts'
import { computeYTicks } from './computeYTicks.ts'
import { Y_AXIS_LABEL } from './constants.ts'
import { makeScoreNormalizer, resolveSymlogConstant } from './normalize.ts'
import { getNiceDomain } from './scale.ts'
import { scoreRuleMarks } from './scoreRuleMarks.ts'

import type { ValueScale, YAxis } from '@jbrowse/display-ui'
import type { ScaleType } from '@jbrowse/display-ui/yAxisConstants'

/**
 * The axes of `scales`, one per scale whose domain resolved: the position of
 * each tick in the band's pixel space, through `computeYTicks` unless the
 * scale supplies its own ladder, and the position of each of the scale's
 * `rules` inside the domain in that same box, through the scale type the
 * renderer places its values by.
 */
function valueScaleAxes(scales: readonly ValueScale[]): YAxis[] {
  return scales.flatMap(scale => {
    const { domain, rules = [] } = scale
    const ticks =
      scale.ticks ??
      computeYTicks({
        height: scale.height,
        offset: scale.offset,
        domain,
        scaleType: scale.scaleType,
        symlogConstant: scale.symlogConstant,
      })
    if (!domain || !ticks) {
      return []
    }
    const [min, max] = domain
    const ruleMarks =
      rules.length > 0
        ? scoreRuleMarks({
            rules,
            domain,
            box: ticks,
            normalize: makeScoreNormalizer(
              min,
              max,
              scaleTypeCode(scale.scaleType),
              resolveSymlogConstant(min, max, scale.symlogConstant ?? 0),
            ),
          })
        : []
    return [{ ...scale, domain, ticks, ruleMarks }]
  })
}

/**
 * #stateModel ScoreAxisMixin
 * #category display
 * {@link ScoreScaleMixin} is the one composer of this mixin, and a display
 * takes the axis by taking that. The mixins stay separate because they answer
 * different questions: this one derives the axis, and the other holds where the
 * declaration is written.
 *
 * The axis contract apart from where it is written down. `scaleType`,
 * `domainMin` and `domainMax` are declared here with neutral answers
 * and a composing display overrides them, so the bounds, the "is anything
 * pinned" question, the ticks and the cross-hatches derive the same way
 * wherever the declaration lives. {@link ScoreScaleMixin} is the one composer
 * in the tree, backing them with the `encoding.y` object every quantitative
 * display declares; the split stays because the derived half is what a display
 * writing its scale down somewhere else would answer.
 *
 * The setters are not here. A display cannot set what it has not said where to
 * put, so `setScaleType`/`setDomainMin`/`setDomainMax` belong to whichever
 * composer owns the declaration — one owner, whichever it is.
 */
export function ScoreAxisMixin() {
  return types
    .model('ScoreAxisMixin', {})
    .views(() => ({
      /**
       * #getter
       * Overridable: what the track menu's row and the axis drawer's heading
       * call this scale.
       */
      get scoreAxisLabel(): string {
        return Y_AXIS_LABEL
      },
      /**
       * #getter
       * Overridable: where this display's scale type is written down.
       */
      get scaleType(): ScaleType {
        return 'linear'
      },
      /**
       * #getter
       * Overridable: where the y scale's `zero` is written down, whether an
       * autoscaled linear or symlog axis reaches 0.
       */
      get scaleZero(): boolean {
        return true
      },
      /**
       * #getter
       * Overridable: the lower bound the config really pins, `undefined`
       * where nothing does.
       */
      get domainMin(): number | undefined {
        return undefined
      },
      /**
       * #getter
       * Overridable: the upper bound the config really pins.
       */
      get domainMax(): number | undefined {
        return undefined
      },
      /**
       * #getter
       * Overridable hook: what each end of the domain falls back to where the
       * config leaves its bound unset. `[undefined, undefined]` — the default —
       * means autoscale both ends, which is right for a track whose scores have
       * no absolute meaning (a bigwig's units depend on the dataset).
       *
       * A display whose scores are bounded *by construction* overrides it, so
       * the axis stops being a function of what happens to be on screen: GC
       * content is a fraction, so 0 and 1 are its real limits and mean the same
       * thing at every locus. Autoscaled, the same GC value would draw at different
       * heights depending on where the user had panned, and the track could not
       * be read across loci.
       *
       * A hook rather than a config default because the answer can depend on
       * the data — the wiggle display reads the bounds its adapter declares,
       * a GC content track's [0, 1] — and rather than each display
       * re-resolving the sentinels, which is the one thing that must not be
       * duplicated: config bounds still win, precisely because they are checked
       * before this is consulted.
       */
      get defaultScoreDomain(): [number | undefined, number | undefined] {
        return [undefined, undefined]
      },
      /**
       * #getter
       * Overridable hook (default none): the scales this display draws its y
       * through. A display that answers it gets an axis per band of each,
       * with its cross-hatches, placed by `DisplayChrome` and the SVG
       * export, and the ticks derived below.
       */
      get valueScales(): ValueScale[] {
        return []
      },
      /**
       * #getter
       * Overridable: the group this display's unpinned ends autoscale in,
       * beside every display in its view naming the same one.
       */
      get autoscaleGroup(): string | undefined {
        return undefined
      },
      /**
       * #getter
       * Overridable: what this display's own data spans, before any bound,
       * nice-rounding or group widens it; what a group unions.
       */
      get autoscaleRange(): [number, number] | undefined {
        return undefined
      },
    }))
    .views(self => ({
      /**
       * #getter
       * Overridable: whether the autoscaled domain reaches 0, `scaleZero`
       * unless the display maps its score to something with no axis.
       */
      get axisReachesZero(): boolean {
        return self.scaleZero
      },
      /**
       * #getter
       * Resolved lower bound; `undefined` means autoscale this end.
       */
      get resolvedDomainMin(): number | undefined {
        return self.domainMin ?? self.defaultScoreDomain[0]
      },
      /**
       * #getter
       * Resolved upper bound; `undefined` means autoscale this end.
       */
      get resolvedDomainMax(): number | undefined {
        return self.domainMax ?? self.defaultScoreDomain[1]
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The domain an autoscaled axis draws: `autoscaleRange`, widened to
       * every range its `autoscaleGroup` holds, nice-rounded inside this
       * display's own `resolvedDomainMin`/`resolvedDomainMax`. Each member unions the others' own ranges and
       * never their domains, so a pinned end stays the display's that pinned
       * it. `undefined` while this display has no `autoscaleRange`.
       */
      get autoscaledDomain(): [number, number] | undefined {
        const own = self.autoscaleRange
        const group = self.autoscaleGroup
        const range =
          own && group
            ? unionRanges([
                own,
                ...autoscaleGroupMembers(self, group).map(
                  m => m.autoscaleRange,
                ),
              ])
            : own
        return range
          ? getNiceDomain({
              domain: range,
              bounds: [self.resolvedDomainMin, self.resolvedDomainMax],
              scaleType: self.scaleType,
              zero: self.axisReachesZero,
            })
          : undefined
      },
      /**
       * #getter
       * Whether the user has pinned either end, which is a different question
       * from whether either end resolved to a number: `defaultScoreDomain` fills
       * the unset ends in, so a GC content track answers yes to the second with
       * nothing configured. The score menu asks this one — it captions the
       * min/max row with the range in force, and a caption off the resolved
       * pair named a range on every freshly opened GC content track.
       */
      get pinsDomain(): boolean {
        return self.domainMin !== undefined || self.domainMax !== undefined
      },
      /**
       * #getter
       * Whether the data in view moves either end of the axis, which is what
       * an outlier fence acts on.
       */
      get followsData(): boolean {
        return (
          self.resolvedDomainMin === undefined ||
          self.resolvedDomainMax === undefined
        )
      },
      /**
       * #getter
       * Whether `zero` has an end to move: not where the config pins both,
       * nor where the scores are bounded at both (`defaultScoreDomain`), a GC
       * content track's 0 and 1. Apart from `followsData` because a coverage
       * band's bottom is resolved by `zero` itself.
       */
      get zeroApplies(): boolean {
        const pinned =
          self.domainMin !== undefined && self.domainMax !== undefined
        const bounded = self.defaultScoreDomain.every(end => end !== undefined)
        return !pinned && !bounded
      },
      /**
       * #getter
       * The axes of the declared scales (`valueScaleAxes`).
       */
      get axes(): YAxis[] {
        return valueScaleAxes(self.valueScales)
      },
    }))
}
