import { measureText } from '@jbrowse/core/util/measureText'
import { computeLabelLeftPx, keepFeatureLabel } from '@jbrowse/plugin-features'

import { readSpansOf } from './laneRead.ts'

import type { LaneGene } from './geneGlyph.ts'
import type { LaneRead } from './laneRead.ts'
import type { Lane } from './laneStack.ts'
import type { Span } from './layoutMultiWay.ts'
import type { Feature } from '@jbrowse/core/util'

export const GENE_LABEL_FONT_PX = 10
export const GENE_LABEL_HALO_PX = 1
export const GENE_LABEL_GAP_PX = 1

const BOLD_WIDTH = 1.1
const HALO_GAP_PX = 2 * GENE_LABEL_HALO_PX
// a space between two names in a row, where the name still fits its gene
const WORD_GAP_PX = HALO_GAP_PX + 2

export interface GeneLabel {
  name: string
  width: number
}

export interface PlacedLaneLabel {
  key: string
  text: string
  pinned: boolean
  left: number
  top: number
  width: number
  row: number
}

interface Candidate extends PlacedLaneLabel {
  maxLeft: number
}

type LabelledLane = LaneRead &
  Pick<Lane, 'assemblyName' | 'glyphTop' | 'spansOf'>

export interface NamedSpan {
  id: string
  name: string
  left: number
  right: number
  group?: string
}

interface DrawnName extends NamedSpan {
  width: number
}

function widestOnScreen(
  spans: readonly Span[],
  screenStartPx: number,
  width: number,
) {
  let best: Span | undefined
  let bestPx = -1
  for (const span of spans) {
    const px =
      Math.min(Math.max(span[0], span[1]), width) -
      Math.max(Math.min(span[0], span[1]), screenStartPx)
    if (px > bestPx && px >= 0) {
      best = span
      bestPx = px
    }
  }
  return best
}

function drawnNames(
  lane: LabelledLane,
  genes: readonly LaneGene[],
  boxes: readonly NamedSpan[],
  labelOf: (feature: Feature) => GeneLabel | undefined,
  groups: ReadonlyMap<string, string> | undefined,
  screenStartPx: number,
  width: number,
  fontFamily: string | undefined,
) {
  const out: DrawnName[] = boxes
    .filter(b => b.right >= screenStartPx && b.left <= width)
    .map(b => ({
      ...b,
      width: measureText(b.name, GENE_LABEL_FONT_PX, fontFamily),
    }))
  for (const { feature, drawn } of genes) {
    const label = labelOf(feature)
    const span = widestOnScreen(
      readSpansOf(
        lane,
        feature.get('refName'),
        drawn.get('start'),
        drawn.get('end'),
      ),
      screenStartPx,
      width,
    )
    if (label && span) {
      const id = feature.id()
      out.push({
        id,
        ...label,
        left: Math.min(span[0], span[1]),
        right: Math.max(span[0], span[1]),
        group: groups?.get(id),
      })
    }
  }
  return out.sort((a, b) => a.left - b.left)
}

/**
 * Where the free stretch right of `names[i]` ends: the left edge of the next
 * name it does not overlap, so a gene inside another's intron runs to the gene
 * beside the pair, not to the one around it. `names` is sorted by left edge.
 */
function roomRightOf(names: readonly NamedSpan[], i: number) {
  const n = names[i]!
  for (let j = i + 1; j < names.length; j++) {
    if (names[j]!.left >= n.right) {
      return names[j]!.left
    }
  }
  return Infinity
}

function slidPast(
  taken: readonly PlacedLaneLabel[],
  start: number,
  width: number,
  gap: number,
) {
  let left = start
  for (const t of taken) {
    if (t.left - gap < left + width && t.left + t.width + gap > left) {
      left = t.left + t.width + gap
    }
  }
  return left
}

