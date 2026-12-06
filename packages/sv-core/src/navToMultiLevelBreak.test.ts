import { SimpleFeature } from '@jbrowse/core/util'

import {
  mergeStopsWithin,
  navToMultiLevelBreak,
} from './navToMultiLevelBreak.ts'

import type { AbstractViewContainer, AssemblyHost } from '@jbrowse/core/util'

// der(3)'s route: out of chr3, 199 bp on chr10, 183 bp on chr12, back into
// chr3 457 bp from where it left. Each junction's two ends, in read order.
const ends = [
  { refName: 'chr3', pos: 25_359_568 },
  { refName: 'chr10', pos: 58_717_464 },
  { refName: 'chr10', pos: 58_717_663 },
  { refName: 'chr12', pos: 72_273_295 },
  { refName: 'chr12', pos: 72_273_112 },
  { refName: 'chr3', pos: 25_359_111 },
]

test('ends a window apart on one contig share a panel, in route order', () => {
  expect(mergeStopsWithin(ends, 5000)).toEqual([
    { refName: 'chr3', pos: 25_359_340 },
    { refName: 'chr10', pos: 58_717_564 },
    { refName: 'chr12', pos: 72_273_204 },
  ])
})

test('ends further apart than the window keep their own panels', () => {
  expect(mergeStopsWithin(ends, 190)).toHaveLength(5)
  expect(mergeStopsWithin(ends, 0).map(s => s.refName)).toEqual([
    'chr3',
    'chr10',
    'chr10',
    'chr12',
    'chr12',
    'chr3',
  ])
})

test('every end a merged panel holds lies within the window of its centre', () => {
  const evenlySpaced = [0, 4000, 8000, 12_000].map(pos => ({
    refName: 'chr1',
    pos,
  }))
  const panels = mergeStopsWithin(evenlySpaced, 5000)
  expect(
    evenlySpaced.every(end =>
      panels.some(p => Math.abs(p.pos - end.pos) <= 5000),
    ),
  ).toBe(true)
  expect(panels).toEqual([
    { refName: 'chr1', pos: 4000 },
    { refName: 'chr1', pos: 12_000 },
  ])
})

test('a launch with no stop the assembly has names each missing contig once', async () => {
  const assembly = {
    regions: [],
    getCanonicalRefName2: (refName: string) => refName,
    getRegionForRefName: () => undefined,
  }
  const session = {
    assemblyManager: { waitForAssembly: async () => assembly },
  } as unknown as AbstractViewContainer & AssemblyHost
  await expect(
    navToMultiLevelBreak({
      session,
      feature: new SimpleFeature({
        uniqueId: 'r',
        refName: 'decoy',
        start: 0,
        end: 1,
      }),
      assemblyName: 'hg38',
      stops: [
        { refName: 'decoy', pos: 10 },
        { refName: 'chrEBV', pos: 20 },
        { refName: 'decoy', pos: 900 },
      ],
    }),
  ).rejects.toThrow('regions decoy, chrEBV not found in assembly hg38')
})
