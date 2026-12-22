import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import Adapter from './FromConfigSequenceAdapter.ts'
import sequenceConfigSchema from './configSchema.ts'

test('adapter can fetch sequences when there is just one feature representing whole refseq', async () => {
  const features = [
    {
      uniqueId: 'one',
      refName: 'ctgA',
      start: 0,
      end: 150,
      seq: 'ccaaaccgtcaattaaccggtatcttctcggaaacggcggttctctcctagatagcgatctgtggtctcaccatgcaatttaaacaggtgagtaaagattgctacaaatacgagactagctgtcaccagatgctgttcatctgttggctc',
    },
  ]
  const adapter = new Adapter(sequenceConfigSchema.create({ features }))
  const result = adapter.getFeatures({
    refName: 'ctgA',
    start: 0,
    end: 50,
  })
  const featuresArray = await firstValueFrom(result.pipe(toArray()))
  expect(featuresArray.length).toBe(1)
  expect(featuresArray[0]!.get('seq')).toBe(features[0]!.seq.slice(0, 50))

  const result2 = adapter.getFeatures({
    refName: 'ctgA',
    start: 100,
    end: 150,
  })
  const featuresArray2 = await firstValueFrom(result2.pipe(toArray()))
  expect(featuresArray2.length).toBe(1)
  expect(featuresArray2[0]!.get('seq')).toBe(features[0]!.seq.slice(100, 150))
})

test("adapter can fetch sequences when the config's sequence doesn't start at 0", async () => {
  const features = [
    {
      uniqueId: 'one',
      refName: 'ctgA',
      start: 5000,
      end: 5150,
      seq: 'ccaaaccgtcaattaaccggtatcttctcggaaacggcggttctctcctagatagcgatctgtggtctcaccatgcaatttaaacaggtgagtaaagattgctacaaatacgagactagctgtcaccagatgctgttcatctgttggctc',
    },
  ]
  const adapter = new Adapter(sequenceConfigSchema.create({ features }))
  const result = adapter.getFeatures({
    refName: 'ctgA',
    start: 4950,
    end: 5050,
  })
  const featuresArray = await firstValueFrom(result.pipe(toArray()))
  expect(featuresArray.length).toBe(1)
  expect(featuresArray[0]!.get('seq')).toBe(features[0]!.seq.slice(0, 50))

  const result2 = adapter.getFeatures({
    refName: 'ctgA',
    start: 5050,
    end: 5150,
  })
  const featuresArray2 = await firstValueFrom(result2.pipe(toArray()))
  expect(featuresArray2.length).toBe(1)
  expect(featuresArray2[0]!.get('seq')).toBe(features[0]!.seq.slice(50, 150))
})

test('residues are placed where they lie when a read runs past either end', async () => {
  const adapter = new Adapter(
    sequenceConfigSchema.create({
      features: [
        { uniqueId: 'one', refName: 'ctgA', start: 5, end: 9, seq: 'ACGT' },
      ],
    }),
  )
  const region = { refName: 'ctgA', start: 2, end: 20 }
  const [feature] = await firstValueFrom(
    adapter.getFeatures(region).pipe(toArray()),
  )
  expect([
    feature!.get('start'),
    feature!.get('end'),
    feature!.get('seq'),
  ]).toEqual([5, 9, 'ACGT'])
  expect(await adapter.getSequence(region)).toBe('NNNACGT')
  expect(await adapter.getSequence({ ...region, start: 6 })).toBe('CGT')
})

test('a sequence with no residues yields no feature', async () => {
  const adapter = new Adapter(
    sequenceConfigSchema.create({
      features: [
        { uniqueId: 'one', refName: 'ctgA', start: 0, end: 9, seq: '' },
      ],
    }),
  )
  const region = { refName: 'ctgA', start: 0, end: 9 }
  expect(
    await firstValueFrom(adapter.getFeatures(region).pipe(toArray())),
  ).toEqual([])
})
