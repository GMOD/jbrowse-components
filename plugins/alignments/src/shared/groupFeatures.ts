import {
  PAIR_DIRECTION_LABELS,
  pairDirection,
  pairOrientationToNum,
  svSignalTier,
} from '@jbrowse/alignments-core'
import {
  CIGAR_HAS_SKIP,
  SAM_FLAG_SECOND_IN_PAIR,
  SAM_FLAG_SECONDARY,
  SAM_FLAG_SUPPLEMENTARY,
} from '@jbrowse/cigar-utils'
import {
  STRAND_FIELD,
  categoricalField,
} from '@jbrowse/core/util/categoricalField'
import { MAPQ_BINS } from '@jbrowse/core/util/colorScale'
import { fieldReader } from '@jbrowse/core/util/fieldReader'
import { getOrCreate } from '@jbrowse/core/util/getOrCreate'
import {
  MAX_GROUPS,
  OVERFLOW_GROUP_KEY,
  capGroupKeys,
  overflowLabel,
} from '@jbrowse/core/util/groupKeys'

import { featureChainKey } from './chainGroupingKey.ts'
import { colorFieldKindOf } from './colorFieldDefs.ts'
import { cigarCategoryBitsOf } from './extractCigarFeatures.ts'
import { extractFeatureTagValue } from './extractFeatureTagValue.ts'
import {
  FIRST_OF_PAIR_STRAND_LABELS,
  FACET_LABELS,
  fieldTag,
} from './facetLabels.ts'
import { pairingOf } from './pairing.ts'
import {
  DIMENSION_LEVELS,
  MAPQ_UNAVAILABLE_LEVEL,
  PAIRING_LEVELS,
  READ_LEVEL_LABELS,
  SPLICED_LEVELS,
  SPLIT_LEVELS,
  SV_KIND_LEVELS,
} from './readFieldLevels.ts'
import {
  chainIsSplit,
  forEachAlignedRefName,
  isSplitAlignment,
  readCategoryBitsOf,
} from './splitAlignment.ts'
import { SV_KIND_PRECEDENCE } from './splitReadJunctions.ts'
import { svKindOf } from './svKind.ts'
import {
  MAPQ_UNAVAILABLE,
  firstOfPairStrand,
  getFlags,
  getMappingQuality,
  getMateRefName,
  getStrand,
} from './util.ts'

import type { AlignmentsUnit } from '../LinearAlignmentsDisplay/constants.ts'
import type { InsertSizeBand } from './insertSizeStats.ts'
import type { Pairing, SvKind } from './readFieldLevels.ts'
import type { Facet, ReadDimension, WorkerFacet } from './types.ts'
import type { AssemblyRefNames } from './util.ts'
import type { PairDirection } from '@jbrowse/alignments-core'
import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'

export {
  MAX_GROUPS,
  OVERFLOW_GROUP_KEY,
  compareGroupKeys,
  overflowLabel,
} from '@jbrowse/core/util/groupKeys'

export interface FeatureGroup {
  // '' is the "untagged"/"unknown" sentinel, which `groupKeyRank` sorts
  // second-to-last, ahead of only the overflow bucket.
  key: string
  label: string
  features: Feature[]
  // The keys this group swallowed, on the overflow bucket alone. Present so the
  // main thread can UNION them across regions: the cap runs per worker call, so
  // no one region knows how many values the drawn lane ends up holding — see
  // `overflowLabel`.
  mergedKeys?: string[]
}

interface GroupKey {
  key: string
  label: string
}

