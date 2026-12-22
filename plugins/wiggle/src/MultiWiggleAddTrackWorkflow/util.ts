import {
  addAndShowTrack,
  fileToLocation,
  getEnv,
  getFileName,
  makeTrackId,
} from '@jbrowse/core/util'
import {
  canonicalAssemblyNames,
  getConfAssemblyNamesOrNone,
  guessAdapter,
  guessTrackType,
  stripFileExtension,
  toTrackConfigEntry,
} from '@jbrowse/core/util/tracks'

import {
  adapterSpec,
  getFilenameFromAdapterConfig,
} from '../MultiWiggleAdapter/memberLocation.ts'

import type { MemberConfig } from '../MultiWiggleAdapter/memberLocation.ts'
import type { AnyTrackConfig } from '@jbrowse/core/configuration'
import type { SessionWithAddSessionTrack } from '@jbrowse/core/util'
import type { AssemblyNameResolver } from '@jbrowse/core/util/tracks'
import type { FileLocation } from '@jbrowse/core/util/types'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

export type TrackItem = string | Record<string, unknown>

export type StackKind = 'quantitative' | 'feature' | 'gwas'

export interface Member {
  name: string
  conf: MemberConfig
  kind: StackKind
}

export interface Refusal {
  name: string
  reason: string
}

export interface Guessers {
  guessAdapter: (location: FileLocation) => MemberConfig
  guessTrackType: (adapterType: string, location?: FileLocation) => string
  hasAdapterType: (adapterType: string) => boolean
}

export function sessionGuessers(model: IStateTreeNode): Guessers {
  const { pluginManager } = getEnv(model)
  return {
    guessAdapter: location =>
      guessAdapter(location, undefined, undefined, model),
    guessTrackType: (adapterType, location) =>
      guessTrackType(adapterType, model, location),
    hasAdapterType: adapterType => pluginManager.hasAdapterType(adapterType),
  }
}

function lineSplit(val: string) {
  return val
    .split(/[\r\n]+/)
    .map(f => f.trim())
    .filter(Boolean)
}

export function parseItems(val: string): TrackItem[] {
  try {
    const parsed: unknown = JSON.parse(val)
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is TrackItem =>
          typeof item === 'string' ||
          (typeof item === 'object' && item !== null),
      )
    }
    if (typeof parsed === 'object' && parsed !== null) {
      return [parsed as Record<string, unknown>]
    }
  } catch {}
  return lineSplit(val)
}

const STACK_KINDS = new Map<string, StackKind>([
  ['QuantitativeTrack', 'quantitative'],
  ['FeatureTrack', 'feature'],
  ['GWASTrack', 'gwas'],
])

export function stackKindOf(trackType: string) {
  return STACK_KINDS.get(trackType)
}

export function trackNameOf(track: AnyTrackConfig) {
  return (track.name as string | undefined) || track.trackId
}

/** A row per track, and a row per member of one that is a stack already. */
export function subadaptersOf(tracks: AnyTrackConfig[]) {
  return tracks.flatMap(track => {
    const adapter = toTrackConfigEntry(track).adapter as Record<string, unknown>
    const members = adapter.subadapters as Record<string, unknown>[] | undefined
    return adapter.type === 'MultiWiggleAdapter' && members?.length
      ? members
      : [{ ...adapter, source: trackNameOf(track) }]
  })
}

interface StudyMark {
  filter?: unknown
  encoding?: { y?: unknown }
}

function plotsScore({ encoding }: StudyMark) {
  const y = encoding?.y as string | { field?: string } | undefined
  return (typeof y === 'object' ? y.field : y) === 'score'
}

function filtersByLd({ filter }: StudyMark) {
  return [filter]
    .flat()
    .some(p => (p as { field?: string } | undefined)?.field === 'ld_role')
}

/**
 * The marks of the first selected study colored by LD, for the stack to be too.
 * Any other plot stays behind, since it may read a column the rest lack.
 */
