import Plugin from '@jbrowse/core/Plugin'
import { isAbstractMenuManager } from '@jbrowse/core/util'
import CalendarIcon from '@mui/icons-material/CalendarViewDay'

import DiagonalizeSyntenyRpc from './DiagonalizeSyntenyRpc.ts'
import LGVSyntenyDisplayF from './LGVSyntenyDisplay/index.ts'
import LaunchLinearSyntenyViewF from './LaunchLinearSyntenyView.ts'
import { SyntenyDiscoverMates } from './LaunchSyntenyView/SyntenyDiscoverMatesRpc.ts'
import LinearViewMenuItemsF from './LaunchSyntenyView/linearViewMenuItems.ts'
import LinearReadVsRefMenuItemF from './LinearReadVsRef/index.ts'
import LinearSyntenyDisplayF from './LinearSyntenyDisplay/index.ts'
import SyntenyGetCigarMap from './LinearSyntenyRPC/SyntenyGetCigarMap.ts'
import { SyntenyGetFeaturesAndPositions } from './LinearSyntenyRPC/SyntenyGetFeaturesAndPositions.ts'
import SyntenyResolveBlock from './LinearSyntenyRPC/SyntenyResolveBlock.ts'
import SyntenyResolveMatchingRegion from './LinearSyntenyRPC/SyntenyResolveMatchingRegion.ts'
import LinearSyntenyViewF from './LinearSyntenyView/index.ts'
import MultiWayGetFeatures from './MultiWaySyntenyDisplay/MultiWayGetFeatures.ts'
import MultiWayGetLaneGenes from './MultiWaySyntenyDisplay/MultiWayGetLaneGenes.ts'
import MultiWaySyntenyDisplayF from './MultiWaySyntenyDisplay/index.ts'
import SyntenyFeatureWidgetF from './SyntenyFeatureDetail/index.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { AbstractViewContainer } from '@jbrowse/core/util'

export { renderToSvg } from './LinearSyntenyView/svgcomponents/SVGLinearSyntenyView.tsx'
export { syntenyPageSubject } from './LinearSyntenyView/svgcomponents/pageSubject.ts'
export type { LinearSyntenyViewModel } from './LinearSyntenyView/model.ts'
export type { MultiWaySyntenyDisplayModel } from './MultiWaySyntenyDisplay/model.ts'
// For a host drawing its own comparative chrome: the whole stack, one ribbon
// band, or the bare ribbon canvas under a band.
export { SyntenyStack } from './LinearSyntenyView/SyntenyStack.tsx'
export { isLinearSyntenyView } from './LinearSyntenyView/isLinearSyntenyView.ts'
export { SyntenyLevel } from './LinearSyntenyViewHelper/SyntenyLevel.tsx'
export { default as LevelSyntenyCanvas } from './LinearSyntenyViewHelper/LevelSyntenyCanvas.tsx'
// A level, for a host that reaches one off `view.levels` and wants to name what
// it holds — its `linearSyntenyDisplays` and the `RenderingComponent` on each.
// `levels[i]` carries this type on its own now that the view/level/display cycle
// is cut at the display's `view` getter (`parentViewDuck.ts`), so this is a
// convenience rather than the antidote it used to be.
export type { LinearSyntenyViewHelperModel } from './LinearSyntenyViewHelper/stateModelFactory.ts'
// The view object a programmatic caller (jbrowse-img, an embedded host) writes,
// derived from the state model rather than hand-copied.
export type {
  CigarMode,
  LinearSyntenyViewInit,
} from './LinearSyntenyView/types.ts'

export type { LGVSyntenyDisplayStateModel } from './LGVSyntenyDisplay/model.ts'
export type { LinearSyntenyDisplayStateModel } from './LinearSyntenyDisplay/model.ts'

export default class LinearComparativeViewPlugin extends Plugin {
  name = 'LinearComparativeViewPlugin'

  install(pluginManager: PluginManager) {
    LinearSyntenyViewF(pluginManager)
    LinearSyntenyDisplayF(pluginManager)
    SyntenyFeatureWidgetF(pluginManager)
    LGVSyntenyDisplayF(pluginManager)
    MultiWaySyntenyDisplayF(pluginManager)
    LaunchLinearSyntenyViewF(pluginManager)
    LinearViewMenuItemsF(pluginManager)
    LinearReadVsRefMenuItemF(pluginManager)
    pluginManager.addRpcMethod(
      () => new SyntenyGetFeaturesAndPositions(pluginManager),
    )
    pluginManager.addRpcMethod(() => new DiagonalizeSyntenyRpc(pluginManager))
    pluginManager.addRpcMethod(() => new SyntenyDiscoverMates(pluginManager))
    pluginManager.addRpcMethod(() => new SyntenyGetCigarMap(pluginManager))
    pluginManager.addRpcMethod(() => new MultiWayGetFeatures(pluginManager))
    pluginManager.addRpcMethod(() => new MultiWayGetLaneGenes(pluginManager))
    pluginManager.addRpcMethod(
      () => new SyntenyResolveMatchingRegion(pluginManager),
    )
    pluginManager.addRpcMethod(() => new SyntenyResolveBlock(pluginManager))
  }

  configure(pluginManager: PluginManager) {
    if (isAbstractMenuManager(pluginManager.rootModel)) {
      pluginManager.rootModel.appendToMenu('Add', {
        label: 'Linear synteny view',
        icon: CalendarIcon,
        onClick: (session: AbstractViewContainer) => {
          void session.launchView('LinearSyntenyView', {})
        },
      })
    }
  }
}

// Carries this module's extension-point declaration into the emitted `.d.ts`;
// `scripts/check-extension-point-reachability.ts` is the gate, and its header
// is the why.
export type { LaunchLinearSyntenyViewArgs } from './LaunchLinearSyntenyView.ts'
