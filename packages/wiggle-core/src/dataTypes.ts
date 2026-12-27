import type { ZoomRange } from '@jbrowse/core/data_adapters/BaseAdapter/zoomRange'

export interface SourceInfo {
  name: string
  color?: string
  label?: string
  group?: string
  baseUri?: string
}

// Display-ready per-feature typed arrays from the wiggle RPC. Single-source
// displays just have length-1 `sources`.
export interface WiggleFeatureArrays {
  featurePositions: Uint32Array
  featureScores: Float32Array
  featureMinScores: Float32Array
  featureMaxScores: Float32Array
  numFeatures: number
  hasSummaryScores: boolean
  /**
   * A start or an end falls below the one before it, as where a feature nests
   * in a longer one, so a reader walks every bin rather than searching.
   */
  unsorted?: boolean
}

export type WiggleSourceData = SourceInfo & WiggleFeatureArrays

export interface WiggleDataResult {
  sources: WiggleSourceData[]
  zoomRange?: ZoomRange
  /** The bounds the adapter's values lie in by definition (`getValueDomain`). */
  valueDomain?: [number, number]
  /** What the adapter's source listing or its read could not serve. */
  warnings?: string[]
  /** Features left out for holding no number in the plotted field. */
  skipped?: number
  /** The region's byte estimate, where the fetch carried a `byteLimit`. */
  bytes?: number
}
