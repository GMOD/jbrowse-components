---
title: Configuration schema
description:
  Slot types, inheritance, callbacks, preProcessSnapshot, and reading config
  values
guide_category: Core concepts
---

Every adapter, track and display declares its settings with
`ConfigurationSchema`, a wrapper around `@jbrowse/mobx-state-tree` models. The
schema is a set of typed slots, filled in from `config.json` and observed
reactively. Read a slot with `getConf` from a state model, or with
`readConfObject` from a config node.

## Defining a schema

`ConfigurationSchema(name, slots, options)`. `BedGraphAdapter` is about as small
as a real one gets:

<!-- include: plugins/bed/src/BedGraphAdapter/configSchema.ts -->

````ts
import {
  ConfigurationSchema,
  expandUriShorthand,
} from '@jbrowse/core/configuration'
import { samplesTsvAdapterConfigSchemaFields } from '@jbrowse/core/util/samplesTsv'

import type { Instance } from '@jbrowse/mobx-state-tree'

export function normalizeSnapshot(snap: Record<string, unknown>) {
  return expandUriShorthand(snap, 'bedGraphLocation')
}

/**
 * #config BedGraphAdapter
 * #trackType QuantitativeTrack
 * #fileFormat quantitative | BedGraph (plain) | Loaded entirely into memory; for small files
 * Reads plain-text bedGraph signal files. The adapter loads the whole file into
 * memory, so use `BedGraphTabixAdapter` for large files.
 *
 * Several signals in one file are a `MultiQuantitativeTrack`'s subtracks:
 * one value column each, named by the header, or a `source` column naming each
 * row's, which is the form Save track data writes.
 *
 * #example
 * ```js
 * {
 *   type: 'BedGraphAdapter',
 *   uri: 'https://example.com/signal.bedGraph',
 * }
 * ```
 */
const BedGraphAdapter = ConfigurationSchema(
  'BedGraphAdapter',
  {
    /**
     * #slot
     * location of the plain-text bedGraph (`chrom start end value`, one line
     * per interval). May be gzipped.
     */
    bedGraphLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: '/path/to/my.bedgraph',
        locationType: 'UriLocation',
      },
    },
    /**
     * #slot
     */
    columnNames: {
      type: 'stringArray',
      description: 'List of column names',
      defaultValue: [],
    },
    ...samplesTsvAdapterConfigSchemaFields,
  },
  {
    explicitlyTyped: true,
    closed: true,

    /**
     * #preProcessSnapshot
     *
     *
     * preprocessor to allow minimal config:
     * ```json
     * {
     *   "type": "BedGraphAdapter",
     *   "uri": "yourfile.bed"
     * }
     * ```
     */
    preProcessSnapshot: normalizeSnapshot,
  },
)
export type BedGraphAdapterConfig = Instance<typeof BedGraphAdapter>

export default BedGraphAdapter
````

- **The name** matches the `type` field in config JSON. `explicitlyTyped: true`
  makes that field required.
- **`closed: true`** makes JBrowse drop a key the schema does not declare and
  log it to the console, and makes `setConf` throw on one. A display's schema is
  closed by default; an adapter's sets it. A `preProcessSnapshot` therefore has
  to remove the shorthand keys it used, which `fillLocations` does for `uri` and
  `baseUri`.
- **`retired`** lists a key that an older release declared, with the slot it
  became or `() => ({})` to drop it. A config with the key then loads with no
  console message.
- **`Instance<typeof ...>`**, exported at the bottom, is the type of the config.
  `BaseFeatureDataAdapter<BedGraphAdapterConfig>` uses it to type
  `this.getConf(...)`, so export one from every schema you write.
- **The `#config`, `#slot` and `#preProcessSnapshot` comments** generate the
  [config reference pages](/docs/config). They are not part of the API.

## Slot types

A slot's `type` sets the values it takes, the type `getConf` returns, and the
control the configuration editor draws. A name outside this table throws when
the schema is built.

<!-- BEGIN GENERATED SLOT_TYPES -->

