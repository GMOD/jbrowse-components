import { readConfObject } from '@jbrowse/core/configuration'

import { featureTranscriptsConfigSchema } from './featureTranscriptsConfigSchema.ts'

test('a lone transcripts sort value is a list of one, as a facet or rows sort is', () => {
  const conf = featureTranscriptsConfigSchema.create({ sort: 'CCDS' })
  expect(readConfObject(conf, 'sort')).toEqual(['CCDS'])
})
