import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { clickMenuItem } from '@jbrowse/display-test-utils'
import { waitFor } from '@testing-library/react'

import {
  cellDataOf,
  cellPayloadOf,
  featureInfoOf,
} from '../shared/cellData.fixture.ts'
import {
  genotypeClass,
  readSiteGenotypes,
  sortGenotypeClasses,
  withSiteAlleles,
  withSiteGenotypes,
} from '../shared/siteGenotypes.ts'
import { createTestEnvironment } from './testEnv.ts'

import type { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'

const SAMPLES = ['S0', 'S1', 'S2', 'S3']
const DICT = ['0|0', '0|1', '1|0', '1|1', './.']

function payload(name = 'DEL1') {
  return cellDataOf({
    sampleNames: SAMPLES,
    genotypeDict: DICT,
    samplePloidy: { S0: 2, S1: 2, S2: 2, S3: 2 },
    hasPhasedOrHaploid: true,
    simplifiedFeatures: [
      { id: 'v1', data: { start: 99, end: 200, refName: 'ctgA', name } },
    ],
    perRegionCellData: {
      0: cellPayloadOf([
        featureInfoOf('v1', {
          name,
          genotypeCodes: Uint32Array.from([1, 4, 2, 3]),
        }),
      ]),
    },
  })
}

function grouped(name?: string, displayConfig = {}) {
  const { display } = createTestEnvironment({ displayConfig }).createDisplay()
  display.setSources(SAMPLES.map(s => ({ name: s })))
  display.setCellData(payload(name))
  return display
}

test('genotypes class by their alleles, whatever the phase', () => {
  expect(
    ['0|1', '1|0', '1/0', '1', './.', './1', '10/2'].map(genotypeClass),
  ).toEqual(['0/1', '0/1', '0/1', '1', 'no call', './1', '2/10'])
  expect(sortGenotypeClasses(['no call', '0/0', '0/1', '1/1', '0/1'])).toEqual([
    '1/1',
    '0/1',
    '0/0',
    'no call',
  ])
})

test('Group rows by genotype here bands the rows with no fetch', () => {
  const display = grouped()
  display.openContextMenu({
    feature: new SimpleFeature({
      uniqueId: 'v1',
      refName: 'ctgA',
      start: 99,
      end: 200,
    }),
    clientX: 0,
    clientY: 0,
  })
  clickMenuItem(display.contextMenuItems(), 'Group rows by genotype here')

  expect(display.rowSites).toEqual([
    { field: 'DEL1', locus: 'ctgA:100', alt: '' },
  ])
  expect(display.facet).toEqual({ field: 'DEL1', sort: ['1/1', '0/1', '0/0'] })
  expect(display.drawnRows.map(r => r.name)).toEqual(['S1', 'S2', 'S3', 'S0'])
  expect(display.rowBands.map(b => [b.label, b.end - b.start])).toEqual([
    ['1/1', 1],
    ['0/1', 2],
    ['0/0', 1],
  ])
  expect(display.rowColorFields).toContain('DEL1')
  expect(display.liveNotices).toEqual([])
})

test('the bands hold once the record is out of the payload', () => {
  const display = grouped()
  display.groupRowsByGenotype('v1')
  display.setCellData(cellDataOf())
  expect(display.rowBands.map(b => b.label)).toEqual(['1/1', '0/1', '0/0'])
})

test('a record with no ID is named by its locus and alleles', () => {
  const display = grouped('')
  display.groupRowsByGenotype('v1')
  expect(display.rowSites).toEqual([
    { field: 'ctgA:100 A>T', locus: 'ctgA:100', alt: 'T' },
  ])
})

test('a record whose ID is a row field leaves the rows their names', () => {
  const display = grouped('name')
  display.groupRowsByGenotype('v1')
  expect(display.rowSites[0]!.field).toBe('ctgA:100 A>T')
  expect(display.drawnRows.map(r => r.name).sort()).toEqual(SAMPLES)
})

test('haplotype rows band by their own allele', () => {
  const display = grouped('DEL1', { rows: { field: 'haplotype' } })
  display.groupRowsByGenotype('v1')
  expect(display.rowBands.map(b => [b.label, b.end - b.start])).toEqual([
    ['1', 4],
    ['0', 4],
  ])
  expect(display.drawnRows.slice(0, 4).map(r => r.name)).toEqual([
    'S1 HP1',
    'S1 HP2',
    'S2 HP2',
    'S3 HP1',
  ])
})

test('an unphased call tells no haplotype apart, and a haploid one has no second', () => {
  const sites = { X: { S0: '0/1', S1: '.|1', MALE: '1' } }
  const rows = [
    { name: 'S0 HP1', sampleName: 'S0', HP: 0 },
    { name: 'S1 HP1', sampleName: 'S1', HP: 0 },
    { name: 'S1 HP2', sampleName: 'S1', HP: 1 },
    { name: 'S2 HP1', sampleName: 'S2', HP: 0 },
    { name: 'MALE HP1', sampleName: 'MALE', HP: 0 },
    { name: 'MALE HP2', sampleName: 'MALE', HP: 1 },
  ]
  expect(withSiteAlleles(rows, sites).map(r => r.X)).toEqual([
    'unphased',
    'no call',
    '1',
    undefined,
    '1',
    undefined,
  ])
  expect(withSiteGenotypes(rows, {})).toBe(rows)
})

test('a config naming a site reads it, and the samples wait for it', async () => {
  const { display, mockRpcCall } = createTestEnvironment({
    displayConfig: {
      rows: { sites: [{ field: 'DEL1', locus: 'ctgA:5,000' }] },
      facet: 'DEL1',
    },
  }).createDisplay()
  mockRpcCall.mockImplementation((_sid: string, method: string) =>
    Promise.resolve(
      method === 'MultiSampleVariantGetSources'
        ? { sources: SAMPLES.map(name => ({ name })), warnings: [] }
        : method === 'MultiSampleVariantGetSiteGenotypes'
          ? { genotypes: { DEL1: { S0: '0/0', S1: '1/1' } }, warnings: ['w'] }
          : cellDataOf(),
    ),
  )
  display.setSources(SAMPLES.map(name => ({ name })))
  expect(display.adapterSamples).toBeUndefined()
  await waitFor(() => {
    expect(display.adapterSamples).toHaveLength(4)
  })
  const call = mockRpcCall.mock.calls.find(
    ([, method]) => method === 'MultiSampleVariantGetSiteGenotypes',
  )
  expect(call?.[2]).toMatchObject({
    regions: [{ refName: 'ctgA', start: 4999, end: 5000 }],
  })
  expect(display.rowBands.map(b => b.key)).toEqual(['0/0', '1/1', ''])
  expect(display.liveNotices).toContain('w')
})

test('a site removed from the config gives its rows back', () => {
  const display = grouped()
  display.groupRowsByGenotype('v1')
  setConf(display, ['rows', 'sites'], [])
  display.facetByField('')
  expect(display.adapterSamples![0]).toEqual({ name: 'S0' })
  expect(display.liveNotices).toEqual([])
})

describe('the record a site reads', () => {
  const record = (id: string, start: number, ALT: string[], gt: string) =>
    new SimpleFeature({
      uniqueId: `${id}${start}${ALT[0]}`,
      refName: 'ctgA',
      start,
      end: 500,
      name: id,
      ALT,
      genotypes: { S0: gt },
    })
  const adapter = {
    getFeaturesInMultipleRegionsArray: () =>
      Promise.resolve([
        record('SPANNING', 50, ['<DEL>'], '1/1'),
        record('A', 99, ['<DEL>'], '0/0'),
        record('B', 99, ['<DEL>'], '0/1'),
        record('', 99, ['T'], '1/1'),
      ]),
  } as unknown as BaseFeatureDataAdapter
  const read = (field: string, alt = '', start = 99) =>
    readSiteGenotypes(
      adapter,
      [{ field, locus: `ctgA:${start + 1}`, alt }],
      [{ assemblyName: 'x', refName: 'ctgA', start, end: start + 1 }],
      {},
    )

  test('starts at the locus, by ID, else by ALT, else the first', async () => {
    expect((await read('B')).genotypes).toEqual({ B: { S0: '0/1' } })
    expect((await read('x', 'T')).genotypes).toEqual({ x: { S0: '1/1' } })
    expect((await read('x')).genotypes).toEqual({ x: { S0: '0/0' } })
  })

  test('missing is a warning, never the record spanning it', async () => {
    expect(await read('SPANNING', '', 70)).toEqual({
      genotypes: {},
      warnings: [
        'rows.sites: no record starts at ctgA:71, so no row has "SPANNING"',
      ],
    })
  })
})

test('rowGenotypesAt reads the record starting at a base over one covering it', () => {
  const display = grouped()
  const at = (rows: string[], start: number, end = start) =>
    display
      .rowGenotypesAt(rows, { refName: 'ctgA', start, end })
      .map(g => `${g.row} ${g.record} ${g.genotype}`)
  expect(at(['S0', 'S1'], 150)).toEqual(['S0 DEL1 0/0', 'S1 DEL1 1/1'])
  expect(at(['S1'], 200)).toEqual([])

  const data = payload()
  display.setCellData({
    ...data,
    simplifiedFeatures: [
      ...data.simplifiedFeatures,
      {
        id: 'v2',
        data: { start: 150, end: 151, refName: 'ctgA', name: 'snv' },
      },
    ],
    perRegionCellData: {
      0: cellPayloadOf([
        ...data.perRegionCellData[0]!.featureInfo,
        featureInfoOf('v2', {
          name: 'snv',
          genotypeCodes: Uint32Array.from([4, 0, 5, 1]),
        }),
      ]),
    },
  })
  expect(at(['S0', 'S1'], 150)).toEqual(['S0 snv 1/1', 'S1 snv no call'])
  expect(at(['S0'], 160)).toEqual(['S0 DEL1 0/0'])
})

test('rowGenotypesAt gives a haplotype row its own allele', () => {
  const display = grouped('DEL1', { rows: { field: 'haplotype' } })
  expect(
    display
      .rowGenotypesAt(['S2 HP1', 'S2 HP2'], {
        refName: 'ctgA',
        start: 99,
        end: 99,
      })
      .map(g => g.genotype),
  ).toEqual(['0', '1'])
})

test('a filter on an allele narrows the haplotype rows, and fetches every sample one may be in', () => {
  const filtered = (field: string) => {
    const display = grouped('DEL1', { rows: { field } })
    display.groupRowsByGenotype('v1')
    display.setRowFilter([{ field: 'DEL1', equal: '1' }])
    return display
  }
  const haplotypes = filtered('haplotype')
  expect(haplotypes.drawnRows.map(r => r.name)).toEqual([
    'S1 HP1',
    'S1 HP2',
    'S2 HP2',
    'S3 HP1',
  ])
  expect(haplotypes.sampleFilter).toEqual(SAMPLES)
  expect(filtered('sample').sampleFilter).toEqual([])
})
