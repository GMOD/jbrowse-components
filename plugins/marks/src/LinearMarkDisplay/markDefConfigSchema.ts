import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { types } from '@jbrowse/mobx-state-tree'

import {
  DEFAULT_HEIGHT_BAND,
  DEFAULT_MARK_TYPE,
  MARK_INTERPOLATIONS,
  MARK_TYPES,
} from './markVocabulary.ts'

const markHeightSchema = ConfigurationSchema(
  'MarkHeight',
  {
    /**
     * #slot height.band
     * The fraction of its band a rect fills, centred in the band, so below 1
     * the rows stand apart. Read by a rect alone; the track menu's Row height
     * presets set the tallest rect's and scale the others with it.
     */
    band: {
      type: 'number',
      defaultValue: DEFAULT_HEIGHT_BAND,
      description: 'fraction of its band a rect fills',
    },
  },
  { closed: true },
)

/**
 * #config MarkDef
 * #category display
 * A `marks` entry's `mark`, Vega-Lite's mark object: the `type` it draws as,
 * and the members one type alone reads, a line's or a link's `interpolate`,
 * a rect's `height`, a line's `gapBp` and a link's `bandPosition`. A bare name is the `type`, so
 * `mark: "line"` and `mark: { type: "line" }` are one mark.
 *
 * #example
 * ```js
 * {
 *   mark: { type: 'line', interpolate: 'linear' },
 *   encoding: { y: 'score' },
 * }
 * ```
 * ```js
 * { mark: { type: 'rect', height: { band: 0.8 } } }
 * ```
 */
export const markDefSchema = ConfigurationSchema(
  'MarkDef',
  {
    /**
     * #slot
     * `bar` spans from `origin` to `y`; `point` is a shape at `y` over
     * the middle of `x` to `x2`; `rule` is a line across `x` to `x2` at `y`,
     * `encoding.strokeWidth` px thick; `line` is a stroke through consecutive
     * values, held across each span or run centre to centre as `interpolate`
     * says, dropping to `origin` across a gap; `rect` is a band across the
     * whole plot from `x` to `x2`; `text` prints a field over the middle of
     * `x` to `x2`, just above `y` where it names one, at the apex of a link
     * drawn between the same two ends, and in the middle of its band
     * otherwise, and the display omits a label that would overlap one already
     * placed to its left; `link` is a curve from `x` up and over to `x2`,
     * which may lie on another sequence, its apex at `y` where it names one.
     */
    type: {
      type: 'stringEnum',
      model: types.enumeration('MarkType', [...MARK_TYPES]),
      defaultValue: DEFAULT_MARK_TYPE,
      description: 'bar, point, rule, line, rect, text or link',
    },
    /**
     * #slot
     * The path a `line` or a `link` takes between its ends. A line takes
     * `step`, holding each value across its span as the data says, or
     * `linear`, running from one span's centre to the next, smoother where
     * the spans are few; unset is `step`. A link takes `dome`, a half-ellipse
     * whose apex is the pair's half-width clamped to the band, `arc`, a true
     * semicircle that may leave it, `nested`, an ellipse inside the band that
     * never crosses a pair it holds or lies within while no `y` sets their
     * heights, so curves cross only where their pairs do, or `linear`, a straight segment between the
     * feet, on the baseline or at the `y` value; unset is `dome`. A curve
     * wider than three view widths becomes a circle whose legs rise
     * from each foot, unless its `y` lies inside the axis: then, past about
     * 1.6 view widths, it climbs from each foot and runs level between them.
     */
    interpolate: {
      type: 'maybeStringEnum',
      model: types.enumeration('MarkInterpolation', [...MARK_INTERPOLATIONS]),
      description:
        'step or linear for a line, dome, arc, nested or linear for a link; unset is step or dome',
    },
    /**
     * #slot
     * The height a `rect` draws at, as a fraction of its band:
     * `{ band: 0.8 }`, Vega-Lite's spelling.
     */
    height: markHeightSchema,
    /**
     * #slot
     * The stretch in bp a `linear` line breaks across rather than bridge:
     * where the next value's middle lies further on than this. Unset behind a
     * `window` step, each series breaks where no data reached: a stretch its
     * frame cannot reach across at the series' usual spacing, and one that
     * stands well clear of how unevenly its values already lie. With no
     * `window` step the line runs unbroken. Read by a `linear` line alone.
     */
    gapBp: {
      type: 'maybeNumber',
      description: 'bp a line breaks across; unset follows a window step',
    },
    /**
     * #slot
     * How far across its base each foot of a `link` stands, Vega-Lite's
     * `bandPosition`: unset or 0 is the base's left edge, where a breakpoint
     * between two bases lies, and 0.5 its centre, for a pair of bases. Read by
     * a link alone.
     */
    bandPosition: {
      type: 'maybeNumber',
      description: 'where on its base a link foot stands, 0.5 the centre',
    },
  },
  { shorthand: 'type', writes: 'members', closed: true },
)
