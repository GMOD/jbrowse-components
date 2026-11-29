import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import BigBedAdapter from './BigBedAdapter.ts'
import configSchema from './configSchema.ts'

// The EDEN gene in volvox.bb has 3 transcripts (EDEN.1, EDEN.2, EDEN.3) sharing
// geneName "EDEN". When aggregateField="geneName", they should be grouped under one
// parent gene feature. This exercises the aggregation path that reads the
// aggregate field from featureData's output instead of a separate parseLine call.
test('adapter aggregates transcripts sharing the same geneName into a gene parent', async () => {
  const adapter = new BigBedAdapter(
    configSchema.create({
      bigBedLocation: {
        localPath: require.resolve('./test_data/volvox.bb'),
        locationType: 'LocalPathLocation',
      },
      aggregateField: 'geneName',
    }),
  )

  const features = await firstValueFrom(
    adapter
      .getFeatures({
        assemblyName: 'volvox',
        refName: 'ctgA',
        start: 0,
        end: 20000,
      })
      .pipe(toArray()),
  )

  const eden = features.find(f => f.get('name') === 'EDEN')
  expect(eden).toBeDefined()
  expect(eden!.get('type')).toBe('gene')
  const subs = eden!.get('subfeatures') as { get(k: string): unknown }[]
  // EDEN.1, EDEN.2, EDEN.3 should all be under the EDEN gene
  expect(subs.length).toBe(3)
  expect(subs.map(s => s.get('name')).sort()).toEqual([
    'EDEN.1',
    'EDEN.2',
    'EDEN.3',
  ])
  // Each sub should be an mRNA
  for (const sub of subs) {
    expect(sub.get('type')).toBe('mRNA')
  }
})

// samename.bb: rows named G on chr1 at 1000-2000 and 1500-2500, which overlap,
// 2500-3000, which only touches them, and a lone copy at 50000-50100
test('same-named transcripts group into overlapping runs, not one gene, and touching ones stay apart', async () => {
  const adapter = new BigBedAdapter(
    configSchema.create({
      bigBedLocation: {
        localPath: require.resolve('./test_data/samename.bb'),
        locationType: 'LocalPathLocation',
      },
      aggregateField: 'name',
    }),
  )
  const features = await firstValueFrom(
    adapter
      .getFeatures({
        assemblyName: 'x',
        refName: 'chr1',
        start: 0,
        end: 100_000,
      })
      .pipe(toArray()),
  )
  expect(
    features.map(f => [
      f.get('type'),
      f.get('start'),
      f.get('end'),
      f.get('subfeatures')?.length,
    ]),
  ).toEqual([
    ['gene', 1000, 2500, 2],
    ['gene', 2500, 3000, 1],
    ['gene', 50_000, 50_100, 1],
  ])
})

test('adapter can fetch features from volvox.bb', async () => {
  const adapter = new BigBedAdapter(
    configSchema.create({
      bigBedLocation: {
        localPath: require.resolve('./test_data/volvox.bb'),
        locationType: 'LocalPathLocation',
      },
    }),
  )

  const features = adapter.getFeatures({
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: 0,
    end: 20000,
  })
  expect(await adapter.hasDataForRefName('ctgA')).toBe(true)
  expect(await adapter.hasDataForRefName('ctgB')).toBe(false)

  const featuresArray = await firstValueFrom(features.pipe(toArray()))
  const featuresJsonArray = featuresArray.map(f => f.toJSON())
  expect(featuresJsonArray).toMatchSnapshot()
})
