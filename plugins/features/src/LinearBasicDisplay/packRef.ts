import GranularRectLayout from '@jbrowse/core/util/layouts/GranularRectLayout'
import { originHeadId, originTailId } from '@jbrowse/core/util/originCut'

import {
  LABEL_LEAD_PX,
  LABEL_TOP_GAP_PX,
} from '../RenderFeatureDataRPC/constants.ts'
import { createMoreIsoformsLabel } from '../RenderFeatureDataRPC/floatingLabels.ts'
import { ROOT_CHILD_ORDINAL } from '../RenderFeatureDataRPC/rpcTypes.ts'
import {
  PILE_RESERVATION_ID,
  pileHeightPx,
  planDensityCollapse,
  renderedSpanPx,
} from './densityCollapse.ts'
import { seamAtOrAfter, seamAtOrBefore } from './drawnAxis.ts'
import { isoformGapSpreadPx } from './isoformGapFloor.ts'
import { planIsoformTrims } from './isoformTrim.ts'
import {
  anyLabelRenders,
  keepFeatureLabel,
  keptOverhangWidthPx,
  labelOverhangRoomPx,
  paddedLabelWidthPx,
  renderedLabelWidths,
  widerLabelWidths,
} from './labelReservation.ts'
import { bodyHeightPx } from './layoutInputs.ts'
import { strandArrowReachPx } from './marks/strandArrow.ts'
import { OFFSCREEN_Y, isPlacedRow } from './rowPlacement.ts'

import type {
  FeatureDataResult,
  IsoformStack,
} from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { Span } from '../shared/mergeSpans.ts'
import type { NamedPile } from './densityCollapse.ts'
import type { DrawnAxis, Run } from './drawnAxis.ts'
import type { IsoformTrimPlan } from './isoformTrim.ts'
import type { LabelWidths } from './labelReservation.ts'
import type {
  RowMetrics,
  LabelRoomFactorFreeInputs,
  LayoutInputs,
  LayoutRegionData,
  PackKnobFreeInputs,
  PrepMetrics,
} from './layoutInputs.ts'

// Three stages so a solve probes ~10 factors against one preparation; the
// parameter types stop a stage reading a knob it must be invariant to.

interface FeatureGeometry {
  readonly startBp: number
  readonly endBp: number
  // Unscaled, so one prep serves every body scale; `geometryBodyHeightPx`
  // scales it. A count that bites re-derives a stack's in `trimPreparedRun`.
  readonly heightPx: number
  readonly labelRows: number | undefined
  readonly stack: IsoformStack | undefined
  readonly strand: number
  readonly densityFade: boolean
  readonly gene: boolean
  // A hidden stretch between regions cuts it, so less of it draws than it spans.
  readonly cut: boolean
  // The nearest seams outside its drawn span, past which its name's rows never
  // reach: the seam bar keeps them clear of what runs into it.
  readonly seamBeforeBp: number
  readonly seamAfterBp: number
}

interface PackedExtent {
  startBp: number
  endBp: number
  layoutStartBp: number
  layoutEndBp: number
  height: number
  labelTopPx?: number
}

// The bp a part's label reaches from the part's own edge, as the label is
// drawn there rather than at the feature's: `high` past its end, `low`
// before its start in a flipped region. `ordinal` is what an isoform trim
// keeps or drops the part by, since one prep serves every count.
interface PartLabelReach {
  ordinal: number
  high: number
  low: number
}

interface LabelInfo {
  hasName: boolean
  hasDescription: boolean
  widths: LabelWidths
  partLabelReaches?: PartLabelReach[]
}

export interface PackPrep {
  // Every bp in the prep is on its axis; trims arrive genomic and go through it.
  run: Run
  labelInfoByFeatureId: Map<string, LabelInfo>
  features: Map<string, FeatureGeometry>
  stacks: [string, IsoformStack][]
  overhangRoom: ReturnType<typeof labelOverhangRoomPx> | undefined
  // Decided here because every input to it is invariant to `labelRoomFactor`,
  // so the ~10 probes share one decision.
  collapsedFeatureIds: ReadonlySet<string>
  // Booked out of row 0 before anything stacks, so a feature overlapping a
  // pile stacks above it rather than being handed the pile's row.
  collapsedSpansPx: readonly Span[]
  // Each member of a pile holding a name that renders, to its pile, placed as
  // one box before anything else.
  pileByMemberId: ReadonlyMap<string, NamedPile>
  // Holds the piece of a feature past a circular origin, which meets the piece
  // before it there on a ring.
  cutAtOrigin: boolean
}