<!-- prettier-ignore -->
| `type` | MST model | Reads as | Config editor renders |
| --- | --- | --- | --- |
| <code>boolean</code> | <code>types.boolean</code> | <code>boolean</code> | checkbox, or a default/on/off dropdown for `maybeBoolean` |
| <code>maybeBoolean</code> | <code>types.maybe(types.boolean)</code> | <code>boolean &#124; undefined</code> | checkbox, or a default/on/off dropdown for `maybeBoolean` |
| <code>color</code> | <code>CssColorType</code> | <code>string</code> | text field beside a swatch that opens a color picker |
| <code>maybeColor</code> | <code>types.maybe(CssColorType)</code> | <code>string &#124; undefined</code> | text field beside a swatch that opens a color picker |
| <code>colorArray</code> | <code>types.array(CssColorEntryType)</code> | <code>string[]</code> | a text field and color picker per entry, with add and delete |
| <code>expressionArray</code> | <code>types.array(JexlExpressionString)</code> | <code>string[]</code> | "todolist" of text fields, each after a fixed `jexl:` |
| <code>featureField</code> | <code>types.string</code> | <code>string</code> | single-line text field |
| <code>fileLocation</code> | <code>FileLocation</code> | <code>FileLocation</code> | URL, local file path (desktop) or file blob (browser) |
| <code>maybeFileLocation</code> | <code>MaybeFileLocation</code> | <code>FileLocation &#124; undefined</code> | URL, local file path (desktop) or file blob (browser) |
| <code>frozen</code> | <code>types.frozen()</code> | <code>any</code> | monospace textarea holding arbitrary JSON |
| <code>maybeFrozen</code> | <code>types.maybe(types.frozen())</code> | <code>any</code> | monospace textarea holding arbitrary JSON |
| <code>integer</code> | <code>types.integer</code> | <code>number</code> | numeric text field that rounds to an integer |
| <code>number</code> | <code>types.number</code> | <code>number</code> | numeric text field |
| <code>maybeNumber</code> | <code>types.maybe(types.number)</code> | <code>number &#124; undefined</code> | numeric text field |
| <code>numberMap</code> | <code>types.map(types.number)</code> | <code>Record&lt;string, number&gt;</code> | one card per key, each holding that key's numeric field |
| <code>string</code> | <code>types.string</code> | <code>string</code> | single-line text field |
| <code>maybeString</code> | <code>types.maybe(types.string)</code> | <code>string &#124; undefined</code> | single-line text field |
| <code>stringArray</code> | <code>types.array(types.string)</code> | <code>string[]</code> | "todolist" of text fields, one per entry, with add and delete |
| <code>stringArrayMap</code> | <code>types.map(types.array(types.string))</code> | <code>Record&lt;string, string[]&gt;</code> | one card per key, each holding that key's "todolist" of strings |
| <code>stringEnum</code> | the `model` the slot declares | the `model` enumeration's members | dropdown of the `model`'s members |
| <code>maybeStringEnum</code> | the `model` the slot declares | the `model` enumeration's members | dropdown of the `model`'s members |
| <code>stringEnumArray</code> | the `model` the slot declares | a list of the `model` enumeration's members | a dropdown of the `model`'s members per entry, with add and delete |
| <code>stringMap</code> | <code>types.map(types.string)</code> | <code>Record&lt;string, string&gt;</code> | one card per key, each holding that key's text field |
| <code>text</code> | <code>types.string</code> | <code>string</code> | multi-line textarea |

<!-- END GENERATED SLOT_TYPES -->

- **A `maybe*` slot is `undefined` until someone sets it**, and a config has no
  value that means unset. The display then decides from the data: a MAF track's
  `height` fits its rows, and a feature's own BED color shows through an unset
  `encoding.color`.
- **Leave `defaultValue` off a `maybe*` slot.** Every other type must have one,
  and leaving it off is a type error.
- **State `defaultValue: undefined`** on a `maybe*` slot that overrides a base
  slot with a default. Otherwise it inherits that default and is never unset.
- **`frozen` and `maybeFrozen`** hold any JSON. Reads are typed `any`, and a
  change inside the value is not observed.

For enums, use `type: 'stringEnum'` and add a `model` field. The y scale's
`type` member:

<!-- include: packages/wiggle-core/src/yScaleConfigSchema.ts#stringEnumSlot -->

```ts
type: {
  type: 'stringEnum',
  model: types.enumeration('YScaleType', [...VALUE_SCALE_TYPES]),
  defaultValue: 'linear',
  description: VALUE_SCALE_TYPES.join(' or '),
},
```

The editor draws a dropdown only for `stringEnum`, `maybeStringEnum` and
`stringEnumArray`. A slot of another type gets a text field, even with a
`model`. A `maybeStringEnum` dropdown starts with a "default" entry, which
unsets the slot.

## Schema inheritance with baseConfiguration

A display inherits the base display's slots through `baseConfiguration` in the
options. `LinearMafDisplay` declares some slots and takes the rest from the base
linear display schema:

<!-- include: plugins/maf/src/LinearMafDisplay/configSchema.ts#schemaOptions -->

```ts
{
  /**
   * #baseConfiguration
   */
  baseConfiguration: baseLinearDisplayConfigSchema,
  explicitlyTyped: true,
  misnamed: { rowColor: ['rows.colors', 'rows.color'], axis: 'rows.axis' },
},
```

Where the child and the base declare the same name:

- **A slot merges field by field.** The override states what differs and
  inherits the rest, such as `description`, `advanced`, `contextVariable`,
  `validate` and `model`. Keep `type` in it. To turn a field off, state it:
  `advanced: false`.
