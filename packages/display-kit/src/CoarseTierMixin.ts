import { readConfObject } from '@jbrowse/core/configuration'
import { isRegionRefused } from '@jbrowse/core/rpc/byteBudget'
import { getContainingTrack } from '@jbrowse/core/util'
import { createAbortRotation } from '@jbrowse/core/util/createAbortRotation'
import { installFetch } from '@jbrowse/core/util/installFetch'
import { isDataCurrent } from '@jbrowse/core/util/isDataCurrent'
import { addDisposer, types } from '@jbrowse/mobx-state-tree'
import { regionDataMap } from '@jbrowse/render-core/regionDataMap'
import { untracked } from 'mobx'

import { coarseTierCovers, isSubAdapterConfig } from './coarseTier.ts'
import {
  coarseTierDataSettled,
  coarseTierDisplayPhase,
  coarseTierSvgReady,
} from './coarseTierPhase.ts'
import { onDisplayedRegionsChange } from './displayAutoruns.ts'
import { containingHost, onTrackAssembly } from './foundationView.ts'
import { measurementOf, openGateCommit } from './gateCommit.ts'
import { heldDataAnswers } from './regionTooLargeUtils.ts'
import { viewportEmpty } from './viewportEmpty.ts'

import type { ByteGateAdapterPath } from './RegionTooLargeMixin.ts'
import type {
  CoarseTierEntry,
  CoarseTierRead,
  CoarseTierResult,
} from './coarseTier.ts'
import type { CoarseTierPhaseHost } from './coarseTierPhase.ts'
import type { GateCommit } from './gateCommit.ts'
import type { RegionHost } from './regionHost.ts'
import type { GateCommitHost } from './regionTooLargeUtils.ts'
import type { FetchContext } from '@jbrowse/core/util/fetchContext'
import type { FetchSkeletonHost } from '@jbrowse/core/util/installFetch'
import type { StatusWindow } from '@jbrowse/core/util/progress'
import type { DisplayPhase } from '@jbrowse/render-core/displayPhase'

/**
 * What `CoarseTierMixin` reads off its host: the gate's verdict and commit pair
 * from `RegionTooLargeMixin`, the fetch skeleton's terms from `FetchMixin` and
 * `BaseDisplay`, and the phase foundation the tier's own phase post-processes.
 */
export interface CoarseTierHost
  extends
    Omit<FetchSkeletonHost, 'fetchCanceled'>,
    Omit<
      CoarseTierPhaseHost,
      'coarseTierRead' | 'coarseTierLoading' | 'coarseTierStandsIn'
    >,
    GateCommitHost {
  error: unknown
  setError: (error?: unknown) => void
  runFetch: (work: (ctx: FetchContext) => Promise<void>) => Promise<void>
  staleSettingsDrawn: boolean
  trackVisibleRegions: RegionHost['visibleBlocks']
  cancelFetchByUser: () => void
  isMinimized: boolean
  gateSkipsMeasuredViewport: boolean
  statusWindow: StatusWindow
}

function host(self: object) {
  return self as CoarseTierHost
}

function phaseHost(self: object) {
  return self as CoarseTierPhaseHost
}

function view(self: object) {
  return containingHost(self)
}