// Per kind, because the decimation measures the name alone while the overhang
// covers whichever labels survive.
function gatherLabelInfo(
  regions: [number, FeatureDataResult][],
  showLabels: boolean,
  showDescriptions: boolean,
  labelFontPx: number,
  featureIds: ReadonlySet<string> | undefined,
  bpPerPx: number,
  toDrawnBp: (bp: number) => number,
) {
  const labelInfoByFeatureId = new Map<string, LabelInfo>()
  for (const [, data] of regions) {
    for (const labelData of data.floatingLabelsData.values()) {
      const targetId = labelData.parentFeatureId ?? labelData.featureId
      if (featureIds && !featureIds.has(targetId)) {
        continue
      }
      const widths = renderedLabelWidths(
        labelData,
        showLabels,
        showDescriptions,
        labelFontPx,
      )
      const partWidthPx = paddedLabelWidthPx(
        labelData.subfeatureLabel,
        labelFontPx,
      )
      const info = labelInfoByFeatureId.get(targetId) ?? {
        hasName: false,
        hasDescription: false,
        widths,
      }
      info.hasName ||= !!labelData.nameLabel
      info.hasDescription ||= !!labelData.descriptionLabel
      info.widths = widerLabelWidths(info.widths, widths)
      if (partWidthPx > 0) {
        const reachBp = partWidthPx * bpPerPx
        const minX = toDrawnBp(labelData.minX)
        const maxX = toDrawnBp(labelData.maxX)
        info.partLabelReaches ??= []
        info.partLabelReaches.push({
          ordinal: labelData.childOrdinal ?? ROOT_CHILD_ORDINAL,
          high: Math.max(maxX, minX + reachBp),
          low: Math.min(minX, maxX - reachBp),
        })
      }
      labelInfoByFeatureId.set(targetId, info)
    }
  }
  return labelInfoByFeatureId
}

function gatherFeatureGeometry(
  regions: [number, LayoutRegionData][],
  featureIds: ReadonlySet<string> | undefined,
  toDrawnBp: DrawnAxis,
) {
  const features = new Map<string, FeatureGeometry>()
  for (const [, data] of regions) {
    for (const item of data.flatbushItems) {
      if (
        !features.has(item.featureId) &&
        (!featureIds || featureIds.has(item.featureId))
      ) {
        const startBp = toDrawnBp(item.startBp)
        const endBp = toDrawnBp(item.endBp)
        features.set(item.featureId, {
          startBp,
          endBp,
          cut: endBp - startBp < item.endBp - item.startBp,
          seamBeforeBp: seamAtOrBefore(toDrawnBp, startBp),
          seamAfterBp: seamAtOrAfter(toDrawnBp, endBp),
          heightPx: item.featureHeightPx,
          labelRows: item.labelRows,
          stack: item.isoformStack,
          strand: item.hideArrow ? 0 : (item.strand ?? 0),
          densityFade: item.densityFade,
          gene: !!item.gene,
        })
      }
    }
  }
  return features
}

function geometryBodyHeightPx(
  geom: FeatureGeometry,
  { heightMultiplier, labelFontPx }: RowMetrics,
) {
  return bodyHeightPx(
    geom.heightPx,
    geom.labelRows,
    heightMultiplier,
    labelFontPx,
  )
}

