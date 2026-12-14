import { getSnapshot, setTypeChecking, types } from '@jbrowse/mobx-state-tree'

import PluginManager from '../PluginManager.ts'
import { ConfigurationSchema } from './configurationSchema.ts'
import {
  applyConfSettings,
  mergeConfSettings,
  readConfObject,
  setConf,
  writesWholeAt,
} from './index.ts'

const pluginManager = new PluginManager([]).createPluggableElements()
pluginManager.configure()

const valueScale = ConfigurationSchema('ValueScale', {
  type: {
    type: 'stringEnum',
    model: types.enumeration('', ['linear', 'log']),
    defaultValue: 'linear',
  },
  domainMin: { type: 'maybeNumber' },
  domainMax: { type: 'maybeNumber' },
})

const scales = ConfigurationSchema('Scales', { y: valueScale })

const facet = ConfigurationSchema(
  'Facet',
  {
    field: { type: 'string', defaultValue: '' },
    domain: { type: 'stringArray', defaultValue: [] },
  },
  { shorthand: 'field', writes: 'whole', closed: true },
)

const searchIndex = ConfigurationSchema(
  'SearchIndex',
  { uri: { type: 'string', defaultValue: '' } },
  { explicitlyTyped: true },
)

// closed, as every display's schema is, so the bag below shows that an
// undeclared key is routed rather than refused
const display = ConfigurationSchema(
  'Display',
  {
    height: { type: 'number', defaultValue: 100 },
    scales,
    facet,
    // `textSearch.adapter`'s spelling: unset until something writes it
    searchIndex: types.union(
      types.optional(types.undefined, undefined),
      searchIndex,
    ),
  },
  { closed: true },
)

const holder = types.model({ configuration: display })

function model() {
  return holder.create(undefined, { pluginManager })
}

describe('a path writes one member', () => {
  test('through a holder and through a bare node alike', () => {
    const m = model()
    setConf(m, ['scales', 'y', 'domainMin'], 5)
    setConf(m.configuration, ['scales', 'y', 'domainMax'], 9)
    expect(readConfObject(m.configuration, ['scales', 'y', 'domainMin'])).toBe(
      5,
    )
    expect(readConfObject(m.configuration, ['scales', 'y', 'domainMax'])).toBe(
      9,
    )
  })

  test('and leaves the object around it alone', () => {
    const m = model()
    setConf(m, 'scales', { y: { type: 'log', domainMin: 1 } })
    setConf(m, ['scales', 'y', 'domainMax'], 9)
    expect(readConfObject(m.configuration, ['scales', 'y', 'type'])).toBe('log')
    expect(readConfObject(m.configuration, ['scales', 'y', 'domainMin'])).toBe(
      1,
    )
  })

  test('a one-segment path is the slot it names', () => {
    const m = model()
    setConf(m, 'height', 250)
    expect(readConfObject(m.configuration, 'height')).toBe(250)
  })
})

describe('a bare name whose value is an object writes the object whole', () => {
  test('replacing it, through the schema shorthand and its closed check', () => {
    const m = model()
    setConf(m, 'facet', { field: 'source', domain: ['a', 'b'] })
    setConf(m, 'facet', 'biotype')
    expect(readConfObject(m.configuration, ['facet', 'field'])).toBe('biotype')
    expect(readConfObject(m.configuration, ['facet', 'domain'])).toEqual([])
    expect(() => {
      setConf(m, 'facet', { field: 'source', notASlot: ['red'] })
    }).toThrow()
  })

  test('an optional one nobody has written yet', () => {
    const m = model()
    expect(m.configuration.searchIndex).toBeUndefined()
    setConf(m, 'searchIndex', { type: 'SearchIndex', uri: 'genes.ix' })
    expect(readConfObject(m.configuration, ['searchIndex', 'uri'])).toBe(
      'genes.ix',
    )
  })

  test('an empty object clears it', () => {
    const m = model()
    setConf(m, 'facet', { field: 'source' })
    setConf(m, 'facet', {})
    expect(readConfObject(m.configuration, ['facet', 'field'])).toBe('')
    expect(Object.keys(getSnapshot(m.configuration))).not.toContain('facet')
  })
})