// Interned, one per section, because a grouped fetch walks every read. Spelling
// each out also makes a dimension's sections countable here, which is the "keep
// every dimension a closed set" rule of ../RenderAlignmentDataRPC/CLAUDE.md —
// `mateAssembly`, a tag and a field are the ones that can't be listed, and
// MAX_GROUPS guards them. Strand keys are the `strand` vocabulary's, so one
// `facet.sort` names the same sections on the mark display beside this one.
const STRANDS = categoricalField(STRAND_FIELD)
const FWD_KEY = STRANDS.key(1)
const REV_KEY = STRANDS.key(-1)
const FWD_STRAND_GROUP: GroupKey = {
  key: FWD_KEY,
  label: STRANDS.sectionLabel(FWD_KEY),
}
const REV_STRAND_GROUP: GroupKey = {
  key: REV_KEY,
  label: STRANDS.sectionLabel(REV_KEY),
}
const FWD_FIRST_OF_PAIR_GROUP: GroupKey = {
  key: FWD_KEY,
  label: FIRST_OF_PAIR_STRAND_LABELS.forward,
}
const REV_FIRST_OF_PAIR_GROUP: GroupKey = {
  key: REV_KEY,
  label: FIRST_OF_PAIR_STRAND_LABELS.reverse,
}

const STRAND_VALUED: ReadonlySet<string> = new Set([
  'strand',
  'firstOfPairStrand',
] satisfies ReadDimension[])

const LEVEL_ORDER: Readonly<Record<string, readonly string[]>> = {
  ...DIMENSION_LEVELS,
  mapq: [...MAPQ_BINS.map(b => b.key), MAPQ_UNAVAILABLE_LEVEL],
}

// A read field's sections in its own level order, after the values `domain`
// lists
export function sectionOrder(field: string, domain: readonly string[] = []) {
  return categoricalField(STRAND_VALUED.has(field) ? STRAND_FIELD : field, {
    domain: [...domain, ...(LEVEL_ORDER[field] ?? [])],
  }).compare
}

// Everything but `-1` is forward, so an unstranded feature lands in an existing
// section rather than opening a third.
function strandGroup(strand: number, fwd: GroupKey, rev: GroupKey): GroupKey {
  return strand === -1 ? rev : fwd
}

// `getStrand`, never SAM_FLAG_REVERSE: a flagless synteny block reads forward
// under the flag. getStrand carries the rule.
function strandKey(feature: Feature): GroupKey {
  return strandGroup(getStrand(feature), FWD_STRAND_GROUP, REV_STRAND_GROUP)
}

// The fragment's strand, through the same `firstOfPairStrand` the color field
// of that name calls, so a read's section and its color can't disagree.
function firstOfPairStrandKey(feature: Feature): GroupKey {
  return strandGroup(
    firstOfPairStrand(getStrand(feature), getFlags(feature)),
    FWD_FIRST_OF_PAIR_GROUP,
    REV_FIRST_OF_PAIR_GROUP,
  )
}

// The IGV category (LR/RL/RR/LL) through `pairDirection`, never the raw
// `pair_orientation`: F1R2 and F2R1 are one normal LR pair differing only in
// which mate the record is, so the raw string opens up to eight sections, two of
// them "normal". Every other consumer — color field, tooltip, arc palette,
// concordant-pair filter — collapses them the same way. An unrecognized
// orientation is not a category, so it files with the reads that have none.
const NO_PAIR_ORIENTATION_GROUP: GroupKey = {
  key: '',
  label: 'No orientation',
}
function pairOrientationGroup(dir: PairDirection): GroupKey {
  return { key: dir, label: PAIR_DIRECTION_LABELS[dir] }
}
const PAIR_ORIENTATION_GROUPS: Record<PairDirection, GroupKey> = {
  LR: pairOrientationGroup('LR'),
  RL: pairOrientationGroup('RL'),
  RR: pairOrientationGroup('RR'),
  LL: pairOrientationGroup('LL'),
}

function pairOrientationKey(feature: Feature): GroupKey {
  const dir = pairDirection(
    feature.get('pair_orientation') as string | undefined,
  )
  return dir === undefined
    ? NO_PAIR_ORIENTATION_GROUP
    : PAIR_ORIENTATION_GROUPS[dir]
}

const [SPLIT_KEY, UNSPLIT_KEY] = SPLIT_LEVELS
const SPLIT_GROUP: GroupKey = {
  key: SPLIT_KEY,
  label: READ_LEVEL_LABELS.split[SPLIT_KEY],
}
const UNSPLIT_GROUP: GroupKey = {
  key: UNSPLIT_KEY,
  label: READ_LEVEL_LABELS.split[UNSPLIT_KEY],
}

