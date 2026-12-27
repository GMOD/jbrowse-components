import { readConfObject } from '@jbrowse/core/configuration'
import { shorten2 } from '@jbrowse/core/util'
import { openLocation } from '@jbrowse/core/util/io'
import { getSamplesTsvSources } from '@jbrowse/core/util/samplesTsv'
import {
  cutTree,
  leafNames,
  newickNotice,
  readNewick,
  writeNewick,
} from '@jbrowse/tree-sidebar/newick'

import type { MafRow } from '../types.ts'
import type { MafAdapterConfigModel } from './mafAdapterConfigSchemaFields.ts'
import type { NewickNode } from '@gmod/newick'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { FileLocation, UriLocation } from '@jbrowse/core/util'
import type { SamplesTsvRow } from '@jbrowse/core/util/samplesTsv'

export interface SampleConfigEntry {
  id: string
  label?: string
  color?: string
  assemblyName?: string
  assemblyConfigLocation?: UriLocation
  [attribute: string]: unknown
}

export type SampleConfig = (string | SampleConfigEntry)[]

/**
 * The `samples` slot as rows. A config entry keeps its published `id` key,
 * which becomes the row's `name`.
 *
 * Each entry is read on its own — a bare name or an object — so an array may
 * mix the two. It used to be typed off element 0, which read
 * `["hg38", {"id": "mm10"}]` as two objects and gave the second row an
 * `undefined` id.
 *
 * Ids are trimmed here rather than at the comparison, because they are matched
 * against the file's source tokens character for character (`matchSampleId`):
 * a stray space is a total mismatch that looks like a correct config, and these
 * come from a hand-written JSON array or a pasted-in list. One trim means the
 * id the sidebar labels a row with, the id `rowIndexBySrc` keys on and the id
 * the adapter matches are the same string.
 *
 * Every other key of an entry is an attribute of its row, as `clade`.
 *
 * An entry naming nothing is dropped rather than becoming a nameless row — it
 * used to throw out of sample resolution, which fails the whole track.
 */
export function normalizeSamples(r: SampleConfig): MafRow[] {
  return r.flatMap(s => {
    // `Partial`, because `samples` is a frozen slot: nothing has checked that
    // an object entry carries an id at all, and the declared `string` is the
    // contract rather than a fact about the config that was loaded.
    const entry: Partial<SampleConfigEntry> =
      typeof s === 'string' ? { id: s } : s
    const {
      id,
      label,
      color,
      assemblyName,
      assemblyConfigLocation,
      ...attributes
    } = entry
    const name = id?.trim()
    return name
      ? [
          {
            ...attributes,
            name,
            label: label ?? name,
            color,
            ...(assemblyName ? { assemblyName } : {}),
            ...(assemblyConfigLocation ? { assemblyConfigLocation } : {}),
          },
        ]
      : []
  })
}

/**
 * Depth-first collection of the leaf (tip) names of a parsed Newick tree, in
 * left-to-right order — which is row order, so the traversal order is the
 * contract and not an implementation detail.
 *
 * Trimmed for the same reason config ids are: a leaf name is a sample id, and a
 * `.nh` written with a space after a comma carries it into the name, where it
 * matches no source token in the file.
 */
export function collectLeafNames(node: NewickNode) {
  return leafNames(node)
    .map(name => name.trim())
    .filter(name => name !== '')
}

/**
 * Merge a parsed Newick tree with per-sample config overrides. Leaf order
 * drives row order; `configSamples` supplies label/color for matching ids.
 * Leaves with no override get `{ name, label: name }`.
 */
export function resolveSamplesFromTree(
  treeNewick: string,
  configSamples: MafRow[],
): MafRow[] {
  const overrides = new Map(configSamples.map(s => [s.name, s]))
  return collectLeafNames(readGuideTree(treeNewick)).map(
    name => overrides.get(name) ?? { name, label: name },
  )
}

