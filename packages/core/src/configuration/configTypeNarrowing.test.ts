import { getSnapshot, types } from '@jbrowse/mobx-state-tree'

import PluginManager from '../PluginManager.ts'
import TrackType from '../pluggableElementTypes/TrackType.ts'
import { createBaseTrackConfig } from '../pluggableElementTypes/models/baseTrackConfig.ts'
import {
  ConfigurationReference,
  ConfigurationSchema,
} from './configurationSchema.ts'
import { ConfigurationSchemaUnion } from './configurationSchemaUnion.ts'
import { getConf, readConfObject, setConf } from './index.ts'

import type { FileLocation } from '../util/types/index.ts'
import type {
  AppRootConfigModel,
  RootConfigModel,
} from '../util/types/jbrowseConfig.ts'
import type { IConfigurationReference } from './configurationSchema.ts'
import type {
  AnyConfigurationModel,
  AnyConfigurationSchemaType,
  AnyConfigurationSnapshot,
  ConfigModelForFields,
  ConfigModelForSlots,
  ConfigurationSnapshot,
  HostChecksSlotNames,
  PluggableConfigNode,
  PluggableConfigSnapshot,
} from './types.ts'
import type { IAnyModelType, Instance } from '@jbrowse/mobx-state-tree'

// Regression guard for the config-read narrowing
// `scripts/audit-config-read-types.ts` counts. `Equal` is an exact type equality
// that ALSO distinguishes `any` from every concrete type, and `assertType`
// fails `pnpm typecheck` when its check is `false` — so a `getConf(self, slot)`
// read silently widening to `any` is caught here. A plain typecheck can't catch
// that regression on its own (`any` is assignable to everything), which is
// exactly the trap the guide warns about. These are compile-time only; the
// calls are runtime no-ops.
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false
function assertType<Check extends true>(_check?: Check): void {}

const pluginManager = new PluginManager([]).createPluggableElements()
pluginManager.configure()

const schema = ConfigurationSchema('ConfigNarrowingTest', {
  color: { type: 'color', defaultValue: 'red' },
  height: { type: 'number', defaultValue: 10 },
  enabled: { type: 'boolean', defaultValue: true },
  mode: {
    type: 'stringEnum',
    model: types.enumeration('Mode', ['a', 'b']),
    defaultValue: 'a',
  },
  // numeric slot whose default is a jexl string: must still type as `number`
  // (SlotValueFromDef keys scalars on `type`, not the string default value).
  thickness: {
    type: 'number',
    defaultValue: 'jexl:1+1',
    contextVariable: ['feature'],
  },
})

const Container = types.model('ConfigNarrowingContainer', {
  configuration: ConfigurationReference(schema),
})

// A `maybe*` slot reads as `T | undefined`, and `maybeFrozen` is `any` like
// plain `frozen` — pinned so it stays a listed case rather than drifting back
// into the `defaultValue` fallback that only lands on `any` by accident.
const maybeSchema = ConfigurationSchema('ConfigNarrowingMaybe', {
  plainSize: { type: 'maybeNumber' },
  colorBy: { type: 'maybeFrozen' },
})

// Type-only fixture — never `.create()`d.
const MaybeContainer = types.model('ConfigNarrowingMaybeContainer', {
  configuration: ConfigurationReference(maybeSchema),
})

