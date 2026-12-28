import {
  getSnapshot,
  getType,
  isStateTreeNode,
  onPatch,
  setTypeChecking,
  types,
} from '@jbrowse/mobx-state-tree'

import PluginManager from '../PluginManager.ts'
import {
  ConfigurationReference,
  ConfigurationSchema,
} from './configurationSchema.ts'
import {
  getConf,
  getConfigurationSchemaMetadata,
  preProcessConfigSnapshot,
  readConfObject,
  refusingUndeclaredKeys,
  requirementProblems,
} from './index.ts'
import { isConfigurationModel } from './schemaTypes.ts'
import { getSlotDefinition } from './slotFacade.ts'

import type {
  AnyConfigurationModel,
  AnyConfigurationSchemaType,
} from './types.ts'

const pluginManager = new PluginManager([]).createPluggableElements()
pluginManager.configure()

describe('configuration schemas', () => {
  test('can make a schema with a color', () => {
    const container = types.model({
      configuration: ConfigurationSchema('Track', {
        backgroundColor: {
          description: "the track's background color",
          type: 'color',
          defaultValue: '#eee',
          contextVariable: ['a'],
        },
        someInteger: {
          description: 'an integer slot',
          type: 'integer',
          defaultValue: 12,
          contextVariable: ['a'],
        },
      }),
    })

    const model = container.create(undefined, { pluginManager })

    expect(isConfigurationModel(model.configuration)).toBe(true)
    expect(getConf(model, 'backgroundColor')).toBe('#eee')
    expect(getConf(model, 'someInteger')).toBe(12)

    model.configuration.setSlot('backgroundColor', `jexl:'#'+a`)
    expect(getConf(model, 'backgroundColor', { a: 'zonk' })).toBe('#zonk')
    expect(getConf(model, 'backgroundColor', { a: 'bar' })).toBe('#bar')
    model.configuration.setSlot('backgroundColor', 'hotpink')
    expect(getConf(model, 'backgroundColor', { a: 'zonk' })).toBe('hotpink')

    model.configuration.setSlot('someInteger', 'jexl:5+a')
    expect(getConf(model, 'someInteger', { a: 5 })).toBe(10)
    model.configuration.setSlot('someInteger', 42)
    expect(getConf(model, 'someInteger', { a: 5 })).toBe(42)
  })

  test('can nest an array of configuration schemas', () => {
    const container = types.model({
      configuration: ConfigurationSchema('Foo', {
        someInteger: {
          description: 'an integer slot',
          type: 'integer',
          defaultValue: 12,
        },
        myArrayOfSubConfigurations: types.array(
          ConfigurationSchema('SubObject', {
            someNumber: {
              description: 'some number in a subconfiguration',
              type: 'number',
              defaultValue: 4.3,
            },
          }),
        ),
      }),
    })

    const model = container.create(undefined, { pluginManager })
    expect(getConf(model, 'someInteger')).toBe(12)
    // expect(getConf(model, 'myArrayOfSubConfigurations')).toBe(undefined)
  })

  test('can nest a single subconfiguration schema', () => {
    const container = types.model({
      configuration: ConfigurationSchema('Foo', {
        someInteger: {
          description: 'an integer slot',
          type: 'integer',
          defaultValue: 12,
        },
        mySubConfiguration: ConfigurationSchema('SubObject', {
          someNumber: {
            description: 'some number in a subconfiguration',
            type: 'number',
            defaultValue: 4.3,
          },
        }),
      }),
    })

    const model = container.create(undefined, { pluginManager })
    expect(isConfigurationModel(model.configuration)).toBe(true)
    expect(getConf(model, 'someInteger')).toBe(12)
    // expect(getConf(model, 'mySubConfiguration.someNumber')).toBe(4.3)
  })

  test('a schema can inherit from another base schema', () => {
    const base = ConfigurationSchema('Foo', {
      someInteger: {
        description: 'an integer slot',
        type: 'integer',
        defaultValue: 12,
      },
      mySubConfiguration: ConfigurationSchema('SubObject', {
        someNumber: {
          description: 'some number in a subconfiguration',
          type: 'number',
          defaultValue: 4.3,
        },
      }),
    })

    const child = ConfigurationSchema(
      'Bar',
      {
        anotherInteger: {
          type: 'integer',
          defaultValue: 4,
        },
      },
      {
        baseConfiguration: base,
      },
    )

    const model = child.create(undefined, { pluginManager })
    expect(isConfigurationModel(model)).toBe(true)
    expect(readConfObject(model, 'someInteger')).toBe(12)
  })

  // Everything else in the options merge is a shallow `{...base, ...child}`
  // spread. These four hooks compose instead, because `createBaseTrackConfig`
  // declares two of them and replace-semantics meant no track config schema
  // could declare its own at all.
  describe('baseConfiguration hook composition', () => {
    const numberSlot = { x: { type: 'number', defaultValue: 1 } } as const

    test('actions chain, and the child sees the base actions on self', () => {
      const base = ConfigurationSchema('ActionBase', numberSlot, {
        actions: () => ({ baseAction: () => 'base' }),
      })
      const child = ConfigurationSchema(
        'ActionChild',
        {},
        {
          baseConfiguration: base,
          actions: (self: unknown) => ({
            childAction: () =>
              `${(self as { baseAction: () => string }).baseAction()}+child`,
          }),
        },
      )
      const node = child.create(undefined, { pluginManager }) as unknown as {
        baseAction: () => string
        childAction: () => string
      }
      expect(node.baseAction()).toBe('base')
      // proof the two are separate MST `.actions()` calls rather than one merged
      // object: a merged object would not have baseAction on self here
      expect(node.childAction()).toBe('base+child')
    })

    test('a child action of the same name overrides the base one', () => {
      const base = ConfigurationSchema('OverrideBase', numberSlot, {
        actions: () => ({ which: () => 'base' }),
      })
      const child = ConfigurationSchema(
        'OverrideChild',
        {},
        {
          baseConfiguration: base,
          actions: () => ({ which: () => 'child' }),
        },
      )
      const node = child.create(undefined, { pluginManager }) as unknown as {
        which: () => string
      }
      expect(node.which()).toBe('child')
    })

    test('views chain across three levels', () => {
      const base = ConfigurationSchema('ViewBase', numberSlot, {
        views: () => ({ baseView: () => 'base' }),
      })
      const middle = ConfigurationSchema(
        'ViewMiddle',
        {},
        { baseConfiguration: base, views: () => ({ midView: () => 'mid' }) },
      )
      const leaf = ConfigurationSchema(
        'ViewLeaf',
        {},
        {
          baseConfiguration: middle,
          views: () => ({ leafView: () => 'leaf' }),
        },
      )
      const node = leaf.create(undefined, { pluginManager }) as unknown as {
        baseView: () => string
        midView: () => string
        leafView: () => string
      }
      expect([node.baseView(), node.midView(), node.leafView()]).toEqual([
        'base',
        'mid',
        'leaf',
      ])
    })

    test('extend chains rather than clobbering the other members', () => {
      const base = ConfigurationSchema('ExtendBase', numberSlot, {
        extend: () => ({ views: { baseView: () => 'base' } }),
      })
      const child = ConfigurationSchema(
        'ExtendChild',
        {},
        {
          baseConfiguration: base,
          // declares only `actions` where the base declared only `views`. A
          // spread merge of the two return values would drop one of them
          extend: () => ({ actions: { childAction: () => 'child' } }),
        },
      )
      const node = child.create(undefined, { pluginManager }) as unknown as {
        baseView: () => string
        childAction: () => string
      }
      expect(node.baseView()).toBe('base')
      expect(node.childAction()).toBe('child')
    })

    test('preProcessSnapshot composes base first, then child', () => {
      const base = ConfigurationSchema('PreProcessBase', numberSlot, {
        preProcessSnapshot: snap => ({ ...snap, x: Number(snap.x) + 1 }),
      })
      const child = ConfigurationSchema(
        'PreProcessChild',
        {},
        {
          baseConfiguration: base,
          preProcessSnapshot: snap => ({ ...snap, x: Number(snap.x) * 10 }),
        },
      )
      // base normalizes (0 -> 1), then the child refines (1 -> 10). The other
      // order gives 1, so this pins the direction, not just that both ran
      const node = child.create({ x: 0 }, { pluginManager })
      expect(readConfObject(node, 'x')).toBe(10)
    })

    test('a lone hook is left exactly as the caller passed it', () => {
      const base = ConfigurationSchema(
        'DistinctHookBase',
        { x: { type: 'number', defaultValue: 1 } },
        { actions: () => ({ baseAction: () => 'base' }) },
      )
      const child = ConfigurationSchema(
        'DistinctHookChild',
        {},
        {
          baseConfiguration: base,
          views: () => ({ childView: () => 'child' }),
        },
      )
      const node = child.create(undefined, { pluginManager }) as unknown as {
        baseAction: () => string
        childView: () => string
      }
      // both the base's action and the child's view are present — proof the
      // merge composes across different hook keys, only same-key overlap throws
      expect(node.baseAction()).toBe('base')
      expect(node.childView()).toBe('child')
    })
  })

  // Only the type ConfigurationSchema() itself returns carries a slot table, and
  // a base without one used to be skipped in silence — leaving a schema missing
  // every inherited slot, with nothing thrown at any layer;
  // `pluggableConfigSchemaType` returns the union form.
  describe('baseConfiguration that carries no slot table', () => {
    const base = ConfigurationSchema('RealBase', {
      inherited: { type: 'number', defaultValue: 7 },
    })

    test.each([
      ['a union of schemas', () => types.union(base, base)],
      ['a plain MST model', () => types.model('NotASchema', {})],
    ])('throws for %s', (_label, makeBase) => {
      expect(() =>
        ConfigurationSchema(
          'NoTable',
          { own: { type: 'number', defaultValue: 1 } },
          // the point is that these are accepted at compile time
          { baseConfiguration: makeBase() as AnyConfigurationSchemaType },
        ),
      ).toThrow(/NoTable's baseConfiguration is not a configuration schema/)
    })

    test.each([
      ['the real schema', () => base],
      ['a types.late wrapper of it', () => types.late(() => base)],
    ])('%s merges its slots in', (_label, makeBase) => {
      const child = ConfigurationSchema(
        'HasTable',
        { own: { type: 'number', defaultValue: 1 } },
        { baseConfiguration: makeBase() as AnyConfigurationSchemaType },
      )
      const node = child.create(undefined, { pluginManager })
      expect(readConfObject(node, 'inherited')).toBe(7)
    })
  })

  describe('baseConfiguration slot override merge', () => {
    // The definition merge in preprocessConfigurationSchemaArguments is
    // field-by-field for a redeclared *slot* and wholesale for everything else,
    // so an override states only what differs. Replace semantics were the old
    // behavior and dropped every field an override left out, silently.
    const base = ConfigurationSchema('MergeBase', {
      size: {
        type: 'number',
        defaultValue: 2,
        description: 'the base description',
        contextVariable: ['feature'],
        advanced: true,
      },
      mySubConfiguration: ConfigurationSchema('MergeBaseSub', {
        kept: { type: 'number', defaultValue: 1 },
        dropped: { type: 'number', defaultValue: 2 },
      }),
      label: 'base label',
    })

    test('an override keeps what it states and inherits the rest', () => {
      const child = ConfigurationSchema(
        'MergeChild',
        { size: { type: 'number', defaultValue: 4 } },
        { baseConfiguration: base },
      )
      const def = getSlotDefinition(
        child.create(undefined, { pluginManager }),
        'size',
      )
      expect(def.defaultValue).toBe(4)
      expect(def.description).toBe('the base description')
      expect(def.contextVariable).toEqual(['feature'])
      expect(def.advanced).toBe(true)
    })

    test('stating a field turns an inherited one off', () => {
      const child = ConfigurationSchema(
        'MergeOptOut',
        { size: { type: 'number', defaultValue: 4, advanced: false } },
        { baseConfiguration: base },
      )
      expect(
        getSlotDefinition(child.create(undefined, { pluginManager }), 'size')
          .advanced,
      ).toBe(false)
    })

    // a sub-schema is an opaque entry with no fields to fold, so it replaces
    test('a redeclared sub-schema replaces the base one wholesale', () => {
      const child = ConfigurationSchema(
        'MergeSubChild',
        {
          mySubConfiguration: ConfigurationSchema('MergeChildSub', {
            kept: { type: 'number', defaultValue: 10 },
          }),
        },
        { baseConfiguration: base },
      )
      const node = child.create(undefined, { pluginManager })
      expect(readConfObject(node, ['mySubConfiguration', 'kept'])).toBe(10)
      expect(
        // @ts-expect-error -- the replacement declares no `dropped`
        readConfObject(node, ['mySubConfiguration', 'dropped']),
      ).toBeUndefined()
    })

    test('a redeclared constant replaces the base one wholesale', () => {
      const child = ConfigurationSchema(
        'MergeConstChild',
        { label: 'child label' },
        { baseConfiguration: base },
      )
      const node = child.create(undefined, { pluginManager })
      expect((node as unknown as { label: string }).label).toBe('child label')
    })
  })

  test('can snapshot a simple schema', () => {
    const container = types.model({
      configuration: ConfigurationSchema('Foo', {
        someInteger: {
          description: 'an integer slot',
          type: 'integer',
          defaultValue: 12,
        },
      }),
    })

    const model = container.create(
      { configuration: { someInteger: 42 } },
      { pluginManager },
    )
    expect(getConf(model, 'someInteger')).toEqual(42)
    expect(getSnapshot(model)).toEqual({ configuration: { someInteger: 42 } })
    expect(getConf(model, 'someInteger')).toEqual(42)

    // an all-default config schema is stripped entirely from the parent
    // snapshot (it reloads to its defaults), so `configuration` is omitted
    const model2 = container.create({ configuration: {} }, { pluginManager })
    expect(getSnapshot(model2)).toEqual({})
    expect(getConf(model2, 'someInteger')).toEqual(12)
  })
  test('can snapshot a nested schema 1', () => {
    const container = types.model({
      configuration: ConfigurationSchema('Foo', {
        someInteger: {
          description: 'an integer slot',
          type: 'integer',
          defaultValue: 12,
        },
        mySubConfiguration: ConfigurationSchema('SubObject1', {
          someNumber: {
            description: 'some number in a subconfiguration',
            type: 'number',
            defaultValue: 4.3,
          },
        }),
        myArrayOfSubConfigurations: types.array(
          ConfigurationSchema('SubObject2', {
            someNumber: {
              description: 'some number in a subconfiguration',
              type: 'number',
              defaultValue: 3.5,
            },
          }),
        ),
      }),
    })

    const model = container.create(
      {
        configuration: {
          someInteger: 42,
          mySubConfiguration: {},
          myArrayOfSubConfigurations: [
            { someNumber: 3.5 },
            { someNumber: 11.1 },
          ],
        },
      },
      { pluginManager },
    )
    expect(getSnapshot(model)).toEqual({
      configuration: {
        someInteger: 42,
        // mySubConfiguration is set to the default, so doesn't appear in snapshot
        myArrayOfSubConfigurations: [{}, { someNumber: 11.1 }],
      },
    })
  })
  test('can snapshot a nested schema 2', () => {
    const container = types.model({
      configuration: ConfigurationSchema('Foo', {
        someInteger: {
          description: 'an integer slot',
          type: 'integer',
          defaultValue: 12,
        },
        myConfigurationMap: types.map(
          ConfigurationSchema('MappedConfiguration', {
            mappedValue: {
              description: 'something in a mapped configuration',
              type: 'number',
              defaultValue: 101,
            },
          }),
        ),
        mySubConfiguration: ConfigurationSchema('SubObject1', {
          someNumber: {
            description: 'some number in a subconfiguration',
            type: 'number',
            defaultValue: 4.3,
          },
        }),
        myArrayOfSubConfigurations: types.array(
          ConfigurationSchema('SubObject2', {
            someNumber: {
              description: 'some number in a subconfiguration',
              type: 'number',
              defaultValue: 3.5,
            },
          }),
        ),
      }),
    })

    const model = container.create(
      {
        configuration: {
          someInteger: 12,
          myConfigurationMap: { nog: {} },
          mySubConfiguration: { someNumber: 12 },
        },
      },
      { pluginManager },
    )
    expect(getSnapshot(model)).toEqual({
      configuration: {
        myConfigurationMap: { nog: {} },
        mySubConfiguration: { someNumber: 12 },
      },
    })

    expect(getConf(model, ['mySubConfiguration', 'someNumber'])).toEqual(12)
  })

  test('clearing a frozen or stringArray slot to empty preserves the empty value in snapshot', () => {
    // Regression: isEmptyObject/isEmptyArray in postProcessSnapshot was applied
    // to all slot values, so clearing a non-empty default to [] or {} would be
    // silently dropped from the snapshot and revert to the default on next load.
    const container = types.model({
      configuration: ConfigurationSchema('Tester', {
        frozenSlot: {
          type: 'frozen',
          defaultValue: { key: 'original' },
        },
        listSlot: {
          type: 'stringArray',
          defaultValue: ['original'],
        },
      }),
    })

    const model = container.create(undefined, { pluginManager })
    model.configuration.setSlot('frozenSlot', {})
    model.configuration.setSlot('listSlot', [])

    const snap = getSnapshot(model)
    expect(snap).toEqual({ configuration: { frozenSlot: {}, listSlot: [] } })

    // round-trip: snapshot must restore the empty values, not the original defaults
    const model2 = container.create(snap, { pluginManager })
    expect(getConf(model2, 'frozenSlot')).toEqual({})
    expect(getConf(model2, 'listSlot')).toEqual([])
  })

  test('re-check instantiation of slots (issue #797)', () => {
    const configSchema = ConfigurationSchema(
      'Gff3TabixAdapter',
      {
        gffGzLocation: {
          type: 'fileLocation',
          defaultValue: {
            uri: '/path/to/my.gff.gz',
            locationType: 'UriLocation',
          },
        },
        index: ConfigurationSchema('Gff3TabixIndex', {
          indexType: {
            model: types.enumeration('IndexType', ['TBI', 'CSI']),
            type: 'stringEnum',
            defaultValue: 'TBI',
          },
          location: {
            type: 'fileLocation',
            defaultValue: {
              uri: '/path/to/my.gff.gz.tbi',
              locationType: 'UriLocation',
            },
          },
        }),
        dontRedispatch: {
          type: 'stringArray',
          defaultValue: ['chromosome', 'region'],
        },
        thisShouldGetInstantiated: {
          type: 'string',
          defaultValue: 'Not instantiated',
        },
      },
      { explicitlyTyped: true },
    )
    const tester = configSchema.create(undefined, { pluginManager })
    expect(readConfObject(tester, 'dontRedispatch')[0]).toBe('chromosome')
    expect(readConfObject(tester, 'thisShouldGetInstantiated')).toBe(
      'Not instantiated',
    )
    expect(readConfObject(tester, ['index', 'indexType'])).toBe('TBI')
  })
})

describe('setSubschema', () => {
  test('replaces a direct sub-schema slot', () => {
    const schema = ConfigurationSchema('WithSub', {
      sub: ConfigurationSchema('Sub', {
        x: { type: 'number', defaultValue: 1 },
      }),
    })
    const node = schema.create(undefined, { pluginManager })
    node.setSubschema('sub', { x: 5 })
    expect(readConfObject(node, ['sub', 'x'])).toBe(5)
  })

  test('throws a friendly error for a non-subschema slot', () => {
    const schema = ConfigurationSchema('WithScalar', {
      count: { type: 'integer', defaultValue: 1 },
    })
    const node = schema.create(undefined, { pluginManager })
    expect(() => node.setSubschema('count', {})).toThrow(
      /count is not a subschema, cannot replace/,
    )
  })

  test('replaces a collection of sub-schemas whole, and null empties it', () => {
    const schema = ConfigurationSchema('WithCollection', {
      items: types.array(
        ConfigurationSchema('Item', {
          x: { type: 'number', defaultValue: 1 },
        }),
      ),
      byKey: types.map(
        ConfigurationSchema('MapItem', {
          x: { type: 'number', defaultValue: 1 },
        }),
      ),
    })
    const node = schema.create({ items: [{ x: 3 }] }, { pluginManager })
    node.setSubschema('items', [{ x: 2 }, {}])
    node.setSubschema('byKey', { a: { x: 5 } })
    expect(getSnapshot(node)).toEqual({
      items: [{ x: 2 }, {}],
      byKey: { a: { x: 5 } },
    })
    node.setSubschema('items', null)
    expect(node.items).toHaveLength(0)
  })

  test('a collection wrapped in its own default fills, strips and resets to it', () => {
    const Item = ConfigurationSchema('DefaultedItem', {
      x: { type: 'number', defaultValue: 1 },
    })
    const schema = ConfigurationSchema('WithDefaultedCollection', {
      items: types.stripDefault(types.array(Item), [{ x: 7 }]),
    })
    const node = schema.create(undefined, { pluginManager })
    expect(getSnapshot(node.items)).toEqual([{ x: 7 }])
    expect(getSnapshot(node)).toEqual({})

    node.setSubschema('items', [])
    expect(getSnapshot(node)).toEqual({ items: [] })
    node.setSubschema('items', null)
    expect(getSnapshot(node.items)).toEqual([{ x: 7 }])
  })
})

describe('setSlot', () => {
  test('an array slot takes a new order in linear time, and an unchanged one emits nothing', () => {
    const schema = ConfigurationSchema('WithOrder', {
      domain: { type: 'stringArray', defaultValue: [] },
    })
    const node = schema.create(undefined, { pluginManager })
    const names = Array.from({ length: 20_000 }, (_, i) => `sample${i}`)
    node.setSlot('domain', names)
    const reversed = [...names].reverse()
    const start = performance.now()
    node.setSlot('domain', reversed)
    expect(performance.now() - start).toBeLessThan(2000)
    expect(readConfObject(node, 'domain')).toEqual(reversed)

    const patches: unknown[] = []
    onPatch(node, patch => patches.push(patch))
    node.setSlot('domain', [...reversed])
    expect(patches).toEqual([])
  })

  // A misspelled slot name used to be completely silent: the assignment landed
  // on an undeclared property, so nothing threw, nothing persisted, and the
  // matching read went on returning the default. The compile-time guard on
  // `setConf` only covers writes whose schema is concrete, and a mixin or a
  // widened factory erases that, so this runtime check is what covers the rest.
  test('throws for a slot the schema does not declare', () => {
    const schema = ConfigurationSchema('WithScalar', {
      count: { type: 'integer', defaultValue: 1 },
    })
    const node = schema.create(undefined, { pluginManager })
    expect(() => {
      node.setSlot('cuont', 2)
    }).toThrow(/WithScalar has no config slot "cuont"/)
    expect(readConfObject(node, 'count')).toBe(1)
  })

  // With MST's own check off, as it is in a production build, a value the
  // slot's union cannot take was dropped without a throw: applyDisplaySettings
  // reported `height: 'big'` as applied and the display stayed at 100.
  test('refuses a value the slot type cannot take, with type checking off', () => {
    const schema = ConfigurationSchema('Typed', {
      height: { type: 'number', defaultValue: 100 },
      showLabels: { type: 'boolean', defaultValue: true },
    })
    const node = schema.create(undefined, { pluginManager })
    setTypeChecking(false)
    try {
      expect(() => {
        node.setSlot('height', 'big')
      }).toThrow(/Typed.height is a number slot and cannot take "big"/)
      expect(() => {
        node.setSlot('showLabels', 'false')
      }).toThrow(/Typed.showLabels is a boolean slot/)
      expect(() => {
        node.setSlot('showLabels', 'jexl:1 > 2')
      }).toThrow(/Typed.showLabels takes no jexl: callback/)
      node.setSlot('height', 250)
      node.setSlot('showLabels', false)
    } finally {
      setTypeChecking(undefined)
    }
    expect(readConfObject(node, 'height')).toBe(250)
    expect(readConfObject(node, 'showLabels')).toBe(false)
  })

  test('refuses a jexl: callback at load where no contextVariable admits one, with type checking off', () => {
    const schema = ConfigurationSchema('Typed', {
      height: { type: 'number', defaultValue: 100 },
      label: { type: 'string', defaultValue: '', contextVariable: ['feature'] },
    })
    setTypeChecking(false)
    try {
      expect(() =>
        schema.create({ height: 'jexl:feature.score' }, { pluginManager }),
      ).toThrow(/Typed.height takes no jexl: callback/)
      expect(
        readConfObject(
          schema.create({ label: 'jexl:feature.name' }, { pluginManager }),
          'label',
          { feature: { get: () => 'x', name: 'x' } },
        ),
      ).toBe('x')
    } finally {
      setTypeChecking(undefined)
    }
  })

  // JSON cannot spell `undefined`, so without this a session spec, share link
  // or agent call could set a slot and had no way to put it back — while the
  // sub-schema beside it took `null` as a clear already.
  test('null resets a slot to its default, whatever the slot type', () => {
    const schema = ConfigurationSchema('Resettable', {
      height: { type: 'number', defaultValue: 100 },
      label: { type: 'string', defaultValue: 'hello' },
      sidecar: { type: 'maybeFrozen' },
    })
    const node = schema.create(
      { height: 250, label: 'bye', sidecar: { type: 'X' } },
      { pluginManager },
    )

    node.setSlot('height', null)
    node.setSlot('label', null)
    node.setSlot('sidecar', null)

    expect(readConfObject(node, 'height')).toBe(100)
    expect(readConfObject(node, 'label')).toBe('hello')
    expect(readConfObject(node, 'sidecar')).toBeUndefined()
  })

  // The write-side twin of the reset: `null` reaching a typed slot used to be
  // refused outright, so the token had to be free before it could mean this.
  test('null is not stored, so a reset round-trips through a snapshot', () => {
    const schema = ConfigurationSchema('RoundTrip', {
      height: { type: 'number', defaultValue: 100 },
    })
    const node = schema.create({ height: 250 }, { pluginManager })
    node.setSlot('height', null)
    expect(getSnapshot(node)).not.toHaveProperty('height', null)
  })

  test('the error names the valid slots', () => {
    const schema = ConfigurationSchema('Named', {
      alpha: { type: 'integer', defaultValue: 1 },
      beta: { type: 'integer', defaultValue: 2 },
    })
    const node = schema.create(undefined, { pluginManager })
    expect(() => {
      node.setSlot('gamma', 3)
    }).toThrow(/Valid slots: alpha, beta/)
  })

  test('a slot inherited from baseConfiguration is accepted', () => {
    // mergeSchemaDefinition folds the base's slots into the derived schema's
    // modelDefinition, so the membership check sees them. If it ever stopped
    // doing that, every inherited-slot write in the repo would start throwing.
    const base = ConfigurationSchema('Base', {
      inherited: { type: 'integer', defaultValue: 1 },
    })
    const derived = ConfigurationSchema(
      'Derived',
      { own: { type: 'integer', defaultValue: 2 } },
      { baseConfiguration: base },
    )
    const node = derived.create(undefined, { pluginManager })
    node.setSlot('inherited', 10)
    node.setSlot('own', 20)
    expect(readConfObject(node, 'inherited')).toBe(10)
    expect(readConfObject(node, 'own')).toBe(20)
  })

  test('an Object.prototype member is not mistaken for a slot', () => {
    // the slot names are a Set, so `toString` is a miss structurally. It was a
    // plain object once, where the answer turned on picking Object.hasOwn over
    // `in` — `'toString' in modelDefinition` is true.
    const schema = ConfigurationSchema('Proto', {
      count: { type: 'integer', defaultValue: 1 },
    })
    const node = schema.create(undefined, { pluginManager })
    expect(() => {
      node.setSlot('toString', 2)
    }).toThrow(/Proto has no config slot "toString"/)
  })

  // The check is against the slots, not against every model property. These two
  // are properties, so they used to pass it: the sub-schema write then landed
  // outright — doing setSubschema's job without its array/map guard — and the
  // identifier write fell through to an MST error about identifiers, from a
  // call whose whole purpose is to name the mistake.
  describe('a property that is not a slot', () => {
    const schema = ConfigurationSchema(
      'NotSlots',
      {
        real: { type: 'integer', defaultValue: 1 },
        sub: ConfigurationSchema('NotSlotsSub', {
          x: { type: 'number', defaultValue: 1 },
        }),
        items: types.array(
          ConfigurationSchema('NotSlotsItem', {
            x: { type: 'number', defaultValue: 1 },
          }),
        ),
      },
      { explicitIdentifier: 'notSlotsId' },
    )
    const make = () => schema.create({ notSlotsId: 'one' }, { pluginManager })

    test.each(['sub', 'items'])('%s points at setSubschema', key => {
      expect(() => {
        make().setSlot(key, { x: 2 })
      }).toThrow(new RegExp(`${key} is a sub-schema on NotSlots.*setSubschema`))
    })

    test('the identifier is rejected here, not by MST', () => {
      expect(() => {
        make().setSlot('notSlotsId', 'two')
      }).toThrow(/NotSlots has no config slot "notSlotsId"/)
    })

    test('the valid-slot list names only slots', () => {
      expect(() => {
        make().setSlot('nope', 1)
      }).toThrow(/Valid slots: real$/)
    })
  })
})

describe('a null member on the create path', () => {
  const Axis = ConfigurationSchema(
    'NullAxis',
    {
      title: { type: 'maybeString' },
      domainMin: { type: 'maybeNumber' },
      ticks: { type: 'number', defaultValue: 5 },
    },
    { closed: true },
  )
  const Rule = ConfigurationSchema(
    'NullRule',
    { value: { type: 'number', defaultValue: 1 } },
    { shorthand: 'value', writes: 'whole' },
  )
  const Display = ConfigurationSchema('NullDisplay', {
    label: { type: 'string', defaultValue: 'hello' },
    axis: Axis,
    open: ConfigurationSchema('NullOpen', {
      height: { type: 'number', defaultValue: 100 },
    }),
    rules: types.array(Rule),
    sidecar: { type: 'maybeFrozen' },
  })

  test('reads as absent, in a slot, a sub-schema and a list of them', () => {
    const node = Display.create(
      {
        label: null,
        axis: { title: null, domainMin: null, ticks: null },
        open: null,
        rules: [{ value: null }],
      },
      { pluginManager },
    )
    expect(getSnapshot(node)).toEqual({ rules: [{}] })
    expect(readConfObject(node, 'label')).toBe('hello')
    expect(readConfObject(node, ['axis', 'title'])).toBeUndefined()
    expect(readConfObject(node, ['axis', 'ticks'])).toBe(5)
    expect(readConfObject(node, ['open', 'height'])).toBe(100)
    expect(getSnapshot(Display.create({ rules: null }))).toEqual({})
  })

  test('is what a dialog or validator checks against', () => {
    expect(preProcessConfigSnapshot(Axis, { title: null })).toEqual({
      title: undefined,
    })
  })

  test('resets a frozen-family slot too, where it once stored the null', () => {
    expect(getSnapshot(Display.create({ sidecar: null }))).toEqual({})
  })
})

describe('schema definition entry classification', () => {
  test('a slot definition missing its type throws a specific error', () => {
    expect(() =>
      // @ts-expect-error a slot definition without `type` is also a compile
      // error; this pins the runtime throw a JS plugin still reaches
      ConfigurationSchema('Bad', { broken: { defaultValue: 1 } }),
    ).toThrow(/no type set for config slot Bad.broken/)
  })

  test('a non-slot, non-constant, non-schema entry throws', () => {
    expect(() =>
      // @ts-expect-error a bare boolean is not a valid definition entry
      ConfigurationSchema('Bad', { broken: true }),
    ).toThrow(/invalid configuration schema definition/)
  })

  test('string/number entries become read-only volatile constants', () => {
    const schema = ConfigurationSchema('WithConstants', {
      label: 'hello',
      count: 42,
      real: { type: 'string', defaultValue: 'x' },
    })
    const node = schema.create(undefined, { pluginManager })
    expect(node.label).toBe('hello')
    expect(node.count).toBe(42)
    // constants are not part of the persisted snapshot
    expect(getSnapshot(node)).toEqual({})
  })
})

describe('union error scoping', () => {
  // ConfigurationSchema with explicitlyTyped:true produces types.optional(model)
  // members. The MST discriminator must drill through that wrapper so errors are
  // scoped to the one member whose `type` literal matches, not dumped for all.
  test('error is scoped to the matching type member, not all union members', () => {
    if (process.env.NODE_ENV !== 'production') {
      const AlphaConfig = ConfigurationSchema(
        'AlphaTestTrack',
        { count: { type: 'integer', defaultValue: 0 } },
        { explicitlyTyped: true },
      )
      const BetaConfig = ConfigurationSchema(
        'BetaTestTrack',
        { label: { type: 'string', defaultValue: '' } },
        { explicitlyTyped: true },
      )
      const Union = types.union(AlphaConfig, BetaConfig)

      let msg = ''
      try {
        // 'bad' is not a valid slot-object shape for the count field
        Union.create(
          { type: 'AlphaTestTrack', count: 'bad' },
          { pluginManager },
        )
      } catch (e) {
        msg = String(e)
      }

      expect(msg).not.toBe('')
      // Error must be scoped to the AlphaTestTrack member's field
      expect(msg).toContain('/count')
      // Pre-fix: BetaTestTrack's field errors would also appear in the dump
      expect(msg).not.toContain('/label')
    }
  })
})

describe('ConfigurationReference', () => {
  // Minimal session shim. isSessionModel needs `rpcManager` + `configuration`;
  // getTrackById is what TrackConfigurationReference reads.
  function buildTrackEnv() {
    const TrackConfig = ConfigurationSchema(
      'TestTrack',
      { name: { type: 'string', defaultValue: '' } },
      { explicitIdentifier: 'trackId' },
    )
    const Holder = types.model('Holder', {
      ref: ConfigurationReference(TrackConfig),
    })
    const Session = types
      .model('Session', {
        rpcManager: types.frozen({}),
        configuration: types.frozen({}),
        _tracks: types.array(TrackConfig),
        holder: Holder,
      })
      .views(self => ({
        getTrackById(id: string) {
          return self._tracks.find(t => t.trackId === id)
        },
      }))
    return { TrackConfig, Holder, Session }
  }

  describe('TrackConfigurationReference', () => {
    test('resolves a known trackId via session.getTrackById', () => {
      const { Session } = buildTrackEnv()
      const session = Session.create(
        {
          _tracks: [{ trackId: 'aaa', name: 'first' }],
          holder: { ref: 'aaa' },
        },
        { pluginManager },
      )
      expect(readConfObject(session.holder.ref, 'name')).toBe('first')
    })

    test('returns the same instance across reads', () => {
      const { Session } = buildTrackEnv()
      const session = Session.create(
        {
          _tracks: [{ trackId: 'aaa', name: 'first' }],
          holder: { ref: 'aaa' },
        },
        { pluginManager },
      )
      expect(session.holder.ref).toBe(session.holder.ref)
    })

    test('throws when the id is not found', () => {
      const { Session } = buildTrackEnv()
      const session = Session.create(
        {
          _tracks: [{ trackId: 'aaa', name: 'first' }],
          holder: { ref: 'missing' },
        },
        { pluginManager },
      )
      expect(() => session.holder.ref).toThrow(/missing/)
    })

    test('snapshots as just the trackId string', () => {
      const { Session } = buildTrackEnv()
      const session = Session.create(
        {
          _tracks: [{ trackId: 'aaa', name: 'first' }],
          holder: { ref: 'aaa' },
        },
        { pluginManager },
      )
      expect(getSnapshot(session.holder)).toEqual({ ref: 'aaa' })
    })

    // Fast unit canary for the inline-config union branch documented in
    // ADR-084 — otherwise only covered by the slow
    // SVInspector.test.tsx and ReadVsRef.test.tsx integration tests. It is the
    // one way a view holds a track config nothing else can draw, and an id
    // string that no session list holds resolves nowhere: the test above this
    // one is what says so.
    test('accepts a full inline config snapshot held as an owned instance, not a ref', () => {
      const { Session } = buildTrackEnv()
      const session = Session.create(
        {
          holder: { ref: { trackId: 'inline1', name: 'inline-name' } },
        },
        { pluginManager },
      )
      expect(session.getTrackById('inline1')).toBeUndefined()
      expect(readConfObject(session.holder.ref, 'name')).toBe('inline-name')
      expect(getSnapshot(session.holder)).toEqual({
        ref: { trackId: 'inline1', name: 'inline-name' },
      })
    })
  })

  describe('TrackConfigurationReference with frozen tracks', () => {
    // Session where getTrackById returns plain frozen objects, not MST nodes.
    // This is the real production path: jbrowse.tracks is types.frozen.
    function buildFrozenTrackEnv() {
      const TrackConfig = ConfigurationSchema(
        'TestFrozenTrack',
        { name: { type: 'string', defaultValue: '' } },
        { explicitIdentifier: 'trackId' },
      )
      const Holder = types.model('FrozenHolder', {
        ref: ConfigurationReference(TrackConfig),
      })
      const Session = types
        .model('FrozenSession', {
          rpcManager: types.frozen({}),
          configuration: types.frozen({}),
          _tracks: types.frozen<{ trackId: string; name?: string }[]>([]),
          holder: Holder,
        })
        .views(self => ({
          getTrackById(id: string) {
            return self._tracks.find(t => t.trackId === id)
          },
        }))
        .actions(self => ({
          setTracks(tracks: { trackId: string; name?: string }[]) {
            self._tracks = tracks
          },
        }))
      return { TrackConfig, Session }
    }

    test('getTrackById entry is a plain object before any reference is resolved', () => {
      const { Session } = buildFrozenTrackEnv()
      const session = Session.create(
        { _tracks: [{ trackId: 'f1', name: 'frozen' }], holder: { ref: 'f1' } },
        { pluginManager },
      )
      expect(isStateTreeNode(session.getTrackById('f1'))).toBe(false)
    })

    test('resolves and hydrates a frozen plain object to an MST node', () => {
      const { Session } = buildFrozenTrackEnv()
      const session = Session.create(
        { _tracks: [{ trackId: 'f1', name: 'frozen' }], holder: { ref: 'f1' } },
        { pluginManager },
      )
      const resolved = session.holder.ref
      expect(isStateTreeNode(resolved)).toBe(true)
      expect(readConfObject(resolved, 'name')).toBe('frozen')
    })

    test('returns the same MST instance across reads for a frozen track', () => {
      const { Session } = buildFrozenTrackEnv()
      const session = Session.create(
        { _tracks: [{ trackId: 'f1', name: 'frozen' }], holder: { ref: 'f1' } },
        { pluginManager },
      )
      expect(session.holder.ref).toBe(session.holder.ref)
    })

    test('produces a new MST instance when the frozen snapshot is replaced', () => {
      const { Session } = buildFrozenTrackEnv()
      const session = Session.create(
        { _tracks: [{ trackId: 'f1', name: 'first' }], holder: { ref: 'f1' } },
        { pluginManager },
      )
      const before = session.holder.ref
      session.setTracks([{ trackId: 'f1', name: 'updated' }])
      const after = session.holder.ref
      expect(after).not.toBe(before)
      expect(readConfObject(after, 'name')).toBe('updated')
    })

    test('the same frozen object hydrates independently per schemaType (no cross-instance collision)', () => {
      // Regression: the hydration cache used to be a bare module-level WeakMap
      // keyed by the frozen object alone. Two schemas built by two separate
      // buildFrozenTrackEnv() calls sharing one frozen track object used to
      // collide on that shared identity.
      const { Session: SessionA } = buildFrozenTrackEnv()
      const { Session: SessionB } = buildFrozenTrackEnv()

      const sharedFrozenTrack = { trackId: 'shared', name: 'orig' }

      const sessionA = SessionA.create(
        { _tracks: [sharedFrozenTrack], holder: { ref: 'shared' } },
        { pluginManager },
      )
      const sessionB = SessionB.create(
        { _tracks: [sharedFrozenTrack], holder: { ref: 'shared' } },
        { pluginManager },
      )

      const resolvedA = sessionA.holder.ref
      const resolvedB = sessionB.holder.ref

      // Pre-fix, sessionB's lookup would hit the cache entry sessionA's access
      // just created (keyed on the frozen object alone) and hand back sessionA's
      // node verbatim, even though buildFrozenTrackEnv gave each session its
      // own distinct schemaType.
      expect(resolvedA).not.toBe(resolvedB)
      expect(getType(resolvedA)).not.toBe(getType(resolvedB))
    })

    test('two independent PluginManager instances never share a hydration cache entry', () => {
      // The realistic version of the collision above: two independent
      // PluginManager instances (e.g. two createViewState() calls on one page)
      // that happen to be handed the identical frozen track object — the
      // schemaType each one builds for "TestFrozenTrack" differs even though
      // the model name is the same string, but the memo lives on
      // pluginManager.hydratedTrackConfig, so isolation holds structurally
      // rather than depending on that.
      const pluginManagerA = new PluginManager([]).createPluggableElements()
      pluginManagerA.configure()
      const pluginManagerB = new PluginManager([]).createPluggableElements()
      pluginManagerB.configure()

      const { TrackConfig, Session } = buildFrozenTrackEnv()
      const sharedFrozenTrack = { trackId: 'shared', name: 'orig' }

      const sessionA = Session.create(
        { _tracks: [sharedFrozenTrack], holder: { ref: 'shared' } },
        { pluginManager: pluginManagerA },
      )
      const sessionB = Session.create(
        { _tracks: [sharedFrozenTrack], holder: { ref: 'shared' } },
        { pluginManager: pluginManagerB },
      )

      const resolvedA = sessionA.holder.ref
      const resolvedB = sessionB.holder.ref

      expect(resolvedA).not.toBe(resolvedB)
      // and each instance's memo holds only its own node for that (schemaType,
      // frozen object) pair — a throwing build proves the entry was already
      // there rather than rebuilt to match
      const unreached = () => {
        throw new Error('hydration memo missed')
      }
      expect(
        pluginManagerA.hydratedTrackConfig(
          TrackConfig,
          sharedFrozenTrack,
          unreached,
        ),
      ).toBe(resolvedA)
      expect(
        pluginManagerB.hydratedTrackConfig(
          TrackConfig,
          sharedFrozenTrack,
          unreached,
        ),
      ).toBe(resolvedB)
    })
  })

  // Track-state-model shape. isTrackModel needs `configuration.trackId`.
  function buildDisplayEnv() {
    const DisplayConfig = ConfigurationSchema(
      'TestDisplay',
      { foo: { type: 'string', defaultValue: 'x' } },
      { explicitIdentifier: 'displayId', explicitlyTyped: true },
    )
    const TrackConfig = ConfigurationSchema(
      'TestTrack',
      { displays: types.array(DisplayConfig) },
      { explicitIdentifier: 'trackId' },
    )
    const DisplayState = types.model('DisplayState', {
      type: types.string,
      configuration: ConfigurationReference(DisplayConfig),
    })
    const TrackState = types.model('TrackState', {
      configuration: TrackConfig,
      displays: types.array(DisplayState),
    })
    return { DisplayConfig, TrackConfig, DisplayState, TrackState }
  }

  describe('DisplayConfigurationReference', () => {
    test('resolves the display it names', () => {
      const { TrackState } = buildDisplayEnv()
      const track = TrackState.create(
        {
          configuration: {
            trackId: 't1',
            displays: [{ type: 'TestDisplay', displayId: 'd1', foo: 'hello' }],
          },
          displays: [{ type: 'TestDisplay', configuration: 'd1' }],
        },
        { pluginManager },
      )
      expect(readConfObject(track.displays[0]!.configuration, 'foo')).toBe(
        'hello',
      )
    })

    test('resolves by type when the id it names is not there', () => {
      const { TrackState } = buildDisplayEnv()
      const track = TrackState.create(
        {
          configuration: {
            trackId: 't1',
            displays: [
              { type: 'TestDisplay', displayId: 'configured', foo: 'matched' },
            ],
          },
          displays: [{ type: 'TestDisplay', configuration: 'someUnknownId' }],
        },
        { pluginManager },
      )
      expect(readConfObject(track.displays[0]!.configuration, 'foo')).toBe(
        'matched',
      )
    })

    test('a display naming no configuration resolves by type', () => {
      const { TrackState } = buildDisplayEnv()
      const track = TrackState.create(
        {
          configuration: {
            trackId: 't1',
            displays: [
              { type: 'TestDisplay', displayId: 'configured', foo: 'matched' },
            ],
          },
          displays: [{ type: 'TestDisplay' }],
        },
        { pluginManager },
      )
      expect(track.displays[0]!.configuration).toBe(
        track.configuration.displays[0],
      )
      expect(getSnapshot(track.displays[0]!)).toEqual({ type: 'TestDisplay' })
    })

    test('throws when no display is of its type', () => {
      // Track has no displays entry, and DisplayState's type doesn't match
      // anything either. Used to auto-create a detached config silently; now
      // throws so the missing-display is visible. In production
      // `baseTrackConfig.preProcessSnapshot` always injects a stub display
      // per registered type, so the type-match branch above succeeds first.
      const { TrackState } = buildDisplayEnv()
      const track = TrackState.create(
        {
          configuration: {
            trackId: 't1',
            displays: [],
          },
          displays: [{ type: 'TestDisplay', configuration: 'newId' }],
        },
        { pluginManager },
      )
      expect(() => track.displays[0]!.configuration).toThrow(
        /no display of type "TestDisplay"/,
      )
    })

    test('throws when the parent has no type', () => {
      // Build a custom display state model without a `type` field so the
      // resolver can't auto-create. Verifies the throw path mentions the
      // trackId and that the type lookup also failed.
      const DisplayConfig = ConfigurationSchema(
        'NoTypeDisplay',
        { foo: { type: 'string', defaultValue: 'x' } },
        { explicitIdentifier: 'displayId', explicitlyTyped: true },
      )
      const TrackConfig = ConfigurationSchema(
        'NoTypeTrack',
        { displays: types.array(DisplayConfig) },
        { explicitIdentifier: 'trackId' },
      )
      // DisplayState without a `type` field — parent.type undefined.
      const DisplayState = types.model('NoTypeDisplayState', {
        configuration: ConfigurationReference(DisplayConfig),
      })
      const TrackState = types.model('NoTypeTrackState', {
        configuration: TrackConfig,
        displays: types.array(DisplayState),
      })

      const track = TrackState.create(
        {
          configuration: { trackId: 't9', displays: [] },
          displays: [{ configuration: 'absent' }],
        },
        { pluginManager },
      )
      expect(() => track.displays[0]!.configuration).toThrow(/t9/)
      expect(() => track.displays[0]!.configuration).toThrow(
        /Track "t9" has no display/,
      )
    })

    test('writes displayId back into the snapshot', () => {
      // The ref's set() callback should produce the displayId string when
      // the containing state model is serialized.
      const { TrackState } = buildDisplayEnv()
      const track = TrackState.create(
        {
          configuration: {
            trackId: 't1',
            displays: [{ type: 'TestDisplay', displayId: 'd1', foo: 'hello' }],
          },
          displays: [{ type: 'TestDisplay', configuration: 'd1' }],
        },
        { pluginManager },
      )
      expect(getSnapshot(track.displays[0]!)).toEqual({
        type: 'TestDisplay',
        configuration: 'd1',
      })
    })
  })

  describe('dispatch', () => {
    test('schemas without trackId/displayId use the plain reference branch', () => {
      // No explicitIdentifier → not a track or display ref → plain union.
      // Observable difference: snapshots come out as full objects, not id strings.
      const PlainConfig = ConfigurationSchema('Plain', {
        name: { type: 'string', defaultValue: 'p' },
      })
      const Holder = types.model('PlainHolder', {
        config: ConfigurationReference(PlainConfig),
      })
      const inst = Holder.create({ config: {} }, { pluginManager })
      expect(typeof getSnapshot(inst).config).toBe('object')
    })

    // The plain branch is `types.union(ref, schema)` with no dispatcher, and
    // that is load-bearing rather than an oversight the other two branches
    // already corrected. `initializeInternetAccount` pushes
    // `jbrowse.internetAccounts[i]` — a node that already has a parent —
    // straight into `configuration`, and an undispatched union routes it to the
    // reference member because `BaseReferenceType.isAssignableFrom` defers to
    // its target type. Giving this branch `idOrSnapshotUnion`'s
    // `typeof snapshot === 'string'` dispatcher routes it to the schema member
    // instead, and MST refuses to adopt a parented node ("Cannot add an object
    // to a state tree if it is already part of ... another state tree").
    test('a plain ref takes a live in-tree config node as a reference', () => {
      const AccountConfig = ConfigurationSchema(
        'TestAccount',
        { name: { type: 'string', defaultValue: '' } },
        { explicitIdentifier: 'accountId' },
      )
      const Account = types.model('Account', {
        configuration: ConfigurationReference(AccountConfig),
      })
      const Root = types
        .model('AccountRoot', {
          configs: types.array(AccountConfig),
          accounts: types.array(Account),
        })
        .actions(self => ({
          open(config: AnyConfigurationModel) {
            self.accounts.push({ configuration: config })
          },
        }))
      const root = Root.create(
        { configs: [{ accountId: 'a1', name: 'first' }] },
        { pluginManager },
      )
      root.open(root.configs[0]!)

      expect(root.accounts[0]!.configuration).toBe(root.configs[0])
      expect(getSnapshot(root.accounts[0]!)).toEqual({ configuration: 'a1' })
    })

    test('track schemas snapshot the ref as the id string', () => {
      // Asserts the dispatch picks TrackConfigurationReference (the trackRef
      // branch serializes via its `set` callback as just the trackId).
      const { Session } = buildTrackEnv()
      const session = Session.create(
        {
          _tracks: [{ trackId: 'aaa', name: 'first' }],
          holder: { ref: 'aaa' },
        },
        { pluginManager },
      )
      expect(typeof getSnapshot(session.holder).ref).toBe('string')
    })
  })
})

describe('readConfObject path resolution', () => {
  test('no path returns the whole config snapshot (defaults stripped)', () => {
    const schema = ConfigurationSchema('Whole', {
      a: { type: 'number', defaultValue: 1 },
      b: { type: 'string', defaultValue: 'x' },
    })
    const node = schema.create({ b: 'y' }, { pluginManager })
    expect(readConfObject(node)).toEqual({ b: 'y' })
  })

  // An empty array is a path naming no slot, so it means what no path means.
  // It used to answer `undefined`: `[]` is truthy, so it took the array branch,
  // whose `slotPath[0]!` was a lie and read `confObject[undefined]`.
  test('an empty array path reads the whole config, same as no path', () => {
    const schema = ConfigurationSchema('WholeEmptyPath', {
      a: { type: 'number', defaultValue: 1 },
      b: { type: 'string', defaultValue: 'x' },
    })
    const node = schema.create({ b: 'y' }, { pluginManager })
    expect(readConfObject(node, [])).toEqual(readConfObject(node))
  })

  test('a nested array path evaluates a jexl callback with args', () => {
    const schema = ConfigurationSchema('Outer', {
      labels: ConfigurationSchema('Labels', {
        name: {
          type: 'string',
          defaultValue: "jexl:get(feature,'n')",
          contextVariable: ['feature'],
        },
      }),
    })
    const node = schema.create(undefined, { pluginManager })
    const out = readConfObject(node, ['labels', 'name'], {
      feature: { get: (k: string) => (k === 'n' ? 'HELLO' : undefined) },
    })
    expect(out).toBe('HELLO')
  })

  test('a missing sub-config in an array path yields undefined, not a throw', () => {
    const schema = ConfigurationSchema('Outer', {
      a: { type: 'number', defaultValue: 1 },
    })
    const node = schema.create(undefined, { pluginManager })
    // @ts-expect-error -- 'missing' is not a sub-schema of this config
    expect(readConfObject(node, ['missing', 'deeper'])).toBeUndefined()
  })

  // A top-level config can itself be a types.map (e.g. an assembly's per-key
  // configs). rawSlotValue falls back from property access to map.get() so the
  // same readConfObject API drills into map entries. Easy to break unknowingly.
  // A read ending on a sub-schema hands back its stripDefault'd snapshot, so a
  // defaulted member read off *that* answers undefined ("no limit declared").
  // A real bug: the byte gate read a BAM's 5Mb fetchSizeLimit that way and used
  // the display's 1Mb (810c7fb8fd). The read is now a compile error
  // (configTypeNarrowing.test.ts); this pins the runtime asymmetry it guards.
  describe('a slot read off a sub-config snapshot', () => {
    const schema = ConfigurationSchema('Track', {
      sub: ConfigurationSchema('Sub', {
        limit: { type: 'number', defaultValue: 5_000_000 },
      }),
    })
    const make = () => schema.create(undefined, { pluginManager })

    test('reads undefined for a defaulted slot: why the type forbids it', () => {
      // @ts-expect-error -- a read may not end on a sub-schema
      const snap = readConfObject(make(), 'sub')
      expect(snap).toEqual({})
      expect(readConfObject(snap, 'limit')).toBeUndefined()
    })

    test('the array path off the live node resolves the default', () => {
      expect(readConfObject(make(), ['sub', 'limit'])).toBe(5_000_000)
    })
  })

  // A plain config object is read directly, with no snapshot-shaped guard in the
  // way. Two live callers depend on it and neither can hydrate: `generateHierarchy`
  // reads slots off the un-hydrated frozen entries of `jbrowse.tracks` (hydrating
  // 10k tracks to fill the track selector is what types.frozen exists to avoid),
  // and `getSharedTracks` (breakpoint-split-view) is tested with a fixture track
  // that has no assemblyNames on purpose. That is why the stripped-snapshot rule
  // is enforced in the types and NOT at runtime — a runtime check cannot tell
  // these apart from the broken spelling.
  test('a plain config object reads undefined for an absent slot', () => {
    const plain = { trackId: 'a' } as unknown as AnyConfigurationModel
    expect(readConfObject(plain, 'assemblyNames')).toBeUndefined()
    expect(readConfObject(plain, 'trackId')).toBe('a')
  })

  test('drilling into a frozen slot tolerates a missing key', () => {
    const schema = ConfigurationSchema('Frozen', {
      blob: { type: 'frozen', defaultValue: { present: 1 } },
    })
    const node = schema.create(undefined, { pluginManager })
    expect(readConfObject(node, ['blob', 'present'])).toBe(1)
    expect(readConfObject(node, ['blob', 'absent'])).toBeUndefined()
  })

  test('drilling through a null in a frozen slot reads undefined', () => {
    const schema = ConfigurationSchema('Frozen', {
      blob: { type: 'frozen', defaultValue: {} },
    })
    const node = schema.create({ blob: { off: null } }, { pluginManager })
    expect(readConfObject(node, ['blob', 'off', 'x'])).toBeUndefined()
    expect(readConfObject(node, ['blob', 'off', 'x', 'y'])).toBeUndefined()
  })
})

describe('a declared shorthand', () => {
  const Facet = ConfigurationSchema(
    'ShorthandFacet',
    {
      field: { type: 'string', defaultValue: '' },
      domain: { type: 'stringArray', defaultValue: [] },
    },
    {
      shorthand: 'field',
      writes: 'whole',
      preProcessSnapshot: snap => {
        if (Array.isArray(snap.domain) && snap.domain.length && !snap.field) {
          throw new Error('domain needs a field')
        }
        return snap
      },
    },
  )
  const Display = ConfigurationSchema('ShorthandDisplay', { facet: Facet })

  test('lifts a bare string into the declared slot on create', () => {
    const node = Display.create({ facet: 'strand' })
    expect(getSnapshot(node)).toEqual({ facet: { field: 'strand' } })
  })

  test('lifts through setSubschema, and the object form replaces whole', () => {
    const node = Display.create({})
    node.setSubschema('facet', 'strand')
    expect(getSnapshot(node.facet)).toEqual({ field: 'strand' })
    node.setSubschema('facet', { field: 'type', domain: ['a'] })
    expect(getSnapshot(node.facet)).toEqual({ field: 'type', domain: ['a'] })
    node.setSubschema('facet', {})
    expect(getSnapshot(node)).toEqual({})
  })

  test("the schema's own preprocessor runs after the lift, on every door", () => {
    expect(() => Display.create({ facet: { domain: ['a'] } })).toThrow(
      'domain needs a field',
    )
    expect(() => preProcessConfigSnapshot(Facet, { domain: ['a'] })).toThrow(
      'domain needs a field',
    )
    expect(preProcessConfigSnapshot(Facet, 'strand')).toEqual({
      field: 'strand',
    })
  })

  test('is readable off the registered options', () => {
    const node = Display.create({ facet: 'strand' })
    expect(getConfigurationSchemaMetadata(node.facet)?.options.shorthand).toBe(
      'field',
    )
  })
})

describe('a shorthand naming a number slot', () => {
  const Rule = ConfigurationSchema(
    'ShorthandRule',
    {
      value: { type: 'number', defaultValue: 0 },
      label: { type: 'string', defaultValue: '' },
    },
    { shorthand: 'value', writes: 'whole', closed: true },
  )
  const Scale = ConfigurationSchema('ShorthandScale', {
    rules: types.array(Rule),
  })

  test('lifts a bare number, in an array beside the object form', () => {
    const node = Scale.create({ rules: [7.3, { value: 5, label: 'cut' }] })
    expect(getSnapshot(node)).toEqual({
      rules: [{ value: 7.3 }, { value: 5, label: 'cut' }],
    })
  })

  test('a rule at the default value is still a rule', () => {
    expect(Scale.create({ rules: [0] }).rules).toHaveLength(1)
  })

  test('lifts through setSubschema', () => {
    const node = Scale.create({})
    node.setSubschema('rules', [2])
    expect(node.rules[0]!.value).toBe(2)
  })

  test('refuses a string by what it holds, a number slot lifting no string', () => {
    expect(preProcessConfigSnapshot(Rule, 7.3)).toEqual({ value: 7.3 })
    expect(() => Scale.create({ rules: ['7.3'] })).toThrow(
      'ShorthandRule takes value and label, not "7.3"',
    )
  })
})

describe('a shorthand naming a number slot and a string slot', () => {
  const Size = ConfigurationSchema(
    'ShorthandSize',
    {
      value: { type: 'maybeNumber' },
      field: { type: 'string', defaultValue: '' },
    },
    { shorthand: ['value', 'field'], writes: 'whole', closed: true },
  )

  test('lifts each bare form into the slot taking it', () => {
    expect(getSnapshot(Size.create(3 as never))).toEqual({ value: 3 })
    expect(getSnapshot(Size.create('score' as never))).toEqual({
      field: 'score',
    })
    expect(preProcessConfigSnapshot(Size, 3)).toEqual({ value: 3 })
  })

  test('refuses two slots taking one bare form', () => {
    expect(() =>
      ConfigurationSchema(
        'TwoStrings',
        {
          value: { type: 'string', defaultValue: '' },
          field: { type: 'string', defaultValue: '' },
        },
        { shorthand: ['value', 'field'], writes: 'whole' },
      ),
    ).toThrow(
      "TwoStrings's shorthand names value and field, which take the same bare form",
    )
  })
})

describe('a shorthand with companion slots', () => {
  const Color = ConfigurationSchema(
    'ShorthandWithColor',
    {
      value: { type: 'maybeColor' },
      field: { type: 'string', defaultValue: 'strand' },
      scale: { type: 'maybeString' },
    },
    {
      shorthand: 'value',
      writes: 'whole',
      shorthandWith: { scale: 'none' },
      closed: true,
    },
  )
  const Display = ConfigurationSchema('ShorthandWithDisplay', { color: Color })

  test('a bare value sets them beside it, on every door', () => {
    expect(getSnapshot(Display.create({ color: 'red' }))).toEqual({
      color: { value: 'red', scale: 'none' },
    })
    const node = Display.create({})
    node.setSubschema('color', 'blue')
    expect(getSnapshot(node.color)).toEqual({ value: 'blue', scale: 'none' })
  })

  test('the object form sets only what it names, and reloads as written', () => {
    const written = getSnapshot(Display.create({ color: { value: 'red' } }))
    expect(written).toEqual({ color: { value: 'red' } })
    expect(getSnapshot(Display.create(written))).toEqual(written)
  })
})

describe('a closed schema', () => {
  const Color = ConfigurationSchema(
    'ClosedColor',
    {
      value: { type: 'color', defaultValue: 'red' },
      field: { type: 'string', defaultValue: '' },
    },
    { shorthand: 'value', writes: 'whole', closed: true },
  )
  const Display = ConfigurationSchema('ClosedDisplay', { color: Color })

  test('names a key it does not declare as a config loads, once', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const entry = { color: { fieldName: 'x' } }
    expect(getSnapshot(Display.create(entry))).toEqual({})
    Display.create(entry)
    expect(warn.mock.calls).toEqual([
      ['ClosedColor does not declare fieldName: loading without it'],
    ])
    warn.mockRestore()
  })

  test('refuses a key it does not declare on a write, at any depth', () => {
    expect(() =>
      refusingUndeclaredKeys(() =>
        Display.create({ color: { fieldName: 'x' } }),
      ),
    ).toThrow('ClosedColor takes value and field, not fieldName')
    const node = Display.create({})
    expect(() =>
      node.setSubschema('color', { field: 'x', scale: 'a' }),
    ).toThrow('not scale')
    expect(() => preProcessConfigSnapshot(Color, { domain: [] })).toThrow(
      'not domain',
    )
  })

  test('admits the comment keys the JSON schema admits', () => {
    expect(
      getSnapshot(Display.create({ color: { value: 'blue', _comment: 'x' } })),
    ).toEqual({ color: { value: 'blue' } })
  })

  test('reads null as the empty object, which clears the channel', () => {
    expect(getSnapshot(Display.create({ color: null }))).toEqual({})
    const node = Display.create({ color: 'blue' })
    node.setSubschema('color', null)
    expect(getSnapshot(node)).toEqual({})
  })

  test('refuses a bare value no shorthand lifts, on a load too', () => {
    const Scales = ConfigurationSchema(
      'ClosedScales',
      { type: { type: 'string', defaultValue: 'linear' } },
      { closed: true },
    )
    expect(() => Scales.create('log' as never)).toThrow(
      'ClosedScales takes type, not "log"',
    )
    expect(() => Scales.create(5 as never)).toThrow(
      'ClosedScales takes type, not 5',
    )
    expect(() => Scales.create(['log'] as never)).toThrow(
      'ClosedScales takes type, not ["log"]',
    )
  })

  test('checks after the lift, so the shorthand still reads', () => {
    expect(getSnapshot(Display.create({ color: 'blue' }))).toEqual({
      color: { value: 'blue' },
    })
  })

  test('admits the type an explicitly typed schema names itself by', () => {
    const Step = ConfigurationSchema(
      'ClosedStep',
      { expr: { type: 'string', defaultValue: '' } },
      { explicitlyTyped: true, closed: true },
    )
    expect(getSnapshot(Step.create({ type: 'ClosedStep', expr: 'x' }))).toEqual(
      { type: 'ClosedStep', expr: 'x' },
    )
    expect(() =>
      refusingUndeclaredKeys(() =>
        Step.create({ type: 'ClosedStep', bogus: 1 }),
      ),
    ).toThrow('ClosedStep takes expr and type, not bogus')
  })

  test('admits the identifier the options declare', () => {
    const Explicit = ConfigurationSchema(
      'ClosedExplicit',
      { expr: { type: 'string', defaultValue: '' } },
      { explicitIdentifier: 'stepId', closed: true },
    )
    expect(Explicit.create({ stepId: 's', expr: 'x' }).stepId).toBe('s')
    expect(() =>
      refusingUndeclaredKeys(() => Explicit.create({ stepId: 's', id: 'i' })),
    ).toThrow('ClosedExplicit takes expr and stepId, not id')
  })
})

