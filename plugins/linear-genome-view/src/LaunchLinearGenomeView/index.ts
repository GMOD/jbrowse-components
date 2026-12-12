import { isSessionModel } from '@jbrowse/core/util'

import type {
  InitState,
  LinearGenomeViewLaunchProps,
} from '../LinearGenomeView/types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { AbstractViewContainer } from '@jbrowse/core/util'

// Launch args are a view object: every setting written directly on it, the keys
// that need resolving beside the plain view props. Nothing is sorted here — the
// view's own `preProcessSnapshot` partitions the snapshot, which is what makes a
// spec, a `defaultSession` view and an `addView` literal one shape. `assembly`
// is optional: a session holding one assembly supplies it. An optional
// `id` lets a session spec pin the created view's id so another view (e.g. a
// connected MsaView) can reference it via connectedViewId.
export type LaunchLinearGenomeViewArgs = Partial<InitState> &
  LinearGenomeViewLaunchProps & {
    session: AbstractViewContainer
    id?: string
  }

declare module '@jbrowse/core/PluginManager' {
  interface ExtensionPointRegistry {
    'LaunchView-LinearGenomeView': {
      args: LaunchLinearGenomeViewArgs
      result: LaunchLinearGenomeViewArgs
    }
  }
}

export default function LaunchLinearGenomeViewF(pluginManager: PluginManager) {
  /** #extensionPoint LaunchView-LinearGenomeView | async | Programmatically launch a linear genome view */
  pluginManager.addToExtensionPoint('LaunchView-LinearGenomeView', args => {
    const { session, ...spec } = args
    const names = isSessionModel(session) ? session.assemblyNames : []
    const assembly =
      spec.assembly || (names.length === 1 ? names[0] : undefined)
    if (!assembly) {
      throw new Error(
        names.length > 1
          ? `No assembly provided when launching linear genome view, and this session has ${names.length} (${[...names.slice(0, 5), ...(names.length > 5 ? ['…'] : [])].join(', ')}): name one, as "assembly" in a session spec or &assembly= on a link`
          : 'No assembly provided when launching linear genome view',
      )
    }
    session.addView('LinearGenomeView', { ...spec, assembly })
    return args
  })
}
