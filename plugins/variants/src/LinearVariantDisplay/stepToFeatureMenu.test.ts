import VcfParser from '@gmod/vcf'
import PluginManager from '@jbrowse/core/PluginManager'
import SerializableFilterChain from '@jbrowse/core/pluggableElementTypes/renderers/util/serializableFilterChain'
import { SimpleFeature } from '@jbrowse/core/util'
import { fieldTextReader } from '@jbrowse/core/util/fieldReader'
import { clickMenuItem } from '@jbrowse/display-test-utils'
import { waitFor } from '@testing-library/react'

import VcfFeature from '../VcfFeature/index.ts'
import VariantsPlugin from '../index.ts'
import { createTestEnvironment } from './testEnv.ts'

import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

const pluginManager = new PluginManager([new VariantsPlugin()])
pluginManager.createPluggableElements()
pluginManager.configure()

const SAMPLES = ['s1', 's2', 's3', 's4']
const parser = new VcfParser({
  header: `#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\t${SAMPLES.join('\t')}`,
})
const records = [
  ['1501', 'uncalled', 'PASS', './.', './.', './.', './.'],
  ['2001', 'rare', 'LowQual', '0/1', '0/0', '0/0', '0/0'],
  ['4001', 'sparse', 'PASS', '0/1', './.', './.', './.'],
  ['6001', 'failed', 'LowQual', '0/1', '0/1', '0/1', '0/1'],
  ['8001', 'common', 'PASS', '0/1', '0/1', '0/1', '0/1'],
].map(
  ([pos, id, filter, ...gts]) =>
    new VcfFeature({
      parser,
      variant: parser.parseLine(
        ['ctgA', pos, id, 'A', 'C', '50', filter, '.', 'GT', ...gts].join('\t'),
      ),
      id: id!,
    }),
)

function setup(displayConfig: Record<string, unknown>) {
  const { display, view, mockRpcCall } = createTestEnvironment({
    displayConfig,
  }).createDisplay()
  mockRpcCall.mockImplementation(
    (
      _id: string,
      method: string,
      args: {
        regions: { start: number; end: number }[]
        filters?: FieldPredicate[]
        fields: Record<string, string>
      },
    ) => {
      if (method === 'CoreGetFeatures') {
        const { start, end } = args.regions[0]!
        const chain = new SerializableFilterChain({
          filters: args.filters ?? [],
          jexl: pluginManager.jexl,
        })
        return Promise.resolve(
          records
            .filter(
              f =>
                f.get('start') < end && f.get('end') > start && chain.passes(f),
            )
            .map(
              f =>
                new SimpleFeature({
                  uniqueId: f.id(),
                  refName: 'ctgA',
                  start: f.get('start'),
                  end: f.get('end'),
                  ...Object.fromEntries(
                    Object.entries(args.fields).map(([name, field]) => [
                      name,
                      fieldTextReader(field, pluginManager.jexl)(f),
                    ]),
                  ),
                }),
            ),
        )
      }
      return method === 'CoreGetRegionByteEstimate'
        ? Promise.resolve(undefined)
        : new Promise(() => {})
    },
  )
  display.setSources(SAMPLES.map(name => ({ name })))
  view.setWindow(500, 0)
  return {
    next: async () => {
      const before = view.windowStartBp
      clickMenuItem(display.trackMenuItems(), 'Next feature')
      await waitFor(() => {
        expect(view.windowStartBp).not.toBe(before)
      })
      return view.windowStartBp + view.windowWidthBp / 2
    },
  }
}

const siteFields = [
  { field: 'minorAlleleFrequency', gte: 0.2 },
  { field: 'missingness', lte: 0.5 },
]

test('a step passes over the sites the frequency and missingness filters hide', async () => {
  const { next } = setup({ filter: siteFields })
  expect(await next()).toBeCloseTo(6000, -1)
})

test('a ceiling on the frequency still passes over a site no sample calls', async () => {
  const { next } = setup({
    filter: [{ field: 'minorAlleleFrequency', lte: 0.2 }],
  })
  expect(await next()).toBeCloseTo(2000, -1)
})

test("a site field and a record's own field both apply", async () => {
  const { next } = setup({
    filter: [...siteFields, { field: 'FILTER', equal: 'PASS' }],
  })
  expect(await next()).toBeCloseTo(8000, -1)
})

test('with no genotypes read, the site fields hide nothing', async () => {
  const { next } = setup({ genotypes: { show: false }, filter: siteFields })
  expect(await next()).toBeCloseTo(1500, -1)
})

test('a hidden record section is passed over while the records are all that draws', async () => {
  // `missingness` is a field the record computes and never serializes
  const records = { facet: { field: 'missingness', hidden: ['1', '0'] } }
  const alone = setup({ genotypes: { show: false }, records })
  expect(await alone.next()).toBeCloseTo(4000, -1)
  const overRows = setup({ genotypes: { show: true }, records })
  expect(await overRows.next()).toBeCloseTo(1500, -1)
})
