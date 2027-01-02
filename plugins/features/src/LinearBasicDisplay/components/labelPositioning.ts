import { measureText } from '@jbrowse/core/util/measureText'
import { originTailId } from '@jbrowse/core/util/originCut'
import { makeBpMapper } from '@jbrowse/render-core/canvas2dUtils'

import {
  LABEL_EDGE_GUTTER_PX,
  LABEL_LEAD_PX,
  LABEL_PADDING_PX,
  LABEL_TOP_GAP_PX,
  MORE_ISOFORMS_FONT_SCALE,
  OVERLAY_LABEL_MIN_FONT_PX,
  renderedTextWidth,
} from '../../RenderFeatureDataRPC/constants.ts'
import { ARROW_LENGTH_PX } from '../passes/shaders/arrow.consts.generated.ts'
import { isPlacedRow } from '../rowPlacement.ts'

import type {
  FeatureDataResult,
  FeatureLabelData,
  LabelItem,
  LabelKinds,
  MoreIsoformsLabel,
} from '../../RenderFeatureDataRPC/rpcTypes.ts'
import type { LabelColors } from './labelColors.ts'
import type { BpRegionBounds } from '@jbrowse/render-core/renderBlock'

// Quantizing the cull band decouples the label build from per-frame scrolling:
// the overlay observes a bucket index rather than raw scrollTop, so a scroll tick
// rebuilds no label DOM, and the one-bucket overscan covers every scrollTop
// inside a bucket.
export const LABEL_CULL_BUCKET_PX = 400

export interface LabelCullBand {
  top: number
  bottom: number
}

export function labelScrollBucket(scrollTop: number) {
  return Math.floor(scrollTop / LABEL_CULL_BUCKET_PX)
}

// Every scrollTop inside the bucket has its visible range within this band, with
// a full bucket of margin on each side.
export function labelCullBand(
  scrollBucket: number,
  viewportHeight: number,
): LabelCullBand {
  const bucketTop = scrollBucket * LABEL_CULL_BUCKET_PX
  return {
    top: bucketTop - LABEL_CULL_BUCKET_PX,
    bottom: bucketTop + viewportHeight + 2 * LABEL_CULL_BUCKET_PX,
  }
}

export function viewportBand(scrollY: number, viewportHeight: number) {
  return { top: scrollY, bottom: scrollY + viewportHeight }
}

// The name line and the description line under a feature, which is as far below
// `featureBottomPx` as any label reaches.
export function labelStackHeightPx(fontSize: number) {
  return LABEL_TOP_GAP_PX + 2 * fontSize
}

// For painters that redraw every frame anyway, where the bucketed band's margin
// only writes labels nothing shows. Padded above by the label stack, since a
// feature scrolled just off the top can still have a label line in view.
export function exactCullBand(
  scrollY: number,
  viewportHeight: number,
  fontSize: number,
): LabelCullBand {
  const { top, bottom } = viewportBand(scrollY, viewportHeight)
  return { top: top - labelStackHeightPx(fontSize), bottom }
}

// The one place that decides which of a feature's labels draw. The packer's
// `renderedLabelWidths` (`labelReservation.ts`) gates the same way over the
// widths it reserves, and the two have to agree or a label overhangs its row or
// leaves it blank. The description is gated on `showDescriptions`
// alone, never also on `showLabels`, because "descriptions without names" is a
// state the fit ladder reaches.
function renderedLabelSet(
  labelData: FeatureLabelData,
  showLabels: boolean,
  showDescriptions: boolean,
  showSubfeatureLabels: boolean,
) {
  const nameLabel = showLabels ? labelData.nameLabel : undefined
  return {
    nameLabel,
    descriptionLabel: showDescriptions ? labelData.descriptionLabel : undefined,
    // Gated on the resolved name, not on `showLabels`: the badge anchors to the
    // end of the name text, and the fit ladder's decimation deletes `nameLabel`
    // outright, which `showLabels` alone misses.
    moreIsoformsLabel: nameLabel ? labelData.moreIsoformsLabel : undefined,
    subfeatureLabel: showSubfeatureLabels
      ? labelData.subfeatureLabel
      : undefined,
  }
}

// `renderedLabelSet`'s conjunction hoisted out of the loop, and it has to stay
// that exact disjunction: a kind this says no to must be one that leaves
// undefined.
function anyLabelKindRenders(
  labelKinds: LabelKinds,
  { showLabels, showDescriptions, showSubfeatureLabels }: LabelRenderContext,
) {
  return (
    (showLabels && labelKinds.name) ||
    (showDescriptions && labelKinds.description) ||
    (showSubfeatureLabels && labelKinds.subfeature)
  )
}

export interface FeatureBoundsPx {
  featureLeftPx: number
  featureRightPx: number
  featureBottomPx: number
  screenStartPx: number
}

export interface LabelMetrics {
  textWidth: number
}

