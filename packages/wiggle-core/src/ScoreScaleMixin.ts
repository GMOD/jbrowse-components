import {
  getSlotDefinition,
  readConfObject,
  setConf,
} from '@jbrowse/core/configuration'
import { baseDisplayConfig } from '@jbrowse/core/util/baseDisplayConfig'
import { persistTrackConfigNow } from '@jbrowse/core/util/mstUtils'
import { clipQuantileOf } from '@jbrowse/core/util/quantileExtent'
import { rulesABand } from '@jbrowse/display-ui/axisPlacement'
import { types } from '@jbrowse/mobx-state-tree'
import { scaleTypeCode } from '@jbrowse/render-core/scoreScale'

import { autoscaleGroupMembers, unionRanges } from './autoscaleGroup.ts'
import { computeYTicks } from './computeYTicks.ts'
import { Y_AXIS_LABEL } from './constants.ts'
import { makeScoreNormalizer, resolveSymlogConstant } from './normalize.ts'
import { getNiceDomain } from './scale.ts'
import { scoreRuleMarks } from './scoreRuleMarks.ts'
import { confNodeAt, readYMember, yRuleNodes } from './yScaleRead.ts'

import type { YMember, YScalePaths } from './yScalePaths.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { ValueScale, ValueScaleRule, YAxis } from '@jbrowse/display-ui'
import type { ScaleType } from '@jbrowse/display-ui/yAxisConstants'

// The mixin composes onto a display that declares the scale, not the other way
// round, so its own `self` isn't typed with it.
const confOf = (self: object) =>
  (self as { configuration: AnyConfigurationModel }).configuration

function readY<M extends Exclude<YMember, 'rules'>>(
  self: object,
  paths: YScalePaths,
  member: M,
) {
  return readYMember(confOf(self), paths, member)
}

function valueAt(root: unknown, path: readonly string[]) {
  return path.reduce(
    (node, segment) => (node as Record<string, unknown> | undefined)?.[segment],
    root,
  )
}

// writeAxis saves the track to the session at once, so each axis edit is its
// own undo step whichever caller makes it (ADR-157).
function writeAxis(
  self: object,
  paths: YScalePaths,
  member: YMember,
  value: unknown,
) {
  setConf(
    { configuration: confOf(self) },
    [...paths.members[member]] as never,
    value,
  )
  persistTrackConfigNow(self)
}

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
 * #stateModel ScoreScaleMixin
 * #category display
 * #crossCuttingMixin Value scale, read and written at a `YScalePaths` map's paths (`encoding.y`, the coverage band's `coverage.encoding.y`). `yChannelSchema` / `yFieldChannelSchema`. Brings the derived bounds, autoscaled domain and axes, plus `scaleType` / `scaleZero` / `fenceQuantile` / `clipFenceQuantile` / `symlogConstant` / `manual*` and their setters, i.e. the whole `ScoreScaleModel` interface the Y axis row and its drawer widget consume
 *
 * The value scale of every quantitative display: wiggle and the mark
 * display, Manhattan among them, declare `encoding.y`, and the alignments,
 * LGVSynteny and MAF coverage band `coverage.encoding.y`, each through
 * {@link yChannelSchema}; each composes this with the map to its members.
 * It reads the scale off that object, derives the bounds, the autoscaled domain
 * and the axes, and adds the setters, so composing this is how a display satisfies
 * {@link ScoreScaleModel} in `scoreMenuItems.ts` — the interface the Y axis
 * row and its drawer widget consume.
 *
 * Deliberately just the scale and the guides it owns. Colors, `resolution`
 * and the autoscale *computation* stay in
 * `LinearWiggleDisplay` — the alignments coverage band shares this scale but
 * none of the rest.
 */
