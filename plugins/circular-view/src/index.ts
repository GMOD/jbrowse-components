import Plugin from '@jbrowse/core/Plugin'
import { isAbstractMenuManager } from '@jbrowse/core/util'
import DataUsageIcon from '@mui/icons-material/DataUsage'

import ChordSyntenyDisplayF from './ChordSyntenyDisplay/index.ts'
import ChordVariantDisplayF from './ChordVariantDisplay/index.ts'
import CircularViewF from './CircularView/index.ts'
import LaunchCircularViewF from './LaunchCircularView/index.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { AbstractViewContainer } from '@jbrowse/core/util'

export type { ChordSyntenyDisplayStateModel } from './ChordSyntenyDisplay/models/stateModelFactory.ts'

export default class CircularViewPlugin extends Plugin {
  name = 'CircularViewPlugin'

  install(pluginManager: PluginManager) {
    CircularViewF(pluginManager)
    LaunchCircularViewF(pluginManager)
    ChordVariantDisplayF(pluginManager)
    ChordSyntenyDisplayF(pluginManager)
  }

  configure(pluginManager: PluginManager) {
    if (isAbstractMenuManager(pluginManager.rootModel)) {
      pluginManager.rootModel.appendToMenu('Add', {
        label: 'Circular view',
        icon: DataUsageIcon,
        onClick: (session: AbstractViewContainer) => {
          void session.launchView('CircularView', {})
        },
      })
    }
  }
}

export {
  type CircularViewModel,
  type CircularViewStateModel,
  type ChordSyntenyDisplaySelf,
  type ExportSvgOptions,
} from './CircularView/model.ts'
export { Slice, type SliceRegion } from './CircularView/slices.ts'
export type { ChordVariantDisplayModel } from './ChordVariantDisplay/models/stateModelFactory.ts'
export {
  type Ring,
  type RingDisplay,
  type RingHostView,
  type RingPassModel,
} from './rings/ringHost.ts'
export { type RingCell, type RingFrame } from './rings/ringMarks.ts'
export { renderToSvg } from './CircularView/svgcomponents/SVGCircularView.tsx'
export type { CircularViewCommands } from './CircularView/types.ts'
export type { FitInput, FitLayout } from './CircularView/fitLayout.ts'
export type { ChordCell, ChordLayerFrame } from './chords/chordMarks.ts'
export type { ChordBackend, ChordPassView } from './chords/chordPass.ts'
export type { AxisSlice, ChordAxis, PolarScale } from './CircularView/slices.ts'
export type { PaintRun } from './chords/ideogramPaint.ts'
export type { PartnerShare } from './chords/partnerShares.ts'
export type {
  ChordHit,
  ChordLayerDisplay,
  PointerTarget,
} from './chords/shapes.ts'

// Carries this module's extension-point declaration into the emitted `.d.ts`;
// `scripts/check-extension-point-reachability.ts` is the gate, and its header
// is the why.
export type { LaunchCircularViewArgs } from './LaunchCircularView/index.ts'