// A label wider than its feature pins to the feature's left edge and overhangs
// rightward, the overhang the packer reserved, stepping clear of the divider
// drawn where a region starts past the view's left edge. One that fits sits between two
// clamps: `visibleStart` keeps it from starting off-screen, `rightEdgeLimit`
// stops its end passing the feature's right edge, and the right-edge limit wins.
// Either way a label can start left of the view, and `placeFeatureLabels`
// drops it there rather than draw its tail.
export function computeLabelLeftPx(
  textWidth: number,
  bounds: Omit<FeatureBoundsPx, 'featureBottomPx'>,
) {
  const { featureLeftPx, featureRightPx, screenStartPx } = bounds
  const fitsInFeature = textWidth <= featureRightPx - featureLeftPx
  const visibleStart = Math.max(
    screenStartPx + LABEL_EDGE_GUTTER_PX,
    featureLeftPx,
    LABEL_EDGE_GUTTER_PX,
  )
  const rightEdgeLimit = featureRightPx - textWidth
  if (fitsInFeature) {
    return Math.min(visibleStart, rightEdgeLimit)
  }
  const startsAtDivider =
    screenStartPx > 0 && featureLeftPx > screenStartPx - 0.5
  return startsAtDivider
    ? Math.max(featureLeftPx, screenStartPx + LABEL_EDGE_GUTTER_PX)
    : featureLeftPx
}

export function computeLabelPosition(
  label: LabelMetrics,
  padding: number,
  bounds: FeatureBoundsPx,
  fontSize: number,
  trailingPx = 0,
) {
  return {
    labelX: computeLabelLeftPx(
      renderedTextWidth(label.textWidth, fontSize) + trailingPx,
      bounds,
    ),
    labelY: bounds.featureBottomPx + padding,
  }
}

// A union on `kind` rather than one shape with optional badge fields, so a
// consumer that has checked `kind` reads `hidden` without a fallback for a case
// the worker never emits.
export interface PlainPlacedLabel {
  label: LabelItem & { isOverlay?: boolean }
  labelX: number
  labelY: number
  fontSize: number
  kind: 'name' | 'desc' | 'sub'
}

export interface MorePlacedLabel {
  label: MoreIsoformsLabel
  labelX: number
  labelY: number
  kind: 'more'
}

export type PlacedLabel = PlainPlacedLabel | MorePlacedLabel

export type PlainResolvedLabel = PlainPlacedLabel & { color: string }
export type MoreResolvedLabel = MorePlacedLabel & { color: string }
export type ResolvedLabel = PlainResolvedLabel | MoreResolvedLabel

// `fontSize` is the single knob keeping the reserved row height, the
// name-to-description gap and the drawn text in agreement as compact modes shrink
// the text.
export interface LabelPlacementContext {
  showLabels: boolean
  showDescriptions: boolean
  showSubfeatureLabels: boolean
  fontSize: number
  // Each stacked gene's name sits on a bar on its box's last line.
  geneBars?: boolean
}

export interface LabelRenderContext extends LabelPlacementContext {
  colors: LabelColors
  /**
   * Whether an expanded gene's "show fewer" badge is placed. Only the screen
   * draws that control, so an export leaves it out and its name keeps the room.
   */
  placesExpandedBadge?: boolean
}

function plainLabelColor(
  label: PlainPlacedLabel['label'],
  kind: PlainPlacedLabel['kind'],
  colors: LabelColors,
) {
  return kind === 'sub'
    ? label.isOverlay
      ? colors.subfeatureOverlay
      : colors.subfeature
    : kind === 'desc'
      ? colors.description
      : colors.name
}

// Past a row's end, its strand arrow and a gap.
const STACK_ROW_CLEARANCE_PX = ARROW_LENGTH_PX + LABEL_LEAD_PX

/**
 * How far a stacked feature's label lines, `left` to `right` on screen, move
 * up from its box's last line to sit under the lowest row drawn over them: 0
 * where that is the last row, or where no row is over them. Rows named
 * underneath keep the gene's name on the last line, since under one of their
 * names it reads as that row's second name.
 */
function stackRisePx(
  { stackRows = [] }: FeatureLabelData,
  toScreen: (bp: number) => number,
  { fontSize, geneBars, showSubfeatureLabels }: LabelPlacementContext,
  { left, right }: { left: number; right: number },
  screenStartPx: number,
) {
  const staysLast =
    geneBars || (showSubfeatureLabels && stackRows.some(row => row.namedBelow))
  let last = 0
  let over: number | undefined
  for (const row of staysLast ? [] : stackRows) {
    const px1 = toScreen(row.minX)
    const px2 = toScreen(row.maxX)
    const rowLeft = Math.min(px1, px2)
    // A row's own label can run past the row's end, and draws only where its
    // start is in view.
    const labelWidth =
      showSubfeatureLabels && rowLeft > screenStartPx - 0.5
        ? renderedTextWidth(row.textWidth, fontSize)
        : 0
    const rowRight = Math.max(px1, px2, rowLeft + labelWidth)
    last = Math.max(last, row.bottomPx)
    if (
      rowLeft - STACK_ROW_CLEARANCE_PX < right &&
      rowRight + STACK_ROW_CLEARANCE_PX > left
    ) {
      over = Math.max(over ?? 0, row.bottomPx)
    }
  }
  return over === undefined ? 0 : last - over
}

// How far `placeFeatureLabels` has already moved a feature's lines up.
function risenPx(labelData: FeatureLabelData, labels: readonly PlacedLabel[]) {
  const top = Math.min(...labels.map(placed => placed.labelY))
  return labelData.topY + labelData.featureHeight + LABEL_TOP_GAP_PX - top
}

function labelSpan(labels: readonly PlacedLabel[], fontSize: number) {
  const boxes = labels.map(placed => fittedLabelBox(placed, fontSize))
  return {
    left: Math.min(...boxes.map(box => box.left)),
    right: Math.max(...boxes.map(box => box.right)),
  }
}