function slideToFreeSlots(
  candidates: Candidate[],
  screenStartPx: number,
  width: number,
  height: number,
) {
  const rows = new Map<number, PlacedLaneLabel[]>()
  candidates.sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      a.maxLeft - a.left - (b.maxLeft - b.left) ||
      a.left - b.left,
  )
  for (const { maxLeft, ...c } of candidates) {
    const taken = rows.get(c.row) ?? []
    const fits = (left: number) =>
      left >= screenStartPx && left <= maxLeft && left + c.width <= width
    const spaced = slidPast(taken, c.left, c.width, WORD_GAP_PX)
    const left = fits(spaced)
      ? spaced
      : slidPast(taken, c.left, c.width, HALO_GAP_PX)
    if (fits(left) && c.top >= 0 && c.top + GENE_LABEL_FONT_PX <= height) {
      const at = taken.findIndex(t => t.left > left)
      taken.splice(at < 0 ? taken.length : at, 0, { ...c, left })
      rows.set(c.row, taken)
    }
  }
  return [...rows.entries()]
    .sort(([a], [b]) => a - b)
    .flatMap(([, taken]) => taken)
}

const drawnCache = new WeakMap<
  LabelledLane,
  { inputs: readonly unknown[]; names: DrawnName[] }
>()

function cachedDrawnNames(
  lane: LabelledLane,
  genes: readonly LaneGene[],
  boxes: readonly NamedSpan[],
  labelOf: (feature: Feature) => GeneLabel | undefined,
  groups: ReadonlyMap<string, string> | undefined,
  screenStartPx: number,
  width: number,
  fontFamily: string | undefined,
) {
  const inputs = [
    genes,
    boxes,
    labelOf,
    groups,
    screenStartPx,
    width,
    fontFamily,
  ]
  const held = drawnCache.get(lane)
  if (held && held.inputs.every((input, i) => input === inputs[i])) {
    return held.names
  }
  const names = drawnNames(
    lane,
    genes,
    boxes,
    labelOf,
    groups,
    screenStartPx,
    width,
    fontFamily,
  )
  drawnCache.set(lane, { inputs, names })
  return names
}

export function placeLaneLabels({
  lanes,
  genesOf,
  boxesOf = () => [],
  labelOf,
  groupsOf = () => undefined,
  pinnedGroups = new Set(),
  glyphHeight,
  screenStartPx = 0,
  width,
  height,
  fontFamily,
}: {
  lanes: readonly LabelledLane[]
  genesOf: (assemblyName: string) => readonly LaneGene[]
  boxesOf?: (assemblyName: string) => readonly NamedSpan[]
  labelOf: (feature: Feature) => GeneLabel | undefined
  groupsOf?: (assemblyName: string) => ReadonlyMap<string, string> | undefined
  pinnedGroups?: ReadonlySet<string>
  glyphHeight: number
  screenStartPx?: number
  width: number
  height: number
  fontFamily: string | undefined
}): PlacedLaneLabel[] {
  const candidates: Candidate[] = []
  for (const [row, lane] of lanes.entries()) {
    const names = cachedDrawnNames(
      lane,
      genesOf(lane.assemblyName),
      boxesOf(lane.assemblyName),
      labelOf,
      groupsOf(lane.assemblyName),
      screenStartPx,
      width,
      fontFamily,
    )
    const top = lane.glyphTop + glyphHeight + GENE_LABEL_GAP_PX
    names.forEach((n, i) => {
      const pinned = n.group !== undefined && pinnedGroups.has(n.group)
      const textWidth = n.width * (pinned ? BOLD_WIDTH : 1)
      const left = computeLabelLeftPx(textWidth, {
        featureLeftPx: n.left,
        featureRightPx: n.right,
        screenStartPx,
      })
      if (
        keepFeatureLabel(
          'fitWidth',
          roomRightOf(names, i) - left,
          textWidth,
          pinned,
          1,
        )
      ) {
        candidates.push({
          key: `${lane.assemblyName}:${n.id}`,
          text: n.name,
          pinned,
          left,
          maxLeft:
            textWidth <= n.right - n.left
              ? Math.min(n.right, width) - textWidth
              : left,
          top,
          width: textWidth,
          row,
        })
      }
    })
  }
  return slideToFreeSlots(candidates, screenStartPx, width, height)
}