describe('getConf slot-value type narrowing', () => {
  test('a concrete schema narrows reads to precise value types', () => {
    const model = Container.create(
      { configuration: { color: 'blue' } },
      { pluginManager },
    )

    const color = getConf(model, 'color')
    const height = getConf(model, 'height')
    const enabled = getConf(model, 'enabled')
    const mode = getConf(model, 'mode')
    const thickness = getConf(model, 'thickness')

    expect(color).toBe('blue')
    expect(height).toBe(10)
    expect(enabled).toBe(true)
    expect(mode).toBe('a')
    expect(thickness).toBe(2) // jexl:1+1 evaluated on read

    assertType<Equal<typeof color, string>>()
    assertType<Equal<typeof height, number>>()
    assertType<Equal<typeof enabled, boolean>>()
    assertType<Equal<typeof mode, 'a' | 'b'>>()
    assertType<Equal<typeof thickness, number>>()

    // A whole-config read is the snapshot, and needs its own overload to say
    // so: with `slotPath` omitted, SLOT falls back to the union of every slot
    // name and the return conditional distributes over it, typing the read as a
    // union of every slot's VALUE. The twin assertion for `readConfObject` is
    // in the sub-config test below.
    const whole: AnyConfigurationSnapshot = getConf(model)
    expect(whole.color).toBe('blue')
  })

  // One row of `SlotValueByType` per read. The mapping used to be a fourteen-deep
  // conditional staircase where a branch's *position* was load-bearing, and the
  // only coverage was the handful of types above; it is a table now, so pin the
  // whole table. A row that changes or goes missing lands the slot on the
  // `defaultValue` fallback, which for most of these means silently becoming
  // `any` — assignable everywhere, so nothing else in the repo would notice.
  test('every builtin slot type reads as its declared value type', () => {
    const all = ConfigurationSchema('ConfigNarrowingAllTypes', {
      stringArray: { type: 'stringArray', defaultValue: [] },
      stringArrayMap: { type: 'stringArrayMap', defaultValue: {} },
      numberMap: { type: 'numberMap', defaultValue: {} },
      fileLocation: {
        type: 'fileLocation',
        defaultValue: { uri: 'x.txt', locationType: 'UriLocation' },
      },
      maybeFileLocation: { type: 'maybeFileLocation' },
      maybeNumber: { type: 'maybeNumber', defaultValue: undefined },
      maybeBoolean: { type: 'maybeBoolean', defaultValue: undefined },
      maybeColor: { type: 'maybeColor', defaultValue: undefined },
      maybeString: { type: 'maybeString' },
      frozen: { type: 'frozen', defaultValue: {} },
      maybeFrozen: { type: 'maybeFrozen', defaultValue: undefined },
      number: { type: 'number', defaultValue: 1 },
      integer: { type: 'integer', defaultValue: 1 },
      boolean: { type: 'boolean', defaultValue: false },
      string: { type: 'string', defaultValue: '' },
      text: { type: 'text', defaultValue: '' },
      featureField: { type: 'featureField', defaultValue: '' },
      color: { type: 'color', defaultValue: 'red' },
      colorArray: { type: 'colorArray', defaultValue: [] },
      stringEnumArray: {
        type: 'stringEnumArray',
        model: types.enumeration('Glyph', ['disc', 'triangle']),
        defaultValue: [],
      },
    })
    const node = all.create(undefined, { pluginManager })

    const stringArray = readConfObject(node, 'stringArray')
    const stringArrayMap = readConfObject(node, 'stringArrayMap')
    const numberMap = readConfObject(node, 'numberMap')
    const fileLocation = readConfObject(node, 'fileLocation')
    const maybeFileLocation = readConfObject(node, 'maybeFileLocation')
    const maybeNumber = readConfObject(node, 'maybeNumber')
    const maybeBoolean = readConfObject(node, 'maybeBoolean')
    const maybeColor = readConfObject(node, 'maybeColor')
    const maybeString = readConfObject(node, 'maybeString')
    const frozen = readConfObject(node, 'frozen')
    const maybeFrozen = readConfObject(node, 'maybeFrozen')
    const number = readConfObject(node, 'number')
    const integer = readConfObject(node, 'integer')
    const boolean = readConfObject(node, 'boolean')
    const string = readConfObject(node, 'string')
    const text = readConfObject(node, 'text')
    const featureField = readConfObject(node, 'featureField')
    const color = readConfObject(node, 'color')
    const colorArray = readConfObject(node, 'colorArray')
    const stringEnumArray = readConfObject(node, 'stringEnumArray')

    assertType<Equal<typeof stringArray, string[]>>()
    assertType<Equal<typeof stringArrayMap, Record<string, string[]>>>()
    assertType<Equal<typeof numberMap, Record<string, number>>>()
    assertType<Equal<typeof fileLocation, FileLocation>>()
    assertType<Equal<typeof maybeFileLocation, FileLocation | undefined>>()
    assertType<Equal<typeof maybeNumber, number | undefined>>()
    assertType<Equal<typeof maybeBoolean, boolean | undefined>>()
    assertType<Equal<typeof maybeColor, string | undefined>>()
    assertType<Equal<typeof maybeString, string | undefined>>()
    // the escape hatch for dynamic JSON, `any` on purpose in both forms
    assertType<Equal<typeof frozen, any>>()
    assertType<Equal<typeof maybeFrozen, any>>()
    assertType<Equal<typeof number, number>>()
    assertType<Equal<typeof integer, number>>()
    assertType<Equal<typeof boolean, boolean>>()
    assertType<Equal<typeof string, string>>()
    assertType<Equal<typeof text, string>>()
    assertType<Equal<typeof featureField, string>>()
    assertType<Equal<typeof color, string>>()
    assertType<Equal<typeof colorArray, string[]>>()
    assertType<Equal<typeof stringEnumArray, ('disc' | 'triangle')[]>>()

    // the values round-trip too, so this isn't purely a type fixture
    expect(integer).toBe(1)
    expect(maybeNumber).toBeUndefined()
    expect(color).toBe('red')

    // unset, some text and the empty string are three states, and the third
    // survives a snapshot, where a `string` slot defaulting to '' strips it
    expect(maybeString).toBeUndefined()
    node.setSlot('maybeString', '')
    expect(readConfObject(node, 'maybeString')).toBe('')
    expect(getSnapshot(node)).toEqual({ maybeString: '' })
    node.setSlot('maybeString', null)
    expect(readConfObject(node, 'maybeString')).toBeUndefined()
  })

  test('a maybe* slot surfaces its unset state at the read', () => {
    const check = (model: Instance<typeof MaybeContainer>) => {
      const plainSize = getConf(model, 'plainSize')
      const colorBy = getConf(model, 'colorBy')
      assertType<Equal<typeof plainSize, number | undefined>>()
      assertType<Equal<typeof colorBy, any>>()
    }
    void check
    expect(true).toBe(true)
  })

  // A factory that leaves its schema param widened to `AnyConfigurationSchemaType`
  // reads `any`, exactly as before this typing existed — so such factories keep
  // passing the structural checks (e.g. DisplayModel's `{ displayId: string }`)
  // that the old `any` instance satisfied vacuously. Guards the widened-schema
  // special-case in `IConfigurationReference`.
  test('a widened schema reference stays `any`', () => {
    assertType<
      Equal<Instance<IConfigurationReference<AnyConfigurationSchemaType>>, any>
    >()
    expect(true).toBe(true)
  })

  // Slot-name typo guard, for BOTH directions. `setConf`'s constraint once
  // carried a stray `| string` (where `getConf`'s is `| string[]`, for slot
  // paths), which silently admitted any string. An unknown slot name is the one
  // config mistake with no diagnostic at runtime either: `setSlot` assigns to an
  // undeclared property, so nothing throws, nothing persists, and the matching
  // `getConf` read keeps returning the default. These `@ts-expect-error`s fail
  // `pnpm typecheck` if either constraint is ever re-loosened, since the expected
  // error would no longer occur. Type-only, never executed.
  test('an unknown slot name is a compile error through getConf and setConf', () => {
    const check = (model: Instance<typeof Container>) => {
      // @ts-expect-error -- 'notASlot' is not in the schema
      getConf(model, 'notASlot')
      // @ts-expect-error -- 'notASlot' is not in the schema
      setConf(model, 'notASlot', 1)
    }
    void check
    expect(true).toBe(true)
  })

  // A sub-schema reads as its stripDefault'd snapshot, so a defaulted member
  // read back off it answers undefined instead of the default. The readers
  // refuse a name or path ending on one, leaving the member path as the only
  // spelling; setConf still takes a whole sub-schema, which it replaces.
  test('a read ending on a sub-schema is a compile error', () => {
    const nested = ConfigurationSchema('ConfigNarrowingNested', {
      sub: ConfigurationSchema('ConfigNarrowingSub', {
        limit: { type: 'number', defaultValue: 5_000_000 },
        deeper: ConfigurationSchema('ConfigNarrowingDeeper', {
          size: { type: 'number', defaultValue: 3 },
        }),
      }),
      plain: { type: 'number', defaultValue: 1 },
    })
    const check = (config: Instance<typeof nested>) => {
      // @ts-expect-error -- a sub-schema reads as a default-stripped snapshot
      readConfObject(config, 'sub')
      // @ts-expect-error -- so does one a path ends on
      readConfObject(config, ['sub', 'deeper'])
      // @ts-expect-error -- getConf takes the same names
      getConf({ configuration: config }, 'sub')
      setConf(config, ['sub', 'deeper'], { size: 4 })

      const size = readConfObject(config, ['sub', 'deeper', 'size'])
      assertType<Equal<typeof size, number>>()

      // a whole-config read is a snapshot, not a union of slot values
      const whole: AnyConfigurationSnapshot = readConfObject(config)
      void whole

      const plain = readConfObject(config, 'plain')
      assertType<Equal<typeof plain, number>>()
    }
    void check
    expect(true).toBe(true)
  })

  describe('a sub-schema path read', () => {
    const facetSchema = ConfigurationSchema('ConfigNarrowingPathFacet', {
      field: { type: 'string', defaultValue: 'population' },
      domain: { type: 'stringArray', defaultValue: [] },
      inner: ConfigurationSchema('ConfigNarrowingPathInner', {
        size: { type: 'number', defaultValue: 3 },
      }),
    })
    const pathBase = ConfigurationSchema('ConfigNarrowingPathBase', {
      inherited: facetSchema,
    })
    const pathSchema = ConfigurationSchema(
      'ConfigNarrowingPath',
      {
        facet: facetSchema,
        blob: { type: 'frozen', defaultValue: { present: 1 } },
        rules: types.array(facetSchema),
      },
      { baseConfiguration: pathBase },
    )
    const PathContainer = types.model('ConfigNarrowingPathContainer', {
      configuration: ConfigurationReference(pathSchema),
    })

    test('types the slot at the end of the path', () => {
      const model = PathContainer.create(
        { configuration: {} },
        { pluginManager },
      )
      const field = getConf(model, ['facet', 'field'])
      const domain = readConfObject(model.configuration, ['facet', 'domain'])
      const size = getConf(model, ['facet', 'inner', 'size'])
      const inherited = getConf(model, ['inherited', 'field'])

      assertType<Equal<typeof field, string>>()
      assertType<Equal<typeof domain, string[]>>()
      assertType<Equal<typeof size, number>>()
      assertType<Equal<typeof inherited, string>>()

      expect(field).toBe('population')
      expect(domain).toEqual([])
      expect(size).toBe(3)
      expect(inherited).toBe('population')
    })

    test('an unknown segment is a compile error', () => {
      const check = (model: Instance<typeof PathContainer>) => {
        // @ts-expect-error -- 'fields' is not a slot on the facet sub-schema
        getConf(model, ['facet', 'fields'])
        // @ts-expect-error -- 'facets' is not a sub-schema
        readConfObject(model.configuration, ['facets', 'field'])
        // @ts-expect-error -- 'sizes' is not a slot on the inner sub-schema
        getConf(model, ['facet', 'inner', 'sizes'])
        // @ts-expect-error -- a list of sub-schemas has no members to name
        setConf(model, ['rules', 'field'], 'x')
        // a frozen slot's JSON is not the schema's to check
        getConf(model, ['blob', 'present'])
      }
      void check
      expect(true).toBe(true)
    })

    test('a mixin host naming its field table checks the path too', () => {
      const fields = { facet: facetSchema }
      const check = (
        host: { configuration: ConfigModelForFields<typeof fields> },
        widened: { configuration: AnyConfigurationModel },
      ) => {
        const field = getConf(host, ['facet', 'field'])
        assertType<Equal<typeof field, string>>()
        // @ts-expect-error -- 'fields' is not a slot on the facet sub-schema
        getConf(host, ['facet', 'fields'])
        // the widened host checks nothing, as it does for a slot name
        getConf(widened, ['facet', 'fields'])
        // and it degrades to `any` at every depth: a `never` here satisfies
        // whatever type the caller annotates while refusing every member read
        // of the value
        const deep = getConf(widened, ['facet', 'inner', 'size'])
        assertType<Equal<typeof deep, any>>()
      }
      void check
      expect(true).toBe(true)
    })
  })

  // `ConfigurationSnapshot` is what an embedder's `configuration` option is
  // typed as. A key the schema does not declare is dropped on the way in with
  // nothing said, so rejecting the misspelling is the entire value of the type
  // — including inside a sub-schema, which is where the settings an embedder
  // reaches for actually live (`preferences.scrollZoom`).
  test('a config snapshot rejects a name the schema does not declare', () => {
    const base = ConfigurationSchema('ConfigSnapshotBase', {
      inherited: { type: 'number', defaultValue: 0 },
    })
    const schemaWithSub = ConfigurationSchema(
      'ConfigSnapshotOuter',
      {
        sub: ConfigurationSchema('ConfigSnapshotInner', {
          limit: { type: 'number', defaultValue: 5 },
        }),
        plain: { type: 'number', defaultValue: 1 },
      },
      { baseConfiguration: base, explicitIdentifier: 'outerId' },
    )
    type Snapshot = ConfigurationSnapshot<typeof schemaWithSub>

    // own slots, a sub-schema's slots, the identifier and the base's slots
    const ok: Snapshot = {
      plain: 2,
      sub: { limit: 10 },
      outerId: 'one',
      inherited: 3,
    }
    void ok

    const topLevelTypo: Snapshot = {
      // @ts-expect-error -- 'plane' is not a slot on the schema
      plane: 2,
    }
    void topLevelTypo

    const subSchemaTypo: Snapshot = {
      sub: {
        // @ts-expect-error -- 'limt' is not a slot on the sub-schema
        limt: 10,
      },
    }
    void subSchemaTypo
    expect(true).toBe(true)
  })
})

