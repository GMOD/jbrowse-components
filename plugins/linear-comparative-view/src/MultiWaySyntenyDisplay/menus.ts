import { toggleItem, withSubHeader } from '@jbrowse/core/ui/menuItems'
import { makeShowSubMenu } from '@jbrowse/core/ui/showSubMenu'
import { assembleLocStringRaw } from '@jbrowse/core/util'
import { STRAND_FIELD } from '@jbrowse/core/util/categoricalField'
import { openMateLabel } from '@jbrowse/core/util/tracks'
import { legendMenuItems } from '@jbrowse/display-kit/LegendMixin'
import {
  colorByMenuItem,
  colorFieldMenuItems,
} from '@jbrowse/display-kit/colorByMenu'
import {
  moveSectionTo,
  resetOrderItem,
  showHiddenItems,
} from '@jbrowse/display-kit/groupByMenu'
import { FEATURE_NAME_FIELD } from '@jbrowse/plugin-features'
import { colorByMenuItems, opacityMenuItem } from '@jbrowse/synteny-core'
import { treeSidebarShowMenuItems } from '@jbrowse/tree-sidebar'
import SwapVertIcon from '@mui/icons-material/SwapVert'

import { laneGenome } from './copyLane.ts'
import { CLUSTER_FIELD } from './geneColor.ts'
import {
  blockLocString,
  changeLabel,
  changeWindow,
  laneRegion,
} from './laneHeader.ts'
import { flipPinOf, placePinOf } from './lanePins.ts'
import { laneResetLabel } from './laneSelection.ts'

import type { LaneRowsField } from './copyLane.ts'
import type { LanePin, LanePlacePin } from './lanePins.ts'
import type { LaneSelectionModel } from './laneSelection.ts'
import type { Lane } from './laneStack.ts'
import type { LaneChange } from './layoutMultiWay.ts'
import type { LaneLocus } from './multiwayRenderTypes.ts'
import type { MenuItem } from '@jbrowse/core/ui'
import type { ColorPreset } from '@jbrowse/display-kit/colorByMenu'
import type {
  AttributeRange,
  RibbonInterpolation,
  SyntenyColorPaint,
} from '@jbrowse/synteny-core'

export type HeaderLane = Pick<
  Lane,
  'assemblyName' | 'label' | 'isAnchor' | 'frame' | 'canon' | 'contig'
>

export interface LaneHeaderModel {
  rowAssemblies: string[]
  sortableLanes: string[]
  laneField: LaneRowsField
  anchorAssemblyName: string
  treeKeepsApart: (a: string, b: string) => boolean
  moveLanes: (moved: readonly string[]) => void
  hideLane: (assemblyName: string) => void
  anchorLocString: string
  holdsAssembly: (assemblyName: string) => boolean
  canReanchor: boolean
  /** false on a circular view's ring, which has no locus to go to */
  hostNavigates: boolean
  pinsInForce: readonly LanePin[]
  openInNewView: (assemblyName: string, loc: string) => void
  reanchor: (assemblyName: string, loc: string) => void
  zoomTo: (loc: string) => void
  shownChangesOf: (lane: HeaderLane) => readonly LaneChange[]
  pinLane: (
    assemblyName: string,
    pin: Omit<LanePlacePin, 'lane'> | undefined,
  ) => void
  flipLane: (assemblyName: string) => void
  unpinLaneFlip: (assemblyName: string) => void
  lanesFrozen: boolean
  realignLane: (assemblyName: string) => void
  laneGeneAdapters: ReadonlyMap<string, unknown>
  laneTakesFallbackGenes: (assemblyName: string) => boolean
  rowColors: ReadonlyMap<string, string>
  laneKey: (assemblyName: string) => string
  openLaneColorDialog: (assemblyName: string) => void
  setLaneColor: (assemblyName: string, color: string | undefined) => void
}

