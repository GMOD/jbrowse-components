import { lazy } from 'react'

import { interbaseIndicatorsMenuItem } from '@jbrowse/alignments-core/coverageMenuItems'
import {
  makeRadioSubMenu,
  toggleItem,
  withHint,
} from '@jbrowse/core/ui/menuItems'
import { makeShowSubMenu } from '@jbrowse/core/ui/showSubMenu'
import { getDialogHost } from '@jbrowse/core/util'
import { legendMenuItems } from '@jbrowse/display-kit/LegendMixin'
import {
  colorByMenuItem,
  colorSchemeMenuItem,
  solidColorItem,
} from '@jbrowse/display-kit/colorByMenu'
import {
  rowOrderMenuItems,
  showRowLabelsMenuItem,
  treeSidebarShowMenuItems,
} from '@jbrowse/tree-sidebar'

import { CONSERVATION_UNIT_OPTIONS } from './conservationUnits.ts'
import {
  MAF_BASES_FIELDS,
  MAF_BASES_FIELD_LABELS,
  MAF_COLOR_FIELDS,
  MAF_COLOR_FIELD_LABELS,
} from './rowPlan.ts'

import type { MafRegionData } from '../LinearMafRenderer/mafRenderingBackendTypes.ts'
import type { MafFramesProblem, MafRow } from '../types.ts'
import type { ConservationUnit } from './conservationUnits.ts'
import type {
  MafBasesField,
  MafColorField,
  MafYField,
  RowPlan,
} from './rowPlan.ts'
import type { MafClusterSelf } from './runMafClustering.ts'
import type { CoverageMenuModel } from '@jbrowse/alignments-core/coverageMenuItems'
import type { MenuItem } from '@jbrowse/core/ui'
import type { ColorSchemeName } from '@jbrowse/core/util/colorSchemes'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'
import type { RowOrderModel } from '@jbrowse/tree-sidebar'

const MafClusterDialog = lazy(() => import('./components/MafClusterDialog.tsx'))

// At base level a one-base identity is a match call, so the bases draw instead.
const ZOOM_OUT_FOR_IDENTITY = 'zoom out past base level'

// Both bands need the per-base alignment, which the summary tier does not read.
// The tick keeps the user's choice and this hint says why nothing draws.
export const ZOOM_IN_FOR_BAND = 'zoom in past the summary tier'

export const FRAMES_TOO_LARGE = 'too much frame data here, zoom in'

/**
 * A row whose action the summary tier took away keeps its place and says why it
 * cannot act.
 */
export function zoomGatedItem(item: MenuItem, hint: string | undefined) {
  return hint ? { ...item, disabled: true, disabledHelpText: hint } : item
}

interface MafMenuSelf
  extends IStateTreeNode, MafClusterSelf, RowOrderModel, CoverageMenuModel {
  hasLegendKey: boolean
  showLegend: boolean
  setShowLegend: (arg: boolean) => void
  showTree: boolean
  showRowLabels: boolean
  setShowRowLabels: (arg: boolean) => void
  showBranchLength: boolean
  treeHasBranchLengths: boolean
  showInterbase: boolean
  setShowInterbase: (f: boolean) => void
  showAlignments: boolean
  showConservation: boolean
  showReferenceRow: boolean
  referenceSampleId: string | undefined
  rpcDataMap: ReadonlyMap<number, MafRegionData>
  // Not settings: states in which a tick is correct yet inert (summary tier,
  // base-level zoom, a frames read that came to nothing). Read only to say so.
  coarseTierActive: boolean
  zoomedToBaseLevel: boolean
  framesProblems: MafFramesProblem[]
  conservationUnit: ConservationUnit
  showFrames: boolean
  showInversions: boolean
  framesAdapterConfig: Record<string, unknown> | undefined
  colorField: MafColorField | undefined
  colorValue: string | undefined
  colorByField: (field: MafColorField) => void
  pickDefaultColor: () => void
  pickSolidColor: () => void
  basesField: MafBasesField | undefined
  setBasesField: (field: MafBasesField | undefined) => void
  showMismatches: boolean
  setShowMismatches: (f: boolean) => void
  rowPlan: RowPlan
  yField: MafYField | undefined
  setYField: (field: MafYField | undefined) => void
  colorScheme: ColorSchemeName | undefined
  setColorScheme: (scheme: ColorSchemeName) => void
  arrangedRows: MafRow[]
  drawnRows: MafRow[]
  rowsReported: boolean
  setShowTree: (f: boolean) => void
  setShowBranchLength: (f: boolean) => void
  setShowCoverage: (f: boolean) => void
  setShowAlignments: (f: boolean) => void
  setShowConservation: (f: boolean) => void
  setShowReferenceRow: (f: boolean) => void
  setConservationUnit: (m: ConservationUnit) => void
  setShowFrames: (f: boolean) => void
  setShowInversions: (f: boolean) => void
  rowFocus?: readonly string[]
  setRowFocus: (names?: readonly string[]) => void
  setScrollTop: (scrollTop: number) => void
  rowNarrowingClears: boolean
  showAllRows: () => void
  // `rowOrderMenuItems` gates its reset on the first and calls the second.
  rowArrangementIsCustom: boolean
  resetRowArrangement: () => void
}