/**
 * Where each of one feature's rendered labels sits, colored when the caller
 * supplies a palette: the overlay and the painter want the color, a highlight
 * box wants the geometry alone, and one walk serves both — the color is folded
 * into the placement rather than mapped over it, since this runs per label per
 * frame.
 */
export function placeFeatureLabels(
  labelData: FeatureLabelData,
  toScreen: (bp: number) => number,
  vr: BpRegionBounds,
  context: LabelRenderContext,
): ResolvedLabel[]
export function placeFeatureLabels(
  labelData: FeatureLabelData,
  toScreen: (bp: number) => number,
  vr: BpRegionBounds,
  context: LabelPlacementContext,
): PlacedLabel[]
export function placeFeatureLabels(
  labelData: FeatureLabelData,
  toScreen: (bp: number) => number,
  vr: BpRegionBounds,
  context: LabelPlacementContext & { colors?: LabelColors },
): PlacedLabel[] {
  const {
    showLabels,
    showDescriptions,
    showSubfeatureLabels,
    fontSize,
    colors,
  } = context
  const px1 = toScreen(labelData.minX)
  const px2 = toScreen(labelData.maxX)
  const featureLeftPx = Math.min(px1, px2)
  const featureRightPx = Math.max(px1, px2)
  const bounds: FeatureBoundsPx = {
    featureLeftPx,
    featureRightPx,
    featureBottomPx: labelData.topY + labelData.featureHeight,
    screenStartPx: vr.screenStartPx,
  }
  const { nameLabel, descriptionLabel, subfeatureLabel, moreIsoformsLabel } =
    renderedLabelSet(
      labelData,
      showLabels,
      showDescriptions,
      showSubfeatureLabels,
    )
  const out: (PlacedLabel & { color?: string })[] = []
  const add = (
    label: PlainPlacedLabel['label'],
    padding: number,
    kind: PlainPlacedLabel['kind'],
    size = fontSize,
    offsetY = 0,
    trailingPx = 0,
  ) => {
    const position = computeLabelPosition(
      label,
      offsetY + padding,
      bounds,
      size,
      trailingPx,
    )
    const placed =
      position.labelX > bounds.screenStartPx - 0.5
        ? {
            label,
            ...position,
            fontSize: size,
            kind,
            color: colors && plainLabelColor(label, kind, colors),
          }
        : undefined
    if (placed) {
      out.push(placed)
    }
    return placed
  }
  if (nameLabel) {
    // The badge reads as the tail of the name, so the two clamp as one row,
    // the width the packer reserved, and the badge sits off the name's x.
    const nameWidth = renderedTextWidth(nameLabel.textWidth, fontSize)
    const badgeWidth = moreIsoformsLabel
      ? LABEL_PADDING_PX +
        renderedTextWidth(moreIsoformsLabel.textWidth, fontSize)
      : 0
    const name = add(
      nameLabel,
      LABEL_TOP_GAP_PX,
      'name',
      fontSize,
      0,
      badgeWidth,
    )
    if (name && moreIsoformsLabel) {
      out.push({
        label: moreIsoformsLabel,
        labelX: name.labelX + nameWidth + LABEL_PADDING_PX,
        labelY: name.labelY,
        kind: 'more',
        color: colors?.more,
      })
    }
  }
  if (descriptionLabel) {
    // Offset by the mode's fontSize so the gap tracks compact-shrunk text and
    // the description collapses into the row a hidden or absent name vacated.
    add(
      descriptionLabel,
      LABEL_TOP_GAP_PX,
      'desc',
      fontSize,
      nameLabel ? fontSize : 0,
    )
  }
  if (subfeatureLabel?.isOverlay) {
    // Sized to the body it sits on, so its backing never reaches the next row
    const { featureHeight } = labelData
    const size = Math.min(fontSize, featureHeight + 1)
    if (size >= OVERLAY_LABEL_MIN_FONT_PX) {
      add(subfeatureLabel, 0, 'sub', size, -featureHeight)
    }
  } else if (subfeatureLabel) {
    add(subfeatureLabel, 0, 'sub')
  }
  if (labelData.stackRows && out.length > 0) {
    const span = labelSpan(out, fontSize)
    const rise = stackRisePx(
      labelData,
      toScreen,
      context,
      span,
      vr.screenStartPx,
    )
    for (const placed of out) {
      placed.labelY -= rise
    }
  }
  return out
}

export interface PxBox {
  left: number
  right: number
  top: number
  bottom: number
}

function boxesOverlap(a: PxBox, b: PxBox) {
  return (
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  )
}

function labelExtent(
  placed: ResolvedLabel,
  fontSize: number,
  fontFamily?: string,
) {
  return placed.kind === 'more'
    ? {
        width: measureText(
          placed.label.text,
          fontSize * MORE_ISOFORMS_FONT_SCALE,
          fontFamily,
        ),
        height: fontSize,
      }
    : {
        width: measureText(placed.label.text, placed.fontSize, fontFamily),
        height: placed.fontSize,
      }
}

/**
 * A label moved to end at the view's right edge, drawn anchored at `endX`, so
 * a face wider than the one it was measured in still ends there.
 */
export type FittedLabel = ResolvedLabel & { endX?: number }

const RENDERED_WIDTH_SLACK = 1.1

export interface LabelEdges {
  left: number
  right: number
  bottom: number
}

