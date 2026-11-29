import { bedpeFeature } from '@jbrowse/plugin-bed'

import { chordJunctionKey, getEndpoint } from './chordGeometry.ts'

import type { Feature } from '@jbrowse/core/util'

function keyOf(feature: Feature) {
  const end = getEndpoint(feature)
  return chordJunctionKey(
    feature.get('refName'),
    end.ownPosition,
    end.refName,
    end.position,
  )
}

test.each([
  ['+', '+'],
  ['+', '-'],
  ['-', '+'],
  ['-', '-'],
])("a BEDPE record's two halves key one chord with strands %s %s", (s1, s2) => {
  const line = ['chr1', 100, 200, 'chr2', 500, 600, 'sv1', 10, s1, s2].join(
    '\t',
  )
  const own = bedpeFeature(line, 'a', false)
  const flipped = bedpeFeature(line, 'b', true)
  expect(keyOf(flipped)).toBe(keyOf(own))
})
