import type { TrackConfigModel } from '../pluggableElementTypes/models/baseTrackConfig.ts'
import type { AbstractSessionModel } from '../util/types/index.ts'

// #region aboutPanelProps
export interface AboutPanelProps {
  session: AbstractSessionModel
  /** the track's config, hydrated by the dialog before any panel sees it */
  config: TrackConfigModel
}
// #endregion

// #region aboutRegistry
declare module '@jbrowse/core/PluginManager' {
  interface ExtensionPointRegistry {
    'Core-extraAboutPanel': ComponentList<AboutPanelProps>
    // fired via PluggableComponent's `name` prop, so there is no string-literal
    // call site and the docs tag lives here at the contract
    /** #extensionPoint Core-replaceAbout | sync | Replace or wrap a track's About dialog body */
    'Core-replaceAbout': ComponentSlot<AboutPanelProps>
  }
}
// #endregion