// `rowWidth` is the name's line with its badge, which moves as one.
function measureLabels(
  labels: ResolvedLabel[],
  fontSize: number,
  fontFamily?: string,
) {
  const measured = labels.map(placed => ({
    placed,
    ...labelExtent(placed, fontSize, fontFamily),
  }))
  const badge = measured.find(m => m.placed.kind === 'more')
  return measured.map(m => ({
    ...m,
    rowWidth:
      m.placed.kind === 'name' && badge
        ? Math.max(m.width, badge.placed.labelX + badge.width - m.placed.labelX)
        : m.width,
  }))
}

type MeasuredLabel = ReturnType<typeof measureLabels>[number]

// The lines that move together: the name, description and a subfeature label
// hung below. The badge rides on its name, and an overlay subfeature label
// belongs inside its exon, so it is dropped rather than moved.
function inStack({ placed }: MeasuredLabel) {
  return (
    placed.kind !== 'more' && !(placed.kind === 'sub' && placed.label.isOverlay)
  )
}

function crossesRight({ placed, rowWidth }: MeasuredLabel, right: number) {
  return placed.labelX + rowWidth > right + 0.5
}

function stackMoves(measured: MeasuredLabel[], right: number) {
  return measured.some(m => inStack(m) && crossesRight(m, right))
}

function labelBoxes(
  owner: string,
  labels: FittedLabel[],
  fontSize: number,
  fontFamily?: string,
) {
  return labels.map(placed => {
    const { width, height } = labelExtent(placed, fontSize, fontFamily)
    return {
      owner,
      left:
        placed.endX === undefined
          ? placed.labelX
          : placed.endX - width * RENDERED_WIDTH_SLACK,
      right: placed.endX ?? placed.labelX + width,
      top: placed.labelY,
      bottom: placed.labelY + height,
    }
  })
}

// Only bodies reaching right of `stripLeft`, inside the rows `band` spans,
// can sit under a stack moved to end at the right edge, so only those are
// boxed.
function featureBodyBoxes(
  regions: readonly RegionWithData[],
  dataMap: ReadonlyMap<number, FeatureDataResult>,
  stripLeft: number,
  band: LabelCullBand,
) {
  const out: (PxBox & { owner: string })[] = []
  for (const region of regions) {
    const toScreen = makeBpMapper(region)
    for (const item of dataMap.get(region.displayedRegionIndex)
      ?.flatbushItems ?? []) {
      if (
        isPlacedRow(item.topPx) &&
        item.bottomPx >= band.top &&
        item.topPx <= band.bottom
      ) {
        const px1 = toScreen(item.startBp)
        const px2 = toScreen(item.endBp)
        const right = Math.max(px1, px2)
        if (right > stripLeft) {
          out.push({
            owner: item.featureId,
            left: Math.min(px1, px2),
            right,
            top: item.topPx,
            bottom: item.bottomPx,
          })
        }
      }
    }
  }
  return out
}

/**
 * The labels of one feature whose box, measured in `fontFamily`, fits inside
 * the edges, the right edge's mirror of `placeFeatureLabels` sliding a label
 * along the view's left edge and dropping one that would start left of it. A
 * label the bottom would cut is dropped. When a line of the stack
 * would cross `right`, the stack moves left as one, sharing a left edge, so
 * its widest line ends at `right`; a line that a face `RENDERED_WIDTH_SLACK`
 * wider would carry past `right` is anchored by its end there. Where the
 * stack's widened box would start left of `left` or `isFree` says it is taken,
 * nothing moves: each line stays where it was, and one `right` cuts is
 * dropped. A badge moves and goes with its name.
 */
export function labelsWithinEdges(
  labels: ResolvedLabel[],
  { left, right, bottom }: LabelEdges,
  fontSize: number,
  fontFamily?: string,
  isFree: (box: PxBox) => boolean = () => true,
) {
  const measured = measureLabels(labels, fontSize, fontFamily)
  const stack = measured.filter(inStack)
  const widest = Math.max(0, ...stack.map(m => m.rowWidth))
  const stackLeft = right - widest
  const reach = right - widest * RENDERED_WIDTH_SLACK
  const moved =
    stackMoves(measured, right) &&
    reach >= left &&
    isFree({
      left: reach,
      right,
      top: Math.min(...stack.map(m => m.placed.labelY)),
      bottom: Math.max(...stack.map(m => m.placed.labelY + m.height)),
    })
  let nameKept = false
  let movedName: { endX: number | undefined; shift: number } | undefined
  return measured.flatMap((m): FittedLabel[] => {
    const { placed, width, height, rowWidth } = m
    const movesHere = moved && (placed.kind === 'more' || inStack(m))
    const kept =
      placed.labelY + height < bottom + 0.5 &&
      (placed.kind !== 'more' || nameKept) &&
      (movesHere || placed.labelX + width < right + 0.5)
    if (placed.kind === 'name') {
      nameKept = kept
    }
    const endAnchored = stackLeft + rowWidth * RENDERED_WIDTH_SLACK > right
    const endX = right - (rowWidth - width)
    const fitted: FittedLabel =
      !movesHere || placed.kind === 'more'
        ? placed.kind === 'more' && movedName
          ? movedName.endX === undefined
            ? { ...placed, labelX: placed.labelX + movedName.shift }
            : { ...placed, labelX: right - width, endX: right }
          : placed
        : endAnchored
          ? { ...placed, labelX: endX - width, endX }
          : { ...placed, labelX: stackLeft }
    if (placed.kind === 'name' && moved) {
      movedName = { endX: fitted.endX, shift: fitted.labelX - placed.labelX }
    }
    return kept ? [fitted] : []
  })
}

