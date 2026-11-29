import { makeSizeSubMenu } from '@jbrowse/core/ui'
import {
  checkboxItem,
  radioItems,
  toggleItem,
  withSubHeader,
} from '@jbrowse/core/ui/menuItems'
import PolylineIcon from '@mui/icons-material/Polyline'

import { READ_CONNECTIONS_MARK_LABELS } from '../constants.ts'

import type {
  AlignmentsUnit,
  ReadConnectionsMode,
  ReadConnectionsPlacement,
} from '../constants.ts'
import type { MenuItem } from '@jbrowse/core/ui'

interface ReadConnectionsModel {
  unit: AlignmentsUnit
  setUnit: (unit: AlignmentsUnit) => void
  drawnReadConnections: ReadConnectionsMode
  setDrawnReadConnections: (mode: ReadConnectionsMode) => void
  showOrdinaryPairs: boolean
  setShowOrdinaryPairs: (show?: boolean) => void
  showConnectors: boolean
  setShowConnectors: (flag: boolean) => void
}

interface ReadConnectionsBandModel {
  drawnReadConnections: ReadConnectionsMode
  readConnectionsPlacement: ReadConnectionsPlacement
  setReadConnectionsPlacement: (placement: ReadConnectionsPlacement) => void
  readConnectionsStrokeWidth: number
  setReadConnectionsStrokeWidth: (width?: number) => void
}

// The width a one-read connection strokes at under the default
// `encoding.strokeWidth` scale, for the is-default marker.
const DEFAULT_READ_CONNECTIONS_STROKE_WIDTH = 1

const PLACEMENT_OPTIONS: { value: ReadConnectionsPlacement; label: string }[] =
  [
    { value: 'overlay', label: 'Over coverage' },
    { value: 'above', label: 'Above coverage' },
    { value: 'below', label: 'Below coverage' },
  ]

const CONNECTION_BAND_OPTIONS: { value: ReadConnectionsMode; label: string }[] =
  [
    { value: 'off', label: 'None' },
    { value: 'link', label: READ_CONNECTIONS_MARK_LABELS.link },
    { value: 'rule', label: READ_CONNECTIONS_MARK_LABELS.rule },
  ]

export const CONNECTION_BAND_LABEL = 'Connection band'

// Per-read arcs and the read cloud share one band, so they are radios under
// their own sub-header. The connection filters live in the "More filters..."
// dialog and the band's placement and line width in "Advanced".
export function getReadConnectionsMenuItem(model: ReadConnectionsModel) {
  const linked = model.unit === 'chain'
  const subMenu: MenuItem[] = [
    checkboxItem('View as pairs/link supplementary alignments', linked, () => {
      model.setUnit(linked ? 'read' : 'chain')
    }),
    ...(linked
      ? []
      : [
          toggleItem('Pileup connectors', model.showConnectors, flag => {
            model.setShowConnectors(flag)
          }),
        ]),
    ...(model.drawnReadConnections === 'off'
      ? []
      : [
          toggleItem('Ordinary pairs', model.showOrdinaryPairs, show => {
            model.setShowOrdinaryPairs(show)
          }),
        ]),
    ...withSubHeader(
      CONNECTION_BAND_LABEL,
      radioItems(CONNECTION_BAND_OPTIONS, model.drawnReadConnections, mode => {
        model.setDrawnReadConnections(mode)
      }),
    ),
  ]
  return {
    label: 'Read connections',
    icon: PolylineIcon,
    type: 'subMenu' as const,
    subMenu,
  }
}

/** The band's layout rows, for "Advanced", while arcs or the read cloud draw. */
export function getReadConnectionsBandItems(
  model: ReadConnectionsBandModel,
): MenuItem[] {
  if (model.drawnReadConnections === 'off') {
    return []
  }
  return [
    {
      label: 'Read connections placement',
      type: 'subMenu' as const,
      subMenu: radioItems(
        PLACEMENT_OPTIONS,
        model.readConnectionsPlacement,
        placement => {
          model.setReadConnectionsPlacement(placement)
        },
      ),
    },
    makeSizeSubMenu({
      label: 'Read connections line width',
      title: 'Read connections line width',
      // Half-px steps because 1.5 is a real width on a retina display.
      scale: 'linear',
      min: 1,
      max: 5,
      step: 0.5,
      unit: 'px',
      getValue: () => model.readConnectionsStrokeWidth,
      isDefault:
        model.readConnectionsStrokeWidth ===
        DEFAULT_READ_CONNECTIONS_STROKE_WIDTH,
      onChange: width => {
        model.setReadConnectionsStrokeWidth(width)
      },
      onReset: () => {
        model.setReadConnectionsStrokeWidth()
      },
    }),
  ]
}