// Reads that cross a breakpoint and reads that don't — at an SV locus, the
// evidence and the background. `isSplitAlignment` is the "Show only split
// alignments" filter's test and the sort's `READ_SPLIT`.
function splitKey(feature: Feature): GroupKey {
  return isSplitAlignment(feature) ? SPLIT_GROUP : UNSPLIT_GROUP
}

const [SPLICED_KEY, UNSPLICED_KEY] = SPLICED_LEVELS
const SPLICED_GROUP: GroupKey = {
  key: SPLICED_KEY,
  label: READ_LEVEL_LABELS.spliced[SPLICED_KEY],
}
const UNSPLICED_GROUP: GroupKey = {
  key: UNSPLICED_KEY,
  label: READ_LEVEL_LABELS.spliced[UNSPLICED_KEY],
}

// Over the whole record, as the spliced filter and sort ask it.
function isSpliced(feature: Feature) {
  return (cigarCategoryBitsOf(feature) & CIGAR_HAS_SKIP) !== 0
}

function splicedKey(feature: Feature): GroupKey {
  return isSpliced(feature) ? SPLICED_GROUP : UNSPLICED_GROUP
}

const PAIRING_GROUPS = Object.fromEntries(
  PAIRING_LEVELS.map(key => [
    key,
    { key, label: READ_LEVEL_LABELS.pairing[key] },
  ]),
) as Record<Pairing, GroupKey>

function pairingKey(feature: Feature): GroupKey {
  return PAIRING_GROUPS[
    pairingOf(
      getFlags(feature),
      pairOrientationToNum(
        feature.get('pair_orientation') as string | undefined,
      ),
    )
  ]
}

const SV_KIND_GROUPS = Object.fromEntries(
  SV_KIND_LEVELS.map(key => [
    key,
    { key, label: READ_LEVEL_LABELS.svKind[key] },
  ]),
) as Record<SvKind, GroupKey>

function higherRanked(a: SvKind | undefined, b: SvKind) {
  return a !== undefined &&
    SV_KIND_PRECEDENCE.indexOf(a) <= SV_KIND_PRECEDENCE.indexOf(b)
    ? a
    : b
}

// Each read's band, by its chain: the most specific band among the chain's SV
// evidence records, as the filter judges evidence, or `none`, so that band
// holds exactly the reads Only SV evidence hides. Over the whole fetch at once
// and with no chain built, so only an evidence record is classified.
function svKindKeys(
  features: Feature[],
  insertSizeBand: InsertSizeBand | undefined,
) {
  const chainKeys = features.map(featureChainKey)
  const best = new Map<string, SvKind>()
  for (let i = 0; i < features.length; i++) {
    const feature = features[i]!
    const bits = readCategoryBitsOf(feature)
    if (svSignalTier(bits) > 0) {
      const key = chainKeys[i]!
      best.set(
        key,
        higherRanked(best.get(key), svKindOf(feature, insertSizeBand, bits)),
      )
    }
  }
  return chainKeys.map(key => SV_KIND_GROUPS[best.get(key) ?? 'none'])
}

// A read's mate reference, or a synteny block's query contig.
function mateRefNameKey(
  feature: Feature,
  _insertSizeBand?: InsertSizeBand,
  refNames?: AssemblyRefNames,
): GroupKey {
  const name = getMateRefName(feature, refNames)
  return name
    ? { key: name, label: name }
    : { key: '', label: 'No mate reference' }
}

/** A set of references as one section, `chr22 + chr9`. */
export function refNameSetKey(names: readonly string[]): GroupKey {
  const key = names.join(' + ')
  return { key, label: key }
}

