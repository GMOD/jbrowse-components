import { mergeBounds } from '@jbrowse/display-kit/highlightHost'
import { inkOfInstances } from '@jbrowse/render-core/marks'

import { ROOT_CHILD_ORDINAL } from '../RenderFeatureDataRPC/rpcTypes.ts'
import { fittedLabelBox } from './components/labelPositioning.ts'
import { BASIC_FEATURE_MARKS } from './marks/basicFeatureMarks.ts'
import { glyphMarkIndex } from './marks/featureGlyphMarks.ts'

import type { FeatureDataResult } from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { RenderState } from './components/featureRenderingBackendTypes.ts'
import type {
  FittedLabel,
  LabelPlacementContext,
  PlacedFeatureLabels,
} from './components/labelPositioning.ts'
import type { NamedFeature } from '@jbrowse/display-kit/floatingLabelHost'
import type { HighlightRect } from '@jbrowse/display-kit/highlightHost'
import type { MarkInstance } from '@jbrowse/render-core/marks'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

const INKED_MARKS = [
  { mark: glyphMarkIndex('line'), kind: 'line' },
  { mark: glyphMarkIndex('rect'), kind: 'rect' },
  { mark: glyphMarkIndex('arrow'), kind: 'arrow' },
] as const

/**
 * One region's primitives by what they belong to — the inverse of the payload's
 * `*FeatureIndices` / `*ChildOrdinals` lanes, which only a highlight needs and
 * so is built on the main thread when something is first lit.
 */
export interface RegionInstanceIndex {
  byFeatureId: Map<string, MarkInstance[]>
  bySubfeatureId: Map<string, MarkInstance[]>
}

function push<K>(map: Map<K, MarkInstance[]>, key: K, instance: MarkInstance) {
  const list = map.get(key)
  if (list) {
    list.push(instance)
  } else {
    map.set(key, [instance])
  }
}

export function buildRegionInstanceIndex(
  data: FeatureDataResult,
): RegionInstanceIndex {
  const byFeatureId = new Map<string, MarkInstance[]>()
  const byOrdinal = new Map<string, MarkInstance[]>()
  for (const { mark, kind } of INKED_MARKS) {
    const featureIndices = data[`${kind}FeatureIndices`]
    const ordinals = data[`${kind}ChildOrdinals`]
    for (let i = 0; i < featureIndices.length; i++) {
      const featureIndex = featureIndices[i]!
      const owner = data.flatbushItems[featureIndex]
      if (!owner) {
        continue
      }
      const instance = { mark, index: i }
      push(byFeatureId, owner.featureId, instance)
      const ordinal = ordinals[i]
      if (ordinal !== undefined && ordinal !== ROOT_CHILD_ORDINAL) {
        push(byOrdinal, `${featureIndex}\0${ordinal}`, instance)
      }
    }
  }

  // A grandchild registers under its own parent rather than the root, and the
  // worker emits parents first, so one forward pass carries the root's index
  // down to every depth.
  const rootIndexOf = new Map<string, number>()
  for (const [i, item] of data.flatbushItems.entries()) {
    rootIndexOf.set(item.featureId, i)
  }
  const bySubfeatureId = new Map<string, MarkInstance[]>()
  for (const info of data.subfeatureInfos) {
    const rootIndex = rootIndexOf.get(info.parentFeatureId)
    if (rootIndex === undefined) {
      continue
    }
    rootIndexOf.set(info.featureId, rootIndex)
    const instances =
      info.childOrdinal === undefined
        ? undefined
        : byOrdinal.get(`${rootIndex}\0${info.childOrdinal}`)
    if (instances) {
      bySubfeatureId.set(info.featureId, instances)
    }
  }
  return { byFeatureId, bySubfeatureId }
}

export interface FeatureInkHost {
  renderBlocks: readonly RenderBlock[]
  renderDataMap: ReadonlyMap<number, FeatureDataResult>
  renderState: RenderState
  regionInstanceIndexes: ReadonlyMap<number, RegionInstanceIndex>
  renderedLabels: LabelPlacementContext
  labelPlacement: readonly PlacedFeatureLabels[]
}

// Each region on screen that has data, with the blocks drawing it.
function drawnRegions(
  self: Pick<FeatureInkHost, 'renderBlocks' | 'renderDataMap'>,
) {
  const indices = new Set(self.renderBlocks.map(b => b.displayedRegionIndex))
  return [...indices].flatMap(idx => {
    const data = self.renderDataMap.get(idx)
    const blocks = self.renderBlocks.filter(b => b.displayedRegionIndex === idx)
    return data ? [{ idx, data, blocks }] : []
  })
}

// The canvas is what the box annotates, and the chrome clips nothing: a label
// row hanging below the last drawn row, or a name overhanging the right edge,
// would otherwise paint over the track below or beside this one.
function clipToCanvas(box: HighlightRect, state: RenderState) {
  const left = Math.max(box.left, 0)
  const top = Math.max(box.top, 0)
  const right = Math.min(box.left + box.width, state.canvasWidth)
  const bottom = Math.min(box.top + box.height, state.canvasHeight)
  return right > left && bottom > top
    ? { left, top, width: right - left, height: bottom - top }
    : undefined
}

// The labels placed for these features, keyed by region and
// feature, read off the display's one placement so a box cannot part from
// a label the right edge moved.
function drawnLabels(self: FeatureInkHost, featureIds: readonly string[]) {
  const wanted = new Set(featureIds)
  const drawn = new Map<string, FittedLabel[]>()
  for (const {
    featureId,
    displayedRegionIndex,
    labels,
  } of self.labelPlacement) {
    if (wanted.has(featureId)) {
      drawn.set(regionLabelKey(displayedRegionIndex, featureId), labels)
    }
  }
  return drawn
}