- **A nested sub-schema or a constant replaces the base's whole.**
- **The options `actions`, `views`, `extend` and `preProcessSnapshot` compose**,
  base first. The base's members are on `self` in your function, and you
  override one by its name. Your `preProcessSnapshot` receives the snapshot the
  base's returned.
- **`requires`, `refuses`, `retired` and `misnamed`** add to the base's entries.
  Any other option replaces the base's.

Pass the type `ConfigurationSchema()` returned. A `types.late` wrapper, or the
union from `pluginManager.pluggableConfigSchemaType(...)`, typechecks and throws
when the schema is built.

## preProcessSnapshot

`preProcessSnapshot` rewrites config JSON before the schema reads it, which is
how a short form expands. `BedGraphAdapter` above passes `normalizeSnapshot`,
where `expandUriShorthand` turns a bare `uri` into `bedGraphLocation`. For
several locations, `fillLocations(snap, derived)` fills in the ones you derive,
and a location the config writes out wins. `BamAdapter` derives its index name
in the same way, so a config with a `uri` needs neither `bamLocation` nor
`index`:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "my_alignments_track",
  "name": "My Alignments",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "BamAdapter",
    "uri": "https://yourhost/file.bam"
  }
}
```

A track's `preProcessSnapshot` also adds an entry for each display type the
track supports.

## Reading config values

<!-- prettier-ignore -->
| You hold | Read with |
| --- | --- |
| a state model with a `configuration`, such as a track or display | `getConf(self, 'height')` |
| a config node, such as a sub-config you resolved | `readConfObject(conf, 'height')` |
| an entry of `session.tracks` | the entry itself for `trackId` and `type`, and `getConfAssemblyNamesOrNone(entry)` for the assemblies |
| an entry, and you need a slot's default | `hydrateTrackConfig(pluginManager, entry)`, then `readConfObject`. It returns `undefined` for a type no plugin registers |

Both readers take a path array for a nested slot, as
`getConf(self, ['encoding', 'y', 'field'])`. The
[configuration API reference](/docs/api/core-configuration) has the full
signatures.

A display often has a typed `conf` getter, for reading sub-schemas directly:

<!-- include: plugins/marks/src/LinearMarkDisplay/model.ts#chainedViews -->

```ts
.views(self => ({
  /**
   * #getter
   * the config typed off the concrete schema
   */
  get conf(): LinearMarkDisplayConfig {
    return self.configuration
  },
}))
```

An entry of `session.tracks` is the plain object from `config.json`, which
leaves out a slot at its default. `readConfObject` on one is therefore a compile
error, and so is `getConf` ("Property 'configuration' is missing"). The "Create
multi-row track..." menu item reads such entries:

<!-- include: plugins/wiggle/src/CreateMultiWiggleExtension/index.ts#trackConfigEntry -->

```ts
// `tracks` are the selection's track configs, mostly frozen entries
// that omit a slot at its default, so each read supplies the default
assemblyNames: stackAssemblies(tracks, session.assemblyManager)
  .assemblyNames,