// Reads the raw region data, and the pack applies `heightMultiplier` itself,
// so the probes skip the clone and probe and commit are identical by
// construction.
// `featureIds` narrows the pack to one group's section; the density collapse
// and the label overhang are then decided among that section's own features.
export function prepareRunPack(
  run: Run,
  inputs: PackKnobFreeInputs,
  metrics: PrepMetrics,
  featureIds?: ReadonlySet<string>,
  // From the run's right-hand edge to the next feature on screen.
  clearBp = Number.POSITIVE_INFINITY,
): PackPrep {
  const { regions, reversed, toDrawnBp } = run
  const {
    bpPerPx,
    showLabels,
    showDescriptions,
    pinnedFeatureIds,
    labelDecimation = 'all',
  } = inputs

  const labelInfoByFeatureId = gatherLabelInfo(
    regions,
    showLabels,
    showDescriptions,
    metrics.labelFontPx,
    featureIds,
    bpPerPx,
    toDrawnBp,
  )
  const features = gatherFeatureGeometry(regions, featureIds, toDrawnBp)

  const namedFeatureIds = new Set<string>()
  // Name decimation leaves a subfeature label drawn, so a mark carrying one
  // keeps its row; a pinned mark keeps its row and its name.
  const stackingLabeledIds = new Set<string>()
  for (const [id, info] of labelInfoByFeatureId) {
    if (
      (anyLabelRenders(info.widths) || info.partLabelReaches) &&
      (labelDecimation !== 'fitWidth' ||
        info.partLabelReaches ||
        pinnedFeatureIds.has(id))
    ) {
      stackingLabeledIds.add(id)
    }
    if (info.widths.name > 0) {
      namedFeatureIds.add(id)
    }
  }

  const stacks: [string, IsoformStack][] = []
  let cutAtOrigin = false
  for (const [id, geom] of features) {
    if (geom.stack) {
      stacks.push([id, geom.stack])
    }
    cutAtOrigin ||= originHeadId(id) !== undefined
  }

  const fold = planDensityCollapse({
    features,
    stackingLabeledIds,
    namedFeatureIds,
    bpPerPx,
    singleRow: metrics.singleRow,
    minDepth: inputs.densityCollapseDepth,
  })

  return {
    run,
    labelInfoByFeatureId,
    features,
    stacks,
    cutAtOrigin,
    overhangRoom:
      labelDecimation === 'fitWidth'
        ? labelOverhangRoomPx(
            foldedView(features, fold.pileByMemberId),
            bpPerPx,
            f => (reversed ? -f.endBp : f.startBp),
            (reversed ? -run.lowBp : run.highBp) + clearBp,
            id => {
              const info = labelInfoByFeatureId.get(id)
              return info?.hasName ? info.widths.name : 0
            },
          )
        : undefined,
    ...fold,
  }
}

// Each named pile as the one feature its leader names, spanning the pile, so
// the leader's room is measured from the pile's edge and not from the member
// beside it.
function foldedView(
  features: ReadonlyMap<string, FeatureGeometry>,
  pileByMemberId: ReadonlyMap<string, NamedPile>,
) {
  const view = new Map(features)
  for (const [id, { leaderId, startBp, endBp }] of pileByMemberId) {
    if (id === leaderId) {
      const leader = features.get(id)
      if (leader) {
        view.set(id, { ...leader, startBp, endBp })
      }
    } else {
      view.delete(id)
    }
  }
  return view
}

interface TrimmedBody {
  readonly bodyHeightPx: number
  readonly startBp: number
  readonly endBp: number
  readonly badgeWidthPx: number
}

export interface PackTrims {
  trimPlan: IsoformTrimPlan
  bodies: Map<string, TrimmedBody>
}

export function trimPreparedRun(
  prep: PackPrep,
  inputs: LabelRoomFactorFreeInputs,
  metrics: RowMetrics,
): PackTrims {
  const { bpPerPx, showLabels } = inputs
  const { labelFontPx, heightMultiplier } = metrics
  const trimPlan = planIsoformTrims(
    prep.stacks,
    inputs.maxIsoformsPerGene,
    inputs.expandedGeneIds,
    bpPerPx,
    prep.run.toDrawnBp,
  )
  const bodies = new Map<string, TrimmedBody>()
  for (const [id, stack] of prep.stacks) {
    const geom = prep.features.get(id)!
    const trim = trimPlan.trims.get(id)
    const badge = trimPlan.badges.get(id)
    bodies.set(id, {
      bodyHeightPx:
        (trim
          ? bodyHeightPx(
              trim.heightPx,
              trim.labelRows,
              heightMultiplier,
              labelFontPx,
            )
          : geometryBodyHeightPx(geom, metrics)) +
        isoformGapSpreadPx(stack, heightMultiplier, trim),
      startBp: trim ? prep.run.toDrawnBp(trim.startBp) : geom.startBp,
      endBp: trim ? prep.run.toDrawnBp(trim.endBp) : geom.endBp,
      badgeWidthPx:
        badge && showLabels && prep.labelInfoByFeatureId.get(id)?.hasName
          ? paddedLabelWidthPx(
              createMoreIsoformsLabel(badge.hidden, badge.expanded),
              labelFontPx,
            )
          : 0,
    })
  }
  return { trimPlan, bodies }
}

