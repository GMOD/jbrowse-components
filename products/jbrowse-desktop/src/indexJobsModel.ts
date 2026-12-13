import path from 'node:path'

import {
  formatBytes,
  statusFraction,
  statusMessageText,
  statusReading,
} from '@jbrowse/core/util'
import { getParent, isAlive, types } from '@jbrowse/mobx-state-tree'
import { observable, toJS } from 'mobx'

import { NAME_INDICES_DIR } from '../electron/ipc/channelTypes.ts'
import {
  createTextSearchConf,
  findTrackConfigToIndex,
} from './TextIndexing/textSearchConf.ts'
import { invokeIpc } from './ipc.ts'

import type { DesktopRootModel } from './rootModel/rootModel.ts'
import type { TrackConfigEntry } from '@jbrowse/core/configuration'
import type RpcManager from '@jbrowse/core/rpc/RpcManager'
import type { SnackbarMessage } from '@jbrowse/core/ui/SnackbarModel'
import type { RpcStatus } from '@jbrowse/core/util'
import type { AssertExtends, BaseSession } from '@jbrowse/product-core'
import type { Track } from '@jbrowse/text-indexing-core'

// the slice of the root model (this manager's MST parent) that it reaches for
export interface JobsManagerParent {
  jbrowse: {
    rpcManager: RpcManager
  }
  session?: Pick<
    BaseSession,
    | 'notify'
    | 'notifyError'
    | 'notifyProgress'
    | 'setSnackbarProgress'
    | 'removeSnackbarEntry'
  > & {
    trackBasesById: Map<string, TrackConfigEntry>
  }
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
// stays invisible to it and to TextSearchManager.
function indexedTrackConf(
  track: Track,
  {
    assemblies,
    attributes,
    exclude,
    outLocation,
  }: {
    assemblies: string[]
    attributes: string[]
    exclude?: string[]
    outLocation: string
  },
) {
  return {
    ...track,
    textSearching: {
      ...track.textSearching,
      textSearchAdapter: createTextSearchConf(
        `${track.trackId}-index`,
        assemblies,
        outLocation,
      ),
      indexingAttributes: attributes,
      ...(exclude ? { indexingFeatureTypesToExclude: exclude } : {}),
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
       * the running job's progress toast
       */
      toast: undefined as SnackbarMessage | undefined,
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
       * #getter
       * Each track's base: its sessionTracks entry, else its config.json entry
       */
      get tracks() {
        return [...this.session.trackBasesById.values()]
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
        if (self.toast) {
          const waiting = self.jobsQueue.length - 1
          self.session.setSnackbarProgress(self.toast, {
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
        self.toast = self.session.notifyProgress(`Indexing ${name}`, [
          {
            name: 'Cancel',
            onClick: () => {
              controller.abort()
            },
          },
        ])
        self.lastStatus = undefined
      },
      /**
       * #action
       */
      hideProgress() {
        self.session.removeSnackbarEntry(self.toast)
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
          self.reportStatus()
          // inside the try: a since-deleted track makes findTrackConfigToIndex
          // throw, and the catch reports it
          const track = toJS(findTrackConfigToIndex(self.tracks, trackId))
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
                attributes,
                exclude,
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
       * track already queued or running is filed once.
       */
      queueJob(entry: TextJobsEntry) {
        if (!self.jobsQueue.some(j => j.trackId === entry.trackId)) {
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
