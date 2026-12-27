import { SimpleFeature } from '@jbrowse/core/util'

import { getMate } from '../syntenyMate.ts'
import { resolveBlock } from './resolveBlock.ts'

function row(
  uniqueId: string,
  [start, end, mateStart, mateEnd, strand]: [
    number,
    number,
    number,
    number,
    number,
  ],
  extra: Record<string, unknown> = {},
  mate: Record<string, unknown> = {},
) {
  return new SimpleFeature({
    uniqueId,
    refName: 'chr1',
    start,
    end,
    strand,
    ...extra,
    mate: { refName: 'chrA', start: mateStart, end: mateEnd, ...mate },
  })
}

function seedOf(f: SimpleFeature) {
  const mate = getMate(f)!
  return {
    featureId: f.id(),
    start: f.get('start'),
    end: f.get('end'),
    strand: f.get('strand') as number,
    mateStart: mate.start,
    mateEnd: mate.end,
  }
}

test('spans every alignment of the run', () => {
  const rows = [
    row('a', [0, 100, 900, 1000, -1]),
    row('b', [150, 250, 750, 850, -1]),
    row('c', [5000, 5100, 100, 200, -1]),
  ]
  expect(resolveBlock(rows, seedOf(rows[0]!), 60)).toEqual({
    start: 0,
    end: 250,
    mateStart: 750,
    mateEnd: 1000,
    strand: -1,
    count: 2,
    stated: false,
  })
})

test('a stated block runs its own way, not the clicked gene pair’s', () => {
  const block = {
    block: 'block1',
    blockStart: 0,
    blockEnd: 900,
    blockMateStart: 5000,
    blockMateEnd: 6000,
    blockStrand: -1,
  }
  const mate = { name: 'gene' }
  // a self-comparison answers pair 1 from both of its sides
  const rows = [
    row('a', [0, 100, 5900, 6000, 1], { ...block, syntenyId: 1 }, mate),
    row('a2', [5900, 6000, 0, 100, 1], { ...block, syntenyId: 1 }, mate),
    row('b', [800, 900, 5000, 5100, -1], { ...block, syntenyId: 2 }, mate),
  ]
  expect(resolveBlock(rows, seedOf(rows[0]!), 60)).toEqual({
    start: 0,
    end: 900,
    mateStart: 5000,
    mateEnd: 6000,
    strand: -1,
    count: 2,
    stated: true,
  })
})

test('a gene pair with a block column and no extent has no block', () => {
  const pair = row('a', [0, 100, 0, 100, 1], { block: 'x' }, { name: 'gene' })
  expect(resolveBlock([pair], seedOf(pair), 60)).toBeUndefined()
})

test('tells apart two contigs aligned at the same coordinates', () => {
  const rows = [
    row('u1', [0, 1000, 0, 1000, 1], {}, { refName: 'u1' }),
    row('u1b', [1100, 2000, 1100, 2000, 1], {}, { refName: 'u1' }),
    row('u2', [0, 1000, 0, 1000, 1], {}, { refName: 'u2' }),
  ]
  expect(resolveBlock(rows, seedOf(rows[2]!), 500)?.count).toBe(1)
  expect(resolveBlock(rows, seedOf(rows[0]!), 500)?.count).toBe(2)
})

test('a ribbon carrying the id of a self-alignment’s other end keeps its own', () => {
  const rows = [
    row('other', [500, 600, 0, 100, 1]),
    row('own', [0, 100, 500, 600, 1]),
  ]
  const seed = { ...seedOf(rows[1]!), featureId: 'other' }
  expect(resolveBlock(rows, seed, 60)).toMatchObject({ start: 0, end: 100 })
})
