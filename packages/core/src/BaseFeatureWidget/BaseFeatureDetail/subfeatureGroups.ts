import { hasSubfeatures } from '../SequenceFeatureDetails/featureTypeUtil.ts'

import type { SimpleFeatureSerialized } from '../../util/index.ts'

export interface SubfeatureCard {
  feature: SimpleFeatureSerialized
  /** the same subfeature before any `formatDetails` callback ran */
  unformatted?: SimpleFeatureSerialized
}

export interface Part {
  feature: SimpleFeatureSerialized
  /** the same part before any `formatDetails` callback ran */
  unformatted?: SimpleFeatureSerialized
  /**
   * what this part carries that neither its group nor its parent says. What a
   * feature's parts all say is on the last of them alone
   */
  own: Record<string, unknown>
}

export interface PartsGroup {
  type: string
  /**
   * each feature's parts, in transcription order: 5′ to 3′ on the parent's
   * strand. A feature has several where the file writes it over several lines
   */
  features: Part[][]
  /** attributes every part carries with one value */
  shared: Record<string, unknown>
  phased: boolean
}

export interface Subfeatures {
  /** subfeatures with children of their own, a gene's transcripts */
  cards: SubfeatureCard[]
  /** the leaf subfeatures, one group per type */
  groups: PartsGroup[]
}

// what a part's row already says, or the nesting does: GFF3's `ID` and
// `Parent` link a part to the transcript it sits in. Lowercase, matched
// against a lowercased key
const shownByRow = new Set([
  'refname',
  'start',
  'end',
  'strand',
  'type',
  'uniqueid',
  'subfeatures',
  'phase',
  'id',
  'parent',
])

function sameValue(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b)
}

function partsGroup(
  type: string,
  members: SubfeatureCard[],
  parent: SimpleFeatureSerialized,
): PartsGroup {
  const twins = members.toSorted((a, b) =>
    parent.strand === -1
      ? b.feature.end - a.feature.end
      : a.feature.start - b.feature.start,
  )
  const sorted = twins.map(twin => twin.feature)
  // GFF3 writes a feature that crosses introns as a line per piece, all of one
  // ID, and a parser keeps the lines of a child apart
  const byId = Map.groupBy(
    twins,
    ({ feature, unformatted = feature }) => unformatted.id ?? feature.uniqueId,
  )
  const ownKeys = (part: SimpleFeatureSerialized) =>
    Object.keys(part).filter(
      key =>
        !shownByRow.has(key.toLowerCase()) &&
        part[key] != null &&
        !sameValue(part[key], parent[key]),
    )
  const [first] = sorted
  const keys = [...new Set(sorted.flatMap(ownKeys))]
  const sharedBy = (rows: SimpleFeatureSerialized[], key: string) =>
    rows.every(row => row[key] != null && sameValue(row[key], rows[0]?.[key]))
  const sharedKeys = new Set(keys.filter(key => sharedBy(sorted, key)))
  return {
    type,
    features: [...byId.values()].map(parts => {
      const rows = parts.map(part => part.feature)
      const said = new Set(keys.filter(key => sharedBy(rows, key)))
      return parts.map(({ feature, unformatted }, idx) => ({
        feature,
        unformatted,
        own: Object.fromEntries(
          ownKeys(feature)
            .filter(
              key =>
                !sharedKeys.has(key) &&
                (idx === rows.length - 1 || !said.has(key)),
            )
            .map(key => [key, feature[key]]),
        ),
      }))
    }),
    shared: Object.fromEntries([...sharedKeys].map(key => [key, first?.[key]])),
    phased: sorted.some(part => part.phase != null),
  }
}

// a group sits where its 5′-most part does, the larger first on a tie, so a
// transcript reads exons, the 5′ UTR, CDS, start and stop codons, 3′ UTR
function byTranscriptionOrder(strand: number | undefined) {
  const fivePrime = (group: PartsGroup) => {
    const first = group.features[0]?.[0]
    return first === undefined
      ? 0
      : strand === -1
        ? -first.feature.end
        : first.feature.start
  }
  return (a: PartsGroup, b: PartsGroup) =>
    fivePrime(a) - fivePrime(b) ||
    b.features.flat().length - a.features.flat().length
}

/**
 * A feature's subfeatures as the details panel lists them. A subfeature with
 * children of its own, a transcript in a gene, is a card to read on its own.
 * One without, an exon or a CDS, is a part: parts of one type are one group,
 * and a part states only what neither its group nor its parent already says.
 * Parts sharing an `id` are one feature's, and sit together.
 *
 * Which is which is read off `unformatted`, as the transcript menu reads it, so
 * a callback hiding a transcript's exons hides those rows and leaves the card
 * the menu names.
 */
export function subfeatureGroups(
  feature: SimpleFeatureSerialized,
  unformatted?: SimpleFeatureSerialized,
): Subfeatures {
  const raws = (unformatted ?? feature).subfeatures ?? []
  const isCard = (idx: number) => {
    const raw = raws[idx]
    return raw !== undefined && hasSubfeatures(raw)
  }
  const twins = (feature.subfeatures ?? []).map((sub, idx) => {
    const uniqueId = `${feature.uniqueId}_${idx}`
    const raw = unformatted?.subfeatures?.[idx]
    return {
      feature: { ...sub, uniqueId },
      unformatted: raw ? { ...raw, uniqueId } : undefined,
    }
  })
  const leaves = Map.groupBy(
    twins.filter((_, idx) => !isCard(idx)),
    twin => twin.feature.type ?? 'subfeature',
  )
  return {
    cards: twins.filter((_, idx) => isCard(idx)),
    groups: [...leaves]
      .map(([type, members]) => partsGroup(type, members, feature))
      .toSorted(byTranscriptionOrder(feature.strand)),
  }
}