adapter: { subadapters: subadaptersOf(tracks) },
```

**Write a slot with [`setConf`](/docs/api/core-configuration#setconf)**, as
`setConf(self, 'height', 200)`. It checks the slot name at compile time when the
schema's type is known. `self.configuration.setSlot('height', 200)` takes any
string and throws at run time on a name the schema does not declare.

## ConfigurationReference

A state model holds its config through `ConfigurationReference`, beside the
`type` literal. This is one argument of the model's `types.compose(...)`:

<!-- include: plugins/marks/src/LinearMarkDisplay/model.ts#configRef -->

```ts
types.model({
  type: types.literal('LinearMarkDisplay'),
  /**
   * #property
   */
  configuration: ConfigurationReference(configSchema),
```

It accepts a config id or a whole config. The schema's `explicitIdentifier`
option sets how an id is resolved: `'trackId'` through the session,
`'displayId'` through the containing track, and anything else as a plain
reference.

**Type the model factory's `configSchema` parameter as your schema's own type.**
`getConf(self, slot)` then checks the slot name and returns its real type. With
`AnyConfigurationSchemaType`, every read is `any`, and no compile error says so.

## Frozen track hydration

JBrowse keeps `config.json` tracks as plain objects, since a config can list
thousands, and builds the config node of a track when it is opened. So
`session.getTrackById(id)` returns a plain object for a track nobody has opened,
and the live node of a sequence track or a connection's track. `getTracksById()`
is deprecated: reading it subscribes the caller to every track.

## Config callbacks (jexl)

A slot accepts a `jexl:` callback when it declares `contextVariable`, the names
of the callback's arguments. The mark display's color declares one on its
`value`:

<!-- include: plugins/marks/src/LinearMarkDisplay/markColorConfigSchema.ts#contextVariableSlot -->

```ts
/**
 * #slot value
 * A CSS color, or a jexl callback over `feature` returning one, for a
 * mark whose color is not a scale. Unset, a mark paints in the default
 * blue, `#0068d1`, and a text mark prints in the page's text color.
 */
value: {
  type: 'maybeColor',
  description: 'CSS color or jexl callback; unset is the default blue',
  contextVariable: ['feature'],
},
```

Pass the arguments as the third argument of `readConfObject` or `getConf`. The
multi-way synteny display reads a gene's UTR color once per feature and keeps
the result:

<!-- include: plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/geneColor.ts#contextVariableRead -->

```ts
// the slot as written, not resolved: a jexl color read without a feature
// evaluates against an empty context and hands back the fallout (adr-066)
const utrConstant =
  utrColor === undefined
    ? fillSet
      ? undefined
      : cssColorToABGR(utrDefaultColor)
    : isJexl(utrColor)
      ? undefined
      : cssColorToABGR(String(utrColor))
const utr = (feature: Feature, fill: PaintedFill) =>
  utrConstant ??
  (utrColor === undefined
    ? fill.packed
    : memo(utrByFeature, feature.id(), () =>
        cssColorToABGR(
          callbackColor(() =>
            readConfObject(conf, ['utrs', 'encoding', 'color', 'value'], {
              feature,
            }),
          ),
        ),
      ))
```

Evaluate a callback once per feature, when the features or the config change.
One evaluated on every frame makes scrolling slow.

:::warning A read without arguments still evaluates the callback

`getConf(self, slot)` with no third argument evaluates a `jexl:` value with
every name `undefined`, and reports no error:

- `get(feature,...)` on the missing feature throws, and the display shows an
  error
- `split(feature.name,...)` returns `''` or `NaN`, which is used as the setting

So choose the read by where the value goes:

- **To `rpcProps()`, a renderer or a worker**, which binds a feature later: read
  it raw, as `self.conf.someSlot`.
- **To a swatch, a menu label or arithmetic**: pass a feature, or test `isJexl`
  and use a fallback.

:::

Callbacks are written in [jexl](https://github.com/TomFrost/Jexl). For example,
a `VariantTrack` can color SNVs green and everything else purple:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "my_variant_track",
  "name": "Variants colored by type",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://yourhost/file.vcf.gz"
  },
  "displayDefaults": {
    "encoding": {
      "color": { "value": "jexl:feature.type=='SNV'?'green':'purple'" }
    }
  }
}
```

- **Your own functions**: a callback can call one your plugin registers with
  `pluginManager.jexl.addFunction`; see
  [](/docs/developer_guides/no_build_plugin). The
  [jexl config guide](/docs/config_guides/jexl) covers the language.
- **A slot with no `contextVariable`** refuses a `jexl:` string, in a config,
  `setSlot`, the config editor and the JSON Schema. Each names the slot.
- **A slot that names a field**, such as a color or facet `field`, has the type
  `featureField`. It takes a field name, a dotted path or a `jexl:` expression,
  and the display evaluates it per feature, so `getConf` returns it as written.

## Configuration internals

A configuration is a tree of models under one root, `root.configuration`. The
leaves are slots and the inner nodes are schemas:

```text
       Schema
    /     |     \
   Slot  Schema  Slot
         |    \
         Slot  Slot
```

A schema can nest a sub-schema as a slot. `BamAdapter` embeds its index config
that way:

<!-- include: plugins/alignments/src/BamAdapter/configSchema.ts#nesting -->

```ts
/**
 * #slot
 * location of the BAM file. Per-base mismatches come from the record's MD
 * tag when it has one, and are otherwise computed against the assembly's
 * reference sequence.
 */
bamLocation: {
  type: 'fileLocation',
  defaultValue: {
    uri: '/path/to/my.bam',
    locationType: 'UriLocation',
  },
},

/**
 * #slot
 * The BAM index location and its kind. The `uri` shorthand derives
 * both, so a config using it states neither.
 */
index: bamIndexSchema(),
```

Read a nested slot with a path array. From inside an adapter that is
`BaseAdapter<CONF>`, the read goes through `this.getConf`:

<!-- include: plugins/alignments/src/BamAdapter/BamAdapter.ts#nestedRead -->

```ts
// a path array reaches into the nested `index` sub-schema; reading
// `getConf('index').indexType` instead would bypass default resolution
const csi = this.getConf(['index', 'indexType']) === 'CSI'
const location = this.getConf(['index', 'location'])
```

Reading a property off the result, as
`readConfObject(config, ['index']).indexType`, skips the slot's default.

## See also

- [](/docs/developer_guides/mst_patterns)
- [](/docs/developer_guides/creating_display)
