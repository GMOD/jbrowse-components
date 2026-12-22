import { fieldTextReader } from '@jbrowse/core/util/fieldReader'

import { geneTypeTest } from '../featureAdmission.ts'
import { ownColorReader, tooltipReader } from './glyphColors.ts'

import type { ArrowData, LineData, RectData } from '../packRenderArrays.ts'
import type { DisplayConfig } from '../renderConfig.ts'
import type {
  AminoAcidOverlayItem,
  FlatbushItem,
  FloatingLabelsDataMap,
  SubfeatureInfo,
} from '../rpcTypes.ts'
import type { PeptideData } from '../types.ts'
import type { ColorKey } from './colorKey.ts'
import type { Feature } from '@jbrowse/core/util'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'

// The worker resolves no theme color at all — a color that depends on the theme
// ships as a class the main-thread encode fills in, which keeps a light/dark
// toggle out of the RPC cache key.
export interface RenderSettings {
  config: DisplayConfig
  colorByFrame: boolean
  peptideDataMap?: Map<string, PeptideData>
  jexl: JexlInstance
}

// The settings and the per-feature readers they call for, built once per walk.
export function createRenderContext(settings: RenderSettings) {
  const { config, jexl } = settings
  return {
    ...settings,
    readGroupKey:
      config.facetField === undefined
        ? undefined
        : fieldTextReader(config.facetField, jexl),
    isGeneType: geneTypeTest(config),
    tooltipOf: tooltipReader(config, jexl),
    ownColorOf: ownColorReader(config.color, jexl),
  }
}

export type RenderContext = ReturnType<typeof createRenderContext>

export interface GlyphPlacement {
  baseTopPx: number
  // The other half of `baseTopPx`: the main thread adds
  // `labelRowsAbove × labelFontPx` to every Y emitted here, so a label row is
  // spent in label units rather than scaled with the geometry.
  labelRowsAbove: number
  flatbushIdx: number
  isRoot: boolean
  // The record's ROOT feature at every depth, never the immediate container a
  // nested glyph sits in: the main thread reads the id it registers under as the
  // top-level id, and a nested glyph naming its container instead silently loses
  // its hover, its row offset, and its floating label.
  parentFeature: Feature
}

export interface Collector {
  rects: RectData[]
  lines: LineData[]
  arrows: ArrowData[]
  floatingLabelsData: FloatingLabelsDataMap
  flatbushItems: FlatbushItem[]
  subfeatureInfos: SubfeatureInfo[]
  aminoAcidOverlay: AminoAcidOverlayItem[]
  colorKey?: ColorKey
}

export function createCollector(colorKey?: ColorKey): Collector {
  return {
    rects: [],
    lines: [],
    arrows: [],
    floatingLabelsData: new Map(),
    flatbushItems: [],
    subfeatureInfos: [],
    aminoAcidOverlay: [],
    colorKey,
  }
}
