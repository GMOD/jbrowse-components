import { SimpleFeature } from '@jbrowse/core/util'

import { mergeSpans, subtractSpans } from '../shared/mergeSpans.ts'
import { impliedUTRs } from './impliedUTRs.ts'
import { featureType, getSubfeatures, isCDS, isExon, isUTR } from './util.ts'

import type { Span } from '../shared/mergeSpans.ts'
import type { Feature } from '@jbrowse/core/util'

// A synthesized UTR carries the `parent` handle so anything reaching up from
// the box it paints — a `feature.parent` jexl, the itemRgb walk — finds the
// transcript rather than painting default between exons that took a color.
function impliedUTRFeatures(parent: Feature, subs: Feature[]) {
  const refName = parent.get('refName')
  const strand = parent.get('strand') ?? 0
  const seen = new Set<string>()
  return impliedUTRs(parent, subs).map(({ start, end, type, side, source }) => {
    const base =
      source === parent
        ? `${parent.id()}-utr-${side}`
        : `${source.id()}-utr${side === 'right' ? '2' : ''}`
    const id = seen.has(base) ? `${base}-${start}` : base
    seen.add(base)
    return new SimpleFeature({
      id,
      data: { refName, start, end, strand, type },
      parent,
    })
  })
}

const spanOf = (f: Feature): Span => [f.get('start'), f.get('end')]

// The bases an mRNA's proteins are read from, where its gene holds them beside
// it because there are several, as RSV's M2 does: every protein whose rows its
// exons hold.
function codingBeside(transcript: Feature) {
  const gene = transcript.parent?.()
  if (!gene || featureType(transcript).toLowerCase() !== 'mrna') {
    return []
  }
  const exons = getSubfeatures(transcript).filter(isExon).map(spanOf)
  const proteins = getSubfeatures(gene)
    .filter(isCDS)
    .map(cds => {
      const rows = getSubfeatures(cds).filter(isCDS)
      return (rows.length > 0 ? rows : [cds]).map(spanOf)
    })
  return mergeSpans(
    proteins
      .filter(rows =>
        rows.every(([start, end]) =>
          exons.some(exon => exon[0] <= start && end <= exon[1]),
        ),
      )
      .flat(),
  )
}

// An exon as the stretches `coding` reads and the untranslated ones it leaves,
// each with the exon's own attributes, which a color can be read from
function splitExon(exon: Feature, coding: Span[]) {
  const span = spanOf(exon)
  const untranslated = subtractSpans([span], coding)
  const piece =
    (type: string) =>
    ([start, end]: Span) =>
      new SimpleFeature({
        id: `${exon.id()}-${type}-${start}`,
        data: { ...exon.toJSON(), start, end, type },
        parent: exon.parent?.(),
      })
  return untranslated.length === 0
    ? [exon]
    : [
        ...subtractSpans([span], untranslated).map(piece('exon')),
        ...untranslated.map(piece('UTR')),
      ]
}

// FlyBase and WormBase write a row per intron
function isIntron(feature: Feature) {
  return featureType(feature).toLowerCase().endsWith('intron')
}

/**
 * The boxes a feature draws on one row, for a feature track and a multi-way
 * lane alike: the feature itself where no part of it draws one, as when it
 * names an intron and no exons. A coding transcript's exons stay out, since its
 * CDS and UTR boxes, implied UTRs included, already tile them. An mRNA drawn
 * beside its proteins has its exons' untranslated stretches apart, or its row
 * would look like one more protein.
 */
export function getSubparts(f: Feature) {
  const subs = getSubfeatures(f)
  if (subs.some(isCDS)) {
    return [...subs, ...impliedUTRFeatures(f, subs)].filter(
      child => isCDS(child) || isUTR(child),
    )
  }
  const parts = isCDS(f) ? [] : subs.filter(child => !isIntron(child))
  const coding = codingBeside(f)
  return parts.length === 0
    ? [f]
    : coding.length > 0
      ? parts.flatMap(part => (isExon(part) ? splitExon(part, coding) : [part]))
      : parts
}