export function ldMarksOf(tracks: AnyTrackConfig[]) {
  return tracks
    .map(track => {
      const { displays, displayDefaults } = toTrackConfigEntry(track) as {
        displays?: { type?: string; marks?: StudyMark[] }[]
        displayDefaults?: { marks?: StudyMark[] }
      }
      return (
        displays?.find(d => d.type === 'LinearManhattanDisplay')?.marks ??
        displayDefaults?.marks
      )
    })
    .find(marks => marks?.some(filtersByLd) && marks.every(plotsScore))
}

function isBlob(location: FileLocation) {
  return !('uri' in location) && !('localPath' in location)
}

function needsSidecar(adapterType: string) {
  const kind = adapterSpec(adapterType)?.kind
  return kind === 'indexed' || kind === 'sidecar'
}

function member(
  name: string,
  conf: MemberConfig & { type: string },
  trackType: string,
): Member | Refusal {
  const kind = stackKindOf(trackType)
  return kind
    ? { name, conf, kind }
    : { name, reason: `${trackType} data does not stack into rows` }
}

function classifyLocation(
  location: FileLocation,
  name: string,
  guessers: Guessers,
  extra: Record<string, unknown> = {},
) {
  const conf = guessers.guessAdapter(location)
  const { type } = conf
  if (!type || !guessers.hasAdapterType(type)) {
    return { name, reason: 'not a file format JBrowse recognizes' }
  } else if (isBlob(location) && needsSidecar(type)) {
    return {
      name,
      reason: 'needs its index beside it; paste the file URL instead',
    }
  } else {
    return member(
      name,
      { ...conf, type, ...extra },
      guessers.guessTrackType(type, location),
    )
  }
}

export function itemToName(item: TrackItem) {
  return typeof item === 'string'
    ? stripFileExtension(
        getFileName({ uri: item, locationType: 'UriLocation' }),
      )
    : `${item.source ?? item.name ?? getFilenameFromAdapterConfig(item) ?? 'unnamed'}`
}

export function classifyItem(item: TrackItem, guessers: Guessers) {
  const name = itemToName(item)
  if (typeof item === 'string') {
    return classifyLocation(
      { uri: item, locationType: 'UriLocation' },
      name,
      guessers,
    )
  }
  const { type, uri, ...rest } = item
  if (type === undefined && typeof uri === 'string') {
    return classifyLocation(
      { uri, locationType: 'UriLocation' },
      name,
      guessers,
      rest,
    )
  }
  return typeof type === 'string' && guessers.hasAdapterType(type)
    ? member(name, { ...item, type }, guessers.guessTrackType(type))
    : { name, reason: `unknown adapter type "${type}"` }
}

// A dropped file pins its name as `source`, since a blob location carries no
// path for the adapter to derive one from once the session reloads.
export function classifyFile(file: File, guessers: Guessers) {
  const name = stripFileExtension(file.name)
  return classifyLocation(fileToLocation(file), name, guessers, {
    source: name,
  })
}

export function partition(classified: (Member | Refusal)[]) {
  const members: Member[] = []
  const refusals: Refusal[] = []
  for (const c of classified) {
    if ('reason' in c) {
      refusals.push(c)
    } else {
      members.push(c)
    }
  }
  return { members, refusals }
}

export function stackKind(kinds: StackKind[]) {
  const distinct = new Set(kinds)
  return distinct.size > 1 ? 'mixed' : kinds[0]
}

export function isStackKind(
  kind: StackKind | 'mixed' | undefined,
): kind is StackKind {
  return kind !== undefined && kind !== 'mixed'
}

export const MIXED_MESSAGE =
  'Quantitative, feature and GWAS data do not stack together; keep one kind'

/**
 * The canonical assemblies the tracks are on, and whether they share one, so
 * an hg38 track and a GRCh38 one stack and an hg19 one does not.
 */
