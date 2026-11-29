import { genomeConfigUrl } from '@jbrowse/launch-args'

import { resolveConfigObject } from './resolveHub.ts'

test('UCSC db name maps to the /ucsc config', () => {
  expect(genomeConfigUrl('hg19')).toBe(
    'https://jbrowse.org/ucsc/hg19/config.json',
  )
  expect(genomeConfigUrl('mm10')).toBe(
    'https://jbrowse.org/ucsc/mm10/config.json',
  )
})

test('GenArk accession splits into triplets under /hubs/genark', () => {
  expect(genomeConfigUrl('GCA_964188535.1')).toBe(
    'https://jbrowse.org/hubs/genark/GCA/964/188/535/GCA_964188535.1/config.json',
  )
  expect(genomeConfigUrl('GCF_000001405.40')).toBe(
    'https://jbrowse.org/hubs/genark/GCF/000/001/405/GCF_000001405.40/config.json',
  )
})

test('--genome and --config together is an error, not a silent genome win', async () => {
  await expect(
    resolveConfigObject({ genome: 'hg19', config: 'jbrowse.json' }),
  ).rejects.toThrow(/not both/)
})

test('a local --config file has nothing to fetch', async () => {
  await expect(
    resolveConfigObject({ config: 'jbrowse.json' }),
  ).resolves.toBeUndefined()
})