// A cross-cutting mixin can't see the `configuration` its composing display
// supplies, so it casts to reach it. **What it casts to decides whether the
// slot names below it are checked at all**, and the two spellings that look
// equivalent are not: a host type naming the concrete schema narrows, while
// intersecting with one that declares `configuration: AnyConfigurationModel`
// re-widens, because the intersection keeps the widened member.
// `HeightModeMixin` and the wiggle score mixin both shipped the intersection
// spelling and neither was checking anything; only a sabotage found it, since
// the widened form has no symptom at all. `HostChecksSlotNames` is the assertion
// each mixin pins itself with.
interface AnyConfigHost {
  configuration: AnyConfigurationModel
}

describe('a mixin host type narrows the slot names, or silently does not', () => {
  it('narrows through a host naming the concrete schema', () => {
    assertType<
      Equal<
        HostChecksSlotNames<{ configuration: Instance<typeof schema> }>,
        true
      >
    >()
    expect(true).toBe(true)
  })

  it('does NOT narrow through an intersection with a widened host', () => {
    // the failing half, asserted rather than described. If this ever flips to
    // `true`, the intersection spelling became safe.
    assertType<
      Equal<
        HostChecksSlotNames<
          AnyConfigHost & { configuration: Instance<typeof schema> }
        >,
        false
      >
    >()
    expect(true).toBe(true)
  })
})