export function stackAssemblies(
  tracks: AnyTrackConfig[],
  assemblyManager: AssemblyNameResolver,
) {
  const keys = new Set(
    tracks.map(t =>
      canonicalAssemblyNames(getConfAssemblyNamesOrNone(t), assemblyManager)
        .toSorted()
        .join('\t'),
    ),
  )
  return {
    assemblyNames: [...new Set([...keys].flatMap(k => k.split('\t')))].filter(
      Boolean,
    ),
    shared: keys.size <= 1,
  }
}

export function applyName({ name, conf }: Member, newName: string) {
  return newName === name ? conf : { ...conf, source: newName }
}

export function canSubmit({
  kind,
  trackName,
  assembly,
}: {
  kind: StackKind | 'mixed' | undefined
  trackName: string
  assembly: string | undefined
}) {
  return isStackKind(kind) && trackName.trim().length > 0 && !!assembly
}

function bareBigWigUri(conf: MemberConfig) {
  const loc = conf.bigWigLocation as Record<string, unknown> | undefined
  return conf.type === 'BigWigAdapter' &&
    Object.keys(conf).length === 2 &&
    loc &&
    typeof loc.uri === 'string' &&
    Object.keys(loc).every(k => k === 'uri' || k === 'locationType') &&
    (loc.locationType ?? 'UriLocation') === 'UriLocation'
    ? loc.uri
    : undefined
}

export function buildAdapterPayload(confs: MemberConfig[]) {
  const uris = confs.map(bareBigWigUri)
  return uris.every(uri => uri !== undefined)
    ? { bigWigs: uris }
    : { subadapters: confs }
}

interface MultiRowTrackArgs {
  name: string
  assemblyNames: string[]
  adapter: { bigWigs?: string[]; subadapters?: Record<string, unknown>[] }
  kind: StackKind
  /** A GWAS stack's plot, unless it is the default one. */
  marks?: unknown[]
}

// The rows share one axis, where a linear one flattens every study beside a
// strong peak. No significance line: the threshold is the species' and panel's.
function gwasStackDefaults(studies: number, marks: unknown[] | undefined) {
  return {
    height: Math.min(80 * studies, 640),
    rows: 'source',
    encoding: { y: { scale: { type: 'symlog', constant: 5 } } },
    ...(marks ? { marks } : {}),
  }
}

/**
 * A stack of files as one track: quantitative files as a
 * MultiQuantitativeTrack, feature files as a FeatureTrack painting one row per
 * file, GWAS studies as a GWASTrack of a Manhattan plot per study. Shared by
 * the add-track workflow and the track selector's "Create multi-row track".
 */
export function buildMultiRowTrackConf({
  name,
  assemblyNames,
  adapter,
  kind,
  marks,
}: MultiRowTrackArgs) {
  const trackId = makeTrackId({ name })
  const base = {
    trackId,
    name,
    assemblyNames,
    adapter: { type: 'MultiWiggleAdapter', ...adapter },
  }
  switch (kind) {
    case 'quantitative':
      return { ...base, type: 'MultiQuantitativeTrack' }
    case 'gwas':
      return {
        ...base,
        type: 'GWASTrack',
        displayDefaults: gwasStackDefaults(
          adapter.subadapters?.length ?? 1,
          marks,
        ),
      }
    case 'feature':
      return {
        ...base,
        type: 'FeatureTrack',
        displays: [
          {
            type: 'LinearMultiRowFeatureDisplay',
            displayId: `${trackId}-LinearMultiRowFeatureDisplay`,
            rows: 'source',
          },
        ],
      }
  }
}

export function addMultiRowTrack({
  session,
  view,
  ...rest
}: {
  session: SessionWithAddSessionTrack
  view?: { launchTrack: (trackId: string) => Promise<unknown> }
} & MultiRowTrackArgs) {
  addAndShowTrack(session, buildMultiRowTrackConf(rest), view)
}