// Over the parts the trim leaves drawn, or a neighbour stacks clear of a
// dropped isoform's empty span.
function keptPartLabelReach(
  reaches: readonly PartLabelReach[] | undefined,
  keptOrdinals: ReadonlySet<number> | undefined,
) {
  let high = -Infinity
  let low = Infinity
  for (const part of reaches ?? []) {
    if (
      !keptOrdinals ||
      part.ordinal === ROOT_CHILD_ORDINAL ||
      keptOrdinals.has(part.ordinal)
    ) {
      high = Math.max(high, part.high)
      low = Math.min(low, part.low)
    }
  }
  return { high, low }
}

function overhangWidenedSpan(
  startBp: number,
  endBp: number,
  overhangBp: number,
  reversed: boolean,
) {
  return {
    layoutStartBp: reversed ? Math.min(startBp, endBp - overhangBp) : startBp,
    layoutEndBp: reversed ? endBp : Math.max(endBp, startBp + overhangBp),
  }
}

// A feature cut by a hidden stretch, or by either end of a displayed region, is
// named only once this much of it draws; below it the name would label a sliver
// at the edge. Zooming in brings it back, and a taller track does not, so the
// note on what the fit hid leaves it out.
const MIN_CUT_FEATURE_LABEL_PX = 5

// Pure in `prep` and `trims`, returning fresh per-factor extents so a second
// probe cannot see the first one's decisions.
function decideLabelReservations(
  prep: PackPrep,
  trims: PackTrims,
  inputs: LayoutInputs,
  metrics: RowMetrics,
) {
  const {
    bpPerPx,
    showLabels,
    showDescriptions,
    pinnedFeatureIds,
    labelDecimation = 'all',
    labelRoomFactor = 1,
    geneLabelRoomFactor = labelRoomFactor,
    keptNameIds,
    geneNamesOnly = false,
  } = inputs
  const { labelFontPx, rowPadding } = metrics
  const {
    labelInfoByFeatureId,
    features,
    run,
    overhangRoom,
    collapsedFeatureIds,
    pileByMemberId,
  } = prep
  const { reversed } = run
  const packed = new Map<string, PackedExtent>()
  const droppedNameIds = new Set<string>()
  const droppedDescriptionIds = new Set<string>()
  // How far right the view draws anything of the run, names included.
  let reachBp = run.drawnFromBp

  for (const [id, geom] of features) {
    const labelInfo = labelInfoByFeatureId.get(id)
    const body = trims.bodies.get(id)
    const { startBp, endBp } = body ?? geom
    const bodyPx = body
      ? body.bodyHeightPx
      : geometryBodyHeightPx(geom, metrics)
    // A member of a named pile its leader names for it.
    const folded =
      collapsedFeatureIds.has(id) && pileByMemberId.get(id)?.leaderId !== id
    const badgeWidthPx = body ? body.badgeWidthPx : 0
    const availableRoomPx = overhangRoom
      ? (overhangRoom.get(id) ?? 0)
      : Infinity
    // Both the keep decision and the dropped-name record hang off this term,
    // so dropped can only mean had a name and lost it.
    const hasDrawableName = showLabels && !!labelInfo?.hasName
    // Measured against the name's own width: a long description says nothing
    // about whether the name fits.
    const nameWidthPx = (labelInfo?.widths.name ?? 0) + badgeWidthPx
    const sliver =
      geom.cut &&
      !pinnedFeatureIds.has(id) &&
      (endBp - startBp) / bpPerPx < MIN_CUT_FEATURE_LABEL_PX
    const keepName =
      hasDrawableName &&
      !sliver &&
      !folded &&
      (geom.gene || !geneNamesOnly || pinnedFeatureIds.has(id)) &&
      keepFeatureLabel(
        labelDecimation,
        availableRoomPx,
        nameWidthPx,
        pinnedFeatureIds.has(id) || !!keptNameIds?.has(id),
        geom.gene ? geneLabelRoomFactor : labelRoomFactor,
      )
    if (hasDrawableName && !keepName) {
      droppedNameIds.add(id)
    }
    // A dropped name removes only the name, so a description still needs its
    // row; a sliver loses both.
    const hasDrawableDescription =
      showDescriptions && !!labelInfo?.hasDescription
    const keepDescription = hasDrawableDescription && !sliver && !folded
    if (hasDrawableDescription && !keepDescription) {
      droppedDescriptionIds.add(id)
    }

    const labelLines = (keepName ? 1 : 0) + (keepDescription ? 1 : 0)

    const overhangPx = labelInfo
      ? keptOverhangWidthPx(
          { ...labelInfo.widths, name: nameWidthPx },
          keepName,
          keepDescription,
        )
      : 0
    const span = overhangWidenedSpan(
      startBp,
      endBp,
      overhangPx * bpPerPx,
      reversed,
    )
    const reach = keptPartLabelReach(
      labelInfo?.partLabelReaches,
      trims.trimPlan.trims.get(id)?.keptOrdinals,
    )
    const layoutStartBp = reversed
      ? Math.min(span.layoutStartBp, reach.low)
      : span.layoutStartBp
    const layoutEndBp = reversed
      ? span.layoutEndBp
      : Math.max(span.layoutEndBp, reach.high)
    reachBp = Math.max(
      reachBp,
      run.drawnFromBp +
        (reversed ? run.highBp - layoutStartBp : layoutEndBp - run.lowBp),
    )
    packed.set(id, {
      startBp,
      endBp,
      layoutStartBp,
      layoutEndBp,
      height: bodyPx + rowPadding + labelLines * labelFontPx,
      labelTopPx: labelLines * labelFontPx > 0 ? bodyPx : undefined,
    })
  }
  return { packed, droppedNameIds, droppedDescriptionIds, reachBp }
}

