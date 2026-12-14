import {
  readConfObject,
  refusingUndeclaredKeys,
} from '@jbrowse/core/configuration'

import configSchema from './configSchema.ts'
import { GENOME_COLUMN_NO_ASSEMBLY } from './genomeColumnConfigSchema.ts'

describe('MCScanBlocksAdapter configSchema', () => {
  test('uri shorthand sets the anchor mcscanBlocksLocation', () => {
    const conf = configSchema.create({
      type: 'MCScanBlocksAdapter',
      uri: 'grape.blocks.gz',
    })
    expect(readConfObject(conf, 'mcscanBlocksLocation')).toEqual({
      uri: 'grape.blocks.gz',
      locationType: 'UriLocation',
    })
  })

  test('genomeColumns keeps its order, a genome in two columns included', () => {
    const conf = configSchema.create({
      type: 'MCScanBlocksAdapter',
      uri: 'wheat.blocks.gz',
      genomeColumns: [
        { assemblyName: 'wheat', bedLocation: { uri: 'wheat.bed' } },
        { assemblyName: 'wheat', bedLocation: { uri: 'wheat.bed' } },
        { assemblyName: 'tauschii', bedLocation: { uri: 'tauschii.bed' } },
      ],
    })
    expect(
      conf.genomeColumns.map(c => readConfObject(c, 'assemblyName')),
    ).toEqual(['wheat', 'wheat', 'tauschii'])
  })

  test('a bedLocation may be written as its path', () => {
    const conf = configSchema.create({
      type: 'MCScanBlocksAdapter',
      uri: 'grape.blocks.gz',
      genomeColumns: [
        { assemblyName: 'grape', bedLocation: 'grape.bed' },
        {
          assemblyName: 'peach',
          bedLocation: { uri: 'peach.bed', baseUri: 'https://x.test/' },
        },
      ],
    })
    expect(
      conf.genomeColumns.map(c => readConfObject(c, 'bedLocation')),
    ).toMatchObject([
      { uri: 'grape.bed', locationType: 'UriLocation' },
      { uri: 'peach.bed', baseUri: 'https://x.test/' },
    ])
  })

  test('an entry naming no assemblyName is refused', () => {
    expect(() =>
      refusingUndeclaredKeys(() =>
        configSchema.create({
          type: 'MCScanBlocksAdapter',
          uri: 'grape.blocks.gz',
          genomeColumns: [{ bedLocation: 'grape.bed' }],
        }),
      ),
    ).toThrow(GENOME_COLUMN_NO_ASSEMBLY)
  })
})
