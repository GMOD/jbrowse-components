import { keyNames } from '@jbrowse/core/util/categoricalField'
import { rampLutOf } from '@jbrowse/core/util/colorRamp'
import { isRampScale } from '@jbrowse/core/util/colorScale'
import { thresholdLabels } from '@jbrowse/core/util/thresholdScale'

import { scoreRampScale } from './scoreRampScale.ts'
import { WIGGLE_RECT_MIDDLE, declaredCuts } from './wiggleColor.ts'
import { roleKeyScale } from './wiggleRowGroups.ts'

import type { ResolvedWiggleColor, wiggleColorEncoding } from './wiggleColor.ts'
import type { WiggleRow } from './wiggleRowGroups.ts'
import type {
  CategoricalScale,
  ColorScale,
  RampScale,
} from '@jbrowse/core/ui/colorScale'
import type { ColorSetting } from '@jbrowse/display-kit/colorConfigSchema'
import type { LabelledRow } from '@jbrowse/tree-sidebar'
import type { ScaleType, ScoreStats } from '@jbrowse/wiggle-core'

/**
 * The ink a heatmap over `source` keys its score in: each row fades from
 * white to its own hue, which the row key names, so the score key draws the
 * lightness alone, in a neutral grey that is no row's color.
 */
const ROW_FADE_KEY_INK = '#666666'

/** What {@link wiggleScoreKeyViews} reads: the score scale and its colors. */
export interface WiggleScoreKeyHost {
  domain: [number, number] | undefined
  statsInView: { stats: ScoreStats } | undefined
  scaleType: ScaleType
  symlogConstant: number
  isDensityMode: boolean
  colorSetting: ColorSetting
  colorEncoding: ReturnType<typeof wiggleColorEncoding>
  /** The `color` object resolved against the origin and the layout. */
  wiggleColor: ResolvedWiggleColor
  /** The heading of the score key: the color's legend title, else the axis title. */
  colorKeyTitle: string
}

/**
 * The keys a wiggle display draws of its scores, the ramp and the threshold
 * bands, which the display and a static export install alike.
 */
export function wiggleScoreKeyViews(self: WiggleScoreKeyHost) {
  return {
    /**
     * #getter
     * The score ramp as a color scale, or undefined when there is no single
     * ramp to describe or no domain yet. `LegendMixin`'s `colorScales` lists
     * it, so the on-screen key and the export draw one bar. The bar is drawn
     * from the resolved color — the same cached LUT bytes both renderers
     * color through — so a declared ramp's key is what the track paints.
     * An end the scores on screen run past is marked, and a declared ramp's
     * ends take `scale.names`. Where each row fades from
     * white to its own color, the bar fades to a neutral grey: the rows'
     * hues are the row key's, and this keeps the domain the heatmap has no
     * axis for.
     */
    get scoreColorScale(): RampScale | undefined {
      const { rampLut, rampMid, rowFade } = self.wiggleColor
      const encoding = self.colorEncoding
      const lut =
        rampLut ??
        (rowFade
          ? rampLutOf({
              range: [ROW_FADE_KEY_INK, WIGGLE_RECT_MIDDLE, ROW_FADE_KEY_INK],
            })
          : undefined)
      return self.domain && lut
        ? scoreRampScale(
            self.domain,
            self.scaleType,
            self.symlogConstant,
            { rampLut: lut, rampMid },
            self.colorKeyTitle,
            typeof encoding === 'object' && isRampScale(encoding.scale)
              ? self.colorSetting.scale.names
              : undefined,
            self.statsInView?.stats,
          )
        : undefined
    },
    /**
     * #getter
     * The key a threshold with declared cuts draws: one row per interval,
     * labelled by the span it covers. A threshold cutting at the `origin`
     * draws none, because the axis already shows where the origin is and a
     * `< 0` / `≥ 0` key on every bigWig adds nothing a reader asked
     * for. A heatmap has no axis, so its threshold keys the origin's cut
     * too, unless its rows fade, which the score ramp keys.
     */
    get thresholdColorScale(): ColorScale | undefined {
      const encoding = self.colorEncoding
      const threshold =
        typeof encoding === 'object' && encoding.scale === 'threshold'
      const declared = declaredCuts(encoding)
      const cuts =
        declared.length > 0 || !self.isDensityMode || !threshold
          ? declared
          : self.wiggleColor.cuts
      if (cuts.length === 0 || self.wiggleColor.rowFade) {
        return undefined
      }
      const { posColor, negColor, innerColors } = self.wiggleColor
      const colors = [negColor, ...innerColors, posColor]
      const { scale } = self.colorSetting
      const spans = thresholdLabels(cuts)
      const names = keyNames(spans, scale.names ?? [])
      return {
        kind: 'categorical',
        id: 'threshold',
        title: self.colorKeyTitle,
        entries: spans.map((span, i) => ({
          value: span,
          label: names.get(span) ?? span,
          color: colors[i]!,
        })),
      }
    },
  }
}

/** What {@link wiggleColorScaleViews} reads: the score keys and the rows. */
export interface WiggleColorScaleHost {
  scoreColorScale: RampScale | undefined
  thresholdColorScale: ColorScale | undefined
  rowsField: string
  rowColorPaintsMarks: boolean
  rowColorScales: CategoricalScale[]
  isGroupedRows: boolean
  wiggleRows: WiggleRow<LabelledRow>[]
}

/** A wiggle display's key, which the display and a static export install alike. */
export function wiggleColorScaleViews(self: WiggleColorScaleHost) {
  return {
    /**
     * #getter
     * `LegendMixin`'s hook: the score ramp or threshold key, then the row
     * color key, except in a shared panel painting the score gradient,
     * where no row color shows.
     */
    get colorScales(): ColorScale[] {
      const scales: ColorScale[] = []
      if (self.scoreColorScale) {
        scales.push(self.scoreColorScale)
      }
      if (self.thresholdColorScale) {
        scales.push(self.thresholdColorScale)
      }
      if (self.rowsField === 'source' || self.rowColorPaintsMarks) {
        scales.push(
          ...(self.isGroupedRows
            ? self.rowColorScales.map(scale =>
                roleKeyScale(scale, self.wiggleRows),
              )
            : self.rowColorScales),
        )
      }
      return scales
    },
  }
}