function framesHint({ framesProblems }: MafMenuSelf) {
  const [problem] = framesProblems
  return (
    problem &&
    (problem.kind === 'tooLarge'
      ? FRAMES_TOO_LARGE
      : 'the frames file could not be read')
  )
}

function frameMenuItems(self: MafMenuSelf): MenuItem[] {
  return self.framesAdapterConfig
    ? [
        toggleItem(
          withHint('Show CDS frames', framesHint(self)),
          self.showFrames,
          f => {
            self.setShowFrames(f)
          },
        ),
      ]
    : []
}

function radio(label: string, checked: boolean, onClick: () => void) {
  return { label, type: 'radio' as const, checked, onClick }
}

/**
 * Color by: what fills the rows, `encoding.color`, then the per-position
 * layer drawn over it, `alignments.bases`, as alignments' Color by offers
 * the read fill and its per-base coloring.
 */
function colorMenuItem(self: MafMenuSelf): MenuItem {
  const constant = self.colorValue !== undefined
  const fieldHint = (field: MafColorField) =>
    self.coarseTierActive
      ? ZOOM_IN_FOR_BAND
      : field === 'identity' && self.zoomedToBaseLevel
        ? ZOOM_OUT_FOR_IDENTITY
        : undefined
  return colorByMenuItem({
    blocks: [
      {
        rows: [
          radio('Default', self.colorField === undefined && !constant, () => {
            self.pickDefaultColor()
          }),
          ...MAF_COLOR_FIELDS.map(field =>
            radio(
              withHint(MAF_COLOR_FIELD_LABELS[field], fieldHint(field)),
              self.colorField === field,
              () => {
                self.setShowLegend(true)
                self.colorByField(field)
              },
            ),
          ),
          solidColorItem(self.colorField === undefined && constant, () => {
            self.pickSolidColor()
          }),
        ],
      },
      {
        header: 'Per-base coloring',
        rows: [
          radio('None', self.basesField === undefined, () => {
            self.setBasesField(undefined)
          }),
          ...MAF_BASES_FIELDS.filter(
            field => field !== 'codon' || !!self.framesAdapterConfig,
          ).map(field =>
            radio(
              withHint(MAF_BASES_FIELD_LABELS[field], basesHint(self, field)),
              self.basesField === field,
              () => {
                self.setBasesField(field)
              },
            ),
          ),
        ],
      },
    ],
    additional: [
      ...(self.colorField === 'identity' ? [colorSchemeMenuItem(self)] : []),
    ],
  })
}

/** Why no cells draw for a per-base layer at this zoom or plot. */
function cellsHint(self: MafMenuSelf) {
  return self.coarseTierActive
    ? ZOOM_IN_FOR_BAND
    : self.rowPlan.mark === 'bar'
      ? 'the identity bar plot draws bars, not cells'
      : undefined
}

/** Why ticked mismatches draw nothing at this zoom, plot or layer. */
function mismatchesHint(self: MafMenuSelf) {
  return (
    cellsHint(self) ??
    (self.rowPlan.bases
      ? 'the per-base coloring draws in their place'
      : undefined)
  )
}