// How far a stack's lines could reach at their baked widths doubled, for
// any face an export may set them in: only a stack whose reach comes near an
// edge is measured, and only one reaching the strip by the right edge can be
// in a moved stack's way.
function bakedReach(labels: readonly ResolvedLabel[], fontSize: number) {
  let right = Number.NEGATIVE_INFINITY
  let bottom = Number.NEGATIVE_INFINITY
  for (const placed of labels) {
    const box = fittedLabelBox(placed, fontSize)
    right = Math.max(right, box.right + (box.right - box.left))
    bottom = Math.max(bottom, box.bottom)
  }
  return { right, bottom }
}

// Where a stack's lines reach, measured as `labelsWithinEdges` measures
// them: a stack reaching short of both edges cannot move or drop, and is
// emitted as placed; `width` is how far left a move could carry it.
function stackReach(
  labels: ResolvedLabel[],
  fontSize: number,
  fontFamily: string | undefined,
) {
  const measured = measureLabels(labels, fontSize, fontFamily)
  return {
    right: Math.max(
      Number.NEGATIVE_INFINITY,
      ...measured.map(m => m.placed.labelX + m.rowWidth),
    ),
    bottom: Math.max(
      Number.NEGATIVE_INFINITY,
      ...measured.map(m => m.placed.labelY + m.height),
    ),
    width: Math.max(0, ...measured.map(m => m.rowWidth)) * RENDERED_WIDTH_SLACK,
  }
}

/**
 * `forEachDisplayLabel` with each feature's labels fitted to the view's edges
 * by `labelsWithinEdges`, no further left than its region's start. A stack
 * moved off the right edge must land clear of every other feature's body,
 * from the top of its own row down, so it never hangs under a body it does
 * not name, and clear of every line that fits where the layout put it.
 * Two stacks whose moves would land on each other both stay, so the result
 * does not hang on the order the features arrive in. Only the bodies and
 * labels near the right edge can be in the way, so only those are boxed, and
 * only once a stack reaches the edge.
 */
export function forEachFittedLabel(
  regions: readonly RegionWithData[],
  dataMap: ReadonlyMap<number, FeatureDataResult>,
  context: LabelRenderContext,
  edges: { right: number; bottom: number },
  fontFamily: string | undefined,
  emit: (
    labels: FittedLabel[],
    featureId: string,
    region: RegionWithData,
  ) => void,
  cullBand?: LabelCullBand,
) {
  const { fontSize } = context
  const drawn: {
    featureId: string
    labelData: FeatureLabelData | undefined
    labels: ResolvedLabel[]
    region: RegionWithData
    reachesEdge: boolean
    reachRight: number
  }[] = []
  let widest = 0
  forEachDisplayLabel(
    regions,
    dataMap,
    context,
    (featureId, allLabels, region) => {
      const labels = context.placesExpandedBadge
        ? allLabels
        : allLabels.filter(l => l.kind !== 'more' || !l.label.expanded)
      const labelData = dataMap
        .get(region.displayedRegionIndex)
        ?.floatingLabelsData.get(featureId)
      const baked = bakedReach(labels, fontSize)
      const reach =
        baked.right > edges.right - 1 || baked.bottom > edges.bottom - 1
          ? stackReach(labels, fontSize, fontFamily)
          : undefined
      const reachesEdge =
        !!reach &&
        (reach.right > edges.right - 0.5 || reach.bottom > edges.bottom - 0.5)
      if (reach && reachesEdge) {
        widest = Math.max(widest, reach.width)
      }
      drawn.push({
        featureId,
        labelData,
        labels,
        region,
        reachesEdge,
        reachRight: baked.right,
      })
    },
    cullBand,
  )
  const stripLeft = edges.right - widest
  const bodies =
    widest > 0
      ? featureBodyBoxes(
          regions,
          dataMap,
          stripLeft,
          cullBand ?? {
            top: Number.NEGATIVE_INFINITY,
            bottom: Number.POSITIVE_INFINITY,
          },
        )
      : []
  const staying =
    widest > 0
      ? drawn
          .filter(d => d.reachRight > stripLeft)
          .flatMap(({ featureId, labels }) =>
            labelBoxes(featureId, labels, fontSize, fontFamily),
          )
          .filter(box => box.right > stripLeft && box.right < edges.right + 0.5)
      : []
  const fit = ({
    featureId,
    labelData,
    labels,
    region,
  }: (typeof drawn)[number]) => {
    const parentId = labelData?.parentFeatureId
    const rowTop = labelData?.topY
    let movedTo: PxBox | undefined
    // Moved sideways, a stacked gene's name comes under other rows.
    let dropPx = 0
    const kept = labelsWithinEdges(
      labels,
      { ...edges, left: region.screenStartPx + LABEL_EDGE_GUTTER_PX },
      fontSize,
      fontFamily,
      movedBox => {
        dropPx = labelData?.stackRows
          ? risenPx(labelData, labels) -
            stackRisePx(
              labelData,
              makeBpMapper(region),
              context,
              movedBox,
              region.screenStartPx,
            )
          : 0
        const box = {
          ...movedBox,
          top: movedBox.top + dropPx,
          bottom: movedBox.bottom + dropPx,
        }
        const fromRow = { ...box, top: Math.min(box.top, rowTop ?? box.top) }
        const free =
          !bodies.some(
            body =>
              body.owner !== featureId &&
              body.owner !== parentId &&
              boxesOverlap(body, fromRow),
          ) &&
          !staying.some(
            other => other.owner !== featureId && boxesOverlap(other, box),
          )
        movedTo = free ? box : undefined
        return free
      },
    )
    return {
      kept:
        movedTo && dropPx !== 0
          ? kept
              .map(placed => ({ ...placed, labelY: placed.labelY + dropPx }))
              .filter(
                placed =>
                  fittedLabelBox(placed, fontSize).bottom < edges.bottom + 0.5,
              )
          : kept,
      movedTo,
    }
  }
  const fitted = drawn.map(d => (d.reachesEdge ? fit(d) : undefined))
  const clashes = (i: number) => {
    const box = fitted[i]?.movedTo
    return (
      !!box &&
      fitted.some((other, j) => {
        const theirs = other?.movedTo
        return j !== i && !!theirs && boxesOverlap(box, theirs)
      })
    )
  }
  for (const [i, d] of drawn.entries()) {
    const kept = clashes(i)
      ? labelsWithinEdges(
          d.labels,
          { ...edges, left: d.region.screenStartPx + LABEL_EDGE_GUTTER_PX },
          fontSize,
          fontFamily,
          () => false,
        )
      : (fitted[i]?.kept ?? d.labels)
    emit(kept, d.featureId, d.region)
  }
}

