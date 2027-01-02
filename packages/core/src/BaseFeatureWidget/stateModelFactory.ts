import { isStateTreeNode, types } from '@jbrowse/mobx-state-tree'

import { hydrateTrackConfig } from '../configuration/index.ts'
import { getEnv, getSession } from '../util/index.ts'
import {
  DEFAULT_CANONICAL_TRANSCRIPTS,
  isCanonicalTranscriptsHost,
} from '../util/isoformRank.ts'
import { shownAssemblyName } from '../util/tracks.ts'
import { ElementId } from '../util/types/mst.ts'
import { SequenceFeatureDetailsF } from './SequenceFeatureDetails/model.ts'
import { applyFormatDetails, formatDetailsMaxDepth } from './formatDetails.ts'

import type PluginManager from '../PluginManager.ts'
import type { TrackConfigModel } from '../pluggableElementTypes/models/baseTrackConfig.ts'
import type {
  ParentFeatureSummary,
  SimpleFeatureSerialized,
} from '../util/index.ts'
import type { CanonicalTranscripts } from '../util/isoformRank.ts'
import type { SequenceHoverPosition } from './SequenceFeatureDetails/model.ts'
import type { FormatDetailsTiers } from './formatDetails.ts'
import type { Descriptors, MaybeSerializedFeat } from './types.tsx'
import type { IStateTreeNode, Instance } from '@jbrowse/mobx-state-tree'

interface TrackNode extends IStateTreeNode {
  type: string
  configuration: { trackId: string }
}

function isTrackNode(thing: unknown): thing is TrackNode {
  return isStateTreeNode(thing) && 'type' in thing && 'configuration' in thing
}

/**
 * #stateModel BaseFeatureWidget
 * The feature-details panel. `featureData` is the clicked feature with the
 * track's and the session's `formatDetails` callbacks applied, derived on read
 * from the raw feature the widget was opened with, so the same widget follows a
 * config edit and survives its track being closed.
 */