describe('a pluggable union slot reads as the member it holds', () => {
  it('reads a snapshot naming its type, and the node prop as the member', () => {
    const check = (pm: PluginManager) => {
      const pluggableSchema = ConfigurationSchema('ConfigPluggableSlot', {
        adapter: pm.pluggableConfigSchemaType('adapter'),
        raw: types.frozen(),
      })
      return (node: Instance<typeof pluggableSchema>) => {
        const adapter = readConfObject(node, 'adapter')
        assertType<Equal<typeof adapter, PluggableConfigSnapshot>>()
        assertType<Equal<typeof node.adapter, PluggableConfigNode>>()
        // a raw MST type holding `any` is not a pluggable union
        const raw = readConfObject(node, 'raw')
        assertType<Equal<typeof raw, any>>()
      }
    }
    void check
    expect(true).toBe(true)
  })
})

describe('a frozen slot declaring what it holds', () => {
  it('reads as the adapter config, a list of them, or possibly none', () => {
    const holder = ConfigurationSchema('ConfigHeldAdapters', {
      sequenceAdapter: { type: 'maybeFrozen', holds: 'adapter' },
      controlAdapter: { type: 'frozen', holds: 'adapter', defaultValue: {} },
      adapters: { type: 'frozen', holds: 'adapter', defaultValue: [] },
      raw: { type: 'frozen', defaultValue: [] },
    })
    const node = holder.create(
      { adapters: [{ type: 'BedAdapter' }] },
      { pluginManager },
    )
    const sequenceAdapter = readConfObject(node, 'sequenceAdapter')
    assertType<
      Equal<typeof sequenceAdapter, PluggableConfigSnapshot | undefined>
    >()
    const controlAdapter = readConfObject(node, 'controlAdapter')
    assertType<Equal<typeof controlAdapter, PluggableConfigSnapshot>>()
    const adapters = readConfObject(node, 'adapters')
    assertType<Equal<typeof adapters, PluggableConfigSnapshot[]>>()
    const raw = readConfObject(node, 'raw')
    assertType<Equal<typeof raw, any>>()
    expect(adapters.map(a => a.type)).toEqual(['BedAdapter'])
  })
})

