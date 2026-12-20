import {
  colorEncodingOf,
  colorFieldOf,
} from '@jbrowse/display-kit/colorConfigSchema'

import { resolveRegionColors } from '../LinearBasicDisplay/components/resolveRegionColors.ts'
import { derivedColorKey } from '../LinearBasicDisplay/derivedColorKey.ts'
import { LITERAL, createFieldPalette } from './colorClasses.ts'
import { createFeatureFloatingLabels } from './floatingLabels.ts'
import { TRANSCRIPT_PADDING_RATIO } from './glyphs/glyphUtils.ts'
import { packRenderArrays } from './packRenderArrays.ts'

import type { RectData } from './packRenderArrays.ts'
import type { DisplayConfig } from './renderConfig.ts'
import type {
  AminoAcidOverlayItem,
  FeatureDataResult,
  FeatureLabelData,
  FlatbushItem,
  FloatingLabelsDataMap,
  SubfeatureInfo,
} from './rpcTypes.ts'
import type { ColorScaleSetting } from '@jbrowse/display-kit/colorConfigSchema'

// `floatingLabelsData` is a Map in the render contract, but a fixture reads far
// better as a literal keyed by feature id.
export function labelsMap(
  entries: Record<string, FeatureLabelData>,
): FloatingLabelsDataMap {
  return new Map(Object.entries(entries))
}

/** A fixture's `color` in the shorthand a config takes: a string is the constant. */
export type MockDisplayConfigOverrides = Partial<
  Omit<DisplayConfig, 'color'>
> & {
  color?: string | Partial<DisplayConfig['color']>
}

export function mockDisplayConfig({
  color,
  ...overrides
}: MockDisplayConfigOverrides = {}): DisplayConfig {
  return {
    color: {
      value: undefined,
      field: '',
      ...(typeof color === 'string' ? { value: color } : color),
    },
    featureHeight: 10,
    subfeatureLabels: 'none',
    transcriptTypes: ['mRNA'],
    canonicalTranscriptField: 'tag',
    canonicalTranscriptTags: ['MANE Select', 'RefSeq Select'],
    containerTypes: [],
    transcriptMode: 'all',
    tooltip: `jexl:get(feature,'name')||get(feature,'id')`,
    filter: [],
    // the `maybeColor` slots default to unset, as a real config does
    utrColor: undefined,
    labels: {
      name: '',
      description: '',
    },
    ...overrides,
  }
}

// Uses the same packRenderArrays the worker does, so fixtures never drift from
// the production field set.
export function packFixtureRects(
  features: { startBp: number; endBp: number }[],
) {
  const rects: RectData[] = features.map((f, i) => ({
    start: f.startBp,
    end: f.endBp,
    y: 0,
    height: 10,
    color: 0xff_80_40_ff,
    colorClass: LITERAL,
    strand: 0,
    flatbushIdx: i,
    labelRowsAbove: 0,
  }))
  return packRenderArrays(rects, [], [], 0, Number.MAX_SAFE_INTEGER)
}

// Keeps every fixture in sync with the field set.
export function makeFlatbushItem(
  overrides: Partial<FlatbushItem> & Pick<FlatbushItem, 'featureId'>,
): FlatbushItem {
  return {
    kind: 'feature',
    type: 'gene',
    startBp: 0,
    endBp: 10,
    topPx: 0,
    bottomPx: 10,
    featureHeightPx: 10,
    tooltip: overrides.featureId,
    densityFade: false,
    ...overrides,
  }
}

// `transcript` is deliberately absent by default: a subfeature carries exon
// geometry only when the glyph that registered it was transcript-shaped.
export function makeSubfeatureInfo(
  overrides: Partial<SubfeatureInfo> &
    Pick<SubfeatureInfo, 'featureId' | 'parentFeatureId'>,
): SubfeatureInfo {
  return {
    kind: 'subfeature',
    type: 'mRNA',
    startBp: 0,
    endBp: 10,
    topPx: 0,
    bottomPx: 10,
    ...overrides,
  }
}

// `isStopOrNonTriplet` defaults off the letter, so a fixture spelling `*` reads
// as a stop without saying so twice.
export function makeAminoAcidOverlayItem(
  overrides: Partial<AminoAcidOverlayItem> &
    Pick<AminoAcidOverlayItem, 'aminoAcid' | 'proteinIndex'>,
): AminoAcidOverlayItem {
  return {
    startBp: 0,
    endBp: 3,
    topPx: 0,
    heightPx: 20,
    isStopOrNonTriplet: overrides.aminoAcid === '*',
    isTranslExcept: false,
    flatbushIdx: 0,
    labelRowsAbove: 0,
    ...overrides,
  }
}

// One gene as the worker ships it under `all`. The ranking is the drawn order
// unless `ranks` says otherwise.
export interface StackedGeneSpec {
  featureId: string
  startBp: number
  endBp: number
  isoforms: number
  name?: string
  strand?: number
  heightPx?: number
  canonicalTag?: string
  // What the worker's own collapse left, when it left fewer than the gene has.
  collapsedIsoformCount?: number
  // isoforms the worker shipped, when fewer than the gene has; defaults to
  // `isoforms`
  drawn?: number
  // rank per isoform, drawn order; defaults to the drawn order itself
  ranks?: number[]
  // bp span per isoform, defaults to the gene's own
  spans?: [number, number][]
  // box height per isoform, defaults to the gene's own
  childHeightsPx?: number[]
}