/**
 * The zoomed-out tier a display draws in place of its detail past a threshold
 * the display sets: MAF's summary bars. This mixin adds the swap decision, the
 * per-region payloads and the read that fills them, through the shared fetch
 * skeleton on a rotation of its own, so a detail fetch superseding its
 * predecessor or `cancelFetch` resetting the detail store never aborts it.
 * Navigation and the loading overlay's Cancel stop it, since both end the
 * user's interest in what it would commit.
 * While the tier is up the byte gate measures the coarse read, so its refusal
 * is the banner and the detail fetch stands down.
 *
 * The payloads live beside the foundation's per-region store, never in it,
 * and the read records a span for the coarse tier alone: the two tiers fetch
 * different widths of the same `displayedRegionIndex`, so one `loadedRegions`
 * entry stamped by both would narrow the coarse span to the detail's on every
 * zoom in and re-read the coarse adapter about an octave back out. The detail store keeps its
 * entries under the tier — a display masks them where it draws, and zooming
 * back in draws what it held.
 *
 * A display states its tier through the hooks below: the adapter slot the
 * source sits on, the threshold, what the read depends on beyond the span, and
 * the read itself. Composed after `MultiRegionDisplayMixin`, so its
 * `displayPhase` and `svgReady` are the ones `types.compose` keeps.
 *
 * #stateModel CoarseTierMixin
 * #category display
 */