describe('a track schema written inline in new TrackType', () => {
  it('keeps its identifier literal, so it is a TrackConfigSchema', () => {
    const check = (pm: PluginManager, stateModel: IAnyModelType) =>
      new TrackType({
        name: 'ConfigInlineTrack',
        stateModel,
        configSchema: ConfigurationSchema(
          'ConfigInlineTrack',
          {},
          {
            baseConfiguration: createBaseTrackConfig(pm),
            explicitIdentifier: 'trackId',
          },
        ),
      })
    void check
    expect(true).toBe(true)
  })
})

const sharedSlotsSchema = ConfigurationSchema('ConfigSharedSlots', {
  names: { type: 'stringArray', defaultValue: [] },
  label: { type: 'string', defaultValue: '' },
  own: { type: 'number', defaultValue: 0 },
})
const sharingSchema = ConfigurationSchema('ConfigSharingSlots', {
  names: { type: 'stringArray', defaultValue: [] },
  label: { type: 'string', defaultValue: '' },
  other: { type: 'boolean', defaultValue: false },
})
const lackingSchema = ConfigurationSchema('ConfigLackingSlots', {
  names: { type: 'stringArray', defaultValue: [] },
})

describe('a read shared by several schemas types through ConfigModelForSlots', () => {
  it('reads the picked slots typed and takes any schema declaring them', () => {
    const check = (
      shared: ConfigModelForSlots<typeof sharedSlotsSchema, 'names' | 'label'>,
      sharing: Instance<typeof sharingSchema>,
      lacking: Instance<typeof lackingSchema>,
      widened: AnyConfigurationModel,
    ) => {
      const names = readConfObject(shared, 'names')
      assertType<Equal<typeof names, string[]>>()
      // @ts-expect-error -- not one of the picked slots
      readConfObject(shared, 'own')
      const fromSharing: typeof shared = sharing
      // @ts-expect-error -- declares no `label`
      const fromLacking: typeof shared = lacking
      // @ts-expect-error -- a widened node proves no slot
      const fromWidened: typeof shared = widened
      void [fromSharing, fromLacking, fromWidened]
    }
    void check
    expect(true).toBe(true)
  })
})

