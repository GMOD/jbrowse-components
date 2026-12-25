import { readAttribute } from '@jbrowse/synteny-core'

import type { Feature } from '@jbrowse/core/util'

/**
 * The collinear block a pair's own source chains it into, as an MCScan
 * `.anchors` pair states its own: the block's span on each side, and `strand`
 * -1 where it runs against the pair's side, which one pair's gene strands do
 * not say.
 */
export function statedBlock(record: Feature) {
  const name: unknown = record.get('block')
  const start = readAttribute(record, 'blockStart')
  const end = readAttribute(record, 'blockEnd')
  const mateStart = readAttribute(record, 'blockMateStart')
  const mateEnd = readAttribute(record, 'blockMateEnd')
  return typeof name === 'string' &&
    [start, end, mateStart, mateEnd].every(Number.isFinite)
    ? {
        name,
        start,
        end,
        mateStart,
        mateEnd,
        strand: record.get('blockStrand') === -1 ? -1 : 1,
      }
    : undefined
}
