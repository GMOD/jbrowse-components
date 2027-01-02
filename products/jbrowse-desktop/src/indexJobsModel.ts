import path from 'node:path'

import {
  formatBytes,
  statusFraction,
  statusMessageText,
  statusReading,
} from '@jbrowse/core/util'
import { checkAbortSignal } from '@jbrowse/core/util/aborting'
import { toTrackConfigEntry } from '@jbrowse/core/util/tracks'
import { getParent, isAlive, types } from '@jbrowse/mobx-state-tree'
import {
  currentTextSearch,
  withCurrentTextSearch,
} from '@jbrowse/text-indexing-core'
import { observable, toJS } from 'mobx'

import { NAME_INDICES_DIR } from '../electron/ipc/channelTypes.ts'
import {
  createTextSearchConf,
  findTrackConfigToIndex,
} from './TextIndexing/textSearchConf.ts'
import { invokeIpc } from './ipc.ts'

import type { DesktopRootModel } from './rootModel/rootModel.ts'
import type {
  AnyTrackConfig,
  TrackConfigEntry,
} from '@jbrowse/core/configuration'
import type RpcManager from '@jbrowse/core/rpc/RpcManager'
import type { SnackbarMessage } from '@jbrowse/core/ui/SnackbarModel'
import type { RpcStatus } from '@jbrowse/core/util'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'
import type { AssertExtends, BaseSession } from '@jbrowse/product-core'
import type { Track } from '@jbrowse/text-indexing-core'

type JobsSession = IAnyStateTreeNode &
  Pick<
    BaseSession,
    | 'notify'
    | 'notifyError'
    | 'notifyProgress'
    | 'setSnackbarProgress'
    | 'removeSnackbarEntry'
  > & {
    trackBasesById: Map<string, TrackConfigEntry>
    getTrackById: (trackId: string) => AnyTrackConfig | undefined
  }

// the slice of the root model (this manager's MST parent) that it reaches for
export interface JobsManagerParent {
  jbrowse: {
    rpcManager: RpcManager
  }
  session?: JobsSession
  updateTrackBase: (trackConf: {
    trackId: string
    [key: string]: unknown
  }) => void
}

// getParent<JobsManagerParent> is unchecked, so this fails the build when the
// root stops providing what the shadow claims.
export type _JobsManagerParentCheck = AssertExtends<
  DesktopRootModel,
  JobsManagerParent
>

export interface TextJobsEntry {
  trackId: string
  label?: string
  attributes: string[]
  exclude?: string[]
  assemblies: string[]
}

// A new conf rather than a mutation of the base: a displayed track's hydration
// cache (ADR-031) is keyed by the base object's identity, so a write in place
// stays invisible to it and to TextSearchManager. What the track says to index
// stays as written: it may have been edited since the job was filed.
function indexedTrackConf(
  track: Track,
  {
    assemblies,
    attributes,
    exclude,
    outLocation,
  }: {
    assemblies: string[]
    attributes?: string[]
    exclude?: string[]
    outLocation: string
  },
) {
  return {
    ...withCurrentTextSearch(track),
    textSearch: {
      ...(attributes ? { attributes } : {}),
      ...(exclude ? { excludeTypes: exclude } : {}),
      ...currentTextSearch(track),
      adapter: createTextSearchConf(
        `${track.trackId}-index`,
        assemblies,
        outLocation,
      ),
    },
  }
}

// the byte counts behind the fraction: a percentage alone doesn't say whether
// the rest is seconds or minutes
function statusText(status: RpcStatus) {
  const message = statusMessageText(status) ?? ''
  const reading = statusReading(status)
  if (reading === undefined) {
    return message
  }
  const counts =
    reading.total > 0
      ? `${formatBytes(reading.current)} / ${formatBytes(reading.total)}`
      : formatBytes(reading.current)
  return message ? `${message}: ${counts}` : counts
}

/**
 * #stateModel JobsManager
 * #internal desktop text-indexing queue internals — kept out of the website docs
 * Desktop text-indexing job queue: indexes one track at a time and shows the
 * running one's progress in a toast that can cancel it.
 */