// A config node's props come off the schema's DEFINITION, so an undeclared
// member is a compile error rather than `any`. An unused `@ts-expect-error`
// fails `pnpm typecheck`, so each of these three is a live check.
const nested = ConfigurationSchema('ConfigTypoNested', {
  color: { type: 'color', defaultValue: 'red' },
  scales: ConfigurationSchema('ConfigTypoScales', {
    domainMin: { type: 'number', defaultValue: 0 },
  }),
})

describe('an undeclared member of a config node does not compile', () => {
  it('refuses an unknown top-level slot', () => {
    const node = nested.create(undefined, { pluginManager })
    expect(node.color).toBe('red')
    // @ts-expect-error `colorr` is not a slot on this schema
    expect(node.colorr).toBeUndefined()
  })

  it('refuses an unknown member of a sub-schema', () => {
    const node = nested.create(undefined, { pluginManager })
    expect(node.scales.domainMin).toBe(0)
    // @ts-expect-error `domainMinn` is not a slot on the sub-schema
    expect(node.scales.domainMinn).toBeUndefined()
  })

  // The identifier is folded into the definition as a synthetic string slot, so
  // it reads as `string` and a subclass inherits it through the same merge that
  // carries the base's slots. Carried as a type parameter instead it lands in a
  // `Record<K, …>` key position and reads as invariant, which stops a concrete
  // schema widening to `AnyConfigurationSchemaType`.
  it('types the identifier, and a subclass inherits it', () => {
    const base = ConfigurationSchema(
      'ConfigTypoIdBase',
      { inherited: { type: 'number', defaultValue: 0 } },
      { explicitIdentifier: 'baseId' },
    )
    const sub = ConfigurationSchema(
      'ConfigTypoIdSub',
      { own: { type: 'string', defaultValue: 'x' } },
      { baseConfiguration: base },
    )
    const node = sub.create({ baseId: 'one' }, { pluginManager })

    assertType<Equal<typeof node.baseId, string>>()
    assertType<Equal<typeof node.inherited, number>>()
    expect(node.baseId).toBe('one')
    expect(node.inherited).toBe(0)
  })

  // `type` rides in the same way, off `explicitlyTyped` as a type parameter.
  // Declared unconditionally it was a small lie — a schema without the option
  // has no such prop and answered `undefined`.
  it('gives `type` to an explicitlyTyped schema and to its subclass only', () => {
    const typed = ConfigurationSchema(
      'ConfigTypedBase',
      { own: { type: 'string', defaultValue: 'x' } },
      { explicitlyTyped: true },
    )
    const sub = ConfigurationSchema(
      'ConfigTypedSub',
      {},
      {
        baseConfiguration: typed,
      },
    )
    const untyped = ConfigurationSchema('ConfigUntyped', {
      own: { type: 'string', defaultValue: 'x' },
    })

    const typedNode = typed.create(undefined, { pluginManager })
    const subNode = sub.create(undefined, { pluginManager })
    const untypedNode = untyped.create(undefined, { pluginManager })

    assertType<Equal<typeof typedNode.type, string>>()
    assertType<Equal<typeof subNode.type, string>>()
    // @ts-expect-error a schema with no `explicitlyTyped` has no `type` prop
    expect(untypedNode.type).toBeUndefined()

    expect(typedNode.type).toBe('ConfigTypedBase')
    expect(subNode.type).toBe('ConfigTypedSub')
  })

  // The snapshot going IN is checked by `ConfigurationSnapshot<SCHEMA>`, not by
  // `create`. Typing the model's own `CreationType` off the definition was
  // built and measured: zero build errors, 115 in the test tree, because a
  // config snapshot is legitimately more than the slot table — an
  // `explicitlyTyped` schema takes `type`, a `shorthand` schema takes a bare
  // string, and a `preProcessSnapshot` migration takes the legacy keys it
  // exists to rewrite. None of the three is a type parameter, and the last
  // cannot be one. So the check stays opt-in, at the boundary where legacy keys
  // are not expected.
  it('reads an array of sub-schemas as its entries, and a union entry as the member it names', () => {
    const filter = ConfigurationSchema(
      'filter',
      { expr: { type: 'string', defaultValue: '' } },
      { explicitlyTyped: true, closed: true },
    )
    const bin = ConfigurationSchema(
      'bin',
      { step: { type: 'number', defaultValue: 1 } },
      { explicitlyTyped: true, closed: true },
    )
    const host = ConfigurationSchema('ConfigArrayHost', {
      filters: types.array(filter),
      transform: types.array(
        ConfigurationSchemaUnion('ConfigArrayStep', { filter, bin }),
      ),
    })
    const node = host.create(
      { filters: [{ expr: 'x' }], transform: [{ type: 'bin', step: 5 }] },
      { pluginManager },
    )
    assertType<Equal<(typeof node.filters)[number]['expr'], string>>()
    assertType<
      Equal<(typeof node.transform)[number]['type'], 'filter' | 'bin'>
    >()
    const [step] = node.transform
    // @ts-expect-error an entry is only its member's slots until its type is read
    expect(step?.step).toBe(5)
    expect(step?.type === 'bin' ? step.step : undefined).toBe(5)
    expect(node.filters.map(f => f.expr)).toEqual(['x'])
  })

  it('refuses an unknown key in a snapshot literal', () => {
    const snapshot: ConfigurationSnapshot<typeof nested> = {
      color: 'blue',
      scales: { domainMin: 1 },
      // @ts-expect-error `colour` is not a slot on this schema
      colour: 'blue',
    }
    expect(nested.create(snapshot, { pluginManager }).color).toBe('blue')
  })
})