/**
 * One feature's labels as `forEachFittedLabel` places them in one region: what
 * the screen draws, and so what a highlight boxes and a pointer hits.
 */
export interface PlacedFeatureLabels {
  featureId: string
  displayedRegionIndex: number
  labels: FittedLabel[]
}

const GEOMETRY_ONLY_COLORS: LabelColors = {
  name: '',
  description: '',
  more: '',
  subfeature: '',
  subfeatureOverlay: '',
}

/**
 * Every feature's labels as the screen places them across `regions`, fitted
 * to a view `right` px wide and culled to the rows `cullBand` spans: the
 * geometry alone, which a highlight box and a
 * label hit test read, so neither can part from the label drawn.
 */
export function placeDisplayLabels(
  regions: readonly RegionWithData[],
  dataMap: ReadonlyMap<number, FeatureDataResult>,
  context: LabelPlacementContext,
  right: number,
  cullBand?: LabelCullBand,
) {
  const out: PlacedFeatureLabels[] = []
  forEachFittedLabel(
    regions,
    dataMap,
    { ...context, colors: GEOMETRY_ONLY_COLORS, placesExpandedBadge: true },
    { right, bottom: Number.POSITIVE_INFINITY },
    undefined,
    (labels, featureId, region) => {
      if (labels.length > 0) {
        out.push({
          featureId,
          displayedRegionIndex: region.displayedRegionIndex,
          labels,
        })
      }
    },
    cullBand,
  )
  return out
}

export interface PlacedGeneBar {
  featureId: string
  displayedRegionIndex: number
  left: number
  top: number
  width: number
  height: number
}

/**
 * The bar behind each stacked gene's name, on the line the packer reserved for
 * the name, so it takes no height. Placed in every region the gene reaches,
 * where its name is placed in the first alone, and wherever the name renders,
 * whether or not it slid out of view.
 */
export function placeGeneBars(
  regions: readonly RegionWithData[],
  dataMap: ReadonlyMap<number, FeatureDataResult>,
  { showLabels, fontSize, geneBars }: LabelPlacementContext,
  cullBand: LabelCullBand,
) {
  const out: PlacedGeneBar[] = []
  for (const region of geneBars && showLabels ? regions : []) {
    const toScreen = makeBpMapper(region)
    const { displayedRegionIndex, screenStartPx, screenEndPx } = region
    for (const [featureId, labelData] of dataMap.get(displayedRegionIndex)
      ?.floatingLabelsData ?? []) {
      if (labelData.stackRows && labelData.nameLabel) {
        const px1 = toScreen(labelData.minX)
        const px2 = toScreen(labelData.maxX)
        const left = Math.max(Math.min(px1, px2), screenStartPx)
        const right = Math.min(Math.max(px1, px2), screenEndPx)
        const top = labelData.topY + labelData.featureHeight + LABEL_TOP_GAP_PX
        if (
          right > left &&
          top + fontSize >= cullBand.top &&
          top <= cullBand.bottom
        ) {
          out.push({
            featureId,
            displayedRegionIndex,
            left,
            top,
            width: right - left,
            height: fontSize,
          })
        }
      }
    }
  }
  return out
}

/** Placed labels in a palette's colors, the geometry untouched. */
export function colorPlacedLabels(
  labels: readonly FittedLabel[],
  colors: LabelColors,
): FittedLabel[] {
  return labels.map(placed =>
    placed.kind === 'more'
      ? { ...placed, color: colors.more }
      : {
          ...placed,
          color: plainLabelColor(placed.label, placed.kind, colors),
        },
  )
}

/** Whether any line of a placed stack reaches into the band. */
export function placedInBand(
  labels: readonly FittedLabel[],
  band: LabelCullBand,
  fontSize: number,
) {
  return labels.some(placed => {
    const box = fittedLabelBox(placed, fontSize)
    return box.bottom >= band.top && box.top <= band.bottom
  })
}