describe('the two setSlot guards survive the path walk', () => {
  test("ADR-052's membership throw, at depth", () => {
    const m = model()
    expect(() => {
      setConf(m, ['scales', 'y', 'domainMinn'] as any, 5)
    }).toThrow(/ValueScale has no config slot "domainMinn"/)
    expect(() => {
      setConf(m, 'hieght' as any, 5)
    }).toThrow(/Display has no config slot "hieght"/)
  })

  test('a misspelled sub-schema segment names what is missing', () => {
    const m = model()
    expect(() => {
      setConf(m, ['scales', 'z', 'domainMin'] as any, 5)
    }).toThrow(/ScalesConfigurationSchema has no sub-schema "z"/)
  })

  test('the value-type throw, with MST type checking off', () => {
    const m = model()
    setTypeChecking(false)
    try {
      expect(() => {
        setConf(m, ['scales', 'y', 'domainMin'], 'low')
      }).toThrow(/ValueScale.domainMin is a maybeNumber slot/)
      expect(() => {
        setConf(m, 'height', 'big')
      }).toThrow(/Display.height is a number slot/)
    } finally {
      setTypeChecking(undefined)
    }
    expect(readConfObject(m.configuration, 'height')).toBe(100)
  })
})

// A settings bag names the members it means, one key per member, and reaches
// them the way setConf does; what it adds is the namespace walk and the
// per-key report a session spec or an agent call needs.
describe('a settings bag', () => {
  test('writes slots and channels whole, and reports what the config does not declare', () => {
    const { configuration } = model()
    const report = applyConfSettings(configuration, {
      height: 55,
      facet: { field: 'HP', domain: ['1'] },
      type: 'Display',
      nonsense: 1,
    })
    expect(report).toEqual({
      applied: ['height', 'facet'],
      undeclared: { type: 'Display', nonsense: 1 },
      failed: [],
    })
    expect(readConfObject(configuration, 'height')).toBe(55)
    applyConfSettings(configuration, { facet: { field: 'HP' } })
    expect(readConfObject(configuration, ['facet', 'domain'])).toEqual([])
  })

  test("writes a namespace's members one by one, keeping the node and the rest", () => {
    const { configuration } = model()
    const y = configuration.scales.y
    applyConfSettings(configuration, { scales: { y: { type: 'log' } } })
    applyConfSettings(configuration, { scales: { y: { domainMin: 5 } } })
    expect(configuration.scales.y).toBe(y)
    expect(getSnapshot(configuration.scales.y)).toEqual({
      type: 'log',
      domainMin: 5,
    })
    applyConfSettings(configuration, { scales: { y: { domainMin: null } } })
    expect(readConfObject(configuration, ['scales', 'y', 'domainMin'])).toBe(
      undefined,
    )
    applyConfSettings(configuration, { scales: { y: null } })
    expect(readConfObject(configuration, ['scales', 'y', 'type'])).toBe(
      'linear',
    )
  })

  test('a namespace with one bad member writes none of them', () => {
    const { configuration } = model()
    const report = applyConfSettings(configuration, {
      scales: { y: { domainMin: 5, type: 'bogus' } },
    })
    expect(report.applied).toEqual([])
    expect(report.failed.map(f => f.key)).toEqual(['scales'])
    expect(getSnapshot(configuration.scales.y)).toEqual({})
  })

  test("runs the config's lift over the bag, and a namespace's over its part", () => {
    const lifted = ConfigurationSchema(
      'Lifted',
      {
        color: { type: 'color', defaultValue: 'red' },
        useBicolor: { type: 'boolean', defaultValue: true },
        rows: ConfigurationSchema(
          'LiftedRows',
          { domain: { type: 'stringArray', defaultValue: [] } },
          {
            preProcessSnapshot: (snap: Record<string, unknown>) =>
              typeof snap.domain === 'string'
                ? { ...snap, domain: snap.domain.split(',') }
                : snap,
          },
        ),
      },
      {
        preProcessSnapshot: (snap: Record<string, unknown>) =>
          snap.color !== undefined && snap.useBicolor === undefined
            ? { ...snap, useBicolor: false }
            : snap,
      },
    )
    const node = lifted.create(undefined, { pluginManager })
    applyConfSettings(node, { color: 'green', rows: { domain: 'a,b' } })
    expect(getSnapshot(node)).toEqual({
      color: 'green',
      useBicolor: false,
      rows: { domain: ['a', 'b'] },
    })
  })

  test('a write that throws costs its key alone, at any depth', () => {
    const { configuration } = model()
    const report = applyConfSettings(configuration, {
      height: 'tall',
      scales: { y: { bogus: 1 } },
      facet: 'strand',
    })
    expect(report.applied).toEqual(['facet'])
    expect(report.failed.map(f => f.key)).toEqual(['height', 'scales'])
    expect(report.failed[1]!.error).toContain('no config slot "bogus"')
  })
})

// A filter object as ADR-232 shapes one: members a bag names one by one, and a
// list its shorthand lifts into `expressions`.
const predicates = ConfigurationSchema(
  'Predicates',
  {
    expressions: { type: 'expressionArray', defaultValue: [] },
    minScore: { type: 'maybeNumber' },
  },
  { shorthand: 'expressions', writes: 'members', closed: true },
)