describe('the root config a session reads', () => {
  it("types core's slots and refuses a misspelt one", () => {
    const check = (
      session: { configuration: RootConfigModel },
      jbrowse: { configuration: AppRootConfigModel },
    ) => {
      const trackNames = getConf(session, [
        'hierarchical',
        'sort',
        'trackNames',
      ])
      assertType<Equal<typeof trackNames, boolean>>()
      const columns = getConf(session, ['hierarchical', 'table', 'columns'])
      assertType<Equal<typeof columns, string[]>>()
      const showUris = getConf(session, ['formatAbout', 'uris', 'show'])
      assertType<Equal<typeof showUris, boolean>>()
      const animationMode = readConfObject(
        session.configuration.preferences,
        'animationMode',
      )
      assertType<
        Equal<typeof animationMode, 'system' | 'enabled' | 'disabled'>
      >()
      const shareURL = readConfObject(jbrowse.configuration, 'shareURL')
      assertType<Equal<typeof shareURL, string>>()
      // @ts-expect-error `shareURl` is not a root slot
      readConfObject(jbrowse.configuration, 'shareURl')
      // @ts-expect-error `sortt` is not a member of `hierarchical`
      getConf(session, ['hierarchical', 'sortt', 'trackNames'])
      // @ts-expect-error a plugin's namespace is not a root slot core declares
      getConf(session, ['LinearGenomeViewPlugin', 'trackLabels'])
    }
    void check
    expect(true).toBe(true)
  })
})
