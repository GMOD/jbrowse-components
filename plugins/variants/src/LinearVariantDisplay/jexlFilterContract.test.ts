import PluginManager from '@jbrowse/core/PluginManager'
import { setConf } from '@jbrowse/core/configuration'
import { isRegionRefused } from '@jbrowse/core/rpc/byteBudget'
import { activeCount } from '@jbrowse/core/ui/filterMenuItems'
import { predicatesOf } from '@jbrowse/core/util/fieldPredicate'
import {
  configuredJexlFilters,
  filterFieldNarrowing,
} from '@jbrowse/core/util/jexlFilters'
import FeaturesPlugin from '@jbrowse/plugin-features'
import LinearGenomeViewPlugin from '@jbrowse/plugin-linear-genome-view'

import { variantCellData } from '../VariantRPC/executeVariantCellData.ts'
import VariantsPlugin from '../index.ts'
import { createDisplayTestEnvironment } from '../shared/testEnv.ts'
import variantConfigSchemaFactory from './configSchema.ts'
import variantStateModelFactory from './model.ts'

import type { GetCellDataArgs } from '../VariantRPC/types.ts'
import type { LinearVariantDisplayModel } from './model.ts'

// The jexl-filter contract (a `filter` list that takes expressions), asserted
// on the variant display. It used to implement one half of it, and the
// failures were silent:
//
// - the display declared an MST property literally named
//   `jexlFilters`, which shadowed the config slot of that name it inherited
//   from `baseLinearDisplayConfigSchema`, so a track config declaring filters
//   was read by nothing;
// - it did not prefix, so a bare filter reached `stringToJexlExpression`,
//   which throws. The `filter` list refuses one, and a bare string that
//   holds no expression names a field.
//
// The LD display was the third participant until it stopped reading genotypes:
// it draws a file of already-computed pairs and has no features to filter.
//
// `LinearBasicDisplay`'s is asserted in plugins/features's own suite.

const variantConfigSchema = variantConfigSchemaFactory()
const variant = createDisplayTestEnvironment<LinearVariantDisplayModel>({
  displayName: 'LinearVariantDisplay',
  configSchema: variantConfigSchema,
  stateModel: variantStateModelFactory(variantConfigSchema),
})

const declared = createDisplayTestEnvironment<LinearVariantDisplayModel>({
  displayName: 'LinearVariantDisplay',
  configSchema: variantConfigSchema,
  stateModel: variantStateModelFactory(variantConfigSchema),
  displayConfig: { filter: ["jexl:get(feature,'score')>10"] },
})

const CASES = [['LinearVariantDisplay', variant.createDisplay]] as const

describe.each(CASES)('%s jexl filters', (_name, createDisplay) => {
  it('applies the config slot', () => {
    const { display } = createDisplay()
    expect(configuredJexlFilters(display)).toEqual([])

    setConf(display.configuration, 'filter', [
      "jexl:get(feature,'name')=='BRCA1'",
    ])
    expect(configuredJexlFilters(display)).toEqual([
      "jexl:get(feature,'name')=='BRCA1'",
    ])
  })

  it('reads a bare string as a field, not an expression', () => {
    const { display } = createDisplay()
    setConf(display.configuration, 'filter', ['name'])
    expect(configuredJexlFilters(display)).toEqual([])
    expect(predicatesOf(display.configuration.filter)).toEqual([
      { field: 'name', equal: true },
    ])
  })

  it('refuses an expression written without its prefix', () => {
    const { display } = createDisplay()
    expect(() => {
      setConf(display.configuration, 'filter', ["get(feature,'name')=='BRCA1'"])
    }).toThrow(/reads as an expression/)
  })

  it('keeps the site fields through an expression write', () => {
    const { display } = createDisplay()
    display.setMinMinorAlleleFrequency(0.1)
    display.setFilter(["jexl:get(feature,'score')>99"])
    expect(predicatesOf(display.configuration.filter)).toEqual([
      { field: 'minorAlleleFrequency', gte: 0.1 },
      { field: "jexl:get(feature,'score')>99", equal: true },
    ])
  })

  it('writes the slot, and a clear goes back to what the track config declares', () => {
    const { display } = declared.createDisplay()
    expect(configuredJexlFilters(display)).toEqual([
      "jexl:get(feature,'score')>10",
    ])
    expect(
      activeCount({ filter: filterFieldNarrowing(display, () => true) }),
    ).toBe(0)

    display.setFilter(["jexl:get(feature,'score')>99"])
    expect(configuredJexlFilters(display)).toEqual([
      "jexl:get(feature,'score')>99",
    ])
    expect(
      activeCount({ filter: filterFieldNarrowing(display, () => true) }),
    ).toBe(1)

    display.setFilter([])
    expect(configuredJexlFilters(display)).toEqual([])
    expect(
      activeCount({ filter: filterFieldNarrowing(display, () => true) }),
    ).toBe(1)

    display.setFilter(undefined)
    expect(configuredJexlFilters(display)).toEqual([
      "jexl:get(feature,'score')>10",
    ])
    expect(
      activeCount({ filter: filterFieldNarrowing(display, () => true) }),
    ).toBe(0)
  })

  it('counts and clears a site predicate the menu writes no expression for', () => {
    const { display } = declared.createDisplay()
    setConf(display.configuration, 'filter', [
      ...predicatesOf(display.configuration.filter),
      { field: 'QUAL', gte: 30 },
    ])
    const filter = () => filterFieldNarrowing(display, () => true)
    expect(activeCount({ filter: filter() })).toBe(1)
    filter().clear()
    expect(predicatesOf(display.configuration.filter)).toEqual([
      { field: "jexl:get(feature,'score')>10", equal: true },
    ])
  })
})