const range = ConfigurationSchema(
  'Range',
  { start: { type: 'maybeNumber' }, end: { type: 'maybeNumber' } },
  { writes: 'whole' },
)

const filtered = ConfigurationSchema(
  'Filtered',
  { filter: predicates, range },
  { closed: true },
)

describe('the declared write mode', () => {
  test('a schema with a shorthand states one', () => {
    expect(() =>
      ConfigurationSchema(
        'Undeclared',
        { field: { type: 'string', defaultValue: '' } },
        { shorthand: 'field' },
      ),
    ).toThrow("Undeclared declares a shorthand, so it declares writes: 'whole'")
  })

  test('a list shorthand lifts into the list slot', () => {
    const node = filtered.create(
      { filter: ['jexl:feature.score > 1'] },
      { pluginManager },
    )
    expect(getSnapshot(node)).toEqual({
      filter: { expressions: ['jexl:feature.score > 1'] },
    })
  })

  test('a bag merges a members object, a bare list included', () => {
    const node = filtered.create({ filter: { minScore: 5 } }, { pluginManager })
    applyConfSettings(node, { filter: ['jexl:feature.score > 1'] })
    expect(getSnapshot(node)).toEqual({
      filter: { minScore: 5, expressions: ['jexl:feature.score > 1'] },
    })
    applyConfSettings(node, { filter: { minScore: 2 } })
    expect(getSnapshot(node)).toEqual({
      filter: { minScore: 2, expressions: ['jexl:feature.score > 1'] },
    })
    applyConfSettings(node, { filter: null })
    expect(getSnapshot(node)).toEqual({})
  })

  test('two bags merge a members object the same way', () => {
    expect(
      mergeConfSettings(
        filtered,
        { filter: ['jexl:feature.score > 1'] },
        { filter: { minScore: 5 } },
      ),
    ).toEqual({
      filter: { expressions: ['jexl:feature.score > 1'], minScore: 5 },
    })
  })

  test('a whole object is replaced, with or without a shorthand', () => {
    const node = filtered.create(
      { range: { start: 1, end: 9 } },
      { pluginManager },
    )
    applyConfSettings(node, { range: { end: 4 } })
    expect(getSnapshot(node)).toEqual({ range: { end: 4 } })
    expect(
      mergeConfSettings(
        filtered,
        { range: { start: 1, end: 9 } },
        { range: { end: 4 } },
      ),
    ).toEqual({ range: { end: 4 } })
  })
})

describe('an unset sub-schema reads as a null one', () => {
  const refusing = ConfigurationSchema(
    'ResetRefusing',
    {
      field: { type: 'string', defaultValue: 'name' },
      domain: { type: 'stringArray', defaultValue: [] },
    },
    {
      refuses: [
        {
          id: 'by-name',
          when: { field: ['name'] },
          slots: ['domain'],
          message: 'under field name there is no domain',
        },
      ],
    },
  )
  const bounded = ConfigurationSchema('ResetBounded', {
    width: { type: 'number', defaultValue: 3, exclusiveMinimum: 1 },
  })
  const retiring = ConfigurationSchema(
    'ResetRetiring',
    { size: { type: 'number', defaultValue: 2 } },
    { retired: { diameter: (size: unknown) => ({ size }) } },
  )
  const resettable = ConfigurationSchema(
    'Resettable',
    { refusing, bounded, retiring },
    { closed: true },
  )
  const written = {
    refusing: { field: 'source', domain: ['a'] },
    bounded: { width: 9 },
    retiring: { size: 7 },
  }

  test('a bag writing null resets each', () => {
    const node = resettable.create(written, { pluginManager })
    const report = applyConfSettings(node, {
      refusing: null,
      bounded: null,
      retiring: null,
    })
    expect(report.failed).toEqual([])
    expect(getSnapshot(node)).toEqual({})
  })

  test('setConf writing undefined resets each', () => {
    const node = resettable.create(written, { pluginManager })
    setConf(node, 'refusing', undefined)
    setConf(node, 'bounded', undefined)
    setConf(node, 'retiring', undefined)
    expect(getSnapshot(node)).toEqual({})
  })
})

test('a channel is written whole, a namespace and a slot are not', () => {
  expect(writesWholeAt(display, ['facet'])).toBe(true)
  expect(writesWholeAt(display, ['scales'])).toBe(false)
  expect(writesWholeAt(display, ['scales', 'y'])).toBe(false)
  expect(writesWholeAt(display, ['height'])).toBe(false)
  expect(writesWholeAt(display, ['nobody'])).toBe(false)
  expect(writesWholeAt(display, [])).toBe(false)
})