// Each read's `alignedRefNames`: every reference its chain's records align
// to, a pair's two mates and each split piece included. A chain on one
// reference holds the name alone, so an unsplit fetch builds no set.
function chainAlignedRefNames(
  features: Feature[],
  refNames?: AssemblyRefNames,
) {
  const chainKeys = features.map(featureChainKey)
  const held = new Map<string, string | Set<string>>()
  for (let i = 0; i < features.length; i++) {
    const chain = chainKeys[i]!
    forEachAlignedRefName(features[i]!, fileName => {
      const name = refNames?.get(fileName) ?? fileName
      const names = held.get(chain)
      if (names === undefined) {
        held.set(chain, name)
      } else if (typeof names === 'string') {
        if (names !== name) {
          held.set(chain, new Set([names, name]))
        }
      } else {
        names.add(name)
      }
    })
  }
  const sorted = new Map<string, readonly string[]>()
  return chainKeys.map(chain =>
    getOrCreate(sorted, chain, () => {
      const names = held.get(chain)!
      return typeof names === 'string' ? [names] : [...names].sort()
    }),
  )
}

function chainAlignedRefNameKeys(
  features: Feature[],
  _insertSizeBand?: InsertSizeBand,
  refNames?: AssemblyRefNames,
) {
  const keys = new Map<readonly string[], GroupKey>()
  return chainAlignedRefNames(features, refNames).map(names =>
    getOrCreate(keys, names, () => refNameSetKey(names)),
  )
}

// One section per mate sample of an all-vs-all synteny track. `mate.assemblyName`
// is the loaded assembly when it is listed, else the bare PanSN sample prefix
// (a sample/haplotype, not necessarily a species).
function mateAssemblyKey(feature: Feature): GroupKey {
  const mate = feature.get('mate') as { assemblyName?: string } | undefined
  const assemblyName = mate?.assemblyName
  return assemblyName
    ? { key: assemblyName, label: assemblyName }
    : { key: '', label: 'No mate assembly' }
}

const MAPQ_UNAVAILABLE_GROUP: GroupKey = {
  key: MAPQ_UNAVAILABLE_LEVEL,
  label: 'MAPQ unavailable',
}

function mapqKey(feature: Feature): GroupKey {
  const mapq = getMappingQuality(feature)
  if (mapq !== MAPQ_UNAVAILABLE) {
    for (const bin of MAPQ_BINS) {
      if (mapq >= bin.min) {
        return bin
      }
    }
  }
  return MAPQ_UNAVAILABLE_GROUP
}

// Every group runs the whole spine, and its coverage pipeline allocates
// region-width depth arrays before uploading a per-bp GPU buffer that alone
// approaches the device limit at chromosome scale, so `MAX_GROUPS` is what
// keeps a UMI-style `RX`/`MI` tag from paying that thousands of times over.
// Every read dimension but `mateRefName`, `alignedRefNames` and
// `mateAssembly` is a closed set of at most five keys; a tag, a field and a
// `jexl:` facet are open too, and GroupByDialog refuses `tag` up front with
// the distinct values in hand.

// The tail past `MAX_GROUPS` merges into one overflow section rather than
// dropping its reads, by `capGroupKeys`, so which groups survive follows from
// the key set alone and not from per-region read counts. The cap is
// region-local: it bounds the per-group region-width cost, which is what
// actually blows up, but two regions can cut their key sets at different
// places. A value one region merged and another kept then splits its reads
// between its own lane and the overflow lane (`splitOverflowKeys`).
function orderGroups(groups: FeatureGroup[], field: string) {
  const compare = sectionOrder(field)
  const ordered = groups.sort((a, b) => compare(a.key, b.key))
  const { sectionOf, mergedCount } = capGroupKeys(ordered.map(g => g.key))
  if (mergedCount === 0) {
    return ordered
  }
  const kept: FeatureGroup[] = []
  const overflow: FeatureGroup[] = []
  for (const g of ordered) {
    ;(sectionOf(g.key) === g.key ? kept : overflow).push(g)
  }
  kept.push({
    key: OVERFLOW_GROUP_KEY,
    label: overflowLabel(overflow.length),
    features: overflow.flatMap(g => g.features),
    mergedKeys: overflow.map(g => g.key),
  })
  return kept
}