export default function jobsModelFactory() {
  return types
    .model('JobsManager', {})
    .volatile(() => ({
      /**
       * #volatile
       * the running job's; aborting it cancels the RPC
       */
      controller: undefined as AbortController | undefined,
      /**
       * #volatile
       * the head is the running job until it finishes
       */
      jobsQueue: observable.array<TextJobsEntry>([]),
      /**
       * #volatile
       * the running job's name, as its toast says it
       */
      runningName: '',
      /**
       * #volatile
       * the running job's track as it was read, to tell a later edit
       */
      runningTrack: undefined as string | undefined,
      /**
       * #volatile
       * the running job's progress toast, and the session whose snackbar
       * holds it: a session swapped mid-run leaves it in the old one
       */
      toast: undefined as
        | { session: JobsSession; entry: SnackbarMessage }
        | undefined,
      /**
       * #volatile
       * the running job's latest status, kept to redraw the toast when the
       * queue behind it changes
       */
      lastStatus: undefined as RpcStatus | undefined,
    }))
    .views(self => ({
      /**
       * #getter
       */
      get root() {
        return getParent<JobsManagerParent>(self)
      },
      /**
       * #getter
       */
      get rpcManager() {
        return this.root.jbrowse.rpcManager
      },
      /**
       * #method
       * The track to index, with the session's edits. None without a base,
       * which is where the finished index is written.
       */
      trackToIndex(trackId: string) {
        const { session } = this
        const edited = session.trackBasesById.has(trackId)
          ? session.getTrackById(trackId)
          : undefined
        return findTrackConfigToIndex(
          edited ? [toTrackConfigEntry(edited)] : [],
          trackId,
        )
      },
      /**
       * #method
       * The track with the session's edits, as text to compare.
       */
      trackText(trackId: string) {
        return JSON.stringify(this.session.getTrackById(trackId))
      },
      /**
       * #getter
       */
      get session() {
        const { session } = this.root
        if (!session) {
          throw new Error('no session is open')
        }
        return session
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      setController(controller?: AbortController) {
        self.controller = controller
      },
      /**
       * #action
       */
      setRunningTrack(text?: string) {
        self.runningTrack = text
      },
      /**
       * #action
       */
      dequeue() {
        self.jobsQueue.shift()
      },
      /**
       * #action
       * Redraws the running job's toast: the status's fraction and byte
       * counts, and how many tracks wait behind it.
       */
      reportStatus(status?: RpcStatus) {
        self.lastStatus = status
        const { session, toast, controller } = self
        if (toast && controller && toast.session !== session) {
          this.hideProgress()
          this.showProgress(self.runningName, controller)
        }
        if (self.toast) {
          const waiting = self.jobsQueue.length - 1
          session.setSnackbarProgress(self.toast.entry, {
            fraction: status === undefined ? undefined : statusFraction(status),
            detail: [
              status === undefined ? '' : statusText(status),
              waiting > 0 ? `${waiting} more queued` : '',
            ]
              .filter(Boolean)
              .join(' · '),
          })
        }
      },
      /**
       * #action
       */
      showProgress(name: string, controller: AbortController) {
        const { session } = self
        self.runningName = name
        self.toast = {
          session,
          entry: session.notifyProgress(`Indexing ${name}`, [
            {
              name: 'Cancel',
              onClick: () => {
                controller.abort()
              },
            },
          ]),
        }
      },
      /**
       * #action
       */
      hideProgress() {
        const { toast } = self
        if (toast && isAlive(toast.session)) {
          toast.session.removeSnackbarEntry(toast.entry)
        }
        self.toast = undefined
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Never rejects: every failure lands in its catch, which tells a tree
       * torn down mid-run apart from an error.
       */
      async runIndexingJob(entry: TextJobsEntry) {
        const { trackId, label, attributes, exclude, assemblies } = toJS(entry)
        const name = label ?? trackId
        const controller = new AbortController()
        self.setController(controller)
        try {
          self.showProgress(name, controller)
          self.reportStatus(undefined)
          // inside the try: a since-deleted track makes trackToIndex throw, and
          // the catch reports it
          const track = toJS(self.trackToIndex(trackId))
          self.setRunningTrack(self.trackText(trackId))
          // what the track states itself, in an edit perhaps, is not the base's
          // to record
          const stated = currentTextSearch(track)
          const userData = await invokeIpc('userData')
          const outLocation = await self.rpcManager.call(
            'indexTracksSessionId',
            'TextIndexRpcMethod',
            {
              track,
              policy: { attributes, exclude },
              indexRoot: path.join(userData, NAME_INDICES_DIR),
              signal: controller.signal,
              statusCallback: status => {
                self.reportStatus(status)
              },
            },
          )
          // a Cancel the worker saw too late to stop it is still a Cancel
          checkAbortSignal(controller.signal)
          // re-found now, not the pre-RPC config: indexing ran for minutes, and
          // writing that stale copy back would revert any edit made to the
          // track meanwhile. A track deleted meanwhile gets neither the write
          // nor the notice.
          const current = self.session.trackBasesById.get(trackId)
          self.hideProgress()
          if (current) {
            self.root.updateTrackBase(
              indexedTrackConf(current, {
                assemblies,
                attributes: stated?.attributes ? undefined : attributes,
                exclude: stated?.excludeTypes ? undefined : exclude,
                outLocation,
              }),
            )
            self.session.notify(`Indexed track ${name}`, 'success')
          }
        } catch (e) {
          // The tree can go while the RPC runs — "Return to start screen", a
          // session swap, quitting — and everything here reaches for it
          // through `self.session`, a getParent hop that throws on a dead node
          // rather than warning. Both halves of the teardown arrive here: the
          // detach destroys the RPC workers, so a call in flight rejects into
          // this catch, and one that had already resolved throws into it on
          // the first read the success branch makes.
          if (isAlive(self)) {
            self.hideProgress()
            if (controller.signal.aborted) {
              self.session.notify(`Cancelled indexing ${name}`, 'info')
            } else {
              console.error(e)
              self.session.notifyError(
                `An error occurred while indexing ${name}: ${e}`,
                e,
                undefined,
                {
                  name: 'Retry',
                  onClick: () => {
                    // a plain snapshot; the dequeue below drops `entry` from
                    // the observable queue
                    this.queueJob(toJS(entry))
                  },
                },
              )
            }
          }
        }
        if (isAlive(self)) {
          self.dequeue()
          self.setController(undefined)
          self.setRunningTrack(undefined)
        }
      },
      /**
       * #action
       */
      async runQueue() {
        while (isAlive(self) && self.jobsQueue.length > 0) {
          await this.runIndexingJob(self.jobsQueue[0]!)
        }
      },
      /**
       * #action
       * Files the track for indexing, starting the queue if it was idle. A
       * track already queued is filed once, and so is the running one unless it
       * was edited since, which files it again behind itself.
       */
      queueJob(entry: TextJobsEntry) {
        const { trackId } = entry
        const [running, ...waiting] = self.jobsQueue
        const covered =
          waiting.some(j => j.trackId === trackId) ||
          (running?.trackId === trackId &&
            (self.runningTrack === undefined ||
              self.runningTrack === self.trackText(trackId)))
        if (!covered) {
          self.jobsQueue.push(entry)
          if (self.jobsQueue.length === 1) {
            void this.runQueue()
          } else {
            self.reportStatus(self.lastStatus)
          }
        }
      },
    }))
}