function regionLabelKey(displayedRegionIndex: number, featureId: string) {
  return `${displayedRegionIndex}\0${featureId}`
}

// The label rows a feature painted, in the same content px the ink is in less
// the scroll. A label wider than its feature overhangs it, and nothing clips
// that back: the box is meant to cover the text as drawn.
function labelRects(
  self: FeatureInkHost,
  labels: readonly FittedLabel[],
): HighlightRect[] {
  const { scrollY } = self.renderState
  return labels.map(placed => {
    const box = fittedLabelBox(placed, self.renderedLabels.fontSize)
    return {
      left: box.left,
      top: box.top - scrollY,
      width: box.right - box.left,
      height: box.bottom - box.top,
    }
  })
}

/**
 * The text of every label these features show on the canvas, the isoform badge
 * aside: a label placed in the scroll margin past it is not there to read.
 */
export function drawnLabelTexts(
  self: FeatureInkHost,
  featureIds: readonly string[],
): Set<string> {
  const texts = new Set<string>()
  for (const labels of drawnLabels(self, featureIds).values()) {
    const rects = labelRects(self, labels)
    for (const [i, placed] of labels.entries()) {
      if (placed.kind !== 'more' && clipToCanvas(rects[i]!, self.renderState)) {
        texts.add(placed.label.text)
      }
    }
  }
  return texts
}

/**
 * Every top-level feature `textOf` names, once, boxed over the body it drew
 * without its labels.
 */
function bodyInk(
  self: FeatureInkHost,
  textOf: (
    item: FeatureDataResult['flatbushItems'][number],
  ) => string | undefined,
): NamedFeature[] {
  const out: NamedFeature[] = []
  const named = new Set<string>()
  for (const { idx, data, blocks } of drawnRegions(self)) {
    const index = self.regionInstanceIndexes.get(idx)
    if (!index) {
      continue
    }
    for (const item of data.flatbushItems) {
      const { featureId } = item
      const text = textOf(item)
      const instances = index.byFeatureId.get(featureId)
      if (text === undefined || !instances || named.has(featureId)) {
        continue
      }
      const merged = mergeBounds(
        inkOfInstances(
          BASIC_FEATURE_MARKS,
          blocks,
          () => data,
          self.renderState,
          () => instances,
        ),
      )
      const box = merged && clipToCanvas(merged, self.renderState)
      if (box) {
        named.add(featureId)
        out.push({ featureId, text, ...box })
      }
    }
  }
  return out
}

/**
 * Every named top-level feature once, boxed over its body: what a host
 * placing names itself anchors them to.
 */
export function namedFeatureInk(self: FeatureInkHost) {
  return bodyInk(self, item => (item.name ? item.name : undefined))
}

/** A feature a name or description labels, and the box its body drew, if any. */
export interface FeatureMatch {
  featureId: string
  text: string
  box: Pick<NamedFeature, 'left' | 'top' | 'width' | 'height'> | undefined
}

/**
 * Every laid-out feature whose name or description is `text`, either line its
 * label can show: a MANE transcript is named `NM_004360.5` and described
 * `CDH1`, and a VCF record with no ID is described `C -> T`. Each comes with
 * the box its body drew on the canvas, or none where it drew off it. The
 * undrawn ones are listed so a caller can tell a name drawn once from one
 * drawn once among several.
 */
export function featuresNamedInk(self: FeatureInkHost, text: string) {
  const textOf = (item: FeatureDataResult['flatbushItems'][number]) =>
    item.name === text || item.description === text ? text : undefined
  const drawn = new Map(bodyInk(self, textOf).map(f => [f.featureId, f]))
  const matched = new Set<string>()
  for (const data of self.renderDataMap.values()) {
    for (const item of data.flatbushItems) {
      if (textOf(item) !== undefined) {
        matched.add(item.featureId)
      }
    }
  }
  return [...matched].map((featureId): FeatureMatch => {
    const f = drawn.get(featureId)
    return {
      featureId,
      text,
      box: f && { left: f.left, top: f.top, width: f.width, height: f.height },
    }
  })
}

/**
 * One box per region per feature — or per single subfeature of one — covering
 * every primitive it painted through the marks' own `ink` plus the rows its
 * labels drew, merged. Reads the morphed `renderDataMap`, so a box travels with
 * a glyph still easing toward its row, and a feature scrolled off the canvas
 * inks nothing because each shape culls its own row.
 *
 * Takes a set because three of the four lists it answers light a set: one
 * hovered feature, one selected feature, every pinned one and every one
 * collected for a solo. An empty set returns before touching
 * `regionInstanceIndexes`, which nothing else builds.
 */
export function featureHighlightInk(
  self: FeatureInkHost,
  featureIds: Iterable<string>,
): HighlightRect[] {
  const ids = [...featureIds]
  if (ids.length === 0) {
    return []
  }
  const out: HighlightRect[] = []
  const labels = drawnLabels(self, ids)
  for (const { idx, data, blocks } of drawnRegions(self)) {
    const index = self.regionInstanceIndexes.get(idx)
    if (!index) {
      continue
    }
    for (const featureId of ids) {
      const instances =
        index.byFeatureId.get(featureId) ?? index.bySubfeatureId.get(featureId)
      if (!instances) {
        continue
      }
      const rects = inkOfInstances(
        BASIC_FEATURE_MARKS,
        blocks,
        () => data,
        self.renderState,
        () => instances,
      )
      if (rects.length === 0) {
        continue
      }
      rects.push(
        ...labelRects(self, labels.get(regionLabelKey(idx, featureId)) ?? []),
      )
      const merged = mergeBounds(rects)
      const box = merged && clipToCanvas(merged, self.renderState)
      if (box) {
        out.push(box)
      }
    }
  }
  return out
}
