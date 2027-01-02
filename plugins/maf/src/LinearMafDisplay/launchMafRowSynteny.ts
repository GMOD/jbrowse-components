import { withAdapterId } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { assembleLocString } from '@jbrowse/core/util'
import {
  annotationTrackIds,
  getConfAssemblyNamesOrNone,
  onAssemblies,
} from '@jbrowse/core/util/tracks'

import { buildMafRowSynteny } from './mafRowSynteny.ts'
import { ensureAssembly } from './openSampleInNewView.ts'

import type { MafRegionData } from '../LinearMafRenderer/mafRenderingBackendTypes.ts'
import type { SampleNavigationTarget } from './openSampleInNewView.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type {
  AbstractViewContainer,
  AssemblyHost,
  TrackCatalog,
} from '@jbrowse/core/util'
import type { TrackInit } from '@jbrowse/core/util/tracks'

export type MafSyntenyHost = AbstractViewContainer & AssemblyHost & TrackCatalog

/** The slice of the display the launch reads: the fetched blocks and the view. */
export interface MafSyntenyLaunchModel {
  id: string
  detailOnScreen: { get: (index: number) => MafRegionData | undefined }
  referenceAssemblyName: string | undefined
  view: {
    tracks: {
      configuration: AnyConfigurationModel
      displays: { type: string }[]
    }[]
  }
}

/**
 * The name to give the mate's contig, where the MAF may spell an alias. The
 * synteny fetch asks for the mate's region by its canonical name, or by the
 * reference's contig name where the mate's genome has that as an alias, the
 * adapter listing only the reference's.
 */
async function mateRefNameOn(
  { assemblyManager }: AssemblyHost,
  assemblyName: string,
  srcRefName: string,
  refName: string,
) {
  const mate = await assemblyManager.waitForAssembly(assemblyName)
  const canonical = mate?.getCanonicalRefName2(srcRefName) ?? srcRefName
  return mate?.getCanonicalRefName2(refName) === canonical ? refName : canonical
}

/**
 * Open a two-row synteny view of the reference against one aligned sample over
 * the selection, the ribbons cut from the MAF columns themselves.
 * `buildMafRowSynteny` turns the fetched blocks into features for a
 * `SyntenyTrack` over an inline `FromConfigAdapter`, so the band closes with
 * the view's own track node. The reference row carries the launching view's
 * tracks on that genome, the sample row the session's annotation for its own.
 *
 * The sample's assembly loads first where the sample names a config, as its
 * "Open ... at the matching region" item does.
 */
export async function launchMafRowSynteny({
  host,
  model,
  target,
  regionIndex,
  refName,
  startBp,
  endBp,
  pluginManager,
}: {
  host: MafSyntenyHost
  model: MafSyntenyLaunchModel
  target: SampleNavigationTarget & { rowIndex: number }
  regionIndex: number
  refName: string
  startBp: number
  endBp: number
  pluginManager: PluginManager
}) {
  const refAssembly = model.referenceAssemblyName
  const region = model.detailOnScreen.get(regionIndex)
  if (refAssembly === undefined || !region) {
    throw new Error('No alignment loaded under the selection')
  }
  const { assemblyName, sampleLabel } = target
  const synteny = buildMafRowSynteny({
    region,
    startBp,
    endBp,
    rowIndex: target.rowIndex,
    refName,
    mateAssembly: assemblyName,
    idPrefix: `${model.id}-${assemblyName}`,
  })
  if (!synteny) {
    throw new Error(`${sampleLabel} has no aligned base in the selection`)
  }
  await ensureAssembly(host, target, pluginManager)
  const mateRefName = await mateRefNameOn(
    host,
    assemblyName,
    synteny.refName,
    refName,
  )
  const refLoc = assembleLocString({ refName, start: startBp, end: endBp })
  const refTracks: TrackInit[] = model.view.tracks
    .filter(({ configuration }) =>
      onAssemblies(
        getConfAssemblyNamesOrNone(configuration),
        host.assemblyManager,
      )(refAssembly),
    )
    .map(track => {
      const type = track.displays[0]?.type
      return type
        ? { trackId: track.configuration.trackId, type }
        : { trackId: track.configuration.trackId }
    })
  await host.launchView('LinearSyntenyView', {
    views: [
      { assembly: refAssembly, loc: refLoc, tracks: refTracks },
      {
        assembly: assemblyName,
        loc: assembleLocString({
          refName: synteny.refName,
          start: synteny.start,
          end: synteny.end,
          reversed: synteny.reversed,
        }),
        tracks: annotationTrackIds(host, assemblyName),
      },
    ],
    tracks: [
      [
        {
          type: 'SyntenyTrack',
          trackId: `${model.id}-${assemblyName}-maf-synteny`,
          name: `${refAssembly} vs ${sampleLabel} (MAF, ${refLoc})`,
          assemblyNames: [refAssembly, assemblyName],
          adapter: withAdapterId({
            type: 'FromConfigAdapter',
            features: synteny.features.map(f => ({
              ...f,
              mate: { ...f.mate, refName: mateRefName },
            })),
          }),
        },
      ],
    ],
  })
}