function appendFeature(
  groups: Map<string, FeatureGroup>,
  feature: Feature,
  { key, label }: GroupKey,
) {
  const group = groups.get(key)
  if (group) {
    group.features.push(feature)
  } else {
    groups.set(key, { key, label, features: [feature] })
  }
}

// Partition the fetched reads into ordered sections. A read unit keys each read
// by itself; a chain unit, or a dimension keying the whole fetch (`keyAll`),
// keys each chain as a whole, so no chain splits across sections and breaks
// its connecting lines. `insertSizeBand` is the one the region's insert-size
// colors read, by which `svKind` files a too-close LR pair as an insertion.
export function partitionFeatures(
  features: Feature[],
  facet: WorkerFacet | undefined,
  jexl?: JexlInstance,
  insertSizeBand?: InsertSizeBand,
  refNames?: AssemblyRefNames,
): FeatureGroup[] {
  if (!facet) {
    return [{ key: '', label: '', features }]
  }
  const keyer = groupKeyer(facet.field, jexl)
  const groups = new Map<string, FeatureGroup>()
  const { keyAll } = keyer
  if (keyAll) {
    const keys = keyAll(features, insertSizeBand, refNames)
    for (let i = 0; i < features.length; i++) {
      appendFeature(groups, features[i]!, keys[i]!)
    }
  } else if (facet.unit === 'chain') {
    const chains = new Map<string, Feature[]>()
    for (const feature of features) {
      getOrCreate(chains, featureChainKey(feature), () => []).push(feature)
    }
    for (const chain of chains.values()) {
      const groupKey =
        keyer.chainKey?.(chain, insertSizeBand) ??
        keyer.key(chainRepresentative(chain), insertSizeBand, refNames)
      for (const feature of chain) {
        appendFeature(groups, feature, groupKey)
      }
    }
  } else {
    for (const feature of features) {
      appendFeature(
        groups,
        feature,
        keyer.key(feature, insertSizeBand, refNames),
      )
    }
  }
  return orderGroups([...groups.values()], facet.field)
}

// The read a chain's group key comes from: a primary, preferring read1 so the
// key doesn't depend on fetch order. A chain holding only supplementary/secondary
// records has no fragment-level answer, so it falls back to its first read.
function chainRepresentative(chain: Feature[]): Feature {
  let primary: Feature | undefined
  for (const f of chain) {
    const flags = getFlags(f)
    if (!(flags & (SAM_FLAG_SUPPLEMENTARY | SAM_FLAG_SECONDARY))) {
      if (!(flags & SAM_FLAG_SECOND_IN_PAIR)) {
        return f
      }
      primary ??= f
    }
  }
  return primary ?? chain[0]!
}

export interface FacetDimension<K extends ReadDimension = ReadDimension> {
  field: K
  // Whether the dimension describes the FRAGMENT rather than the record, so a
  // chain-unit partition can key a whole chain off its representative read.
  //
  // NOT "every read of the chain yields this key", which two of the dimensions
  // marked true fail: a supplementary segment carries its own strand and its own
  // `pair_orientation` from its own start and length, so an inverted split makes
  // `firstOfPairStrand` and `pairOrientation` disagree with their primary. The
  // primary read1 holds the fragment's answer either way — the same read
  // `attachChainFields` takes pair orientation off. `mapq` and `strand` are false
  // because a chain has no single answer: its two mates genuinely point opposite
  // ways and map with their own confidence.
  //
  // Whether chain mode HONORS the dimension is `isChainFacetable`.
  fragmentLevel: boolean
  // Not meaningful for ordinary alignment reads, so it is kept out of the general
  // "Group by" radios and surfaced by the display that supports it —
  // LGVSyntenyDisplay's menus.ts owns mateAssembly.
  hidden?: boolean
  // `insertSizeBand` is the region's, which only `svKind` reads, and `refNames`
  // the assembly's names, which only a dimension keyed by a reference reads
  key: (
    feature: Feature,
    insertSizeBand: InsertSizeBand | undefined,
    refNames?: AssemblyRefNames,
  ) => GroupKey
  // Key for a whole chain, for a dimension the representative read cannot answer
  // for — it answers "is the primary read1 like this", not "is any read of this
  // fragment". Supplying one, or `keyAll`, is also what makes a per-read
  // dimension groupable in chain mode (`isChainFacetable`).
  chainKey?: (
    chain: Feature[],
    insertSizeBand: InsertSizeBand | undefined,
  ) => GroupKey
  // A set-valued dimension's members for every read of a fetch, each by its
  // whole chain as `keyAll` keys it; a filter entry needs one member to pass
  membersAll?: (features: Feature[]) => readonly (readonly string[])[]
  // Keys every read of a fetch at once, each by its whole chain, in either
  // unit: for a dimension the filter judging its evidence reads per chain
  keyAll?: (
    features: Feature[],
    insertSizeBand: InsertSizeBand | undefined,
    refNames?: AssemblyRefNames,
  ) => GroupKey[]
}

