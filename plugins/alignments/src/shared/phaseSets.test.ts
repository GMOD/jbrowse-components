import { SimpleFeature } from '@jbrowse/core/util'

import { lanePhaseSets, phaseSetLabel } from './phaseSets.ts'

function read(uniqueId: string, tags: Record<string, unknown>) {
  return new SimpleFeature({
    uniqueId,
    refName: 'chr3',
    start: 0,
    end: 10,
    tags,
  })
}

const reads = [
  read('a', { HP: 1, PS: 139299703 }),
  read('b', { HP: 1, PS: 139299703 }),
  read('c', { HP: 1, PS: 140006308 }),
  read('d', { HP: 1 }),
]

test('reads the phase sets of a haplotype lane alone', () => {
  expect(lanePhaseSets('tags.HP', reads, 'chr3')).toEqual([
    'chr3:139299703',
    'chr3:140006308',
  ])
  expect(lanePhaseSets('tags.RG', reads, 'chr3')).toBeUndefined()
})

test('a label names several phase sets and no fewer', () => {
  expect(phaseSetLabel('HP: 1', new Set())).toBe('HP: 1')
  expect(phaseSetLabel('HP: 1', new Set(['chr3:1']))).toBe('HP: 1')
  expect(phaseSetLabel('HP: 1', new Set(['chr3:1', 'chr3:2']))).toBe(
    'HP: 1 (2 phase sets)',
  )
})
