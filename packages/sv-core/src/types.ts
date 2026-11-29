import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

export interface BreakpointSplitView {
  views: LinearGenomeViewModel[]
  setDisplayName(name: string): void
  /** folds in every panel's assemblies — see `whenViewSettled` */
  initialized: boolean
  /** resolved through the panels, so a failed assembly reports here */
  error: unknown
}
