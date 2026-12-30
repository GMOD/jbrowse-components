import {
  ConfigurationReference,
  getConf,
  readConfObject,
} from '@jbrowse/core/configuration'
import { legendSpecOf } from '@jbrowse/core/ui/colorScale'
import { getEnv } from '@jbrowse/core/util'
import { SV_TYPE_FIELD } from '@jbrowse/core/util/categoricalField'
import { MISCONFIGURED_COLOR } from '@jbrowse/core/util/color'
import {
  abgrToCssRgba,
  cssColorToABGR,
  scaleAbgrAlpha,
} from '@jbrowse/core/util/colorBits'
import {
  CATEGORICAL_FIELD_PRESETS,
  withPreset,
} from '@jbrowse/core/util/colorScale'
import { fieldReader } from '@jbrowse/core/util/fieldReader'
import { isJexl } from '@jbrowse/core/util/jexlStrings'
import {
  derivedColorScale,
  everyRowPaints,
} from '@jbrowse/core/util/legendCandidates'
import { mateIdOf } from '@jbrowse/core/util/svAlt'
import ColorWritesMixin, {
  solidColorOf,
} from '@jbrowse/display-kit/ColorWritesMixin'
import { queueSolidColorDialog } from '@jbrowse/display-kit/SolidColorDialog'
import {
  colorByMenuItem,
  solidColorItem,
} from '@jbrowse/display-kit/colorByMenu'
import {
  colorEncodingOf,
  colorFieldOf,
  colorSnapshotOf,
} from '@jbrowse/display-kit/colorConfigSchema'
import { heldColorSlots } from '@jbrowse/display-kit/heldColorSlots'
import { editPlotMenuItems } from '@jbrowse/display-kit/plotMenu'
import { types } from '@jbrowse/mobx-state-tree'
import { junctionKeys } from '@jbrowse/sv-core'

import { axisX } from '../../CircularView/slices.ts'
import {
  BaseChordDisplay,
  installChordFetch,
} from '../../chords/BaseChordDisplay.ts'
import { chordJunctionKey, getEndpoint } from '../../chords/chordGeometry.ts'
import { hitChord } from '../../chords/chordHit.ts'
import { chordLabel } from '../../chords/chordLabel.ts'
import { chordEndsAt } from '../../chords/chordStage.ts'
import { DIMMED_OPACITY } from '../../chords/shaders/chordStage.generated.ts'
import { CHORD_DEFAULT_COLOR } from './chordColorConfigSchema.ts'
import { DEFAULT_CHORD_OPACITY } from './chordOpacityConfigSchema.ts'

import type { ChordCell } from '../../chords/chordMarks.ts'
import type { ChordLanes, ChordStage } from '../../chords/chordStage.ts'
import type { ChordShape } from '../../chords/shapes.ts'
import type { ChordVariantDisplayConfigModel } from './configSchema.ts'
import type { MenuItem } from '@jbrowse/core/ui'
import type { ColorScale } from '@jbrowse/core/ui/colorScale'
import type { Feature } from '@jbrowse/core/util'
import type { ColorSetting } from '@jbrowse/display-kit/colorConfigSchema'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type { PairableRecord } from '@jbrowse/sv-core'

// `chordStrokes` is read three ways — packed for the canvas, written as an SVG
// `stroke` attribute, and darkened on hover — and each does something different
// with a value that is not a color: magenta, a chord React drops for having no
// stroke, and a throw out of a render. So the map holds a color or the
// misconfiguration grey, and its `Map<Feature, string>` is true.
function strokeOrGrey(value: unknown) {
  return typeof value === 'string' ? value : MISCONFIGURED_COLOR
}