describe('a declared requirement', () => {
  const Color = ConfigurationSchema(
    'RequiresColor',
    { value: { type: 'color', defaultValue: 'red' } },
    { shorthand: 'value', writes: 'whole' },
  )
  const Encoding = ConfigurationSchema('RequiresEncoding', {
    y: { type: 'string', defaultValue: '' },
    color: Color,
  })
  const Step = ConfigurationSchema('RequiresStep', {
    expr: { type: 'string', defaultValue: '' },
  })
  const definition = {
    shape: { type: 'string', defaultValue: 'bar' },
    encoding: Encoding,
    transform: types.array(Step),
  } as const

  test('names a slot, a path into a sub-schema, or a sub-schema a string lifts into', () => {
    expect(() =>
      ConfigurationSchema('RequiresMark', definition, {
        requires: [
          {
            when: { shape: ['bar'] },
            slots: ['shape', 'encoding.y', 'encoding.color'],
            message: 'm',
            id: 'r',
          },
        ],
      }),
    ).not.toThrow()
  })

  test('reaches a slot the base declares', () => {
    const Base = ConfigurationSchema('RequiresBase', definition)
    expect(() =>
      ConfigurationSchema(
        'RequiresChild',
        { origin: { type: 'number', defaultValue: 0 } },
        {
          baseConfiguration: Base,
          requires: [
            {
              when: { shape: ['bar'] },
              slots: ['encoding.y'],
              message: 'm',
              id: 'r',
            },
          ],
        },
      ),
    ).not.toThrow()
  })

  test("composes with the base's, base first", () => {
    const Base = ConfigurationSchema('RequiresBase', definition, {
      requires: [
        {
          when: { shape: ['bar'] },
          slots: ['encoding.y'],
          message: 'm',
          id: 'base',
        },
      ],
    })
    const Child = ConfigurationSchema(
      'RequiresChild',
      { origin: { type: 'number', defaultValue: 0 } },
      {
        baseConfiguration: Base,
        requires: [
          {
            when: { shape: ['bar'] },
            slots: ['encoding.color'],
            message: 'm',
            id: 'child',
          },
        ],
      },
    )
    expect(
      getConfigurationSchemaMetadata(Child)?.options.requires?.map(r => r.id),
    ).toEqual(['base', 'child'])
    expect(requirementProblems(Child, { shape: 'bar' }).map(p => p.id)).toEqual(
      ['base', 'child'],
    )
  })

  test('throws for a when key that names no slot', () => {
    expect(() =>
      ConfigurationSchema('RequiresMark', definition, {
        requires: [
          {
            // @ts-expect-error a when key is a slot of the definition
            when: { shap: ['bar'] },
            slots: ['encoding.y'],
            message: 'm',
            id: 'r',
          },
        ],
      }),
    ).toThrow(
      'RequiresMark requires something when "shap" holds a value, and declares no such slot',
    )
    expect(() =>
      ConfigurationSchema('RequiresMark', definition, {
        requires: [
          {
            // @ts-expect-error a sub-schema holds no value to compare
            when: { encoding: ['bar'] },
            slots: ['encoding.y'],
            message: 'm',
            id: 'r',
          },
        ],
      }),
    ).toThrow('"encoding" holds a value, and declares no such slot')
  })

  test('throws for a when value the slot does not take', () => {
    expect(() =>
      ConfigurationSchema(
        'RequiresEnumMark',
        {
          ...definition,
          shape: {
            type: 'stringEnum',
            model: types.enumeration('RequiresShape', ['bar', 'span']),
            defaultValue: 'bar',
          },
        },
        {
          requires: [
            {
              // @ts-expect-error a when value is a member of the slot's enumeration
              when: { shape: ['bars'] },
              slots: ['encoding.y'],
              message: 'm',
              id: 'r',
            },
          ],
        },
      ),
    ).toThrow(
      'RequiresEnumMark requires something when "shape" holds bars, which the slot does not take',
    )
  })

  test('throws for a path that names no slot', () => {
    expect(() =>
      ConfigurationSchema('RequiresMark', definition, {
        requires: [
          {
            when: { shape: ['bar'] },
            // @ts-expect-error a path starts at a member of the definition
            slots: ['fill.y'],
            message: 'm',
            id: 'r',
          },
        ],
      }),
    ).toThrow(
      'RequiresMark requires "fill.y", and RequiresMark declares no "fill"',
    )
    expect(() =>
      ConfigurationSchema('RequiresMark', definition, {
        requires: [
          {
            when: { shape: ['bar'] },
            // @ts-expect-error a path ends at a member of the sub-schema
            slots: ['encoding.yy'],
            message: 'm',
            id: 'r',
          },
        ],
      }),
    ).toThrow(
      'RequiresMark requires "encoding.yy", and RequiresEncoding declares no "yy"',
    )
  })

  test('throws for a path the JSON schema cannot require', () => {
    expect(() =>
      ConfigurationSchema('RequiresMark', definition, {
        requires: [
          {
            when: { shape: ['bar'] },
            // @ts-expect-error a path runs through a single sub-schema
            slots: ['transform.expr'],
            message: 'm',
            id: 'r',
          },
        ],
      }),
    ).toThrow('"transform" is not a single sub-schema')
    expect(() =>
      ConfigurationSchema('RequiresMark', definition, {
        requires: [
          {
            when: { shape: ['bar'] },
            slots: ['encoding'],
            message: 'm',
            id: 'r',
          },
        ],
      }),
    ).toThrow(
      '"encoding" is neither a slot nor a sub-schema a string lifts into',
    )
    expect(() =>
      ConfigurationSchema(
        'RequiresMark',
        { ...definition, origin: { type: 'number', defaultValue: 0 } },
        {
          requires: [
            {
              when: { shape: ['bar'] },
              slots: ['origin'],
              message: 'm',
              id: 'r',
            },
          ],
        },
      ),
    ).toThrow(
      '"origin" holds no string, and a requirement is met by naming one',
    )
  })
})

describe('a bare value no shorthand lifts', () => {
  const slots = { a: { type: 'string', defaultValue: '' } } as const

  test.each([
    ['open', {}],
    ['closed', { closed: true }],
    ['with retired names', { retired: { old: () => ({}) } }],
  ])('is refused by what the schema takes: %s', (_name, options) => {
    const schema = ConfigurationSchema('Bare', slots, options)
    expect(() => schema.create('x' as never)).toThrow('Bare takes a, not "x"')
    expect(() => schema.create(5 as never)).toThrow('Bare takes a, not 5')
    expect(() => schema.create(['x'] as never)).toThrow(
      'Bare takes a, not ["x"]',
    )
  })

  test("the schema's own preprocessor words it first", () => {
    const schema = ConfigurationSchema('Worded', slots, {
      preProcessSnapshot: snap => {
        if (typeof snap === 'string') {
          throw new Error('write { a }')
        }
        return snap
      },
    })
    expect(() => schema.create('x' as never)).toThrow('write { a }')
  })
})
