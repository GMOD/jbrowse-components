import type { FeatPos } from './model.ts'
import type { SimpleFeatureSerialized } from '@jbrowse/core/util'
import type { SyntenyBlockSide } from '@jbrowse/synteny-core'

/**
 * The serialized feature a clicked ribbon opens its detail panel with.
 *
 * The numeric channels go in FIRST so the located fields below always win. A
 * channel name is a column name out of the track's own `attributeColumns`, so a
 * table declaring `start` would otherwise move the feature the panel is
 * describing — the panel would name one locus and its "open in view" link
 * another. Its own function, rather than an object literal in the click
 * handler, so that precedence is a thing a test can hold.
 *
 * A PAF names neither side, and an empty name would draw as a blank Name row.
 */
export function syntenyWidgetFeature(feat: FeatPos): SimpleFeatureSerialized {
  return {
    ...feat.attributes,
    uniqueId: feat.id,
    start: feat.start,
    end: feat.end,
    strand: feat.strand,
    refName: feat.refName,
    name: feat.name || undefined,
    assemblyName: feat.assemblyName,
    mate: { ...feat.mate, name: feat.mate.name || undefined },
  }
}

/** `feat` cut to one stretch of its matches, for centering both rows on it. */
export function syntenyStretchFeature(
  feat: FeatPos,
  [own, mate]: readonly SyntenyBlockSide[],
): SimpleFeatureSerialized | undefined {
  return own && mate
    ? syntenyWidgetFeature({
        ...feat,
        start: own.start,
        end: own.end,
        mate: { ...feat.mate, start: mate.start, end: mate.end },
      })
    : undefined
}