/**
 * #stateModel ChordVariantDisplay
 * Draws the structural variants of a `VariantTrack` in a `CircularView`, each
 * translocation as a chord across the circle.
 *
 * #example
 * The circular-view display for a `VariantTrack` of structural variants;
 * translocations are drawn as chords across the circle. The track config below
 * is what creates it; its colors are the config slots on
 * [](/docs/config/chordvariantdisplay):
 * ```js
 * {
 *   type: 'VariantTrack',
 *   trackId: 'sv',
 *   name: 'Structural variants',
 *   assemblyNames: ['hg38'],
 *   adapter: {
 *     type: 'VcfTabixAdapter',
 *     uri: 'https://example.com/sv.vcf.gz',
 *   },
 *   displays: [
 *     {
 *       type: 'ChordVariantDisplay',
 *       displayId: 'sv-ChordVariantDisplay',
 *     },
 *   ],
 * }
 * ```
 */
const stateModelFactory = (configSchema: ChordVariantDisplayConfigModel) => {
  return types
    .compose(
      'ChordVariantDisplay',
      BaseChordDisplay(),
      ColorWritesMixin(),
      types.model({
        /**
         * #property
         */
        type: types.literal('ChordVariantDisplay'),
        /**
         * #property
         */
        configuration: ConfigurationReference(configSchema),
      }),
    )
    .volatile(() => ({
      /**
       * #volatile
       * ids of the records to keep at full strength while the rest dim;
       * undefined dims nothing. The SV inspector writes the selected record's
       * event here
       */
      highlightedFeatureIds: undefined as string[] | undefined,
      /**
       * #volatile
       * ids of the records to draw; undefined draws them all. The SV
       * inspector writes the rows its sheet's filters leave here, so a filter
       * change is a redraw and no refetch
       */
      visibleFeatureIds: undefined as string[] | undefined,
    }))
    .views(self => ({
      /**
       * #method
       * whether `visibleFeatureIds` leaves a record drawn
       */
      isVisible(feature: Feature) {
        const visible = this.visibleIdSet
        return !visible || visible.has(feature.id())
      },
      /**
       * #getter
       */
      get visibleIdSet() {
        return self.visibleFeatureIds
          ? new Set(self.visibleFeatureIds)
          : undefined
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the linear displays' region-too-large gate, over the whole fetch
       */
      get gateEnabled() {
        return true
      },
      /**
       * #getter
       * the too-large banner's advice in place of zooming in, which on the
       * circle shrinks no fetch since every displayed region is fetched at
       * once; a file too large for chords, which are for structural variants,
       * draws as a ring through Display types
       */
      get tooLargeRelease() {
        return `Show fewer chromosomes to see chords, draw this track as a ring (Tracks → ${self.trackName} → Display types)`
      },
      /**
       * #getter
       * every held record's two ends on the circle's unrolled axis, by the
       * record's place in `features`: its own junction and its mate's where
       * it has one, else its start and end. `junction` is the two ends
       * unordered, which a breakend pair's two records share.
       */
      get chordFeet() {
        const features = self.features ?? []
        const n = features.length
        const feet = {
          x: new Float32Array(n),
          x2: new Float32Array(n),
          xGaps: new Uint32Array(n),
          x2Gaps: new Uint32Array(n),
          placed: new Uint8Array(n),
          junction: new Array<string>(n),
        }
        const placed: (PairableRecord & { index: number })[] = []
        features.forEach((feature, i) => {
          const end = getEndpoint(feature)
          const ownEnd = self.placeEnd(undefined, feature.get('refName'))
          const farEnd = self.placeEnd(undefined, end.refName)
          const start = self.axisSlice(ownEnd)
          const endBlock = self.axisSlice(farEnd)
          if (start && endBlock) {
            feet.placed[i] = 1
            feet.x[i] = axisX(start, end.ownPosition)
            feet.x2[i] = axisX(endBlock, end.position)
            feet.xGaps[i] = start.gaps
            feet.x2Gaps[i] = endBlock.gaps
            // by refName, not slice: an elided slice holds many contigs
            placed.push({
              index: i,
              name: feature.get('name'),
              mateId: mateIdOf(feature),
              own: { refName: ownEnd.refName, pos: end.ownPosition },
              mate: { refName: farEnd.refName, pos: end.position },
            })
          }
        })
        // a <DEL> and a <DUP> at the same two loci share this key and draw as
        // one chord, left so until real data hits it
        const keys = junctionKeys(placed, ({ own, mate }) =>
          chordJunctionKey(own.refName, own.pos, mate.refName, mate.pos),
        )
        for (const [k, { index }] of placed.entries()) {
          feet.junction[index] = keys[k]!
        }
        return feet
      },
      /**
       * #getter
       * `encoding.color` as written
       */
      get colorSetting(): ColorSetting {
        return colorSnapshotOf(self.configuration.encoding.color)
      },
      /**
       * #getter
       * the field the chords paint by, undefined for a constant or callback
       */
      get paintedColorField() {
        const encoding = colorEncodingOf(this.colorSetting)
        return colorFieldOf(encoding, heldColorSlots(self, encoding))
      },
      /**
       * #getter
       * each chord's record's color: its field's value through the scale, or
       * the `value` the color channel answers for it
       */
      get chordStrokes(): Map<Feature, string> {
        const { features } = this.chordPicks
        const field = this.paintedColorField
        if (field) {
          const keys = this.chordColorKeys
          return new Map(features.map((f, k) => [f, field.color(keys[k]!)]))
        }
        const { color } = self.configuration.encoding
        return new Map(
          features.map(feature => [
            feature,
            strokeOrGrey(readConfObject(color, 'value', { feature })),
          ]),
        )
      },
      /**
       * #getter
       * each drawn record's value of the painted field, by lane; empty while
       * the chords paint no field
       */
      get chordColorKeys(): string[] {
        const field = this.paintedColorField
        if (field) {
          const read = fieldReader(field.field, getEnv(self).pluginManager.jexl)
          return this.chordPicks.features.map(f => field.key(read(f)))
        }
        return []
      },
      /**
       * #getter
       * the drawn records a chord stands for, one per junction: the first
       * record of a breakend pair draws it, and `laneOfId` sends both records'
       * ids to that lane
       */
      get chordPicks() {
        const feet = this.chordFeet
        const picked: number[] = []
        const features: Feature[] = []
        const laneOfId = new Map<string, number>()
        const laneOfJunction = new Map<string, number>()
        for (const [i, feature] of (self.features ?? []).entries()) {
          if (feet.placed[i] && self.isVisible(feature)) {
            const junction = feet.junction[i]!
            const lane = laneOfJunction.get(junction)
            if (lane === undefined) {
              laneOfJunction.set(junction, picked.length)
              laneOfId.set(feature.id(), picked.length)
              picked.push(i)
              features.push(feature)
            } else {
              laneOfId.set(feature.id(), lane)
            }
          }
        }
        return { picked, features, laneOfId }
      },
      /**
       * #getter
       * the drawn records whose chords dim while the SV inspector highlights
       * some: every lane but those a highlighted record, or its breakend
       * twin, draws
       */
      get dimmedFeatureIds(): ReadonlySet<string> | undefined {
        const highlighted = self.highlightedFeatureIds
        const { features, laneOfId } = this.chordPicks
        const lit = new Set(highlighted?.map(id => laneOfId.get(id)))
        return highlighted
          ? new Set(
              features.flatMap((f, lane) => (lit.has(lane) ? [] : [f.id()])),
            )
          : undefined
      },
      /**
       * #getter
       * the drawn records as the chord mark's lanes, each in its color with
       * the alpha the SV inspector's dimming leaves it
       */
      get chordLanes(): ChordLanes {
        const feet = this.chordFeet
        const strokes = this.chordStrokes
        const dimmed = this.dimmedFeatureIds
        const packed = new Map<string, number>()
        const { picked, features } = this.chordPicks
        const n = picked.length
        const lanes: ChordLanes = {
          x: new Float32Array(n),
          x2: new Float32Array(n),
          xGaps: new Uint32Array(n),
          x2Gaps: new Uint32Array(n),
          color: new Uint32Array(n),
          count: n,
          features,
        }
        picked.forEach((i, k) => {
          const feature = features[k]!
          const css = strokes.get(feature)!
          let abgr = packed.get(css)
          if (abgr === undefined) {
            abgr = cssColorToABGR(css)
            packed.set(css, abgr)
          }
          lanes.x[k] = feet.x[i]!
          lanes.x2[k] = feet.x2[i]!
          lanes.xGaps[k] = feet.xGaps[i]!
          lanes.x2Gaps[k] = feet.x2Gaps[i]!
          lanes.color[k] = dimmed?.has(feature.id())
            ? scaleAbgrAlpha(abgr, DIMMED_OPACITY)
            : abgr
        })
        return lanes
      },
      /**
       * #getter
       * the chord lanes, the ones whose ends are under a pixel apart included
       */
      get drawnLanes() {
        return this.chordLanes
      },
      /**
       * #getter
       * each drawn record's lane by id, a breakend pair's twin included
       */
      get laneIndexById(): ReadonlyMap<string, number> {
        return this.chordPicks.laneOfId
      },
      /**
       * #method
       * lane `i` as the SVG side draws it, on `stage`; undefined for a chord
       * whose ends are under a pixel apart
       */
      shapeAt(i: number, stage: ChordStage): ChordShape | undefined {
        const lanes = this.chordLanes
        const feature = lanes.features[i]!
        const ends = chordEndsAt(lanes, i, stage)
        return ends
          ? {
              kind: 'chord',
              feature,
              ends,
              stroke: this.chordStrokes.get(feature)!,
            }
          : undefined
      },
      /**
       * #method
       * the chord passing nearest a figure point, within `CHORD_HIT_PX`
       */
      laneAt(x: number, y: number) {
        return hitChord(this.chordLanes, self.figureStage, x, y)
      },
      /**
       * #getter
       * `encoding.opacity`, over each chord's color's own alpha
       */
      get shapeAlpha(): number {
        return (
          getConf(self, ['encoding', 'opacity', 'value']) ??
          DEFAULT_CHORD_OPACITY
        )
      },
      /**
       * #method
       */
      shapeLabel(feature: Feature) {
        return chordLabel(feature)
      },
    }))
    .views(self => ({
      /**
       * #getter
       * what the view's canvas draws for this display: its lanes while it is
       * ready, nothing while its loading or error ring covers the circle
       */
      get chordCell(): ChordCell | undefined {
        return self.displayPhase === 'ready'
          ? { kind: 'chord', lanes: self.chordLanes, display: self }
          : undefined
      },
    }))
    .actions(self => {
      const openDetails = self.clickFeature
      return {
        /**
         * #action
         * what a click on the canvas reaches: the `onChordClick` callback
         * when the config sets one, else the record's details
         */
        clickFeature(feature: Feature) {
          if (isJexl(self.configuration.onChordClick)) {
            getConf(self, 'onChordClick', { feature, track: self })
          } else {
            openDetails(feature)
          }
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       */
      setHighlightedFeatureIds(ids: string[] | undefined) {
        self.highlightedFeatureIds = ids
      },
      /**
       * #action
       */
      setVisibleFeatureIds(ids: string[] | undefined) {
        self.visibleFeatureIds = ids
      },
    }))
    .actions(self => ({
      afterAttach() {
        installChordFetch(self, {
          name: 'ChordVariantDisplay',
          narrows: true,
          fetchFeatures: ({ adapterConfig, regions }, ctx) =>
            ctx.callRpc('CoreGetFeatures', { adapterConfig, regions }),
        })
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the chord color the circle's key shows, when every chord shares one
       */
      get legendColor(): string | undefined {
        const { value } = self.colorSetting
        return self.paintedColorField || value === undefined || isJexl(value)
          ? undefined
          : this.swatchColor(value)
      },
      /**
       * #method
       * a key swatch for `encoding.color`, faded as the chords draw it
       */
      swatchColor(color: string) {
        return abgrToCssRgba(
          scaleAbgrAlpha(cssColorToABGR(color), self.shapeAlpha),
        )
      },
      /**
       * #getter
       * each value of the painted field a drawn chord paints, with its color;
       * empty while the chords paint no field. A chord whose ends are under a
       * pixel apart draws nothing, so a zoom that opens it adds its value
       */
      get paintedColorValues() {
        const field = self.paintedColorField
        const painted = new Map<string, number>()
        if (field) {
          const keys = self.chordColorKeys
          const feet = self.chordFeet
          const stage = self.figureStage
          for (const [k, i] of self.chordPicks.picked.entries()) {
            if (chordEndsAt(feet, i, stage)) {
              const value = keys[k]!
              if (!painted.has(value)) {
                painted.set(value, cssColorToABGR(field.color(value)))
              }
            }
          }
        }
        return painted
      },
      /**
       * #getter
       * the key of `paintedColorValues`
       */
      get colorScales(): ColorScale[] {
        const field = self.paintedColorField
        if (!field) {
          return []
        }
        const painted = this.paintedColorValues
        return derivedColorScale(
          [painted],
          entries =>
            everyRowPaints(
              [...entries].map(([value, color]) => ({ value, color })),
            ),
          {
            id: 'color',
            field,
            title:
              withPreset(self.colorSetting, CATEGORICAL_FIELD_PRESETS).legend
                .title ?? field.field,
          },
        ).map(scale => ({
          ...scale,
          entries: scale.entries.map(e =>
            e.color === undefined
              ? e
              : { ...e, color: this.swatchColor(e.color) },
          ),
        }))
      },
      /**
       * #getter
       */
      get legendSpec() {
        return legendSpecOf(this.colorScales)
      },
      /**
       * #getter
       * the test id on the chord paths' group, on screen and in the export
       */
      get shapesTestId() {
        return 'structuralVariantChordRenderer'
      },
    }))
    .views(self => ({
      /**
       * #method
       */
      async renderSvg() {
        const { renderShapesSvg } =
          await import('../../chords/ShapeDisplay.tsx')
        return renderShapesSvg(self)
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the constant `color.value` holds as written, undefined for none or a
       * `jexl:` one
       */
      get solidColor() {
        return solidColorOf(self.writtenColor)
      },
    }))
    .actions(self => ({
      /**
       * #action
       * the picker Color by's Solid color... opens
       */
      openSolidColorDialog() {
        queueSolidColorDialog(self, {
          label: 'Chord color',
          color: self.solidColor ?? CHORD_DEFAULT_COLOR,
          written: self.writtenColor.value,
          setColor: self.setColorValue,
        })
      },
    }))
    .views(self => ({
      /**
       * #method
       * Color by and Advanced → Edit plot..., which the circular view
       * shows under its Tracks menu
       */
      trackMenuItems(): MenuItem[] {
        const field = self.paintedColorField?.field
        return [
          colorByMenuItem({
            blocks: [
              {
                rows: [
                  {
                    label: 'Default',
                    type: 'radio',
                    checked: !field && self.solidColor === undefined,
                    onClick: () => {
                      self.pickDefaultColor()
                    },
                  },
                  {
                    label: 'SV type',
                    type: 'radio',
                    checked: field === SV_TYPE_FIELD,
                    onClick: () => {
                      self.colorByField(SV_TYPE_FIELD)
                    },
                  },
                  solidColorItem(
                    !field && self.solidColor !== undefined,
                    () => {
                      self.pickSolidColor()
                    },
                  ),
                ],
              },
            ],
          }),
          ...editPlotMenuItems(self),
        ]
      },
    }))
}

export type ChordVariantDisplayStateModel = ReturnType<typeof stateModelFactory>
export interface ChordVariantDisplayModel extends Instance<ChordVariantDisplayStateModel> {}

declare module '@jbrowse/core/PluginManager' {
  interface DisplayTypeRegistry {
    ChordVariantDisplay: ChordVariantDisplayStateModel
  }
}

export default stateModelFactory