export interface MultiWayMenuModel extends LaneHeaderModel, LaneSelectionModel {
  laneStack: { lanes: readonly HeaderLane[] }
  laneStructureOrder: readonly string[]
  dataCurrent: boolean
  domain: readonly string[]
  setDomain: (domain: string[]) => void
  setLanePerCopy: (flag: boolean) => void
  rowTree?: string
  showTree: boolean
  setShowTree: (flag: boolean) => void
  showBranchLength: boolean
  setShowBranchLength: (flag: boolean) => void
  treeHasBranchLengths: boolean
  rowNarrowingClears: boolean
  showAllRows: () => void
  setScrollTop: (scrollTop: number) => void
  hiddenLanes: readonly string[]
  showHiddenLanes: () => void
  openLaneSelection: () => void
  ribbonColorField: string | undefined
  setRibbonColorField: (field: string | undefined) => void
  openRibbonSolidColorDialog: () => void
  ribbonColorAttributes: readonly string[]
  ribbonAttributeRanges: Record<string, AttributeRange>
  ribbonPaint: SyntenyColorPaint
  hideUnlabelled: boolean
  setHideUnlabelled: (flag: boolean) => void
  showLaneTicks: boolean
  setShowLaneTicks: (flag: boolean) => void
  offscreenDrawn: boolean
  setOffscreenDrawn: (flag: boolean) => void
  showGeneLabels: boolean
  setShowGeneLabels: (flag: boolean) => void
  inlineLaneNames: boolean
  setInlineLaneNames: (flag: boolean) => void
  interpolate: RibbonInterpolation
  setInterpolate: (interpolate: RibbonInterpolation) => void
  showLegend: boolean
  setShowLegend: (flag: boolean) => void
  hasLegendKey: boolean
  geneColorField: string | undefined
  colorByField: (field: string) => void
  geneSolidColor: string | undefined
  pickDefaultColor: () => void
  pickSolidColor: () => void
  setLanesFrozen: (flag: boolean) => void
  opacityLevel: number
  defaultOpacity: number
  setOpacity: (value: number) => void
}

export function laneHeaderMenuItems(
  model: LaneHeaderModel,
  lane: HeaderLane,
): MenuItem[] {
  const name = lane.assemblyName
  if (lane.isAnchor) {
    return [
      ...(model.laneField === 'refName' ? laneMoveItems(model, name) : []),
      {
        label: `Open ${lane.label} in a new view`,
        onClick: () => {
          model.openInNewView(name, model.anchorLocString)
        },
      },
      ...laneColorMenuItems(model, name),
    ]
  }
  const region = laneRegion(lane)
  const loc =
    region && assembleLocStringRaw({ ...region, reversed: lane.frame?.flipped })
  const spanned = lane.frame?.span !== undefined
  return [
    ...laneMoveItems(model, name),
    {
      label: 'Hide lane',
      disabled: model.rowAssemblies.length < 2,
      keepMenuOpen: true,
      onClick: () => {
        model.hideLane(name)
      },
    },
    ...mateLaneGoItems(model, lane, loc, {
      open: openMateLabel(lane.label),
      reanchor: `Re-anchor on ${lane.label}`,
    }),
    ...laneChangeMenuItems(model, lane),
    // a span places the lane, so nothing a pin, flip or re-align does moves it
    ...(spanned ? [] : laneContigMenuItems(model, lane)),
    ...(spanned ? [] : laneFlipMenuItems(model, lane)),
    ...laneColorMenuItems(model, name),
    ...(model.lanesFrozen && !spanned
      ? [
          {
            label: 'Re-align lane',
            onClick: () => {
              model.realignLane(name)
            },
          },
        ]
      : []),
    ...(model.laneGeneAdapters.has(name) || !model.laneTakesFallbackGenes(name)
      ? []
      : [
          {
            label: 'No gene track for this genome',
            disabled: true,
            onClick: () => {},
          },
        ]),
  ]
}

/**
 * Move up and Move down, writing `rows.sort`: past the anchor where copy lanes
 * stack it among them, and among the mate lanes below it otherwise. A lane the
 * window places nothing of stacks at the foot whatever `rows.sort` says, and
 * one the tree does not name below those it does
 */
function laneMoveItems(model: LaneHeaderModel, name: string): MenuItem[] {
  const order = model.sortableLanes
  const i = order.indexOf(name)
  const write = (to: number) => {
    model.moveLanes(moveSectionTo(order, name, to))
  }
  const stuck = (to: number) => {
    const past = order[to]
    return i < 0 || past === undefined || model.treeKeepsApart(name, past)
  }
  return [
    {
      label: 'Move up',
      disabled: stuck(i - 1),
      keepMenuOpen: true,
      onClick: () => {
        write(i - 1)
      },
    },
    {
      label: 'Move down',
      disabled: stuck(i + 1),
      keepMenuOpen: true,
      onClick: () => {
        write(i + 1)
      },
    },
  ]
}

/** Color... pins the lane's `rows.colors` entry, and a pin can be cleared */
function laneColorMenuItems(
  model: LaneHeaderModel,
  assemblyName: string,
): MenuItem[] {
  return [
    {
      label: 'Color...',
      onClick: () => {
        model.openLaneColorDialog(assemblyName)
      },
    },
    ...(model.rowColors.has(model.laneKey(assemblyName))
      ? [
          {
            label: 'Clear lane color',
            onClick: () => {
              model.setLaneColor(assemblyName, undefined)
            },
          },
        ]
      : []),
  ]
}