export function stateModelFactory(pluginManager: PluginManager) {
  return types
    .model('BaseFeatureWidget', {
      /**
       * #property
       */
      id: ElementId,

      /**
       * #property
       */
      type: types.literal('BaseFeatureWidget'),

      /**
       * #property
       * the feature as the click handed it over, before any callback ran.
       * Persisted as `featureData`
       */
      unformattedFeatureData: types.optional(
        types.frozen<MaybeSerializedFeat>(),
        undefined,
      ),

      /**
       * #property
       */
      view: types.safeReference(
        pluginManager.pluggableMstType('view', 'stateModel'),
      ),

      /**
       * #property
       */
      track: types.safeReference(
        pluginManager.pluggableMstType('track', 'stateModel'),
      ),

      /**
       * #property
       */
      trackId: types.maybe(types.string),

      /**
       * #property
       */
      trackType: types.maybe(types.string),

      /**
       * #property
       */
      sequenceFeatureDetails: types.optional(SequenceFeatureDetailsF(), {}),

      /**
       * #property
       */
      descriptions: types.optional(
        types.frozen<Descriptors | undefined>(),
        undefined,
      ),

      /**
       * #property
       * names the feature this one was reached through, when it was reached
       * through one -- a transcript clicked inside its gene
       */
      parentFeature: types.optional(
        types.frozen<ParentFeatureSummary | undefined>(),
        undefined,
      ),
    })
    .volatile<{
      sequenceHoverPosition: SequenceHoverPosition | undefined
    }>(() => ({
      /**
       * #volatile
       * genomic base currently hovered in this widget's sequence panel, read by
       * the LGV crosshair overlay
       */
      sequenceHoverPosition: undefined,
    }))
    .views(self => ({
      /**
       * #getter
       * the config the track tier of `formatDetails` reads. The open track's
       * own while it is open; after it is closed, the session's copy of the
       * same config, which is why the widget records `trackId`
       */
      get trackConfiguration(): TrackConfigModel | undefined {
        const { track, trackId } = self
        if (track) {
          return track.configuration
        }
        if (!trackId) {
          return undefined
        }
        const conf = getSession(self).getTrackById(trackId)
        return conf === undefined || isStateTreeNode(conf)
          ? conf
          : hydrateTrackConfig(getEnv(self).pluginManager, conf)
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the genome of the widget's view that its track is on, open or closed
       * since, as the track's own `viewAssemblyName` answers
       */
      get viewAssemblyName(): string | undefined {
        return shownAssemblyName(
          self.view?.assemblyNames ?? [],
          self.trackConfiguration,
          getSession(self).assemblyManager,
        )
      },
    }))
    .views(self => ({
      get formatDetailsTiers(): FormatDetailsTiers {
        return {
          session: getSession(self).configuration,
          track: self.trackConfiguration,
        }
      },
    }))
    .views(self => ({
      get formatted(): { feature?: SimpleFeatureSerialized; error?: Error } {
        const { unformattedFeatureData } = self
        if (!unformattedFeatureData) {
          return {}
        }
        try {
          return {
            feature: applyFormatDetails(
              self.formatDetailsTiers,
              unformattedFeatureData,
            ),
          }
        } catch (e) {
          const error = new Error(
            `Error running the formatDetails callbacks: ${e}`,
            { cause: e },
          )
          console.error(error)
          return { feature: unformattedFeatureData, error }
        }
      },
      /**
       * #getter
       * the isoform tags the open track's display ranks by, so the sequence
       * panel opens on the transcript the track draws first
       */
      get canonicalTranscripts(): CanonicalTranscripts {
        const displays: unknown[] | undefined = self.track?.displays
        return (
          displays?.find(isCanonicalTranscriptsHost)?.canonicalTranscripts ??
          DEFAULT_CANONICAL_TRANSCRIPTS
        )
      },
      /**
       * #getter
       * levels of subfeature card the panel renders; unset means no limit
       */
      get maxDepth() {
        return formatDetailsMaxDepth(self.formatDetailsTiers)
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the feature with every `formatDetails` callback applied, or the raw
       * feature when a callback throws
       */
      get featureData() {
        return self.formatted.feature
      },
      /**
       * #getter
       */
      get error() {
        return self.formatted.error
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      setSequenceHoverPosition(pos: SequenceHoverPosition | undefined) {
        // skip no-op updates: mousemove fires per pixel but the base under the
        // cursor changes far less often, and each change re-renders the LGV
        // crosshair overlay
        const prev = self.sequenceHoverPosition
        const same =
          prev === pos ||
          (prev?.refName === pos?.refName &&
            prev?.start === pos?.start &&
            prev?.end === pos?.end)
        if (!same) {
          self.sequenceHoverPosition = pos
        }
      },
      /**
       * #action
       */
      setFeatureData(featureData: SimpleFeatureSerialized) {
        self.unformattedFeatureData = featureData
      },
      /**
       * #action
       */
      clearFeatureData() {
        self.unformattedFeatureData = undefined
      },
    }))
    .preProcessSnapshot((snap: Record<string, unknown> | undefined) => {
      const { featureData, ...rest } = snap ?? {}
      // here rather than in afterAttach: a second feature opened into the same
      // widget id reconciles onto the existing node, which never re-attaches
      const { track } = rest
      return {
        unformattedFeatureData: featureData,
        ...(isTrackNode(track)
          ? { trackId: track.configuration.trackId, trackType: track.type }
          : {}),
        ...rest,
      }
    })
    .postProcessSnapshot(snap => {
      const { unformattedFeatureData, ...rest } = snap
      // undefined when there is no feature
      const json = JSON.stringify(unformattedFeatureData)
      const tooLargeToPersist = !json || json.length > 2_000_000
      return {
        featureData: tooLargeToPersist ? undefined : unformattedFeatureData,
        ...rest,
      }
    })
}

export type BaseFeatureWidgetStateModel = ReturnType<typeof stateModelFactory>
export type BaseFeatureWidgetModel = Instance<BaseFeatureWidgetStateModel>
