import { createColorKey } from './collect/colorKey.ts'
import { processFeatureRecord } from './collect/glyphEmitters.ts'
import {
  createCollector,
  createRenderContext,
} from './collect/renderContext.ts'
import { labelKindsOf } from './floatingLabels.ts'
import { packRenderArrays, spanInWindow } from './packRenderArrays.ts'

import type { RenderSettings } from './collect/renderContext.ts'
import type { FeatureLayout } from './types.ts'

// Walks the per-feature layout tree, emits draw primitives and hit/label
// metadata into a Collector, then packs the visible window into the typed
// arrays the renderers consume. Geometry stays in absolute genomic uint32:
// packRenderArrays filters to [regionStart, regionEnd) without rebasing.
export function collectRenderData(
  args: RenderSettings & {
    layouts: FeatureLayout[]
    regionStart: number
    regionEnd: number
  },
) {
  const { layouts, regionStart, regionEnd, ...settings } = args
  const collector = createCollector(
    createColorKey(settings.config, settings.jexl),
  )
  const ctx = createRenderContext(settings)

  for (const layout of layouts) {
    processFeatureRecord(layout, ctx, collector)
  }

  const packed = packRenderArrays(
    collector.rects,
    collector.lines,
    collector.arrows,
    regionStart,
    regionEnd,
    collector.flatbushItems,
  )
  // The rects' window: a translation places every residue of its CDS, and a
  // titin isoform would otherwise ship 30k letters to a 2kb view.
  const aminoAcidOverlay = collector.aminoAcidOverlay.filter(aa =>
    spanInWindow(aa.startBp, aa.endBp, regionStart, regionEnd),
  )

  return {
    ...packed,
    labelKinds: labelKindsOf(collector.floatingLabelsData),
    floatingLabelsData: collector.floatingLabelsData,
    flatbushItems: collector.flatbushItems,
    subfeatureInfos: collector.subfeatureInfos,
    colorValues: collector.colorKey && {
      field: collector.colorKey.field,
      values: collector.colorKey.values,
      painted: collector.colorKey.painted,
      rows: collector.colorKey.rows,
    },
    aminoAcidOverlay:
      aminoAcidOverlay.length > 0 ? aminoAcidOverlay : undefined,
  }
}
