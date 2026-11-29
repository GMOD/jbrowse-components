import { getFeatureAtIndex } from './model.ts'
import { featuresMatchingKeys, syntenyRecordKey } from './syntenyRecordKey.ts'
import { packSyntenyFeatureData } from './testUtils.ts'

const a = {
  refName: 'chr1',
  start: 100,
  end: 200,
  mateRefName: 'chrA',
  mateStart: 500,
  mateEnd: 600,
}
const b = { ...a, start: 300, end: 400 }

function keyOf(
  blocks: Parameters<typeof packSyntenyFeatureData>[0],
  i: number,
) {
  return syntenyRecordKey(getFeatureAtIndex(packSyntenyFeatureData(blocks), i))
}

test('a key states the loci, the strand and only the names a record has', () => {
  expect(keyOf([{ ...a, strand: -1 }], 0)).toEqual({
    refName: 'chr1',
    start: 100,
    end: 200,
    strand: -1,
    mate: { refName: 'chrA', start: 500, end: 600 },
  })
  expect(keyOf([{ ...a, name: 'FGFR2', mateName: 'Fgfr2' }], 0)).toEqual(
    expect.objectContaining({
      name: 'FGFR2',
      mate: expect.objectContaining({ name: 'Fgfr2' }),
    }),
  )
})

test('a key finds its record wherever the ids and the rows put it', () => {
  const key = keyOf([a, b], 1)
  const reordered = packSyntenyFeatureData([
    { ...b, id: 'f0' },
    { ...a, id: 'f1' },
  ])
  expect([...featuresMatchingKeys(reordered, [key])]).toEqual([0])
})

test('a key finds its record read from the other row', () => {
  const key = keyOf([a], 0)
  const swapped = packSyntenyFeatureData([
    b,
    {
      refName: 'chrA',
      start: 500,
      end: 600,
      mateRefName: 'chr1',
      mateStart: 100,
      mateEnd: 200,
    },
  ])
  expect([...featuresMatchingKeys(swapped, [key])]).toEqual([1])
})

test('a key misses a record differing in a strand, a name or a mate locus', () => {
  const key = keyOf([a], 0)
  const others = packSyntenyFeatureData([
    { ...a, strand: -1 },
    { ...a, name: 'FGFR2' },
    { ...a, mateEnd: 601 },
    { ...a, mateRefName: 'chrB' },
  ])
  expect(featuresMatchingKeys(others, [key]).size).toBe(0)
})

test('unnamed records at one locus hide together', () => {
  const key = keyOf([a], 0)
  const twins = packSyntenyFeatureData([a, b, a])
  expect([...featuresMatchingKeys(twins, [key])]).toEqual([0, 2])
})

test('keys sharing a start each find their own record', () => {
  const longer = { ...a, end: 250 }
  const data = packSyntenyFeatureData([a, b, longer])
  const keys = [keyOf([a], 0), keyOf([longer], 0)]
  expect([...featuresMatchingKeys(data, keys)]).toEqual([0, 2])
})
