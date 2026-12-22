import PluginManager from '@jbrowse/core/PluginManager'
import { SimpleFeature } from '@jbrowse/core/util'

import ConfigPlugin from '../../../../config/src/index.ts'
import { mockDisplayConfig } from '../testUtils.ts'
import { createPeptideCache } from './peptideCache.ts'
import { fetchPeptideData } from './peptideUtils.ts'

async function proteinOfCdsAt(start: number, end: number) {
  const pluginManager = new PluginManager([new ConfigPlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const transcript = new SimpleFeature({
    uniqueId: 'tx',
    type: 'mRNA',
    refName: 'ctgA',
    start,
    end,
    strand: 1,
    subfeatures: [
      { uniqueId: 'cds', type: 'CDS', refName: 'ctgA', start, end, strand: 1 },
    ],
  })
  const peptides = await fetchPeptideData(
    pluginManager,
    {
      sessionId: 'test',
      sequenceAdapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            uniqueId: 'one',
            refName: 'ctgA',
            start: 20_000,
            end: 20_009,
            seq: 'ATGAAATTT',
          },
        ],
      },
      regions: [
        { assemblyName: 'volvox', refName: 'ctgA', start: 19_000, end: 21_000 },
      ],
    },
    new Map([['tx', transcript]]),
    mockDisplayConfig(),
    createPeptideCache(),
  )
  return peptides.get('tx')?.protein
}

test('a gene inside a sequence starting past 0 translates from its own bases', async () => {
  expect(await proteinOfCdsAt(20_000, 20_009)).toBe('MKF')
})

test('a codon ahead of the sequence is unknown and the rest stay in place', async () => {
  expect(await proteinOfCdsAt(19_997, 20_009)).toMatch(/^.MKF$/)
})
