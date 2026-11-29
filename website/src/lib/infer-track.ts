import {
  adapterTypesToTrackTypeMap,
  isLooseTrackConfig,
  looseIndexUri,
  trackTypeForAdapter,
} from '../../../packages/add-track-core/src/index.ts'
import { guessTrackConfFromTable } from '../../../packages/core/src/util/formatGuessers.ts'
import { getFileName } from '../../../packages/core/src/util/getFileName.ts'

import type { FileLocation } from '../../../packages/core/src/util/types/data.ts'

export { isLooseTrackConfig, looseIndexUri }

function uriLocation(uri: string, baseUri?: unknown): FileLocation {
  return {
    uri,
    locationType: 'UriLocation',
    ...(typeof baseUri === 'string' ? { baseUri } : {}),
  }
}

export function guessAdapterType(uri: string) {
  return guessTrackConfFromTable(uriLocation(uri))?.adapter.type
}

export function guessTrackType(adapterType: string, uri: string) {
  return (
    trackTypeForAdapter(adapterType, getFileName(uriLocation(uri))) ??
    'FeatureTrack'
  )
}

// a config pinning a graph plugin older than this rename uses the former names
const renamedAdapterTypes = new Map([
  ['RgfaTabixAdapter', 'GfaTabixAdapter'],
  ['WalkTabixSyntenyAdapter', 'GfaWalksSyntenyAdapter'],
  ['WalkFormsAdapter', 'GfaWalksFormsAdapter'],
])

export function currentAdapterType(adapterType: string) {
  return renamedAdapterTypes.get(adapterType) ?? adapterType
}

export const syntenyAdapterTypes = new Set(
  Object.entries(adapterTypesToTrackTypeMap)
    .filter(([, trackType]) => trackType === 'SyntenyTrack')
    .map(([adapterType]) => adapterType),
)

export function expandTrackShorthand(
  config: Record<string, unknown>,
): Record<string, unknown> {
  if (!isLooseTrackConfig(config)) {
    return config
  }
  const { uri, index, csi, baseUri, ...extra } = config
  const indexUri = looseIndexUri({ uri, index, csi })
  const guess = guessTrackConfFromTable(
    uriLocation(uri, baseUri),
    indexUri === undefined ? undefined : uriLocation(indexUri, baseUri),
  )
  return guess ? { ...guess, ...extra } : config
}