// Sorts after every real row, so a new feature fills gaps rather than
// displacing one holding a top row.
const PRIOR_ROW_NONE = Number.POSITIVE_INFINITY

// Subtraction yields NaN for PRIOR_ROW_NONE - PRIOR_ROW_NONE, silently
// randomizing the order of every new feature.
function compareRank(a: number, b: number) {
  return a === b ? 0 : a < b ? -1 : 1
}

// Pinned, then prior row, then left to right, or right to left where the group
// opens on a flipped run. This only reorders insertion, and every feature still
// lands on its first-fit row.
function byPackPriority(
  runs: readonly PlacedRun[],
  pinnedFeatureIds: ReadonlySet<string>,
  prevYByFeatureId?: ReadonlyMap<string, number>,
) {
  const pinRank = (id: string) => (pinnedFeatureIds.has(id) ? 0 : 1)
  const priorRow = (id: string) => prevYByFeatureId?.get(id) ?? PRIOR_ROW_NONE
  const along = (run: PlacedRun, ext: PackedExtent) =>
    run.mirrored ? -ext.layoutEndBp : ext.layoutStartBp
  return runs
    .flatMap((run, order) =>
      Array.from(run.packed, ([id, ext]) => ({ id, ext, run, order })),
    )
    .sort(
      (a, b) =>
        pinRank(a.id) - pinRank(b.id) ||
        compareRank(priorRow(a.id), priorRow(b.id)) ||
        a.order - b.order ||
        along(a.run, a.ext) - along(b.run, b.ext),
    )
}

// A collapsed mark is pinned to row 0 without an `addRect`, so without this
// the stacker reads row 0 as clear and hands it to the next feature
// overlapping the pile.
function bookPileReservations(layout: GranularRectLayout, placed: PlacedRun) {
  const { packed, prep } = placed
  const { collapsedFeatureIds, collapsedSpansPx, pileByMemberId } = prep
  const reservedPileHeightPx = pileHeightPx(
    packed,
    new Set([...collapsedFeatureIds].filter(id => !pileByMemberId.has(id))),
  )
  for (const [startPx, endPx] of collapsedSpansPx) {
    const span = { left: startPx, right: endPx }
    moveOntoAxis(placed, span)
    layout.addRect(
      `${PILE_RESERVATION_ID}${span.left}`,
      span.left,
      span.right,
      reservedPileHeightPx,
    )
  }
}

