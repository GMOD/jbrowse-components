import { isGeneRowType } from '../../../util/featureTypes.ts'
import SimpleFeature from '../../../util/simpleFeature.ts'
import {
  codingRows,
  getSubfeatures,
  isCDS,
  isStopCodon,
} from '../../../util/transcriptGeometry.ts'
import {
  coreFeatureFields,
  formatAttributeValue,
  declaresCircular,
  formatStrand,
} from './util.ts'
import { utrsPastStopCodon } from './utrsPastStopCodon.ts'

import type { Feature } from '@jbrowse/core/util'

const retitle: Record<string, string> = {
  name: 'Name',
  alias: 'Alias',
  target: 'Target',
  gap: 'Gap',
  derives_from: 'Derives_from',
  note: 'Note',
  description: 'Note',
  dbxref: 'Dbxref',
  ontology_term: 'Ontology_term',
  is_circular: 'Is_circular',
}

const gff3Escapes: Record<string, string> = {
  '%': '%25',
  ';': '%3B',
  '=': '%3D',
  '&': '%26',
  ',': '%2C',
  '\t': '%09',
  '\n': '%0A',
  '\r': '%0D',
}

function encodeGFF3Value(str: string): string {
  return str.replaceAll(/[%;=&,\t\n\r]/g, c => gff3Escapes[c]!)
}

// A GFF3 reader names an alignment with no Name by its Target's accession, so
// writing that name back would add a Name= the source never had
function isNameFromTarget(f: Feature) {
  const target = f.get('target')
  return typeof target === 'string' && f.get('name') === target.split(' ')[0]
}

function formatAttributes(
  f: Feature,
  { id, parents }: { id?: string; parents: string[] },
) {
  const attributes: string[] = []

  if (id) {
    attributes.push(`ID=${encodeGFF3Value(id)}`)
  }
  if (parents.length > 0) {
    attributes.push(`Parent=${parents.map(encodeGFF3Value).join(',')}`)
  }

  const nameFromTarget = isNameFromTarget(f)
  const tags = Object.keys(f.toJSON()).filter(
    tag => !coreFeatureFields.has(tag) && !(tag === 'name' && nameFromTarget),
  )
  const hasDescription = tags.includes('description')

  for (const tag of tags) {
    const formattedVal = formatAttributeValue(f.get(tag), encodeGFF3Value)
    if (formattedVal) {
      // both note and description map to Note; keep note as note2 so the
      // description-derived Note isn't clobbered
      const key =
        tag === 'note' && hasDescription ? 'note2' : retitle[tag] || tag
      attributes.push(`${key}=${formattedVal}`)
    }
  }
  return attributes.join(';')
}

/**
 * A feature's children with the stop codon a GTF leaves out of its CDS in it, as
 * GFF3 counts it. The `stop_codon` row stays beside it, as in GENCODE's GFF3.
 */
function withStopCodonCoding(feature: Feature) {
  const coding = codingRows(feature)
  const children = getSubfeatures(feature)
  const subs = coding.length > 0 ? utrsPastStopCodon(children) : children
  const cdsId = coding[0]?.get('id')
  const minus = feature.get('strand') === -1
  const stops = subs.filter(isStopCodon)
  let next = 0
  return subs.flatMap(sub => {
    if (isCDS(sub)) {
      return coding[next++]!
    } else if (coding.includes(sub)) {
      // a piece across an intron, its phase counted from the codon's own start
      const ahead = stops
        .filter(stop =>
          minus
            ? stop.get('start') >= sub.get('end')
            : stop.get('end') <= sub.get('start'),
        )
        .reduce((sum, stop) => sum + stop.get('end') - stop.get('start'), 0)
      return [
        new SimpleFeature({
          ...sub.toJSON(),
          uniqueId: `${sub.id()}-CDS`,
          id: cdsId,
          type: 'CDS',
          phase: (3 - (ahead % 3)) % 3,
        }),
        sub,
      ]
    } else {
      return sub
    }
  })
}

// GFF3 requires a phase (0|1|2) on CDS features. When a non-GFF3 source omits
// it, derive it from the cumulative CDS length in translation order (sort
// ascending on +, descending on -), assuming the 5'-most CDS begins in frame.
// https://github.com/The-Sequence-Ontology/Specifications/blob/master/gff3.md
function computeCdsPhases(subfeatures: Feature[], strand?: number) {
  const cds = subfeatures
    .filter(isCDS)
    .sort((a, b) =>
      strand === -1
        ? b.get('start') - a.get('start')
        : a.get('start') - b.get('start'),
    )
  const phases = new Map<Feature, number>()
  let cumulative = 0
  for (const f of cds) {
    phases.set(f, (3 - (cumulative % 3)) % 3)
    cumulative += f.get('end') - f.get('start')
  }
  return phases
}

