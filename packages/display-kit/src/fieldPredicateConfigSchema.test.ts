import {
  ConfigurationSchema,
  filterTakesExpressions,
  refusingUndeclaredKeys,
  setConf,
  slotValueRefusal,
} from '@jbrowse/core/configuration'
import { predicatesOf } from '@jbrowse/core/util/fieldPredicate'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import {
  fieldPredicateList,
  predicateListDefaults,
} from './fieldPredicateConfigSchema.ts'

const Display = ConfigurationSchema('FilterHost', {
  filter: fieldPredicateList(),
})

const filterOf = (filter: unknown[]) =>
  getSnapshot(Display.create({ filter })).filter ?? []

test('range loads as gte and lte, a null end open', () => {
  expect(filterOf([{ field: 'score', range: [100, 500] }])).toEqual([
    { field: 'score', gte: 100, lte: 500 },
  ])
  expect(filterOf([{ field: 'score', range: [null, 500] }])).toEqual([
    { field: 'score', lte: 500 },
  ])
})

test('range beside a written bound keeps the tighter one', () => {
  expect(
    filterOf([{ field: 'score', gte: 200, lte: 900, range: [100, 500] }]),
  ).toEqual([{ field: 'score', gte: 200, lte: 500 }])
})

describe('an entry whose tests all drop loads as no entry', () => {
  let warn: jest.SpyInstance
  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => {
    warn.mockRestore()
  })

  test("R's NA and Python's None write null", () => {
    expect(
      filterOf([
        { field: 'flags.DUP', equal: null },
        { field: 'mapq', gte: 20 },
      ]),
    ).toEqual([{ field: 'mapq', gte: 20 }])
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('states no test this release applies'),
    )
  })

  test('an operator this release does not know', () => {
    expect(filterOf([{ field: 'junction.reads', between: [2, 9] }])).toEqual([])
  })

  test('a range with no number in it', () => {
    expect(filterOf([{ field: 'score', range: [null, null] }])).toEqual([])
  })

  test('a bare { field } stays, since it removes defaults on purpose', () => {
    expect(filterOf([{ field: 'flags.DUP' }, 'flags.PAIRED'])).toEqual([
      { field: 'flags.DUP' },
      { field: 'flags.PAIRED', equal: true },
    ])
    expect(warn).not.toHaveBeenCalled()
  })
})

test('the lists declaring defaults are found at any depth, by path', () => {
  const dup = [{ field: 'flags.DUP', equal: false }]
  const floor = [{ field: 'depth', gte: 8 }]
  const Host = ConfigurationSchema('DefaultsHost', {
    filter: fieldPredicateList({ defaults: dup }),
    plain: fieldPredicateList(),
    band: ConfigurationSchema('DefaultsBand', {
      layer: ConfigurationSchema('DefaultsLayer', {
        filter: fieldPredicateList({ defaults: floor }),
      }),
    }),
  })
  expect(predicateListDefaults(Host.create())).toEqual([
    { path: 'filter', entries: dup },
    { path: 'band.layer.filter', entries: floor },
  ])
})

// A malformed entry no schema declares a refusal for is named and kept on a
// load, and refused on a write (ADR-221), on every filter list: only a
// declared refusal, `rows.filter`'s or a `jexl:` entry's, drops an entry.
describe('a range that is no [min, max]', () => {
  test('a config loading it names it and keeps the entry', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    expect(filterOf([{ field: 'score', range: 'abc' }])).toEqual([
      { field: 'score' },
    ])
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('range is [min, max], not "abc"'),
    )
    warn.mockRestore()
  })

  test('a write refuses it', () => {
    const conf = Display.create({})
    expect(() => {
      setConf(conf, 'filter', [{ field: 'score', range: 'abc' }])
    }).toThrow(/range is \[min, max\], not "abc"/)
  })
})

// Only a display that computes `jexl:` entries declares a list that takes
// them; elsewhere one would hide every record, so the list refuses it
describe('a jexl: entry', () => {
  const ExpressionHost = ConfigurationSchema('ExpressionFilterHost', {
    filter: fieldPredicateList({ expressions: true }),
  })
  const EXPRESSION = 'jexl:feature.score > 5'

  test('loads and writes on a list declaring expressions', () => {
    const conf = ExpressionHost.create({ filter: [EXPRESSION] })
    expect(filterTakesExpressions(conf)).toBe(true)
    setConf(conf, 'filter', [{ field: EXPRESSION, equal: true }, 'geneLike'])
    expect(predicatesOf(conf.filter)).toEqual([
      { field: EXPRESSION, equal: true },
      { field: 'geneLike', equal: true },
    ])
  })

  test('a config loading one where the list takes none names it and drops it', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    expect(
      filterOf([EXPRESSION, { field: 'jexl:x', equal: true }, 'mapq']),
    ).toEqual([{ field: 'mapq', equal: true }])
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        "'jexl:feature.score > 5' is a jexl: expression, and this filter computes none: test a field",
      ),
    )
    expect(filterTakesExpressions(Display.create({}))).toBe(false)
    warn.mockRestore()
  })

  test('a write refuses one where the list takes none', () => {
    const conf = Display.create({ filter: ['mapq'] })
    expect(() => {
      setConf(conf, 'filter', [EXPRESSION])
    }).toThrow(
      "filter: 'jexl:feature.score > 5' is a jexl: expression, and this filter computes none: test a field, as { field: 'identity', gte: 0.9 }",
    )
    expect(predicatesOf(conf.filter)).toEqual([{ field: 'mapq', equal: true }])
  })
})

// A refusal a nested write threw and its caller caught is that write's alone:
// a later failure in the outer write reports its own error
describe('a caught refusal inside a write', () => {
  const Probe = ConfigurationSchema('RefusalScopeHost', {
    filter: fieldPredicateList(),
    n: { type: 'number', defaultValue: 1 },
  })

  test('a slot check that caught one leaves an unrelated error its own', () => {
    expect(() =>
      refusingUndeclaredKeys(() => {
        expect(slotValueRefusal(Probe, 'filter', ['jexl:x'])).toMatch(
          /computes none/,
        )
        throw new Error('unrelated')
      }),
    ).toThrow('unrelated')
  })

  test('a caught setConf refusal leaves the next write its own error', () => {
    const conf = Probe.create({})
    expect(() => {
      refusingUndeclaredKeys(() => {
        try {
          setConf(conf, 'filter', ['jexl:q'])
        } catch {}
        setConf(conf, 'n', 'notanumber')
      })
    }).toThrow(/number/)
  })
})