/** the changes the lane's header chip names, each zooming the anchor to it */
function laneChangeMenuItems(
  model: LaneHeaderModel,
  lane: HeaderLane,
): MenuItem[] {
  const changes = model.hostNavigates ? model.shownChangesOf(lane) : []
  return changes.length
    ? [
        {
          label: 'Go to',
          subMenu: changes.map(change => ({
            label: changeLabel(change),
            onClick: () => {
              model.zoomTo(assembleLocStringRaw(changeWindow(change)))
            },
          })),
        },
      ]
    : []
}

/** a lane glyph's right-click menu: go to where it sits on its own genome */
export function laneLocusMenuItems(
  model: LaneHeaderModel,
  lane: HeaderLane,
  { refName, start, end, name }: LaneLocus,
): MenuItem[] {
  const loc = assembleLocStringRaw({
    refName,
    start,
    end,
    reversed: lane.frame?.flipped,
  })
  if (lane.isAnchor) {
    return [
      {
        label: `Zoom to ${name}`,
        onClick: () => {
          model.zoomTo(loc)
        },
      },
    ]
  }
  return mateLaneGoItems(model, lane, loc, {
    open: `Open ${lane.label} at ${name}`,
    reanchor: `Re-anchor on ${lane.label} at ${name}`,
  })
}

/**
 * A mate lane's Open in a new view and Re-anchor rows at `loc`, shown only
 * with a locus to go to and the assembly in the session to open
 */
function mateLaneGoItems(
  model: LaneHeaderModel,
  lane: HeaderLane,
  loc: string | undefined,
  labels: { open: string; reanchor: string },
): MenuItem[] {
  const name = lane.assemblyName
  return loc !== undefined && model.holdsAssembly(name)
    ? [
        {
          label: labels.open,
          onClick: () => {
            model.openInNewView(name, loc)
          },
        },
        ...(model.canReanchor
          ? [
              {
                label: labels.reanchor,
                onClick: () => {
                  model.reanchor(name, loc)
                },
              },
            ]
          : []),
      ]
    : []
}

function laneContigMenuItems(
  model: LaneHeaderModel,
  lane: HeaderLane,
): MenuItem[] {
  const name = lane.assemblyName
  const pinned = placePinOf(model.pinsInForce, name)
  const frame = lane.frame
  return [
    ...(frame?.alsoOn ?? []).map(refName => ({
      label: `Show ${lane.canon(refName)} in this lane`,
      onClick: () => {
        model.pinLane(name, { refName })
      },
    })),
    ...(frame?.alsoAt ?? []).map(block => ({
      label: `Show ${blockLocString(lane, frame!.refName, block)} in this lane`,
      onClick: () => {
        model.pinLane(name, {
          refName: frame!.refName,
          at: (block.start + block.end) / 2,
        })
      },
    })),
    ...(pinned === undefined
      ? []
      : [
          {
            label: `Unpin ${lane.canon(pinned.refName)}`,
            onClick: () => {
              model.pinLane(name, undefined)
            },
          },
        ]),
  ]
}

function laneFlipMenuItems(
  model: LaneHeaderModel,
  lane: HeaderLane,
): MenuItem[] {
  const name = lane.assemblyName
  const pin = flipPinOf(model.pinsInForce, name)
  return [
    ...(lane.frame === undefined
      ? []
      : [
          {
            label: 'Horizontally flip lane',
            onClick: () => {
              model.flipLane(name)
            },
          },
        ]),
    ...(pin === undefined
      ? []
      : [
          {
            label: `Unpin orientation on ${lane.canon(pin.refName)}`,
            onClick: () => {
              model.unpinLaneFlip(name)
            },
          },
        ]),
  ]
}

export function showSubMenuItems(model: MultiWayMenuModel): MenuItem[] {
  return [
    ...treeSidebarShowMenuItems(model),
    toggleItem('Show lane ticks', model.showLaneTicks, model.setShowLaneTicks),
    toggleItem(
      'Show off-screen mates',
      model.offscreenDrawn,
      model.setOffscreenDrawn,
      {
        helpText:
          "Marks on a lane's edge for what it matches out of view. A gene's other match is grey, and a click moves the lane there. An alignment's other end has its ribbon color, where ribbons are colored by category. Hover a mark for where it is.",
      },
    ),
    toggleItem(
      'Show gene labels',
      model.showGeneLabels,
      model.setShowGeneLabels,
    ),
    toggleItem(
      'Show lane names on the gene row',
      model.inlineLaneNames,
      model.setInlineLaneNames,
    ),
    toggleItem('Show curved lines', model.interpolate === 'bump', v => {
      model.setInterpolate(v ? 'bump' : 'linear')
    }),
    ...showHiddenItems(model.hiddenLanes.length, 'lane', () => {
      model.showHiddenLanes()
    }),
    ...legendMenuItems(model),
  ]
}