// The box a feature claims, and the strip below its body its labels claim:
// the whole row span under the text, since a label that fits inside its
// feature slides along it with the viewport.
function reservedBoxPx(
  ext: PackedExtent,
  geom: FeatureGeometry,
  { reversed }: Run,
  bpPerPx: number,
) {
  // Through `renderedSpanPx`, so the packer and the density collapse agree
  // where a sub-pixel mark sits.
  const [spanLeftPx, spanRightPx] = renderedSpanPx(
    { startBp: ext.layoutStartBp, endBp: ext.layoutEndBp },
    bpPerPx,
  )
  const [bodyLeftPx, bodyRightPx] = renderedSpanPx(ext, bpPerPx)
  // Only where the arrow paints, past the body's end: reserving one for
  // every stranded mark packed 5000 sub-pixel marks 46 rows deep instead
  // of 2, and a name reaching past it already covers it.
  const { left: arrowLeft, right: arrowRight } = strandArrowReachPx(
    geom.strand,
    bodyRightPx - bodyLeftPx,
    geom.gene,
  )
  const bodyLow = bodyLeftPx - arrowLeft
  const bodyHigh = bodyRightPx + arrowRight
  const leftPx = Math.min(spanLeftPx, bodyLow)
  const rightPx = Math.max(spanRightPx, bodyHigh)
  // A name never starts before its body's edge, the right one in a flipped
  // region, and its rows keep LABEL_LEAD_PX clear there. They start at the
  // first grid row wholly below the text, so what sits beside the body can
  // overlap the text box by at most ROW_PADDING - LABEL_TOP_GAP_PX. The rows
  // never reach back past a seam: the seam bar is that clearance, and
  // reaching it would collide with whatever runs into the seam from the other
  // side.
  const lower =
    ext.labelTopPx === undefined
      ? undefined
      : {
          top: ext.labelTopPx + LABEL_TOP_GAP_PX,
          left: reversed
            ? leftPx
            : Math.max(
                Math.min(leftPx, bodyLeftPx - LABEL_LEAD_PX),
                geom.seamBeforeBp / bpPerPx + 1,
              ),
          right: reversed
            ? Math.min(
                Math.max(rightPx, bodyRightPx + LABEL_LEAD_PX),
                geom.seamAfterBp / bpPerPx - 1,
              )
            : rightPx,
        }
  return { left: leftPx, right: rightPx, lower, bodyLow, bodyHigh }
}

export function decideRun(
  prep: PackPrep,
  inputs: LayoutInputs,
  metrics: RowMetrics,
) {
  const trims = trimPreparedRun(prep, inputs, metrics)
  return {
    prep,
    ...trims,
    ...decideLabelReservations(prep, trims, inputs, metrics),
  }
}

export type DecidedRun = ReturnType<typeof decideRun>

export type Rows = Map<string, number>

/** Runs packed into one set of rows, each with the tops of its features. */
export interface PackedGroup {
  members: readonly DecidedRun[]
  rows: ReadonlyMap<DecidedRun, Rows>
  height: number
}

// Runs apart on screen share no row bookkeeping, so each contig packs alone
// until a name runs past its end or another run draws the same ref.
function touchingRuns(runs: readonly DecidedRun[]) {
  const lastOnRef = new Map(
    runs.map(({ prep: { run } }) => [run.regionKey, run.drawnFromBp]),
  )
  const groups: DecidedRun[][] = []
  let reachBp = Number.NEGATIVE_INFINITY
  let sameRefBp = Number.NEGATIVE_INFINITY
  for (const decided of runs) {
    const { regionKey, drawnFromBp } = decided.prep.run
    const group = groups.at(-1)
    if (group && (drawnFromBp < reachBp || drawnFromBp <= sameRefBp)) {
      group.push(decided)
    } else {
      groups.push([decided])
    }
    reachBp = Math.max(reachBp, decided.reachBp)
    sameRefBp = Math.max(sameRefBp, lastOnRef.get(regionKey)!)
  }
  return groups
}

// A run on its group's axis, `offsetPx` past its own px or, mirrored, less them.
// `startPx` and `endPx` are the px it draws on there.
interface PlacedRun extends DecidedRun {
  rows: Rows
  mirrored: boolean
  offsetPx: number
  startPx: number
  endPx: number
}

