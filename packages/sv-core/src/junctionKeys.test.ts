import { junctionKeys } from './junctionKeys.ts'

import type { PairableRecord } from './junctionKeys.ts'

function half(
  name: string | undefined,
  mateId: string | undefined,
  refName: string,
  pos: number,
  mateRefName: string,
  matePos: number,
): PairableRecord {
  return {
    name,
    mateId,
    own: { refName, pos },
    mate: { refName: mateRefName, pos: matePos },
  }
}

const junctionsOf = (records: PairableRecord[]) => {
  const keys = junctionKeys(records, ({ own, mate }) =>
    [own, mate]
      .map(({ refName, pos }) => `${refName}:${pos}`)
      .sort()
      .join('|'),
  )
  return keys.map(key => keys.indexOf(key))
}

// HG008-T, DRAGEN 4.2.4: 3 bp of homology between two ends keeping one side
const homology = [
  half('b1', 'b0', 'chr2', 82_711_538, 'chr20', 38_430_137),
  half('b0', 'b1', 'chr20', 38_430_134, 'chr2', 82_711_541),
]

test('a pair whose halves disagree by the homology is one junction', () => {
  expect(junctionsOf(homology)).toEqual([0, 0])
})

test('a half whose mate is not there stands on its own position', () => {
  const alone = half('c1', 'c0', 'chr1', 5, 'chr3', 9)
  expect(junctionsOf([homology[0]!, alone])).toEqual([0, 1])
})

test('ids two callers both use pair only within one caller', () => {
  expect(
    junctionsOf([
      ...homology,
      half('b1', 'b0', 'chr5', 100, 'chr6', 204),
      half('b0', 'b1', 'chr6', 200, 'chr5', 104),
      // the same event as the first pair, called a few bases away
      half('b1', 'b0', 'chr2', 82_711_550, 'chr20', 38_430_150),
      half('b0', 'b1', 'chr20', 38_430_150, 'chr2', 82_711_550),
    ]),
  ).toEqual([0, 0, 2, 2, 4, 4])
})

test('records with no MATEID pair by position alone', () => {
  expect(
    junctionsOf([
      half(undefined, undefined, 'chr1', 100, 'chr3', 900),
      half(undefined, undefined, 'chr3', 900, 'chr1', 100),
      half(undefined, undefined, 'chr3', 901, 'chr1', 100),
    ]),
  ).toEqual([0, 0, 2])
})