/** Why ticking "Show reference row" adds none: blocks landed naming no row. */
function referenceRowHint(self: MafMenuSelf) {
  return self.referenceSampleId === undefined &&
    [...self.rpcDataMap.values()].some(region => region.blocks.length > 0)
    ? 'the samples list leaves the reference out'
    : undefined
}

/** Why a ticked per-position layer draws nothing at this zoom or plot. */
function basesHint(self: MafMenuSelf, field: MafBasesField) {
  return (
    cellsHint(self) ??
    (field === 'codon' && !self.zoomedToBaseLevel
      ? 'zoom in to base level'
      : undefined)
  )
}

function conservationResolutionMenuItems(self: MafMenuSelf): MenuItem[] {
  return self.framesAdapterConfig
    ? [
        makeRadioSubMenu({
          label: 'Conservation resolution',
          value: self.conservationUnit,
          onChange: m => {
            self.setConservationUnit(m)
          },
          options: CONSERVATION_UNIT_OPTIONS,
        }),
      ]
    : []
}

function plotTypeMenuItem(self: MafMenuSelf): MenuItem {
  return makeRadioSubMenu({
    label: withHint(
      'Plot type',
      self.yField && self.rowPlan.mark === 'rect'
        ? self.coarseTierActive
          ? ZOOM_IN_FOR_BAND
          : ZOOM_OUT_FOR_IDENTITY
        : undefined,
    ),
    value: self.yField ?? 'cells',
    onChange: plot => {
      self.setYField(plot === 'cells' ? undefined : plot)
    },
    options: [
      ['cells', 'Cells'],
      ['identity', 'Identity bar plot'],
    ] as const,
  })
}

function showMenuItems(self: MafMenuSelf): MenuItem[] {
  return [
    ...treeSidebarShowMenuItems(self),
    showRowLabelsMenuItem(self),
    toggleItem(
      withHint(
        'Show coverage',
        self.coarseTierActive ? ZOOM_IN_FOR_BAND : undefined,
      ),
      self.showCoverage,
      f => {
        self.setShowCoverage(f)
      },
    ),
    interbaseIndicatorsMenuItem(self),
    toggleItem('Show alignments', self.showAlignments, f => {
      self.setShowAlignments(f)
    }),
    toggleItem(
      withHint('Show mismatches', mismatchesHint(self)),
      self.showMismatches,
      f => {
        self.setShowMismatches(f)
      },
    ),
    toggleItem(
      withHint('Show reference row', referenceRowHint(self)),
      self.showReferenceRow,
      f => {
        self.setShowReferenceRow(f)
      },
    ),
    toggleItem(
      withHint(
        'Show conservation',
        self.coarseTierActive ? ZOOM_IN_FOR_BAND : undefined,
      ),
      self.showConservation,
      f => {
        self.setShowConservation(f)
      },
    ),
    toggleItem(
      withHint(
        'Show inversions (strand flips)',
        self.coarseTierActive ? ZOOM_IN_FOR_BAND : undefined,
      ),
      self.showInversions,
      f => {
        self.setShowInversions(f)
      },
    ),
    ...frameMenuItems(self),
    // Only where a key exists: a constant fill and the bases key nothing.
    ...legendMenuItems(self),
  ]
}

export function buildMafTrackMenuItems(self: MafMenuSelf): MenuItem[] {
  return [
    plotTypeMenuItem(self),
    colorMenuItem(self),
    ...conservationResolutionMenuItems(self),
    ...makeShowSubMenu(showMenuItems(self)),
    ...rowOrderMenuItems(self, {
      ready: !!self.arrangedRows.length,
      cluster: {
        runItem: {
          label: 'Cluster rows by identity...',
          // `drawnRows` is the post-filter list, so one row is as often a clade
          // focused to one species as a track still loading.
          disabled: !self.rowsReported,
          disabledHelpText: 'No rows loaded yet',
          onClick: () => {
            getDialogHost(self).queueDialog(handleClose => [
              MafClusterDialog,
              { model: self, handleClose },
            ])
          },
        },
        rowCount: self.drawnRows.length,
      },
    }),
  ]
}
