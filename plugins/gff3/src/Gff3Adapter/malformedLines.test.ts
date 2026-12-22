import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import Gff3Adapter from './Gff3Adapter.ts'
import configSchema from './configSchema.ts'

test('a CDS sorted ahead of the gene whose ID it shares, and a line with a bad coordinate, cost no other feature', async () => {
  const adapter = new Gff3Adapter(
    configSchema.create({
      gffLocation: {
        localPath: require.resolve('../test_data/shared_id_bad_line.gff3'),
      },
    }),
  )
  const features = await firstValueFrom(
    adapter
      .getFeatures({ refName: 'ctgA', start: 0, end: 10000 })
      .pipe(toArray()),
  )
  expect(
    features.map(f => [
      f.get('id'),
      f.get('subfeatures')?.map(s => s.get('type')),
    ]),
  ).toEqual([
    ['b0001', ['CDS']],
    ['b0003', []],
  ])
  expect(await adapter.getHeader()).toBe('##gff-version 3')
})