// Every field is hand-written, so a test over this pins what the main thread
// does with a field, never that the worker writes it: `childOrdinal` went
// unstamped in glyphEmitters.ts with all 1444 tests green. Pin an emitted field
// through `layoutSubfeatures` and `collectRenderData`, as
// LinearBasicDisplay/belowLabelRows.test.ts does
export function packStackedGenes(genes: StackedGeneSpec[]): FeatureDataResult {
  const rects: RectData[] = []
  const flatbushItems: FlatbushItem[] = []
  const floatingLabelsData = new Map<string, FeatureLabelData>()

  for (const [flatbushIdx, spec] of genes.entries()) {
    const heightPx = spec.heightPx ?? 10
    const gapPx = heightPx * TRANSCRIPT_PADDING_RATIO
    const childHeights = Array.from(
      { length: spec.drawn ?? spec.isoforms },
      (_, i) => spec.childHeightsPx?.[i] ?? heightPx,
    )
    const children = childHeights.map((childHeightPx, i) => {
      const [startBp, endBp] = spec.spans?.[i] ?? [spec.startBp, spec.endBp]
      return {
        featureId: `${spec.featureId}-${i}`,
        ordinal: i,
        isoform: true,
        rank: spec.ranks?.[i] ?? i,
        // the worker advances by each child's OWN height plus the gene's gap
        yPx: childHeights
          .slice(0, i)
          .reduce((total, above) => total + above + gapPx, 0),
        heightPx: childHeightPx,
        labelRows: 0,
        startBp,
        endBp,
      }
    })
    for (const child of children) {
      rects.push({
        start: child.startBp,
        end: child.endBp,
        y: child.yPx,
        height: child.heightPx,
        color: 0xff_80_40_ff,
        colorClass: LITERAL,
        strand: spec.strand ?? 0,
        flatbushIdx,
        labelRowsAbove: 0,
        childOrdinal: child.ordinal,
      })
    }
    const totalPx =
      childHeights.reduce((total, height) => total + height, 0) +
      Math.max(0, childHeights.length - 1) * gapPx
    flatbushItems.push(
      makeFlatbushItem({
        featureId: spec.featureId,
        startBp: spec.startBp,
        endBp: spec.endBp,
        bottomPx: totalPx,
        featureHeightPx: totalPx,
        name: spec.name ?? spec.featureId,
        strand: spec.strand,
        isoformStack: {
          isoformCount: spec.isoforms,
          canonicalTag: spec.canonicalTag,
          collapsedIsoformCount: spec.collapsedIsoformCount,
          boxHeightPx: heightPx,
          children,
        },
      }),
    )
    floatingLabelsData.set(spec.featureId, {
      featureId: spec.featureId,
      minX: spec.startBp,
      maxX: spec.endBp,
      topY: 0,
      featureHeight: totalPx,
      ...createFeatureFloatingLabels({
        name: spec.name ?? spec.featureId,
        description: undefined,
      }),
    })
  }

  return makeFeatureData({
    ...packRenderArrays(rects, [], [], 0, Number.MAX_SAFE_INTEGER),
    flatbushItems,
    floatingLabelsData,
    featureCount: genes.length,
    hasMultiIsoformGenes: genes.some(g => g.isoforms > 1),
  })
}

// Built from the production packer, so tests never hand-maintain the ~20 empty
// typed arrays a FeatureDataResult carries.
export function makeFeatureData(
  overrides: Partial<FeatureDataResult> = {},
): FeatureDataResult {
  return {
    ...packFixtureRects([]),
    flatbushItems: [],
    subfeatureInfos: [],
    floatingLabelsData: new Map(),
    // the over-estimate production allows, so labels a test adds later still walk
    labelKinds: { name: true, description: true, subfeature: true },
    featureCount: 0,
    hasMultiIsoformGenes: false,
    isoformPicks: { byTag: {}, byLength: 0, byCap: 0 },
    ...overrides,
  }
}

/**
 * A payload painted through a color object the way the display's encode
 * paints it, and the key the display derives: the worker ships each box's
 * field value, and the scale is the main thread's.
 */
export function paintThroughColor(
  data: Pick<FeatureDataResult, 'colorValues'> & Partial<FeatureDataResult>,
  color: { field: string; scale?: Partial<ColorScaleSetting> },
) {
  const field = colorFieldOf(
    colorEncodingOf({
      value: undefined,
      field: color.field,
      scale: { type: undefined, domain: [], range: [], ...color.scale },
      legend: {},
    }),
  )!
  const resolved = resolveRegionColors(
    data as FeatureDataResult,
    new Uint32Array(32),
    createFieldPalette(color.field, value => field.color(field.key(value))),
  )
  return {
    rectColors: [...resolved.rectColors],
    key: derivedColorKey(field, [data]),
  }
}