function formatFeat({
  feature,
  id,
  parents,
  refName,
  cdsPhase,
}: {
  feature: Feature
  id?: string
  parents: string[]
  refName?: string
  cdsPhase?: number
}) {
  const score = feature.get('score')
  const phase = feature.get('phase') ?? cdsPhase
  return [
    refName,
    feature.get('source') || '.',
    feature.get('type') || '.',
    feature.get('start') + 1,
    feature.get('end'),
    score ?? '.',
    formatStrand(feature.get('strand')),
    phase ?? '.',
    formatAttributes(feature, { id, parents }),
  ].join('\t')
}

function idsOf(features: Feature[], ids = new Set<unknown>()) {
  for (const f of features) {
    ids.add(f.get('id'))
    idsOf(f.get('subfeatures') ?? [], ids)
  }
  return ids
}

/**
 * The `Parent` of a row: the row it sits under, as a row of several parents is
 * written under each. The GFF3 adapter puts a transcript in one place, whatever
 * parents its file names, and lifts a CDS out of its transcript, so those name
 * the parents the file gave them, of the rows saved.
 */
function parentsOf(
  feature: Feature,
  parentId: string | undefined,
  savedIds: Set<unknown>,
) {
  const named = [feature.toJSON().parent]
    .flat()
    .filter((id): id is string => typeof id === 'string' && savedIds.has(id))
  const type = feature.get('type')
  const inOnePlace =
    !!feature.get('subfeatures')?.length &&
    !isGeneRowType(type) &&
    type?.toLowerCase() !== 'cds'
  return parentId &&
    (named.length === 0 || (named.includes(parentId) && !inOnePlace))
    ? [parentId]
    : named
}

export function formatMultiLevelFeat({
  feature,
  savedIds = idsOf([feature]),
  parentId,
  parentRef,
  cdsPhase,
  lineOf,
}: {
  feature: Feature
  savedIds?: Set<unknown>
  parentId?: string
  parentRef?: string
  cdsPhase?: number
  /** the ID of the feature this is one line of */
  lineOf?: string
}): string {
  const refName = parentRef ?? feature.get('refName')
  const subfeatures = feature.get('subfeatures') && withStopCodonCoding(feature)

  // non-GFF3 sources (e.g. BigBed aggregated genes) synthesize parents with no
  // id attribute; manufacture one from the uniqueId so children can Parent= it
  const id =
    feature.get('id') ??
    lineOf ??
    (subfeatures?.length ? feature.id() : undefined)

  // a feature written over several lines arrives over a child per line, each of
  // its own type and ID, and those lines are all the file had of it. A CDS holds
  // no other CDS, whatever IDs its lines have
  const type = feature.get('type')
  const isLine = (sub: Feature) =>
    !!type &&
    sub.get('type') === type &&
    (type.toLowerCase() === 'cds' || sub.get('id') === feature.get('id'))

  // fill in CDS phase when missing; feature.get('phase') still wins per-feature
  const childPhases = subfeatures?.some(
    f => isCDS(f) && f.get('phase') === undefined,
  )
    ? computeCdsPhases(subfeatures, feature.get('strand'))
    : undefined

  return [
    ...(subfeatures?.some(isLine)
      ? []
      : [
          formatFeat({
            feature,
            id,
            parents: parentsOf(feature, parentId, savedIds),
            refName,
            cdsPhase,
          }),
        ]),
    ...(subfeatures?.map(sub =>
      formatMultiLevelFeat({
        feature: sub,
        savedIds,
        ...(isLine(sub) ? { parentId, lineOf: id } : { parentId: id }),
        parentRef: refName,
        cdsPhase: childPhases?.get(sub),
      }),
    ) ?? []),
  ].join('\n')
}

// a reader cuts a feature at the origin only by this line, which a display can
// leave out of the export (NCBI's gbkey=Src region)
function circularDeclarations({
  features,
  circularLengths,
}: {
  features: Feature[]
  circularLengths: Map<string, number>
}) {
  const declared = new Set(
    features.filter(declaresCircular).map(f => f.get('refName')),
  )
  const crossing = new Set(
    features
      .filter(
        f => f.get('end') > (circularLengths.get(f.get('refName')) ?? Infinity),
      )
      .map(f => f.get('refName')),
  )
  return [...crossing]
    .filter(refName => !declared.has(refName))
    .map(refName =>
      [
        refName,
        '.',
        'region',
        1,
        circularLengths.get(refName),
        '.',
        '.',
        '.',
        `ID=${encodeGFF3Value(refName)};Is_circular=true`,
      ].join('\t'),
    )
}

export function stringifyGFF3({
  features,
  circularLengths,
}: {
  features: Feature[]
  circularLengths: Map<string, number>
}) {
  const savedIds = idsOf(features)
  return [
    '##gff-version 3',
    ...circularDeclarations({ features, circularLengths }),
    ...features.map(feature => {
      // a display saves an operon's genes beside it
      const over = feature.parent?.()?.get('id')
      return formatMultiLevelFeat({
        feature,
        savedIds,
        parentId: savedIds.has(over) ? over : undefined,
      })
    }),
  ].join('\n')
}
