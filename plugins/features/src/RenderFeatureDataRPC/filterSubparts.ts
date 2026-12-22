import { SimpleFeature } from '@jbrowse/core/util'

import { impliedUTRs } from './impliedUTRs.ts'
import { featureType, getSubfeatures, isCDS, isUTR } from './util.ts'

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

// FlyBase and WormBase write a row per intron
function isIntron(feature: Feature) {
  return featureType(feature).toLowerCase().endsWith('intron')
}

/**
 * The boxes a feature draws on one row, for a feature track and a multi-way
 * lane alike: the feature itself where no part of it draws one, as when it
 * names an intron and no exons. A coding transcript's exons stay out, since its
 * CDS and UTR boxes, implied UTRs included, already tile them.
 */
export function getSubparts(f: Feature) {
  const subs = getSubfeatures(f)
  if (subs.some(isCDS)) {
    return [...subs, ...impliedUTRFeatures(f, subs)].filter(
      child => isCDS(child) || isUTR(child),
    )
  }
  const parts = isCDS(f) ? [] : subs.filter(child => !isIntron(child))
  return parts.length > 0 ? parts : [f]
}
