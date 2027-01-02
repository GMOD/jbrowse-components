import { valueText } from '@jbrowse/core/util/groupKeys'

import { readFieldReader } from './groupFeatures.ts'

import type { Feature } from '@jbrowse/core/util'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'

function compiledReader(field: string, jexl: JexlInstance | undefined) {
  try {
    return readFieldReader(field, jexl)
  } catch {
    return undefined
  }
}

function textOf(read: (feature: Feature) => unknown, feature: Feature) {
  try {
    return valueText(read(feature))
  } catch {
    return undefined
  }
}

// Each read's text, or none when the first read throws: a v4 `mouseover`
// naming a since-removed jexl function throws on every read, and a deep BAM
// would pay a throw per read on every fetch to ship nothing
function textsOf(read: (feature: Feature) => unknown, features: Feature[]) {
  const first = features[0] && textOf(read, features[0])
  return first === undefined
    ? []
    : [first, ...features.slice(1).map(f => textOf(read, f) ?? '')]
}

/**
 * Each read's `tooltip.field` value, the read hover's first line. A field
 * that reads nothing, or throws, as a v4 `mouseover` naming a since-removed
 * jexl function does, reads `''`, which the hover answers with the read's
 * name, as the feature displays' `tooltip.field` falls back. Undefined when no
 * read has one, so a field nothing answers ships nothing.
 */
export function buildReadTooltipValues(
  features: Feature[],
  field: string,
  jexl: JexlInstance | undefined,
) {
  const read = compiledReader(field, jexl)
  const values = read ? textsOf(read, features) : []
  return values.some(v => v !== '') ? values : undefined
}

export interface BlockMate {
  refName: string
  start: number
  end: number
  name?: unknown
  assemblyName?: unknown
}

function isBlockMate(value: unknown): value is BlockMate {
  return (
    typeof value === 'object' &&
    value !== null &&
    'refName' in value &&
    typeof value.refName === 'string' &&
    'start' in value &&
    typeof value.start === 'number' &&
    'end' in value &&
    typeof value.end === 'number'
  )
}

/**
 * Each synteny block's description, which its hover shows in place of a
 * read's lines: each side's assembly and span, the other side's name where the
 * source gives one (an ortholog in an MCScan anchors file), whether it is
 * inverted, and its identity, mapping quality and the like. Undefined when no
 * read carries a mate, which no BAM or CRAM record does: their `get('mate')`
 * falls through to `undefined` without decoding anything.
 */
export async function buildReadBlockLines(features: Feature[]) {
  if (features.some(f => isBlockMate(f.get('mate')))) {
    const { blockDescription } = await import('./blockDescription.ts')
    return features.map(f => {
      const mate = f.get('mate')
      return isBlockMate(mate) ? blockDescription(f, mate) : ''
    })
  }
  return undefined
}