const GENE_COLOR_FIELDS = [
  {
    field: CLUSTER_FIELD,
    label: 'Ortholog group',
  },
  { field: FEATURE_NAME_FIELD, label: 'Name' },
  { field: STRAND_FIELD, label: 'Strand' },
]

export function geneColorMenuItems(model: MultiWayMenuModel): MenuItem[] {
  const painted = model.geneColorField
  const fields =
    painted === undefined || GENE_COLOR_FIELDS.some(p => p.field === painted)
      ? GENE_COLOR_FIELDS
      : [...GENE_COLOR_FIELDS, { field: painted, label: painted }]
  return colorFieldMenuItems(
    {
      colorByMode:
        painted !== undefined
          ? 'attribute'
          : model.geneSolidColor === undefined
            ? 'default'
            : 'solid',
      pickDefaultColor: model.pickDefaultColor,
      pickSolidColor: model.pickSolidColor,
      colorByField: model.colorByField,
      setShowLegend: model.setShowLegend,
    },
    fields.map((preset): ColorPreset => ({
      ...preset,
      checked: preset.field === painted,
    })),
  )
}

export function ribbonColorMenuItems(model: MultiWayMenuModel): MenuItem[] {
  return colorByMenuItems({
    field: model.ribbonColorField,
    structuralFields: ['strand'],
    attributes: model.ribbonColorAttributes,
    attributeRanges: model.ribbonAttributeRanges,
    paint: model.ribbonPaint,
    surface: 'lanes',
    hideUnlabelled: model.hideUnlabelled,
    setColorField: model.setRibbonColorField,
    setHideUnlabelled: model.setHideUnlabelled,
    solidColor: {
      checked: model.ribbonColorField === undefined,
      pick: () => {
        model.openRibbonSolidColorDialog()
      },
    },
  })
}

function laneSelectionMenuItems(model: MultiWayMenuModel): MenuItem[] {
  return [
    ...(model.laneUniverse.length > 1 || model.laneChoice.length > 0
      ? [
          {
            label: 'Choose lanes...',
            onClick: () => {
              model.openLaneSelection()
            },
          },
        ]
      : []),
    ...(model.laneChoice.length > 0
      ? [
          {
            label: laneResetLabel(model),
            onClick: () => {
              model.setSelectedLanes(undefined)
            },
          },
        ]
      : []),
  ]
}

/**
 * The `rows.sort` "Order lanes by structure" writes: the drawn genomes in
 * structure order, then the entries naming a genome not drawn
 */
function structureSort(model: MultiWayMenuModel) {
  const order = model.laneStructureOrder
  const placed = new Set(order.map(model.laneKey))
  const anchor = model.laneKey(model.anchorAssemblyName)
  return [
    ...order,
    ...model.domain.filter(
      name =>
        model.laneKey(name) !== anchor &&
        !placed.has(model.laneKey(laneGenome(name))),
    ),
  ]
}

export function lanesMenuItem(model: MultiWayMenuModel) {
  const subMenu: MenuItem[] = [
    ...laneSelectionMenuItems(model),
    ...(model.laneStructureOrder.length > 2
      ? [
          {
            label: 'Order lanes by structure',
            disabled: !model.dataCurrent,
            onClick: () => {
              model.setDomain(structureSort(model))
            },
          },
        ]
      : []),
    ...(model.domain.length > 0 ? [resetOrderItem(model, 'lane')] : []),
    toggleItem(
      'One lane per copy',
      model.laneField === 'refName',
      model.setLanePerCopy,
      {
        helpText:
          "A lane for each contig holding a copy of the window, such as a polyploid's homoeologs, each read against the anchor.",
      },
    ),
    // Freeze lanes stays by Colin's call (2026-11-03): a menu review may tidy
    // this row but not cut it.
    toggleItem('Freeze lanes', model.lanesFrozen, model.setLanesFrozen, {
      helpText:
        'The lanes unfreeze once the view leaves the window they froze on.',
    }),
    ...withSubHeader(
      'Lane menus',
      model.laneStack.lanes.map(lane => ({
        label: lane.label,
        subMenu: laneHeaderMenuItems(model, lane),
      })),
    ),
  ]
  return { label: 'Lanes', icon: SwapVertIcon, subMenu }
}

export function multiWayTrackMenuItems(model: MultiWayMenuModel): MenuItem[] {
  return [
    colorByMenuItem({
      blocks: [
        { header: 'Genes', rows: geneColorMenuItems(model) },
        { header: 'Ribbons', rows: ribbonColorMenuItems(model) },
      ],
    }),
    opacityMenuItem({
      opacityLevel: model.opacityLevel,
      defaultOpacity: model.defaultOpacity,
      setOpacity: model.setOpacity,
    }),
    ...makeShowSubMenu(showSubMenuItems(model)),
    lanesMenuItem(model),
  ]
}
