import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import {
  colorSchemes,
  createComparativeColorFunction,
} from '@jbrowse/synteny-core'

import type { DotplotInstanceData } from './dotplotRenderingBackendTypes.ts'
import type { DotplotRpcData } from './types.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type {
  AttributeRange,
  FilterExtras,
  SyntenyColorPaint,
  RefNamePosition,
  SyntenyOpacitySnapshot,
} from '@jbrowse/synteny-core'

// The color function itself is `createComparativeColorFunction` in
// synteny-core — the palette, the chromosome-order laps, the ramp LUTs and the
// colorBy switch are all shared with the linear synteny renderer, which is what
// keeps the two views from painting the same two genomes differently. They had:
// synteny handed out palette positions by chromosome, this file hashed into nine
// buckets, and a rice karyotype collided three ways here and not there.
//
// What is dotplot's is below: the unpainted default (its conventional flat
// black point rather than the ribbon's red match block) and the per-SEGMENT
// expansion, since dotplot geometry is a line per straight run of matches and
// per indel where synteny's is one instance per drawn tile.

// Dotplot's own default, the one thing the shared switch takes as a parameter.
const POINT_COLOR = cssColorToABGR(colorSchemes.default.pointColor)

export function createDotplotColorFunction(
  field: string | undefined,
  data: DotplotRpcData,
  trackColor: string,
  attributeRanges: Record<string, AttributeRange>,
  namePosition?: RefNamePosition,
  filter?: { predicates: readonly FieldPredicate[]; extras?: FilterExtras },
  valueColor?: string,
  paint?: SyntenyColorPaint,
  opacity?: SyntenyOpacitySnapshot,
) {
  return createComparativeColorFunction({
    field,
    data,
    trackColor,
    namePosition,
    attributeRanges,
    paint,
    opacity,
    filter: filter?.predicates,
    filterExtras: filter?.extras,
    defaultColor:
      valueColor === undefined ? POINT_COLOR : cssColorToABGR(valueColor),
  })
}

// Pure function: one packed-ABGR color per line segment, from the segment ->
// feature map the geometry builder emitted plus the current palette. This is the
// gpuProps half of the rpcProps/gpuProps split — a colorBy change reruns only
// this, leaving the positions (and the CIGAR walk that produced them)
// untouched. The opacity LEVEL is deliberately NOT an input: it is a render
// parameter, so the slider redraws without touching this array at all. A
// field's fade is, as the view's `opacityFade`.
export function computeDotplotColors({
  instanceData,
  rpcData,
  field,
  trackColor,
  valueColor,
  namePosition,
  attributeRanges,
  filter,
  paint,
  opacity,
}: {
  instanceData: DotplotInstanceData
  rpcData: DotplotRpcData
  field: string | undefined
  // the display's slot in the view's track palette; only read under 'track'
  trackColor: string
  // the view's `colorBy.value`: what the points paint under the default mode
  // in place of black, when set
  valueColor?: string
  // Where a refName sits in the axis assembly the painting mode keys on; see
  // `DotplotDisplay.paintedRefNamePosition`.
  namePosition?: RefNamePosition
  // The domain a ramp scales to — the view's accumulated one, not this
  // fetch's. See `createComparativeColorFunction`.
  attributeRanges: Record<string, AttributeRange>
  // the view's `filter`; a segment of an alignment it rejects paints at zero
  // alpha
  filter?: { predicates: readonly FieldPredicate[]; extras?: FilterExtras }
  // what the view's `encoding.color.scale` declares over a field's own scale
  paint?: SyntenyColorPaint
  // the view's `opacityFade`
  opacity?: SyntenyOpacitySnapshot
}) {
  const { instanceFeatureIdx, instanceCount } = instanceData
  const colorFn = createDotplotColorFunction(
    field,
    rpcData,
    trackColor,
    attributeRanges,
    namePosition,
    filter,
    valueColor,
    paint,
    opacity,
  )
  const out = new Uint32Array(instanceCount)
  for (let i = 0; i < instanceCount; i++) {
    out[i] = colorFn(instanceFeatureIdx[i]!)
  }
  return out
}