/**
 * Resolve a track's sample set + guide tree. The sample set fixes which
 * genomes get a row, the row order, and how source tokens are split (via
 * `matchSampleId`). Resolution:
 * - With a tree: its leaf names are the set + order (so the sidebar tree lines
 *   up with the rows); any `samples` config supplies label/color overrides,
 *   matched by id, and an entry the tree lacks is a warning.
 * - Without a tree: the `samples` config is the set, in its listed order.
 * - With neither: empty — the caller discovers the genomes from the data.
 *
 * A `samplesTsvLocation` table then narrows that set to its rows, keeping the
 * set's order, and its cells win over the `samples` entries. With neither a
 * tree nor `samples`, its rows are the set.
 *
 * Tree/config names carry the haplotype suffix (`Species1.1`) that
 * `matchSampleId` resolves exactly.
 *
 * Each adapter holds this in a `cachedSetup` as its `getSamples` field, because
 * every alignment and summary RPC opens with `loadMafSamplesAdapter` — which
 * calls `getSamples()` — and `openLocation` builds a fresh `RemoteFile` each
 * time, so an uncached read re-downloads and re-parses the Newick tree once per
 * region per navigation. The set is config-derived and cannot change without a
 * new adapter, so one read per adapter is all it can ever need.
 */
export async function getSamplesFromConfig(
  treeLocation: FileLocation | undefined,
  samplesConfig: SampleConfig,
  samplesTsvLocation?: FileLocation,
  pluginManager?: PluginManager,
  signal?: AbortSignal,
) {
  const treeNewick = treeLocation
    ? await openLocation(treeLocation, pluginManager).readFile({
        encoding: 'utf8',
        signal,
      })
    : undefined

  const configSamples = normalizeSamples(samplesConfig)
  const samples = treeNewick
    ? resolveSamplesFromTree(treeNewick, configSamples)
    : configSamples
  const drawn = new Set(samples.map(s => s.name))
  const notInTree = configSamples.filter(s => !drawn.has(s.name))
  const treeWarnings = notInTree.length
    ? [
        `${notInTree.length} of the ${configSamples.length} species in the samples slot are not in the guide tree, which sets the rows, and are not shown: ${shorten2(notInTree.map(s => s.name).join(','))}`,
      ]
    : []

  if (!samplesTsvLocation) {
    return { samples, treeNewick, warnings: treeWarnings }
  }
  const { sources, warnings } = await getSamplesTsvSources({
    location: samplesTsvLocation,
    names: samples.length ? samples.map(s => s.name) : undefined,
    namesLabel: treeNewick ? 'the guide tree' : 'the samples slot',
    pluginManager,
    opts: { signal },
  })
  const merged = mergeSamplesTsv(samples, sources)
  return {
    samples: merged,
    treeNewick:
      treeNewick && merged.length < samples.length
        ? pruneTree(treeNewick, merged)
        : treeNewick,
    warnings: [...treeWarnings, ...warnings],
  }
}

function mergeSamplesTsv(samples: MafRow[], rows: SamplesTsvRow[]): MafRow[] {
  const byName = new Map(rows.map(row => [row.name, row]))
  const base = samples.length
    ? samples.filter(s => byName.has(s.name))
    : rows.map(row => ({ name: row.name, label: row.name }))
  return base.map(sample => {
    // a location object, which no table cell spells
    const { assemblyConfigLocation: _cell, ...cells } = byName.get(sample.name)!
    return { ...sample, ...cells }
  })
}

function readGuideTree(treeNewick: string) {
  const { tree, problem } = readNewick(treeNewick)
  if (problem !== undefined) {
    throw new Error(newickNotice('The guide tree (treeLocation)', problem))
  }
  return tree
}

function pruneTree(treeNewick: string, samples: MafRow[]) {
  const pruned = cutTree(
    readGuideTree(treeNewick),
    new Set(samples.map(s => s.name)),
  )
  return pruned ? writeNewick(pruned) : undefined
}

/**
 * {@link getSamplesFromConfig} against a MAF adapter's own slots — what
 * `MafAdapterBase` holds in `getSamples`.
 */
export function getSamplesFromAdapter(
  conf: MafAdapterConfigModel,
  pluginManager: PluginManager | undefined,
  signal?: AbortSignal,
) {
  return getSamplesFromConfig(
    readConfObject(conf, 'treeLocation'),
    readConfObject(conf, 'samples'),
    readConfObject(conf, 'samplesTsvLocation'),
    pluginManager,
    signal,
  )
}
