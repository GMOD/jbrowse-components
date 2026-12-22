import type AssemblyManager from '../../assemblyManager/index.ts'
import type { PaletteHost, RpcHost } from './services.ts'

// The assembly manager is the one service whose type is application-sized: it
// reads assembly configs, so naming it puts the configuration
// schemas and the plugin manager in the caller's type graph no matter how
// little of it the caller uses. It sits here rather than in `./services.ts` so
// that the notification, dialog and RPC slices next door stay cheap to name.

export type { AssemblyManager }

export interface AssemblyHost {
  assemblyManager: AssemblyManager
  /**
   * the assemblies this host offers, which is not the same set the manager can
   * resolve: an assembly reachable through a track's config is not one a picker
   * should list.
   */
  assemblyNames: string[]
}

/** what a display needs of its host in order to draw a region */
export interface RenderingServices extends AssemblyHost, RpcHost, PaletteHost {}
