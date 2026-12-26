import type { Region, RpcCaller, RpcStatus } from '@jbrowse/core/util'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'
import type { DialogProps } from '@mui/material'

/**
 * Everything a clustering run needs to make its RPC call, built by
 * `clusterRunArgs` for the dialog and for `setupRunClusteringAutorun` alike,
 * so a display writes its run once and both entry points call it. `regions`
 * is the visible blocks, or the `clusterRegion` locus a session named.
 */
export interface ClusterRunArgs {
  rpcManager: RpcCaller
  sessionId: string
  regions: Region[]
  signal: AbortSignal
  statusCallback: (arg: RpcStatus) => void
  /**
   * Set for a run the display makes by itself, one its session declared: the
   * order it lands joins the undo step before it (`amendStep`), where a run
   * from the dialog is a step of its own.
   */
  declared?: boolean
}

/**
 * Everything a display has to say about clustering its rows. The dialog and the
 * run's progress and cancel are `ClusterDialog`'s.
 */
export interface ClusterDialogProps {
  /** `autoClusterReady` gates the button as it gates a declared run */
  model: IStateTreeNode & { autoClusterReady: boolean }
  handleClose: () => void
  title: string
  /** intro line */
  description?: string
  maxWidth?: DialogProps['maxWidth']
  /**
   * The in-app clustering RPC. Throw for preconditions (too few rows) so they
   * land in the same error state as an RPC failure — see `useClusterRun`; an
   * uninitialized view is thrown for you before this is called.
   */
  run: (args: ClusterRunArgs) => Promise<void>

  /** display-specific controls, shown under "advanced options" */
  advancedOptions?: React.ReactNode
}