// The one registry of read dimensions. Keyed by ReadDimension, so a new member
// is a compile error until it is classified here; each entry's `field` is
// pinned to its own key, because `pickFacetOptions` maps to that field and a
// plain Record would accept one naming a sibling. Insertion order is the menu
// order. Labels live in the React-free facetLabels.ts (see its header),
// joined to this registry by `pickFacetOptions` alone. A column facet keying
// each read by its base at one position was declined (2026-11-22).
export const FACET_DIMENSIONS: {
  [K in ReadDimension]: FacetDimension<K>
} = {
  strand: {
    field: 'strand',
    fragmentLevel: false,
    key: strandKey,
  },
  firstOfPairStrand: {
    field: 'firstOfPairStrand',
    fragmentLevel: true,
    key: firstOfPairStrandKey,
  },
  pairOrientation: {
    field: 'pairOrientation',
    fragmentLevel: true,
    key: pairOrientationKey,
  },
  // A chain takes its representative's level, and one holding only its
  // supplementary falls back to that record, so `nonPrimary` can be a section
  // in chain mode too.
  pairing: {
    field: 'pairing',
    fragmentLevel: true,
    key: pairingKey,
  },
  // Chain mode is where this one earns its keep — long-read SV viewing is linked
  // reads plus split-read evidence — so it states the chain's key rather than
  // being dropped there. One mate can be split where the other is not, and the
  // fragment has split evidence if either does, which no single read answers.
  split: {
    field: 'split',
    fragmentLevel: false,
    key: splitKey,
    chainKey: chain => (chainIsSplit(chain) ? SPLIT_GROUP : UNSPLIT_GROUP),
  },
  spliced: {
    field: 'spliced',
    fragmentLevel: false,
    key: splicedKey,
    chainKey: chain =>
      chain.some(isSpliced) ? SPLICED_GROUP : UNSPLICED_GROUP,
  },
  svKind: {
    field: 'svKind',
    fragmentLevel: false,
    key: (feature, insertSizeBand) =>
      SV_KIND_GROUPS[svKindOf(feature, insertSizeBand)],
    keyAll: svKindKeys,
  },
  mapq: {
    field: 'mapq',
    fragmentLevel: false,
    key: mapqKey,
  },
  // As `mateAssembly`, the data decides how many sections there are, so it
  // stays out of the radios; a config or the agent API names it.
  mateRefName: {
    field: 'mateRefName',
    fragmentLevel: true,
    hidden: true,
    key: mateRefNameKey,
  },
  // Out of the radios as `mateRefName` is. A read answers with its whole
  // chain's set, so a pair whose read2 alone is split keeps both mates in one
  // section in either unit.
  alignedRefNames: {
    field: 'alignedRefNames',
    fragmentLevel: false,
    hidden: true,
    key: (feature, insertSizeBand, refNames) =>
      chainAlignedRefNameKeys([feature], insertSizeBand, refNames)[0]!,
    keyAll: chainAlignedRefNameKeys,
    membersAll: chainAlignedRefNames,
  },
  mateAssembly: {
    field: 'mateAssembly',
    fragmentLevel: true,
    hidden: true,
    key: mateAssemblyKey,
  },
}

