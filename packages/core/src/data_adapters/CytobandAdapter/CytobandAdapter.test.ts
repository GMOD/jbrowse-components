import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import CytobandAdapter from './CytobandAdapter.ts'
import configSchema from './configSchema.ts'

const adapter = new CytobandAdapter(
  configSchema.create({
    cytobandLocation: {
      localPath: require.resolve('./test_data/cytoBand.txt'),
      locationType: 'LocalPathLocation',
    },
  }),
)

function bandsIn(refName: string, start: number, end: number) {
  return firstValueFrom(
    adapter
      .getFeatures({ assemblyName: 'dm6', refName, start, end })
      .pipe(toArray()),
  )
}

test('a band without a stain column is unstained', async () => {
  const [band] = await bandsIn('2L', 0, 50)
  expect(band?.get('name')).toBe('21A1')
  expect(band?.get('gieStain')).toBe('n/a')
})

test('a region returns only the bands on its refName that overlap it', async () => {
  const bands = await bandsIn('2L', 100, 101)
  expect(bands.map(b => [b.get('name'), b.get('gieStain')])).toEqual([
    ['21A2', 'gpos50'],
  ])
})

test('the refNames are those the file names', async () => {
  expect(await adapter.getRefNames()).toEqual(['2L', '3R'])
})
