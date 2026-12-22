import { colToLocus } from './genomePos.ts'

const regions = [
  { refName: 'chr1', start: 100, end: 103, assemblyName: 'hg38' },
  { refName: 'chr2', start: 7, end: 9, assemblyName: 'hg38' },
]
const columns = {
  colToGenomePos: [100, 101, -1, -1, 102, 7, 8],
  regionStartCols: [0, 5],
}

function locus(col: number) {
  const hit = colToLocus(col, columns, regions)
  return hit && [hit.refName, hit.start, hit.end]
}

test('a column names its base on the region it came from', () => {
  expect(locus(0)).toEqual(['chr1', 100, 101])
  expect(locus(4)).toEqual(['chr1', 102, 103])
  expect(locus(5)).toEqual(['chr2', 7, 8])
  expect(locus(6)).toEqual(['chr2', 8, 9])
})

test('an inserted column has no reference base', () => {
  expect(locus(2)).toBeUndefined()
})

test('an out-of-range column has none either', () => {
  expect(locus(99)).toBeUndefined()
})