export function isReadDimension(field: string): field is ReadDimension {
  return Object.hasOwn(FACET_DIMENSIONS, field)
}

function readDimension(field: string) {
  return isReadDimension(field) ? FACET_DIMENSIONS[field] : undefined
}

/**
 * A field's value off one read: a tag through the tag block's targeted decode
 * (`extractFeatureTagValue`), since this runs per read and `get('tags')`
 * decodes every tag on it to answer one; any other field, path or `jexl:`
 * expression through `fieldReader`, which throws here on one that does not
 * compile.
 */
export function readFieldReader(
  field: string,
  jexl: JexlInstance | undefined,
): (feature: Feature) => unknown {
  const tag = fieldTag(field)
  return tag === undefined
    ? fieldReader(field, jexl)
    : (feature: Feature) => extractFeatureTagValue(feature, tag)
}

// A field no read dimension names keys by its value, labelled the way the
// feature displays label a section.
function valueKeyer(
  field: string,
  jexl: JexlInstance | undefined,
): FacetDimension['key'] {
  const { key, sectionLabel } = categoricalField(fieldTag(field) ?? field)
  const read = readFieldReader(field, jexl)
  return feature => {
    const value = key(read(feature))
    return { key: value, label: sectionLabel(value) }
  }
}

// What a facet's field partitions by: a read dimension's own keys, or the
// field's value. Built once per fetch, so the per-read call is the keyer alone.
function groupKeyer(
  field: string,
  jexl?: JexlInstance,
): Pick<FacetDimension, 'key' | 'chainKey' | 'keyAll'> {
  return readDimension(field) ?? { key: valueKeyer(field, jexl) }
}

/**
 * The value each read takes for a field, as a facet keys its section: a read
 * dimension's own key, or its chain's where the dimension keys the whole
 * fetch, a tag's value or a field's, a path or a `jexl:` expression included.
 * A field the color bake paints from a value per read reads it here too, so
 * the two channels name a read alike.
 */
export function fieldValues(
  field: string,
  features: Feature[],
  jexl?: JexlInstance,
  refNames?: AssemblyRefNames,
) {
  const { key, keyAll } = groupKeyer(field, jexl)
  return (
    keyAll?.(features, undefined, refNames) ??
    features.map(f => key(f, undefined, refNames))
  ).map(k => k.key)
}

// Whether chain mode can honor a facet: the chain has to resolve to one key,
// which holds when the representative read answers for the fragment or when the
// dimension states the chain's key itself, through `chainKey` or `keyAll`. A tag
// or a field keys the chain off its representative read. Derived rather than
// asserted as a third field, so a chain keyer written without a matching flag
// can't sit there unreachable while the dimension degrades to ungrouped.
export function isChainFacetable(field: string | undefined) {
  if (field === undefined) {
    return false
  }
  const dimension = readDimension(field)
  return (
    dimension === undefined ||
    dimension.fragmentLevel ||
    dimension.chainKey !== undefined ||
    dimension.keyAll !== undefined
  )
}

// The grouping a fetch can actually honor. A per-read dimension in chain mode (an
// old session with strand + chain, say) degrades to ungrouped rather than
// splitting chains across sections and breaking their connecting lines.
export function facetForUnit(facet: Facet | undefined, unit: AlignmentsUnit) {
  return unit === 'chain' && !isChainFacetable(facet?.field) ? undefined : facet
}

/**
 * A facet over a field that no fetched read answers, for the corner notice:
 * the reads come back as one section keyed `''`. A read dimension and a tag
 * answer for every read, a tag's `''` being its own "untagged" section.
 */
export function facetValueNotices(
  facet: Facet | undefined,
  keys: readonly string[],
): string[] {
  return facet &&
    !isReadDimension(facet.field) &&
    fieldTag(facet.field) === undefined &&
    keys.length === 1 &&
    keys[0] === ''
    ? [
        `facet: no read here carries a value for ${facet.field}, so every read is in one section`,
      ]
    : []
}

