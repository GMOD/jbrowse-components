import { assembleLocStringShort } from '@jbrowse/core/util'
import { junctionEnds } from '@jbrowse/sv-core'

import type { Feature } from '@jbrowse/core/util'

function locus(refName: string, pos: number) {
  return assembleLocStringShort({ refName, start: pos, end: pos + 1 })
}

/**
 * What a chord is, in one line: the hover tooltip and the path's `<title>`.
 */
export function chordLabel(feature: Feature) {
  const refName = feature.get('refName')
  const ends = junctionEnds(feature)
  const name = feature.get('name') ?? feature.get('id')
  const where = ends
    ? `${locus(refName, ends.own.pos)} → ${locus(ends.mate.refName, ends.mate.pos)}`
    : assembleLocStringShort({
        refName,
        start: feature.get('start'),
        end: feature.get('end'),
      })
  return [name, where].filter(f => !!f).join('  ')
}