function moveOntoAxis(
  { mirrored, offsetPx }: PlacedRun,
  span: { left: number; right: number },
) {
  const { left, right } = span
  span.left = mirrored ? offsetPx - right : offsetPx + left
  span.right = mirrored ? offsetPx - left : offsetPx + right
}

// Puts a group on one axis, left to right as drawn, or right to left where its
// first run is flipped, so a group facing one way packs as one contig would.
function placeGroup(
  { members, rows }: Pick<PackedGroup, 'members' | 'rows'>,
  bpPerPx: number,
) {
  const flipped = members[0]!.prep.run.reversed
  const ordered = flipped ? members.toReversed() : members
  const axisBp = (run: Run) =>
    flipped ? -(run.drawnFromBp + run.highBp - run.lowBp) : run.drawnFromBp
  const first = ordered[0]!.prep.run
  return ordered.map((decided): PlacedRun => {
    const { run } = decided.prep
    const mirrored = run.reversed !== flipped
    const startPx = (first.lowBp + axisBp(run) - axisBp(first)) / bpPerPx
    const lowPx = run.lowBp / bpPerPx
    const highPx = run.highBp / bpPerPx
    return {
      ...decided,
      rows: rows.get(decided)!,
      mirrored,
      // Whole px, so each run rounds onto the grid as it would alone.
      offsetPx: Math.round(mirrored ? startPx + highPx : startPx - lowPx),
      startPx: Math.round(startPx),
      endPx: Math.round(startPx + highPx - lowPx),
    }
  })
}

// The box a feature claims beside other contigs: its body held inside its own,
// as the view clips it, and its name as far as it runs. One width down the
// whole box, since the clearance a name keeps would refuse a gene on its name's
// rows alone and stack genes of one height part of a row apart.
function clippedBox(
  { startPx, endPx }: PlacedRun,
  box: { left: number; right: number },
  body: { left: number; right: number },
) {
  // At least a px wide, since the layout never sees a box of no width collide.
  const low = Math.max(startPx, Math.min(body.left, endPx - 2))
  const high = Math.max(low + 1, Math.min(body.right, endPx - 1))
  return {
    left: box.left < body.left ? box.left : low,
    right: box.right > body.right ? box.right : high,
  }
}

// Boxes of one feature, side by side on one row: where one's name runs on into
// the next, the next claims the rest, as deep as the name, since spans within a
// row never overlap.
function splitOverlaps(
  boxes: { left: number; right: number; height: number }[],
) {
  boxes.sort((a, b) => a.left - b.left)
  for (const [i, next] of boxes.entries()) {
    const box = boxes[i - 1]
    if (box && box.right > next.left) {
      next.right = Math.max(next.right, box.right)
      next.height = Math.max(next.height, box.height)
      box.right = next.left
    }
  }
}