export function ScoreScaleMixin(paths: YScalePaths) {
  return types
    .model('ScoreScaleMixin', {})
    .volatile(() => ({
      unclippedFenceQuantile: undefined as number | undefined,
    }))
    .views(self => ({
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
       * Overridable: what this display's own data spans, before any bound,
       * nice-rounding or group widens it; what a group unions.
       */
      get autoscaleRange(): [number, number] | undefined {
        return undefined
      },
      /**
       * #getter
       */
      get scaleType(): ScaleType {
        return readY(self, paths, 'type')
      },
      /**
       * #getter
       * The y scale's `zero`: whether an autoscaled linear or symlog axis reaches
       * 0.
       */
      get scaleZero(): boolean {
        return readY(self, paths, 'zero')
      },
      /**
       * #getter
       * The y scale's fence quantile: what an unpinned end follows, 1 the
       * extremes and below it that quantile of each sign.
       */
      get fenceQuantile(): number {
        return readY(self, paths, 'fence')
      },
      /**
       * #getter
       * The quantile "Clip extreme outliers" fences at: the one an untick this session
       * wrote over, else the scale's own default where that is below 1, else
       * 0.99.
       */
      get clipFenceQuantile(): number {
        return (
          self.unclippedFenceQuantile ??
          clipQuantileOf(
            getSlotDefinition(
              confNodeAt(confOf(self), paths.members.fence.slice(0, -1)),
              paths.members.fence.at(-1)!,
            ).defaultValue,
          )
        )
      },
      /**
       * #getter
       * Raw slot; `0` means "derive from the domain". Resolve it with
       * `resolveSymlogConstant` once the domain is known.
       */
      get symlogConstant(): number {
        return readY(self, paths, 'constant')
      },
      /**
       * #getter
       * The lower bound the config pins, `undefined` where it pins none.
       */
      get domainMin(): number | undefined {
        return readY(self, paths, 'domainMin')
      },
      /**
       * #getter
       * The upper bound the config pins, `undefined` where it pins none.
       */
      get domainMax(): number | undefined {
        return readY(self, paths, 'domainMax')
      },
      /**
       * #getter
       * The y scale's `share`, `undefined` while it names none.
       */
      get autoscaleGroup(): string | undefined {
        return readY(self, paths, 'share') || undefined
      },
      /**
       * #getter
       * The y axis title, `''` while unset
       */
      get scaleTitle(): string {
        return readY(self, paths, 'title') ?? ''
      },
      /**
       * #getter
       * The y axis grid
       */
      get grid(): boolean {
        return readY(self, paths, 'grid')
      },
      /**
       * #getter
       * Whether the y axis draws, `axis.show`
       */
      get showAxis(): boolean {
        return readY(self, paths, 'show')
      },
      /**
       * #getter
       * The y scale's rules, read off the live nodes.
       */
      get scoreRules(): ValueScaleRule[] {
        return yRuleNodes(confOf(self), paths).map(rule => {
          const label = readConfObject(rule, 'label')
          const color = readConfObject(rule, 'color')
          return {
            value: readConfObject(rule, 'value'),
            ...(color ? { color } : {}),
            ...(label ? { label } : {}),
          }
        })
      },
      /**
       * #getter
       * What the y channel's `axis` and `rules` say of a value scale, which
       * each display spreads onto the scales it declares.
       */
      get axisGuide(): Pick<
        ValueScale,
        'caption' | 'rules' | 'grid' | 'showAxis'
      > {
        return {
          caption: this.scaleTitle,
          rules: this.scoreRules,
          grid: this.grid,
          showAxis: this.showAxis,
        }
      },
    }))
    .views(self => ({
      /**
       * #getter
       * Whether this display draws the y scale's rules, which is whether the
       * Y axis panel offers Include 0 and the reference lines: a scale it places y through
       * rules a band for them to cross, which a density plot's color-mapped
       * rows and a color ramp do not.
       */
      get scoreRulesDrawn(): boolean {
        return self.valueScales.some(rulesABand)
      },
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
    .actions(self => ({
      /**
       * #action
       */
      setScaleType(scaleType: ScaleType) {
        writeAxis(self, paths, 'type', scaleType)
      },
      /**
       * #action
       */
      setScaleZero(zero: boolean) {
        writeAxis(self, paths, 'zero', zero)
      },
      /**
       * #action
       */
      setFenceQuantile(quantile: number) {
        if (!(quantile < 1) && self.fenceQuantile < 1) {
          self.unclippedFenceQuantile = self.fenceQuantile
        }
        writeAxis(self, paths, 'fence', quantile)
      },
      /**
       * #action
       */
      setDomainMin(val?: number) {
        writeAxis(self, paths, 'domainMin', val)
      },
      /**
       * #action
       */
      setDomainMax(val?: number) {
        writeAxis(self, paths, 'domainMax', val)
      },
      /**
       * #action
       * v4's name for `setDomainMin`.
       * @deprecated
       */
      setMinScore(val?: number) {
        writeAxis(self, paths, 'domainMin', val)
      },
      /**
       * #action
       * v4's name for `setDomainMax`.
       * @deprecated
       */
      setMaxScore(val?: number) {
        writeAxis(self, paths, 'domainMax', val)
      },
      /**
       * #action
       */
      setAutoscaleGroup(group?: string) {
        writeAxis(self, paths, 'share', group)
      },
      /**
       * #action
       */
      setGrid(grid: boolean) {
        writeAxis(self, paths, 'grid', grid)
      },
      /**
       * #action
       * Replaces the y scale's rules whole, each entry in a form the config
       * takes: a number, or `{ value, color, label }`.
       */
      setScoreRules(rules: (number | ValueScaleRule)[]) {
        writeAxis(self, paths, 'rules', rules)
      },
      /**
       * #action
       * Back to what the config.json says, or to what a session-owned track
       * was added with, so an admin's declared axis survives a reset; slots the
       * base leaves unset take their defaults.
       */
      resetYScale() {
        const base = baseDisplayConfig(self)
        const conf = confOf(self)
        for (const path of paths.reset) {
          setConf(
            { configuration: conf },
            [...path] as never,
            valueAt(base, path) ??
              (Array.isArray(confNodeAt(conf, path)) ? [] : {}),
          )
        }
        persistTrackConfigNow(self)
      },
    }))
}