test("a v4.3 session's jexlFiltersSetting on a variant display lands in its filter slot, prefixed", () => {
  const pluginManager = new PluginManager([
    new LinearGenomeViewPlugin(),
    new FeaturesPlugin(),
    new VariantsPlugin(),
  ])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const { configSchema, retiredState } = pluginManager.getDisplayType(
    'LinearVariantDisplay',
  )
  const lifted = retiredState!.lift({
    jexlFiltersSetting: ["get(feature,'score')>99"],
  })
  const conf = configSchema.create(
    { type: 'LinearVariantDisplay', displayId: 'd', ...lifted },
    { pluginManager },
  )
  expect(predicatesOf(conf.filter)).toEqual([
    { field: "jexl:get(feature,'score')>99", equal: true },
  ])
})

// The record filter crosses to the worker as plain predicates and is compiled
// there once per fetch, so the display never compiles a `jexl:` entry: a
// malformed one fails the fetch, which the track shows as its error, rather
// than throwing in the getter an autorun reads.
describe('the record filter over the wire', () => {
  const MALFORMED = "jexl:get(feature,'score'"

  it('sends plain entries, less the site fields, and a malformed one does not throw', () => {
    const { display } = variant.createDisplay()
    setConf(display.configuration, 'filter', [
      { field: 'minorAlleleFrequency', gte: 0.1 },
      MALFORMED,
      { field: 'FILTER', equal: 'PASS' },
    ])
    const expected = [
      { field: MALFORMED, equal: true },
      { field: 'FILTER', equal: 'PASS' },
    ]
    expect(display.filters).toEqual(expected)
    expect(display.rpcProps().filters).toEqual(expected)
  })

  const vcf = [
    '##fileformat=VCFv4.3',
    '##contig=<ID=ctgA>',
    '##FILTER=<ID=LowQual,Description="Low quality">',
    '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO',
    'ctgA\t100\tkept\tA\tG\t50\tPASS\tDP=10',
    'ctgA\t200\tdropped\tC\tT\t5\tLowQual\tDP=2',
  ].join('\n')

  function cellData(
    filters: GetCellDataArgs['filters'],
    region = { start: 0, end: 1000 },
  ) {
    const pluginManager = new PluginManager([new VariantsPlugin()])
    pluginManager.createPluggableElements()
    pluginManager.configure()
    return variantCellData({
      pluginManager,
      args: {
        sessionId: 'recordFilterWire',
        adapterConfig: {
          type: 'VcfAdapter',
          vcfLocation: {
            locationType: 'UriLocation',
            uri: `data:text/plain;base64,${Buffer.from(vcf).toString('base64')}`,
          },
        },
        regions: [{ assemblyName: 'volvox', refName: 'ctgA', ...region }],
        displayedRegionIndices: [0],
        sampleFilter: [],
        siteFilter: [],
        rowsField: 'sample',
        layout: 'genomic',
        filters,
      },
    })
  }

  async function recordCounts(
    filters: GetCellDataArgs['filters'],
    region?: { start: number; end: number },
  ) {
    const result = await cellData(filters, region)
    return isRegionRefused(result) ? 'refused' : result.value.recordCounts
  }

  it('FILTER=PASS drops a LowQual record in the worker', async () => {
    expect(await recordCounts(undefined)).toEqual([2])
    expect(await recordCounts([{ field: 'FILTER', equal: 'PASS' }])).toEqual([
      1,
    ])
  })

  it('a region with no records fetches, filtered or not', async () => {
    const empty = { start: 5000, end: 6000 }
    expect(await recordCounts(undefined, empty)).toEqual([0])
    expect(
      await recordCounts([{ field: 'FILTER', equal: 'PASS' }], empty),
    ).toEqual([0])
  })

  it('a malformed jexl entry rejects the fetch', async () => {
    await expect(
      cellData([{ field: MALFORMED, equal: true }]),
    ).rejects.toThrow()
  })
})
