import type { ScoreRuleMark } from './ScoreRules.tsx'
import type { ScaleType } from './yAxisConstants.ts'
import type { YScaleTicks } from './yScaleTicks.ts'

export type AxisSide = 'left' | 'right'

/**
 * #api
 * One reference line a value scale declares, at a value in the scale's own
 * units. `label` is free text, and the chrome assigns it no meaning: over
 * a coverage plot "2 copies" is a claim only the author can make, since no
 * ploidy can be assumed.
 */
export interface ValueScaleRule {
  value: number
  color?: string
  label?: string
}

/**
 * #api
 * A value scale a display places its y through, declared so the chrome can
 * derive the axis from it — the score axis's counterpart to a color scale.
 *
 * `domain` is the resolved `[min, max]`; `height` the band it rules and
 * `offset` the inset of the plot box inside that band (`axisPlotBox(height,
 * offset)`); `symlogConstant` how the ticks are chosen.
 * `ticks` is a ladder the display supplies where the band uses arithmetic
 * specific to it (the coverage band's octaves against the shader's box, the read cloud's
 * decades against the arc geometry); `ScoreScaleMixin` derives one through
 * `computeYTicks` otherwise.
 *
 * `bandTops` is the screen y of each band the scale rules — one at 0 unless
 * the display stacks the same plot: the multi-wiggle's rows, a grouped
 * alignments track's coverage band per group, each projected through the
 * display's own scroll; the chrome drops the ones off screen. `[]` is a scale
 * the display maps to color rather than to y (density rows, one color per
 * row), which gets the `[min, max]` caption and no axis, as a scale whose
 * bands are too short for one does. `side` and `left` are which of the band's
 * edges the display's own panels leave clear for a gutter: `left: n` where a
 * dendrogram, row labels or chips take the first `n` px, `right` where a
 * grouped alignments track's long chip row takes the left. `caption` is what
 * the scale measures (`TLEN`), as a color scale's `field` is; the chrome draws
 * it once for the scale, beside the bands on screen, however many it rules.
 * `rules` are the reference lines the scale declares and `grid` a line at every
 * tick, both drawn across every band. `showAxis: false` is the config's
 * `axis.show`: no axis, caption or grid, the rules still drawn.
 *
 * Past whether the axis draws at all, a member describes the scale or the band
 * it rules, never the axis — not an orientation, a form, a gutter width or a
 * font. The chrome reads a member to
 * keep off what the display put in the band, never to choose between two
 * drawings of it (ADR-109).
 */
export interface ValueScale {
  domain: [number, number] | undefined
  scaleType: ScaleType
  height: number
  offset?: number
  symlogConstant?: number
  ticks?: YScaleTicks
  bandTops?: number[]
  side?: AxisSide
  left?: number
  caption?: string
  rules?: readonly ValueScaleRule[]
  grid?: boolean
  showAxis?: boolean
}

/**
 * A value scale whose ticks resolved: what the chrome draws. `ruleMarks` are
 * its `rules` inside the domain, each at its y in the band's pixel space.
 */
export interface YAxis extends ValueScale {
  domain: [number, number]
  ticks: YScaleTicks
  ruleMarks?: ScoreRuleMark[]
}