// Names a writer reaches for when they mean the insert size, which no BAM or
// CRAM read answers to
const INSERT_SIZE_NAMES = new Set(['insertSize', 'insert_size', 'tlen', 'TLEN'])

/**
 * A color field that no fetched read answers, for the corner notice: every
 * read takes the no-value color. A read dimension and a tag are left
 * alone, as `facetValueNotices` leaves them, since missing means something
 * there. `values` is each fetched group's per-read column.
 */
export function colorValueNotices(
  field: string | undefined,
  values: Iterable<readonly string[]>,
): string[] {
  if (
    field === undefined ||
    colorFieldKindOf(field) !== 'tag' ||
    fieldTag(field) !== undefined ||
    isReadDimension(field)
  ) {
    return []
  }
  let reads = 0
  for (const column of values) {
    if (column.some(value => value !== '')) {
      return []
    }
    reads += column.length
  }
  const hint = INSERT_SIZE_NAMES.has(field)
    ? '; "insertSizeAndOrientation" colors by insert size'
    : ''
  return reads > 0
    ? [
        `encoding.color.field: no read here carries a value for ${field}, so every read takes the no-value color${hint}`,
      ]
    : []
}

const LISTED_SPLIT_KEYS = 3

/**
 * The values whose reads split between their own section and the overflow
 * section, for the corner notice: one displayed region merged them past the
 * cap and another kept them (`splitOverflowKeys`).
 */
export function overflowSplitNotices(keys: readonly string[]): string[] {
  const listed = keys.slice(0, LISTED_SPLIT_KEYS).join(', ')
  const rest = keys.length - LISTED_SPLIT_KEYS
  const named = rest > 0 ? `${listed} and ${rest} more` : listed
  const split =
    keys.length > 1
      ? 'their reads split between their own sections'
      : 'its reads split between its own section'
  return keys.length > 0
    ? [
        `facet: ${named} passed the ${MAX_GROUPS}-section cap in one region but not another, so ${split} and the merged one`,
      ]
    : []
}

/** What `facet` says that `unit` cannot draw, for the corner notice. */
export function facetUnitNotices(
  facet: Facet | undefined,
  unit: AlignmentsUnit,
): string[] {
  return facet && facetForUnit(facet, unit) === undefined
    ? [
        `facet: reads of one pair can differ in ${facet.field}, so unit: "chain" draws one ungrouped section`,
      ]
    : []
}

// Dimensions as menu radio options, in the given order: the one join between the
// registry above and the label table, so no call site re-spells a label. The
// alignments menu takes every non-hidden dimension, LGVSyntenyDisplay a curated
// three. Mirrors colorFieldOptions.
export function pickFacetOptions(...fields: ReadDimension[]) {
  return fields.map(field => ({ type: field, label: FACET_LABELS[field] }))
}

/**
 * What the worker partitions by: the field, and in chain mode the chain as the
 * unit a section keeps whole. The domain only orders the sections, which the
 * main thread does, so a reorder refetches nothing — and ungrouped sends no
 * facet at all, so toggling chain mode over ungrouped data refetches nothing
 * either.
 */
export function workerFacet(
  facet: Facet | undefined,
  unit: AlignmentsUnit,
): WorkerFacet | undefined {
  return facet === undefined
    ? undefined
    : { field: facet.field, ...(unit === 'chain' ? { unit } : {}) }
}

/**
 * The band `normalInsertSize` pins, which the insert-size colors read in place
 * of the sampled one, for the worker while the facet or the filter reads
 * `svKind`, the one worker read of it; otherwise none, so editing the band
 * refetches nothing the worker would compute alike.
 */
export function workerInsertSizeBand(
  facet: Facet | undefined,
  filter: readonly FieldPredicate[],
  pinned: InsertSizeBand | undefined,
) {
  return facet?.field === 'svKind' || filter.some(p => p.field === 'svKind')
    ? pinned
    : undefined
}
