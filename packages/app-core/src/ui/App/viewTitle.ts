import { getEnv } from '@jbrowse/core/util'

import type { AbstractSessionModel } from '@jbrowse/core/util'

interface TitledView {
  type: string
  displayName?: string
  fileName?: string
  assemblyNames?: string[]
  minimized?: boolean
  initialized?: boolean
  showImportForm?: boolean
  error?: unknown
}

/**
 * The view's own name, the file it loaded, its assemblies', or else its type's.
 * An emptied name counts as unset, so clearing the title in the header puts the
 * derived one back. A view still resolving its assembly reads blank rather than
 * its type's name for the moment before its own arrives.
 */
export function viewName(view: TitledView, session: AbstractSessionModel) {
  // assemblyNames is [] (not undefined) for a view with no displayed regions
  // yet, so fall back on emptiness rather than nullishness
  const assemblyNames = view.assemblyNames ?? []
  const launching =
    view.initialized === false && !view.showImportForm && !view.error
  return (
    view.displayName ||
    view.fileName ||
    (assemblyNames.length
      ? assemblyNames
          .map(r => session.assemblyManager.getDisplayName(r))
          .join(', ')
      : launching
        ? ''
        : getEnv(session).pluginManager.getViewType(view.type).displayName)
  )
}

export function viewTitle(view: TitledView, session: AbstractSessionModel) {
  const name = viewName(view, session)
  return view.minimized ? `${name} (minimized)` : name
}