/** The box a placed label covers, in the px it was placed in. */
export function fittedLabelBox(
  placed: PlacedLabel & { endX?: number },
  fontSize: number,
): PxBox {
  const size = placed.kind === 'more' ? fontSize : placed.fontSize
  const width = renderedTextWidth(placed.label.textWidth, size)
  const left = placed.endX === undefined ? placed.labelX : placed.endX - width
  return {
    left,
    right: left + width,
    top: placed.labelY,
    bottom: placed.labelY + size,
  }
}

/** The feature whose placed label covers the point, if any. */
export function featureLabelAt(
  placements: readonly PlacedFeatureLabels[],
  x: number,
  y: number,
  fontSize: number,
) {
  return placements.find(({ labels }) =>
    labels.some(placed => {
      const box = fittedLabelBox(placed, fontSize)
      return x >= box.left && x < box.right && y >= box.top && y < box.bottom
    }),
  )
}

export function forEachRenderedLabel(
  data: FeatureDataResult,
  vr: BpRegionBounds,
  context: LabelRenderContext,
  emit: (
    featureId: string,
    labels: ResolvedLabel[],
    labelData: FeatureLabelData,
    toScreen: (bp: number) => number,
  ) => void,
  skip?: Set<string>,
  cullBand?: LabelCullBand,
) {
  if (!anyLabelKindRenders(data.labelKinds, context)) {
    return
  }
  const { showLabels, showDescriptions, showSubfeatureLabels } = context
  let toScreen: ((bp: number) => number) | undefined

  for (const [featureId, labelData] of data.floatingLabelsData) {
    // A feature an earlier region already emitted must not paint twice.
    if (skip?.has(featureId)) {
      continue
    }
    if (labelData.maxX < vr.start || labelData.minX > vr.end) {
      continue
    }
    // Labels hang below featureBottomPx, except an overlay label, which sits
    // inside the feature from topY. topY is region-independent, so the cull
    // answers the same for a span-crossing feature in every region and cannot
    // undo the dedup above.
    if (cullBand) {
      const featureBottomPx = labelData.topY + labelData.featureHeight
      if (featureBottomPx < cullBand.top || labelData.topY > cullBand.bottom) {
        continue
      }
    }
    // Asked early only so the bp→px mapper below stays lazy; both this and
    // `placeFeatureLabels` read `renderedLabelSet`.
    const want = renderedLabelSet(
      labelData,
      showLabels,
      showDescriptions,
      showSubfeatureLabels,
    )
    // The badge goes untested: it exists only alongside a name.
    if (!want.nameLabel && !want.descriptionLabel && !want.subfeatureLabel) {
      continue
    }
    toScreen ??= makeBpMapper(vr)
    emit(
      featureId,
      placeFeatureLabels(labelData, toScreen, vr, context),
      labelData,
      toScreen,
    )
  }
}

export type RegionWithData = BpRegionBounds & { displayedRegionIndex: number }

/**
 * The parent whose other parts a part's label is weighed against, for a part
 * a glyph labels in one row with its siblings; undefined for any other entry.
 */
export function sharedLabelRowParent(labelData: FeatureLabelData) {
  return labelData.sharesLabelRow ? labelData.parentFeatureId : undefined
}

interface HeldPartLabel {
  featureId: string
  parentFeatureId: string
  label: PlainResolvedLabel
  box: PxBox
  region: RegionWithData
  regionOrder: number
  minBp: number
  maxBp: number
  fitsPart: boolean
  kept: boolean
}

function heldPartLabel(
  featureId: string,
  parentFeatureId: string,
  label: PlainResolvedLabel,
  labelData: FeatureLabelData,
  toScreen: (bp: number) => number,
  region: RegionWithData,
  regionOrder: number,
): HeldPartLabel {
  const box = fittedLabelBox(label, label.fontSize)
  const partWidthPx = Math.abs(
    toScreen(labelData.maxX) - toScreen(labelData.minX),
  )
  return {
    featureId,
    parentFeatureId,
    label,
    box,
    region,
    regionOrder,
    minBp: labelData.minX,
    maxBp: labelData.maxX,
    fitsPart: box.right - box.left <= partWidthPx,
    kept: true,
  }
}

function leftEdgeBp(part: HeldPartLabel) {
  return part.region.reversed ? part.maxBp : part.minBp
}

// A fitting label slides along its own part once that part's start leaves the
// view, so it can run over the label of any sibling starting inside the part.
function slidesOver(slider: HeldPartLabel, part: HeldPartLabel) {
  const edge = leftEdgeBp(part)
  return (
    slider !== part &&
    slider.fitsPart &&
    slider.minBp < edge &&
    edge < slider.maxBp
  )
}

function compareParts(a: HeldPartLabel, b: HeldPartLabel) {
  return (
    Number(b.fitsPart) - Number(a.fitsPart) ||
    a.maxBp - a.minBp - (b.maxBp - b.minBp) ||
    a.regionOrder - b.regionOrder ||
    (a.region.reversed ? b.maxBp - a.maxBp : a.minBp - b.minBp)
  )
}