export default function CoarseTierMixin<P extends object>() {
  return types
    .model('CoarseTierMixin', {})
    .volatile(() => ({
      /**
       * #volatile
       * The coarse payload by `displayedRegionIndex`, over the regions the last
       * read was issued for. Cleared on chromosome navigation.
       */
      coarseTier: regionDataMap<P>('coarseTier'),
      /**
       * #volatile
       * What the held payloads were read over — the buffered regions and the
       * read key — so a pan or a zoom inside them re-reads nothing. Undefined
       * until a read lands.
       */
      coarseTierRead: undefined as CoarseTierRead | undefined,
      /**
       * #volatile
       */
      coarseTierLoading: false,
    }))
    .volatile(self => ({
      /**
       * #volatile
       * The latest-wins machine the coarse read runs on, with a slot on the
       * display's status window beside the detail fetch's.
       */
      coarseTierRotation: createAbortRotation(self, {
        statusWindow: host(self).statusWindow,
      }),
    }))
    .views(() => ({
      /**
       * #getter
       * Overridable hook (default none): the slot on the track's adapter the
       * coarse source sits in — `summaryAdapter` on MAF. With no
       * slot there is no source and the tier never stands in.
       */
      get coarseAdapterSlot(): string | undefined {
        return undefined
      },
      /**
       * #getter
       * Overridable hook (default false): the display's own line past which
       * the tier stands in — a bp/px slot, a span floor.
       */
      get coarseTierPastThreshold(): boolean {
        return false
      },
      /**
       * #getter
       * Overridable hook (default `''`): what the read depends on beyond its
       * span and its adapter — a zoom bucket, the settings axis. A value
       * compared structurally, so a held read whose key differs re-reads.
       */
      get coarseReadKey(): unknown {
        return ''
      },
      /**
       * #getter
       * Overridable hook (default true): the held payloads still answer at the
       * view's zoom. The coarse tier's `regionHasData`, and like it a rule over
       * what a read brought back, which `coarseReadKey` must not read.
       */
      get coarseTierHasData(): boolean {
        return true
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The coarse source's config, read off the live track config so a
       * re-pointed adapter follows.
       */
      get coarseSourceConfig(): unknown {
        const slot = self.coarseAdapterSlot
        return slot === undefined
          ? undefined
          : readConfObject(getContainingTrack(self).configuration, [
              'adapter',
              slot,
            ])
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get hasCoarseSource() {
        return isSubAdapterConfig(self.coarseSourceConfig)
      },
    }))
    .views(self => ({
      /**
       * #getter
       * Whether the coarse tier stands in for the detail right now.
       */
      get coarseTierActive() {
        return self.hasCoarseSource && self.coarseTierPastThreshold
      },
    }))
    .views(self => ({
      /**
       * #getter
       * Whether the tier is standing in for the detail on screen right now:
       * the tier's verdict over a measured view.
       */
      get coarseTierStandsIn(): boolean {
        return self.coarseTierActive && view(self).initialized
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The foundation's, and with the tier up, none of the track's genomes on
       * screen: the tier then reads nothing, so there is nothing to wait for.
       */
      get viewportEmpty(): boolean {
        return (
          viewportEmpty(view(self)) ||
          (self.coarseTierStandsIn &&
            host(self).trackVisibleRegions.length === 0)
        )
      },
      /**
       * #getter
       * `RegionTooLargeMixin`'s hook: measure the adapter of the fetch that is
       * about to run, so the estimate and the budget describe one file.
       */
      get byteGateAdapterPath(): ByteGateAdapterPath {
        return self.coarseTierActive
          ? ['adapter', self.coarseAdapterSlot!]
          : ['adapter']
      },
      /**
       * #getter
       * The whole key a read is held under: the coarse adapter and the
       * display's own term.
       */
      get coarseTierIssueKey() {
        const source = self.coarseSourceConfig
        return {
          adapter: isSubAdapterConfig(source) ? source : undefined,
          read: self.coarseReadKey,
        }
      },
      /**
       * #method
       * Whether a read was issued under the current key and spans what is on
       * screen, judged against the same genomes the fetch reads, or the other
       * genome's blocks are never covered and every commit re-fetches.
       */
      coarseReadMatches({ regions, key }: CoarseTierRead): boolean {
        return (
          isDataCurrent(key, this.coarseTierIssueKey) &&
          coarseTierCovers(regions, host(self).trackVisibleRegions)
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * `MultiRegionDisplayMixin`'s hook: the coarse read is the measurement
       * pass while the tier stands in, so the detail fetch has nothing to do.
       */
      get fetchSuspended() {
        return self.coarseTierStandsIn
      },
      /**
       * #getter
       * The foundation's phase with the too-large banner swapped for the tier
       * — see `coarseTierDisplayPhase`.
       */
      get displayPhase(): DisplayPhase {
        return coarseTierDisplayPhase(phaseHost(self))
      },
      /**
       * #getter
       * The export gate under the same swap — see `coarseTierSvgReady`.
       */
      get svgReady(): boolean {
        return coarseTierSvgReady(phaseHost(self))
      },
      /**
       * #getter
       * The gate a dependent load of this display's own reads, under the same
       * swap — see `coarseTierDataSettled`.
       */
      get dataSettled(): boolean {
        return coarseTierDataSettled(phaseHost(self))
      },
      /**
       * #getter
       * `RenderLifecycleMixin`'s hook, asked of the tier on screen: a held
       * detail region stays stale while its refetch is suspended, so with the
       * tier up only a summary read under another key is superseded.
       */
      get paintSuperseded(): boolean {
        return self.coarseTierStandsIn
          ? self.coarseTierRead !== undefined &&
              !isDataCurrent(self.coarseTierRead.key, self.coarseTierIssueKey)
          : host(self).staleSettingsDrawn
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      setCoarseTier(entries: CoarseTierEntry<P>[], read: CoarseTierRead) {
        self.coarseTier.clear()
        for (const { displayedRegionIndex, payload } of entries) {
          self.coarseTier.set(displayedRegionIndex, payload)
        }
        self.coarseTierRead = read
      },
      /**
       * #action
       */
      clearCoarseTier() {
        self.coarseTier.clear()
        self.coarseTierRead = undefined
      },
      /**
       * #action
       */
      setCoarseTierLoading(loading: boolean) {
        self.coarseTierLoading = loading
      },
      /**
       * #action
       * Stop the read in flight, if any. Its `onEnd` sees a stale run and
       * leaves the loading flag alone, so this clears it.
       */
      cancelCoarseTier() {
        self.coarseTierRotation.cancel()
        self.coarseTierLoading = false
      },
      /**
       * #action
       * Overridable hook (no-op base): the coarse read over `read.regions`,
       * returning one payload per region it covered, or a refusal. `ctx` is the
       * skeleton's — its `callRpc` passes the signal and the status slot,
       * and `isStale` guards any write the read makes for itself before it
       * returns.
       */
      fetchCoarseTier(
        _read: CoarseTierRead,
        _ctx: FetchContext,
      ): Promise<CoarseTierResult<P>> {
        return Promise.resolve({ entries: [] })
      },
    }))
    .actions(self => {
      const superCancelFetchByUser = host(self).cancelFetchByUser
      return {
        /**
         * #action
         * `FetchMixin`'s Cancel, reaching the coarse read too: while the tier
         * stands in, that read is what the overlay is waiting on.
         */
        cancelFetchByUser() {
          superCancelFetchByUser()
          self.cancelCoarseTier()
        },
      }
    })
    .actions(self => {
      const superRunFetch = host(self).runFetch
      return {
        /**
         * #action
         * `FetchMixin.runFetch`, dropping the failure of a detail fetch the
         * tier has since replaced on screen. Its regions stay unloaded, so
         * zooming back in fetches them again.
         */
        runFetch(work: (ctx: FetchContext) => Promise<void>) {
          return superRunFetch(async ctx => {
            try {
              await work(ctx)
            } catch (e) {
              if (!self.coarseTierStandsIn) {
                throw e
              }
            }
          })
        },
      }
    })
    .actions(self => ({
      afterAttach() {
        addDisposer(self, () => {
          self.coarseTierRotation.dispose()
        })
        onDisplayedRegionsChange(
          self,
          () => {
            self.cancelCoarseTier()
            self.clearCoarseTier()
          },
          'ClearCoarseTierOnNav',
        )
        installFetch<
          CoarseTierRead,
          { result: CoarseTierResult<P>; gate: GateCommit }
        >(host(self), {
          name: 'FetchCoarseTier',
          delay: 300,
          rotation: self.coarseTierRotation,
          // the error as the detail plan reads it: one standing holds the read,
          // and whatever clears it (Retry, a move, a setting) wakes it
          gate: () =>
            self.coarseTierActive &&
            !host(self).error &&
            !host(self).isMinimized &&
            !host(self).gateSkipsMeasuredViewport,
          prepare: () => {
            const v = view(self)
            if (!v.initialized) {
              return undefined
            }
            const onTrack = onTrackAssembly(self)
            const regions = v.bufferedVisibleRegions.filter(b =>
              onTrack(b.region.assemblyName),
            )
            return regions.length
              ? { regions, key: self.coarseTierIssueKey }
              : undefined
          },
          heldAnswers: () => {
            // read above the tests below, so a read landing always wakes this,
            // one that changes none of their answers included
            const held = self.coarseTierRead
            return heldDataAnswers(
              host(self).regionTooLarge,
              () =>
                held !== undefined &&
                // the read in flight is the one `coarseTierHasData` asks for, so
                // a pan waits for it
                (self.coarseTierHasData ||
                  // eslint-disable-next-line no-restricted-syntax -- self-write: the read this body starts sets and clears it, so tracked, a failed read would go again
                  untracked(() => self.coarseTierLoading)) &&
                self.coarseReadMatches(held),
            )
          },
          run: async (read, ctx) => {
            // `run`'s synchronous prefix is the capture point every runner uses
            const gate = openGateCommit(host(self))
            try {
              return { result: await self.fetchCoarseTier(read, ctx), gate }
            } catch (e) {
              // A read the tier, the key or the view has moved past says
              // nothing about the screen, and its error would close the gate
              // on the debounced read replacing it.
              if (self.coarseTierStandsIn && self.coarseReadMatches(read)) {
                throw e
              }
              return undefined
            }
          },
          commit: ({ result, gate }, read) => {
            gate.commit(measurementOf(result))
            if (!isRegionRefused(result)) {
              self.setCoarseTier(result.entries, read)
            }
          },
          setError: error => {
            host(self).setError(error)
          },
          onBegin: () => {
            self.setCoarseTierLoading(true)
          },
          onEnd: current => {
            if (current) {
              self.setCoarseTierLoading(false)
            }
          },
        })
      },
    }))
}