function fillRows(
  group: Pick<PackedGroup, 'members' | 'rows'>,
  { bpPerPx, pinnedFeatureIds }: LayoutInputs,
  { heightMultiplier }: RowMetrics,
  prevYByFeatureId?: ReadonlyMap<string, number>,
) {
  const runs = placeGroup(group, bpPerPx)
  // pitchY shrinks with the mode or compact features cannot pack below one
  // 10px grid cell. pitchX 1: at 10, two label spans overlapping by under
  // 10px fall into one bucket and their labels pile onto one row.
  const layout = new GranularRectLayout({
    pitchX: 1,
    pitchY: Math.max(1, Math.round(10 * heightMultiplier)),
  })
  const boxOf = (placed: PlacedRun, id: string) => {
    const { prep, packed } = placed
    const ext = packed.get(id)!
    const reserved = reservedBoxPx(
      ext,
      prep.features.get(id)!,
      prep.run,
      bpPerPx,
    )
    const { left, right, lower } = reserved
    if (runs.length === 1) {
      return { id, left, right, height: ext.height, lower }
    }
    const box = { left, right }
    const body = { left: reserved.bodyLow, right: reserved.bodyHigh }
    moveOntoAxis(placed, box)
    moveOntoAxis(placed, body)
    return {
      id,
      height: ext.height,
      ...clippedBox(placed, box, body),
      lower: undefined,
    }
  }
  // Piles go before the stacking pass, so a hotspot keeps the top rows whatever
  // wide feature starts left of it.
  for (const run of runs) {
    bookPileReservations(layout, run)
  }
  for (const [index, run] of runs.entries()) {
    for (const { leaderId, memberIds } of new Set(
      run.prep.pileByMemberId.values(),
    )) {
      const boxes = memberIds.map(id => boxOf(run, id))
      const left = Math.min(...boxes.map(box => box.left))
      const top = layout.addRect(
        `${PILE_RESERVATION_ID}named:${index}:${left}`,
        left,
        Math.max(...boxes.map(box => box.right)),
        Math.max(...boxes.map(box => box.height)),
        boxOf(run, leaderId).lower,
      )
      for (const id of memberIds) {
        run.rows.set(id, top === null ? OFFSCREEN_Y : top)
      }
    }
  }
  const runsByRef = Map.groupBy(runs, ({ prep }) => prep.run.regionKey)
  // Everywhere a feature draws, the piece of it past a circular origin
  // included, shares a row.
  const drawnParts = (run: PlacedRun, id: string) => {
    const ids = [id, originHeadId(id) ?? originTailId(id)]
    return runsByRef
      .get(run.prep.run.regionKey)!
      .flatMap(part =>
        ids
          .filter(
            partId =>
              part.packed.has(partId) &&
              !part.prep.collapsedFeatureIds.has(partId) &&
              !part.rows.has(partId),
          )
          .map(partId => ({ run: part, id: partId })),
      )
  }
  const alone = runs.length === 1 && !runs[0]!.prep.cutAtOrigin

  for (const { id, run } of byPackPriority(
    runs,
    pinnedFeatureIds,
    prevYByFeatureId,
  )) {
    if (run.rows.has(id)) {
      continue
    }
    if (run.prep.collapsedFeatureIds.has(id)) {
      run.rows.set(id, 0)
      continue
    }
    // A null top means the stack passed GranularRectLayout's own 10000px
    // `maxHeight`, not the display's slot; `countTruncatedFeatures` owns up
    // to it.
    if (alone) {
      const { left, right, height, lower } = boxOf(run, id)
      const top = layout.addRect(id, left, right, height, lower)
      run.rows.set(id, top ?? OFFSCREEN_Y)
    } else {
      const parts = drawnParts(run, id)
      const boxes = parts.map(part => boxOf(part.run, part.id))
      splitOverlaps(boxes)
      const top = layout.addRectsAtOneTop(boxes)
      for (const part of parts) {
        part.run.rows.set(part.id, top ?? OFFSCREEN_Y)
      }
    }
  }
}

function packGroup(
  members: readonly DecidedRun[],
  inputs: LayoutInputs,
  metrics: RowMetrics,
  prevYByFeatureId?: ReadonlyMap<string, number>,
): PackedGroup {
  // Collapsed mode reserves no labels, so every feature takes row 0 at its own
  // height.
  const group = {
    members,
    rows: new Map(
      members.map(member => [
        member,
        new Map(
          metrics.singleRow
            ? Array.from(member.packed.keys(), id => [id, 0] as const)
            : [],
        ),
      ]),
    ),
  }
  if (!metrics.singleRow) {
    fillRows(group, inputs, metrics, prevYByFeatureId)
  }
  let height = 0
  for (const [{ packed }, rows] of group.rows) {
    for (const [id, y] of rows) {
      if (isPlacedRow(y)) {
        height = Math.max(height, y + packed.get(id)!.height)
      }
    }
  }
  return { ...group, height }
}

/**
 * Packs the runs of the view, left to right, so a name running past its run's
 * end is weighed against what the next one draws there. A group of `prev`,
 * packed under the same inputs, is handed back where its members are the same.
 */
export function packGroups(
  runs: readonly DecidedRun[],
  inputs: LayoutInputs,
  metrics: RowMetrics,
  prevYByFeatureId?: ReadonlyMap<string, number>,
  prev: readonly PackedGroup[] = [],
): PackedGroup[] {
  const prevByFirst = new Map(prev.map(group => [group.members[0]!, group]))
  return touchingRuns(runs).map(members => {
    const before = prevByFirst.get(members[0]!)
    return before?.members.length === members.length &&
      before.members.every((member, i) => member === members[i])
      ? before
      : packGroup(members, inputs, metrics, prevYByFeatureId)
  })
}