// Every part a label can slide over ranks ahead of it, so a slider is what
// yields; otherwise a label that fits its part goes first, then the narrower
// part, then left to right. All of it reads bp spans and label widths, never
// the x `computeLabelLeftPx` clamps to the view. A slider starts strictly
// before what it slides over, so the order has no cycle; the fallback covers
// siblings split across regions of opposite orientation.
function cullOrder(group: HeldPartLabel[]) {
  const pending = new Map(
    group.map(part => [
      part,
      group.filter(other => slidesOver(part, other)).length,
    ]),
  )
  const ranked: HeldPartLabel[] = []
  while (pending.size > 0) {
    const free = [...pending].filter(([, waits]) => waits === 0)
    const pool =
      free.length > 0 ? free.map(([part]) => part) : [...pending.keys()]
    const next = pool.reduce((best, part) =>
      compareParts(part, best) < 0 ? part : best,
    )
    pending.delete(next)
    ranked.push(next)
    for (const [part, waits] of pending) {
      if (slidesOver(part, next)) {
        pending.set(part, waits - 1)
      }
    }
  }
  return ranked
}

function cullSharedRowGroup(group: HeldPartLabel[]) {
  const kept: PxBox[] = []
  for (const part of cullOrder(group)) {
    part.kept = !kept.some(box => boxesOverlap(box, part.box))
    if (part.kept) {
      kept.push(part.box)
    }
  }
}

function cullSharedRowLabels(held: HeldPartLabel[]) {
  const groups = new Map<string, HeldPartLabel[]>()
  for (const part of held) {
    const group = groups.get(part.parentFeatureId)
    if (group) {
      group.push(part)
    } else {
      groups.set(part.parentFeatureId, [part])
    }
  }
  for (const group of groups.values()) {
    if (group.length > 1) {
      cullSharedRowGroup(group)
    }
  }
}

// Owns the cross-region dedup, so a feature spanning back-to-back regions emits
// its labels once, as does one spanning the exons of a collapsed-intron view.
// A region that goes back over sequence (a contig listed twice) labels afresh,
// except that one starting at the origin leaves unlabelled each piece past it
// whose piece before it the previous region labelled: the two meet at the seam
// as one feature. Where two regions are the halves of a split and share its
// base, a feature starting on that base is labelled in the second alone, as the
// two labels would otherwise print over each other. A worker-baked subfeature label is gated by
// `showSubfeatureLabels` alone, so it survives with names and descriptions off.
//
// It also owns a check_overlap, after ggplot2's, among the parts a glyph labels
// in one row (`sharedLabelRowParent`): a part's label whose box meets a kept
// sibling's is dropped, in `cullOrder`'s order, so a TSD's overhanging label
// cannot knock out the LTR it runs over and a body's label sliding along the
// view's left edge yields to a part starting inside the body. Those parts are
// held back until every region has placed its own, since siblings can arrive
// in different regions; every other label emits as it is placed.
export function forEachDisplayLabel(
  regions: readonly RegionWithData[],
  dataMap: ReadonlyMap<number, FeatureDataResult>,
  context: LabelRenderContext,
  emit: (
    featureId: string,
    labels: ResolvedLabel[],
    region: RegionWithData,
  ) => void,
  cullBand?: LabelCullBand,
) {
  let rendered = new Set<string>()
  let previous: { region: RegionWithData; emitted: string[] } | undefined
  let held: HeldPartLabel[] | undefined
  let regionOrder = 0
  for (const [i, region] of regions.entries()) {
    const next = regions[i + 1]
    const nextLabels =
      next && sharesSplitBase(region, next)
        ? dataMap.get(next.displayedRegionIndex)?.floatingLabelsData
        : undefined
    if (previous && revisits(previous.region, region)) {
      rendered = new Set(
        region.start === 0 && !region.reversed
          ? previous.emitted.map(originTailId)
          : [],
      )
    }
    const emitted: string[] = []
    const data = dataMap.get(region.displayedRegionIndex)
    if (data?.floatingLabelsData) {
      forEachRenderedLabel(
        data,
        region,
        context,
        (featureId, labels, labelData, toScreen) => {
          if (
            next &&
            nextLabels?.has(featureId) &&
            startsWithin(labelData, next)
          ) {
            return
          }
          rendered.add(featureId)
          emitted.push(featureId)
          const parentFeatureId = sharedLabelRowParent(labelData)
          const label = labels[0]
          if (parentFeatureId !== undefined && label?.kind === 'sub') {
            held ??= []
            held.push(
              heldPartLabel(
                featureId,
                parentFeatureId,
                label,
                labelData,
                toScreen,
                region,
                regionOrder,
              ),
            )
          } else {
            emit(featureId, labels, region)
          }
        },
        rendered,
        cullBand,
      )
    }
    previous = { region, emitted }
    regionOrder++
  }
  if (held) {
    cullSharedRowLabels(held)
    for (const { featureId, label, kept, region } of held) {
      emit(featureId, kept ? [label] : [], region)
    }
  }
}

function revisits(previous: BpRegionBounds, next: BpRegionBounds) {
  return (
    !!previous.reversed !== !!next.reversed ||
    (next.reversed ? next.end > previous.start : next.start < previous.end)
  )
}

// The halves `splitRegionAtPosition` makes, which both hold the split's base.
function sharesSplitBase(previous: BpRegionBounds, next: BpRegionBounds) {
  const sharedBp = next.reversed
    ? next.end - previous.start
    : previous.end - next.start
  return !!previous.reversed === !!next.reversed && Math.round(sharedBp) === 1
}

function startsWithin(
  { minX, maxX }: Pick<FeatureLabelData, 'minX' | 'maxX'>,
  region: BpRegionBounds,
) {
  return region.reversed ? maxX <= region.end : minX >= region.start
}
