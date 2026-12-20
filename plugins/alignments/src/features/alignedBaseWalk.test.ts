import { CIGAR_D, CIGAR_M } from '@jbrowse/cigar-utils'

import { forEachAlignedBaseInRegion } from './alignedBaseWalk.ts'

function walk(
  ops: number[],
  start: number,
  regionStart: number,
  regionEnd: number,
) {
  const visited: [number, number][] = []
  forEachAlignedBaseInRegion(
    new Uint32Array(ops),
    start,
    {
      assemblyName: 'hg38',
      refName: 'chr1',
      start: regionStart,
      end: regionEnd,
    },
    1,
    (refPos, queryOffset) => visited.push([refPos, queryOffset]),
  )
  return visited
}

test('visits each aligned base in the region with its read offset', () => {
  // 2M 3D 2M from 10: read bases 0,1 at 10,11 and 2,3 at 15,16
  const ops = [(2 << 4) | CIGAR_M, (3 << 4) | CIGAR_D, (2 << 4) | CIGAR_M]
  expect(walk(ops, 10, 11, 16)).toEqual([
    [11, 1],
    [15, 2],
  ])
})

// BAM allows an op up to 2^28 - 1 bp. A signed `>> 4` decoded one of 2^27 or
// more as negative, so the walk lost every base after it.
test('places bases after an op of 2^27 bp or more', () => {
  const del = 2 ** 27
  const ops = [(1 << 4) | CIGAR_M, del * 16 + CIGAR_D, (2 << 4) | CIGAR_M]
  expect(walk(ops, 0, del, del + 10)).toEqual([
    [del + 1, 1],
    [del + 2, 2],
  ])
})
