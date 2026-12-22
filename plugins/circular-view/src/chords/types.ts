import type { ChordCell } from './chordMarks.ts'
import type { ChordStage } from './chordStage.ts'
import type { ChordLayerDisplay, Shape } from './shapes.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { TooLargeSource } from '@jbrowse/display-kit/chromeOverlaySlots'
import type { DisplayStatusPhase } from '@jbrowse/render-core/displayPhase'

/** Where on the circle a chord display's message stands, as the view answers. */
export interface MessageHost {
  offsetRadians: number
  messageRoomPx: number
  messageAt: (widthPx: number) => [number, number]
}

// what `ChordDisplayFrame` reads: the lifecycle, and the two circle-sized
// things its error and loading states are drawn against. Kept structural
// (rather than an Instance of one display's state model) so any display drawing
// into the circle can satisfy it, and so the SVG-export path and the tests can
// hand these components a plain object
export interface ChordDisplayFrameModel extends TooLargeSource {
  id: string
  trackName: string
  error: unknown
  displayError: unknown
  statusMessage?: string
  statusProgress?: number
  view: MessageHost & {
    chordDisplays: readonly { id: string; displayPhase: DisplayStatusPhase }[]
    chordPass: { drew: (cell: ChordCell) => boolean; renderError: unknown }
  }
  chordCell: ChordCell | undefined
  ready: boolean
  displayPhase: DisplayStatusPhase
  svgReady: boolean
  configuration: AnyConfigurationModel
  radiusPx: number
  regionTooLarge: boolean
  openErrorDialog: () => void
  reload: () => void
}

// What the chord and ribbon displays both answer. The canvas draws their lanes
// through `chordCell`; the SVG side draws the hovered and selected shapes over
// it, and the export draws every shape
export interface ShapeDisplayModel
  extends ChordDisplayFrameModel, ChordLayerDisplay {
  drawnCount: number
  selectedFeatureId: string | undefined
  hoveredFeatureId: string | undefined
  /** the drawn records whose shapes dim, undefined while none do */
  dimmedFeatureIds?: ReadonlySet<string>
  figureStage: ChordStage
  stageAt: (radiusPx: number) => ChordStage
  shapeAlpha: number
  shapesAt: (stage: ChordStage) => readonly Shape[]
  shapesTestId: string
  shapeFor: (featureId: string) => Shape | undefined
}
