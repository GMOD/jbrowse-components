import type { BaseAssemblyConfigModel } from '@jbrowse/core/assemblyManager'
import type { AbstractSessionModel } from '@jbrowse/core/util'

export interface AssemblyManagerSession extends AbstractSessionModel {
  sessionAssemblies: BaseAssemblyConfigModel[]
  takenAssemblyNames: string[]
  addAssembly(conf: Record<string, unknown>): void
  publishTrackConf(conf: { trackId: string; type: string }): unknown
  removeAssembly(name: string): void
  canEditAssembly(name: string): boolean
}
