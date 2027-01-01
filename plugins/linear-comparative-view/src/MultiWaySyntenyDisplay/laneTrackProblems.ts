import { COMPUTES_FROM_REFERENCE } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { isObject } from '@jbrowse/core/util'
import { markPlotProblems } from '@jbrowse/plugin-marks'

import {
  laneTrackRuleProblems,
  unmatchedTrackProblems,
} from './laneTrackRules.ts'

import type { laneTrackConfigSchema } from './laneTrackConfigSchema.ts'
import type { LaneTrackProblem } from './laneTrackRules.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { Instance } from '@jbrowse/mobx-state-tree'

export type LaneTrackConfig = Instance<typeof laneTrackConfigSchema>

/** the slots naming tracks in a multi-way display config, typed as it has them */
export function laneTrackSlotsOf(conf: AnyConfigurationModel) {
  return conf as unknown as {
    laneTracks: readonly LaneTrackConfig[]
    laneGeneTracks: readonly string[]
  }
}

/**
 * An entry's `fromSequence`: the adapter each lane reads through its own
 * genome, or why none does.
 */
export function laneTrackTemplateOf(
  adapter: unknown,
  pluginManager: PluginManager,
): { template?: Record<string, unknown>; problem?: string } {
  const type = isObject(adapter) ? adapter.type : undefined
  if (!isObject(adapter) || typeof type !== 'string') {
    return {}
  }
  if (!pluginManager.hasAdapterType(type)) {
    return { problem: `no adapter type ${type}` }
  }
  return pluginManager
    .getAdapterType(type)
    .adapterCapabilities.includes(COMPUTES_FROM_REFERENCE)
    ? { template: adapter }
    : {
        problem: `${type} computes nothing from a sequence, so no lane reads it; a file goes in a track that tracks names`,
      }
}

function linesOf(at: string, problems: readonly LaneTrackProblem[]) {
  return problems.map(({ slot, message }) => `${at}${slot}: ${message}`)
}

/** Each `laneGeneTracks` entry that names no track, as a notice line. */
export function laneGeneTrackProblems(
  entries: readonly string[],
  trackIds: readonly string[] | undefined,
) {
  return linesOf(
    '',
    unmatchedTrackProblems('laneGeneTracks', entries, trackIds),
  )
}

/**
 * Each thing a `laneTracks` list asks for that no strip can draw, as the
 * display's notices, `plotProblems` and the session summary say it: the marks
 * through the mark display's own rule list, and the entry's source.
 */
export function laneTrackProblems(
  layers: readonly LaneTrackConfig[],
  trackIds: readonly string[] | undefined,
  pluginManager: PluginManager,
) {
  return layers.flatMap(({ name, tracks, fromSequence, marks }, i) => {
    const at = `laneTracks.${i}.`
    const { problem } = laneTrackTemplateOf(fromSequence, pluginManager)
    return [
      ...linesOf(at, unmatchedTrackProblems('tracks', tracks, trackIds)),
      ...(problem ? [`${at}fromSequence: ${problem}`] : []),
      ...linesOf(
        at,
        laneTrackRuleProblems({
          name,
          tracks,
          fromSequence,
          markTypes: marks.map(({ mark }) => mark.type),
        }),
      ),
      ...markPlotProblems(layers[i]!).map(line => `laneTracks.${i} ${line}`),
    ]
  })
}
