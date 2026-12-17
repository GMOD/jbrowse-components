import { SimpleFeature } from '@jbrowse/core/util'

import { ribbonLabel } from './ribbonLabel.ts'

const feature = new SimpleFeature({
  uniqueId: 'r1',
  assemblyName: 'hg38',
  refName: 'chr1',
  start: 99,
  end: 200,
  strand: -1,
  mate: { assemblyName: 'mm39', refName: 'chr4', start: 9, end: 50 },
})

test('a ribbon names its loci without the raw {assembly} of a locstring', () => {
  expect(ribbonLabel(feature)).toBe('chr1:100..200 ← chr4:10..50')
})

test('a ribbon joining two genomes names each end by its assembly label', () => {
  const labels: Record<string, string> = { hg38: 'Human', mm39: 'Mouse' }
  expect(ribbonLabel(feature, name => labels[name])).toBe(
    'Human chr1:100..200 ← Mouse chr4:10..50',
  )
})
