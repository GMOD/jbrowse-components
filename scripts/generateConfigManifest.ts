// Emits the config-slot manifest `jbrowse validate` checks against: every
// registered adapter/track/display/connection type and the slots it actually
// declares, read out of the live ConfigurationSchema objects rather than parsed
// out of source. Rides `pnpm autogen`; run directly after editing a
// configSchema.ts:
//
//   node scripts/generateConfigManifest.ts
//
// Emitted as a .ts module rather than a .json file so it compiles and bundles
// with the CLI like any other source — no JSON import attributes, no file to
// copy into dist, nothing to add to package.json `files`.
//
// The heavy half of validation lives here, run once. What ships in the CLI is
// the manifest plus a few hundred lines of plain checking, so `jbrowse validate`
// stays instant and pulls in no plugins.
//
// Why bundle instead of importing directly: the plugins reach .tsx files, which
// node's type stripping refuses, and @jbrowse/core only resolves from a package
// that depends on it. esbuild's stdin+resolveDir gives us both without writing a
// scratch entry file into someone else's package (this is a shared worktree).
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

import esbuild from 'esbuild'

import { configJsonSchema } from '../products/jbrowse-cli/src/commands/validate/configSchema.generated.ts'
import {
  checkOrWriteAll,
  formatMarkdown,
  markdownTableLines,
} from '../website/scripts/check-utils.ts'
import { spliceMarkerBlocks } from '../website/scripts/markerBlocks.ts'
import { migrationTableLines } from './configMigrationTable.ts'

import type { Migration } from './configMigrationTable.ts'

const REPO_ROOT = path.resolve(import.meta.dirname, '..')

// `--plugin <bundle> --out <file>` writes a plugin's manifest instead: the
// types its built ESM bundle (or `--umd-plugin`, its UMD bundle) registers
// beside core's, and the top-level keys its rootConfigurationSchema adds, which
// `jbrowse validate --plugin-manifest` checks a config against. A bundle is a
// path or the https url a config's `plugins` entry names.
const { values: args } = parseArgs({
  options: {
    plugin: { type: 'string', multiple: true, default: [] },
    'umd-plugin': { type: 'string', multiple: true, default: [] },
    out: { type: 'string' },
    check: { type: 'boolean' },
  },
})
const pluginSpecs = [...args.plugin, ...args['umd-plugin']]
const downloads: string[] = []
process.on('exit', () => {
  for (const dir of downloads) {
    rmSync(dir, { recursive: true, force: true })
  }
})
const RELATIVE_IMPORT = /(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+\.js)["']/g

// A hosted ESM build is split into chunks it imports by relative path, so each
// is fetched to the same place beside it.
async function download(url: string) {
  const dir = mkdtempSync(path.join(tmpdir(), 'plugin-bundle-'))
  downloads.push(dir)
  const entry = new URL(url)
  const fetched = new Set<string>()
  async function fetchWithImports(href: string): Promise<void> {
    if (!fetched.has(href)) {
      fetched.add(href)
      const response = await fetch(href)
      if (!response.ok) {
        throw new Error(`${href}: HTTP ${response.status}`)
      }
      const text = await response.text()
      const file = path.join(
        dir,
        path.relative(path.dirname(entry.pathname), new URL(href).pathname),
      )
      mkdirSync(path.dirname(file), { recursive: true })
      writeFileSync(file, text)
      await Promise.all(
        [...text.matchAll(RELATIVE_IMPORT)].flatMap(([, relative]) =>
          relative === undefined
            ? []
            : [fetchWithImports(new URL(relative, href).href)],
        ),
      )
    }
  }
  await fetchWithImports(entry.href)
  return pathToFileURL(path.join(dir, path.basename(entry.pathname))).href
}

const toUrl = async (spec: string) =>
  /^https?:/.test(spec)
    ? download(spec)
    : spec.startsWith('file:')
      ? spec
      : pathToFileURL(path.resolve(spec)).href
const pluginBundles = await Promise.all([
  ...args.plugin.map(async spec => ({ url: await toUrl(spec), umd: false })),
  ...args['umd-plugin'].map(async spec => ({
    url: await toUrl(spec),
    umd: true,
  })),
])
if (pluginBundles.length > 0 && args.out === undefined) {
  throw new Error('--plugin needs --out, the plugin manifest to write')
}
// jbrowse-web's corePlugins is the widest core set that is also plain web —
// desktop's adds Electron-only plugins that would drag the main process in.
const RESOLVE_DIR = path.join(REPO_ROOT, 'products/jbrowse-web')
const OUT = path.join(
  REPO_ROOT,
  'products/jbrowse-cli/src/commands/validate/configManifest.generated.ts',
)
const DISPLAY_TABLE_OUT = path.join(
  REPO_ROOT,
  'website/src/lib/spec-recipe/displayTable.generated.ts',
)
const SCHEMA_OUT = path.join(
  REPO_ROOT,
  'products/jbrowse-cli/src/commands/validate/configSchema.generated.ts',
)
const VERSION = (
  JSON.parse(
    readFileSync(
      path.join(REPO_ROOT, 'products/jbrowse-web/package.json'),
      'utf8',
    ),
  ) as { version: string }
).version
const SCHEMA_URL_PATH = `schema/v${VERSION.split('.')[0]}/config.json`
const SCHEMA_ID = `https://jbrowse.org/jb2/${SCHEMA_URL_PATH}`
const SCHEMA_SITE_OUT = path.join(REPO_ROOT, 'website/static', SCHEMA_URL_PATH)

// Runs inside the bundle, so it can reach the real PluginManager. Everything it
// needs to say has to come back as JSON.
const ENTRY = `
import { readFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'
import PluginManager from '@jbrowse/core/PluginManager'
import { preprocessTrackConfigSnapshot } from '@jbrowse/core/pluggableElementTypes/models'
import { trackDisplayType } from '@jbrowse/core/util/tracks'
import { defaultDisplayIn } from '../../website/src/lib/spec-recipe/displays.ts'
import {
  migrateSessionSnapshot,
  migratedDisplayInstanceKeys,
} from '@jbrowse/product-core'
import {
  LIFTED_DISPLAY_KEYS,
  LIFTED_VIEW_KEYS,
} from '../../packages/synteny-core/src/liftSyntenyViewSettings.ts'
import { JBrowseConfigF } from '@jbrowse/app-core'
import {
  getConfigurationSchemaMetadata,
  getConfigurationSchemaUnion,
  isExpressionList,
  liftRetiredSpellings,
  plotKeysOf,
  shorthandTargets,
} from '@jbrowse/core/configuration'
import assemblyConfigSchemaFactory from '@jbrowse/core/assemblyManager/assemblyConfigSchema'
import { CSS_COLOR_NAMES } from '@jbrowse/core/util/color'
import {
  CHECKED_INTEGRITY,
  ESM_INTEGRITY_MESSAGE,
  UNCHECKED_INTEGRITY_MESSAGE,
} from '@jbrowse/core/pluginDefinitions'
import { EXPRESSION_CHARACTERS } from '@jbrowse/core/util/jexlStrings'
import { FileLocation } from '@jbrowse/core/util/types/mst'
import {
  asArrayType,
  asMapType,
  asModelType,
  getSnapshot,
  isArrayType,
  isFrozenType,
  isIdentifierType,
  isLiteralType,
  isMapType,
  isModelType,
  isReferenceType,
  isType,
  unwrapType,
} from '@jbrowse/mobx-state-tree'
import corePlugins from './src/corePlugins.ts'
import sessionModelFactory from './src/sessionModel/index.ts'
import {
  buildConfigJsonSchema,
  dropsRetiredKey,
  slotLifts,
} from '../../scripts/configJsonSchema.ts'
import { migrationRows } from '../../scripts/configMigrationTable.ts'

// A plugin bundle reads the host's modules off \`JBrowseExports\` at module
// scope, as PluginLoader.installGlobalReExports publishes it in the browser.
const PLUGIN_BUNDLES = __PLUGIN_BUNDLES__
if (PLUGIN_BUNDLES.length > 0) {
  const { default: reExports } = await import('./src/reExports.generated.ts')
  globalThis.JBrowseExports = { ...reExports }
}
// A UMD bundle runs as a classic script and leaves its plugin on the
// \`JBrowsePlugin<name>\` global, which PluginLoader.loadUMDPlugin reads. A
// bundled browser library may look for the page's \`self\` as it loads.
function loadUmdPlugin(url) {
  globalThis.self ??= globalThis
  const before = new Set(Object.keys(globalThis))
  runInThisContext(readFileSync(new URL(url), 'utf8'), { filename: url })
  const name = Object.keys(globalThis).find(
    key => !before.has(key) && key.startsWith('JBrowsePlugin'),
  )
  if (name === undefined) {
    throw new Error(\`\${url} defined no JBrowsePlugin<name> global\`)
  }
  return globalThis[name].default
}
const pluginClasses = await Promise.all(
  PLUGIN_BUNDLES.map(async ({ url, umd }) =>
    umd ? loadUmdPlugin(url) : (await import(url)).default,
  ),
)
const pm = new PluginManager(
  [...corePlugins, ...pluginClasses].map(P => new P()),
)
pm.createPluggableElements()
pm.configure()

// The names core registers alone, so a plugin's manifest keeps only its own.
const corePm = new PluginManager(corePlugins.map(P => new P()))
corePm.createPluggableElements()
const coreTypeNames = Object.fromEntries(
  ['adapter', 'track', 'display', 'text search adapter', 'connection', 'internet account', 'view'].map(
    group => [group, Object.keys(corePm.getElementTypeRecord(group).registeredTypes)],
  ),
)

// Every view and display registers its state model as a LOADER — nothing has
// built one yet — and \`stateModelProps\` below reads the built model's
// properties. Without this the manifest silently loses that key, and
// \`jbrowse validate\` stops being able to tell a config slot written on a
// session node from an MST prop, which is the one thing it reads it for.
await Promise.all([
  ...Object.keys(pm.getElementTypeRecord('display').registeredTypes).map(name =>
    pm.getDisplayType(name).loadStateModel(),
  ),
  ...Object.keys(pm.getElementTypeRecord('view').registeredTypes).map(name =>
    pm.getViewType(name).loadStateModel(),
  ),
])

// A ConfigurationSchema is wrapped in types.optional/late/etc; the model with
// the .properties we want is some number of unwraps down. An array of one
// sub-schema (a display's marks) unwraps through the array's element type,
// so its slots are the element's and the validator checks each entry; an array
// over a union (a track's displays) has no single model and stays opaque.
function modelOf(type) {
  if (!isType(type)) {
    return undefined
  }
  const bare = unwrapType(type)
  const element =
    asArrayType(bare)?.getChildType() ?? asMapType(bare)?.getChildType()
  return asModelType(bare) ?? (element && asModelType(element))
}

// A keyed form (ADR-257) as plain data, its member list, flags and refinements
// copied off the schema's constants, and its field's declared default
function writesOf(writes = 'members') {
  return typeof writes === 'object'
    ? {
        keyedBy: writes.keyedBy,
        keyed: [...writes.keyed],
        ...(writes.emptyChanges ? { emptyChanges: true } : {}),
        ...(writes.valuesChange === false ? { valuesChange: false } : {}),
        ...(writes.refines ? { refines: { ...writes.refines } } : {}),
        ...(writes.unwritten ? { unwritten: writes.unwritten } : {}),
      }
    : writes
}

function slotsOf(type) {
  const model = modelOf(type)
  if (!model?.properties) {
    return undefined
  }
  const meta = getConfigurationSchemaMetadata(model)
  return Object.entries(model.properties).map(([name, prop]) => {
    const sub = isSubSchema(prop)
    const lifts = meta ? slotLifts(meta, name) : {}
    const subMeta = sub
      ? getConfigurationSchemaMetadata(modelOf(prop))
      : undefined
    const subOptions = subMeta?.options
    const targets = subMeta ? shorthandTargets(subMeta) : {}
    const def = meta?.definition[name]
    return {
      name,
      // MST's own name for the slot type. Verbose for unions, but it is the real
      // accepted shape, and truncating it would invent a contract.
      type: prop?.name ?? 'unknown',
      // A sub-schema is an object slot with slots of its own (adapter.index,
      // track.displays[]); the validator recurses into these.
      subSlots: sub ? slotsOf(prop) : undefined,
      // a frozen slot holding an adapter config, or a list where its default
      // is one, which the validator checks as the adapter it names
      holds: def?.holds
        ? def.holds + (Array.isArray(def.defaultValue) ? '[]' : '')
        : undefined,
      // the capability each adapter the slot holds must declare
      capability: def?.capability,
      ...retiredKeysOf(subMeta),
      // the sub-schema by name and how a settings bag writes it, which the
      // config reference states on that schema's page
      schema: subMeta?.name,
      writes:
        subMeta && !prop.name?.endsWith('[]')
          ? writesOf(subOptions.writes)
          : undefined,
      // A list of sub-schemas drawing entries of its own until a config
      // writes some (a display's default plot), which the validator's rules
      // read where the file leaves the slot unwritten.
      defaultEntries: sub ? defaultEntriesOf(prop) : undefined,
      // What the schema lifts on the way in, which the validator applies to a
      // file before its rules read it: a bare string or number into the
      // sub-schema's shorthand slot taking it or a string into a list of one,
      // and numbers carried as strings.
      shorthand: Object.keys(targets).length > 0 ? targets : undefined,
      misnamed: subOptions?.misnamed ? { ...subOptions.misnamed } : undefined,
      // a color object's defaults by field, which the validator's color
      // rules read the object with
      fieldPresets: subOptions?.fieldPresets,
      fieldDefault: subOptions?.fieldPresets
        ? subMeta.definition?.field?.defaultValue || undefined
        : undefined,
      impliedField: subOptions?.impliedField,
      scaleFence: subOptions?.scaleFence,
      liftsString: lifts.string || undefined,
      liftsNumbers: lifts.numbers || undefined,
      liftsUri: lifts.uri || undefined,
      // a predicate list whose display computes jexl: entries; every other
      // one refuses them
      expressions: isExpressionList(def) || undefined,
    }
  })
}

// The keys a schema still lifts, its own retired spellings, and which of them
// land nowhere
function retiredKeysOf(meta) {
  const retired = meta?.options.retired ?? {}
  const declared = new Set(Object.keys(meta?.definition ?? {}))
  const keys = Object.keys(retired).filter(key => !declared.has(key))
  const dropped = keys.filter(key => dropsRetiredKey(retired[key]))
  return {
    legacyKeys: keys.length > 0 ? keys : undefined,
    droppedKeys: dropped.length > 0 ? dropped : undefined,
  }
}

function defaultEntriesOf(prop) {
  const entries = prop?.getDefaultInstanceOrSnapshot?.()
  return Array.isArray(entries) && entries.length > 0 ? entries : undefined
}

function isSubSchema(prop) {
  const model = modelOf(prop)
  return Boolean(model?.properties && model.name?.endsWith('ConfigurationSchema'))
}

// The MST properties of a type's STATE MODEL, which is a different question
// from its config slots and the one a saved session turns on: a session
// snapshot's display node is instantiated by the state model, so a config-slot
// name written there is dropped exactly like a misspelling. Collected for
// displays and for views — the two nodes a session actually carries settings on.
function stateModelPropsOf(stateModel) {
  const model = modelOf(stateModel)
  return model?.properties ? Object.keys(model.properties) : undefined
}

// A view has no config schema, so its accepted keys are its state model's
// properties plus the launch keys its registration publishes — \`assembly\`,
// \`loc\`, \`tracks\` and the rest, which a launcher resolves rather than MST. The
// two together are the COMPLETE set, which is what lets the validator call
// anything else an error rather than a guess.
function collectViews() {
  const out = {}
  for (const name of Object.keys(
    pm.getElementTypeRecord('view').registeredTypes,
  )) {
    let entry
    try {
      entry = pm.getViewType(name)
    } catch {
      continue
    }
    const stateModelProps = stateModelPropsOf(entry.stateModel)
    if (!stateModelProps) {
      continue
    }
    const registration = entry.launchKeys
    const builtTracksAt = builtTracksAtOf(entry)
    out[name] = {
      stateModelProps,
      // A view that registers none takes settings only as declared properties,
      // and the validator says so rather than assuming keys it cannot see.
      launchKeys: registration ? Object.keys(registration.keys).sort() : [],
      ...(registration?.passThrough?.length
        ? { passThrough: [...registration.passThrough].sort() }
        : {}),
      ...(registration?.respelled ? { respelled: registration.respelled } : {}),
      ...(entry.aliases?.length ? { aliases: entry.aliases } : {}),
      ...(builtTracksAt ? { builtTracksAt } : {}),
    }
  }
  return out
}

// Where the view's snapshot preprocessor moves a built track snapshot written
// on its own \`tracks\`, when that is another property: v4.3.0's flat
// synteny layout. Staying on \`tracks\` is a view's current form, and landing
// under \`launch\` hands it to the launcher, which takes recipes only.
const PROBE_TRACK = 'probe-track'

function builtTracksAtOf(entry) {
  let snap
  try {
    snap = modelOf(entry.stateModel)?.applySnapshotPreProcessor({
      type: entry.name,
      tracks: [{ type: 'FeatureTrack', configuration: PROBE_TRACK }],
    })
  } catch {
    return undefined
  }
  const at = arrayHoldingProbe(snap, '')
  return at === undefined || at === 'tracks' || at.startsWith('launch')
    ? undefined
    : at
}

function arrayHoldingProbe(node, at) {
  if (Array.isArray(node)) {
    if (node.some(item => item?.configuration === PROBE_TRACK)) {
      return at
    }
    for (const [i, item] of node.entries()) {
      const found = arrayHoldingProbe(item, \`\${at}[\${i}]\`)
      if (found !== undefined) {
        return found
      }
    }
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      const found = arrayHoldingProbe(value, at ? \`\${at}.\${key}\` : key)
      if (found !== undefined) {
        return found
      }
    }
  }
  return undefined
}

// A snapshot normalizer lets an adapter accept keys its schema never declares —
// the \`uri\` shorthand being the one everybody uses. Those are legal input, so
// the validator must not flag them. An arbitrary normalizer can't be
// enumerated, so probe it instead, with the candidate keys SHORTHAND_PROBES
// supplies (derived from source by the outer script; see collectShorthandProbes).
const SHORTHAND_PROBES = __SHORTHAND_PROBES__

// An adapter's normalizer used to live in either of two places — \`normalizeSnapshot\`
// on the AdapterType, or the ConfigurationSchema's own \`preProcessSnapshot\` — and
// this had to try both, because an adapter wiring only the schema half
// (MultiGenomePAFAdapter, MCScanBlocksAdapter) otherwise reported NO shorthands and
// \`jbrowse validate\` called \`uri\` an unknown slot on the very config their
// #example shows. \`AdapterType.normalizeSnapshot\` now falls back to the schema's
// hook itself, so reading the one property covers both — and the localFiles path,
// which reads the same property, cannot disagree with what this manifest claims.
//
// Note it is the *metadata* the fallback reads, not a \`preProcessSnapshot()\`
// method on the type. Every schema is returned wrapped in \`types.stripDefault\`,
// whose own preprocessor merges the model defaults in, so walking the type chain
// and applying what it finds reports EVERY probe key as a shorthand on EVERY
// adapter — measured: 21 adapters claiming all seven, including ones with no
// preprocessor at all.

// Some shorthands only act as modifiers on another one — \`csi: true\` does
// nothing by itself and rewrites the index location when \`uri\` is also present.
// So each key is probed twice: alone, and alongside \`uri\`.
// AdapterType exposes a \`normalizeSnapshot\` getter that already falls back to
// the schema's own metadata; TextSearchAdapterType has no such getter and its
// schemas carry the preprocessor all the same — TrixTextSearchAdapter's is what
// makes \`{type, uri}\` the documented way to write one. Reading the metadata
// here covers both without giving the second type a getter it has no other use
// for.
function normalizerOf(entry) {
  return (
    entry.normalizeSnapshot ??
    getConfigurationSchemaMetadata(entry.configSchema)?.options
      .preProcessSnapshot
  )
}

function shorthandKeysOf(adapterType) {
  const normalize = normalizerOf(adapterType)
  if (!normalize) {
    return []
  }
  // A normalizer spreads its input into its output, so an unrecognized key
  // still shows up there. Comparing raw outputs would therefore call every key
  // a shorthand. Drop the probe keys first and compare only what normalizing
  // *derived*.
  const run = (snap, omit) => {
    try {
      const out = normalize(snap)
      if (!out) {
        return null
      }
      const rest = { ...out }
      for (const key of omit) {
        delete rest[key]
      }
      return JSON.stringify(rest)
    } catch {
      return null
    }
  }
  const value = key => (key === 'csi' ? true : 'probe')
  const snapOf = keys => {
    const snap = { type: adapterType.name }
    for (const key of keys) {
      snap[key] = value(key)
    }
    return snap
  }
  const uriBaseline = run(snapOf(['uri']), ['uri'])

  const found = SHORTHAND_PROBES.filter(key => {
    const aloneOut = run(snapOf([key]), [key])
    // Understood on its own if normalizing derived anything beyond "type".
    if (aloneOut && Object.keys(JSON.parse(aloneOut)).length > 1) {
      return true
    }
    // Otherwise it may be a modifier — "csi: true" does nothing alone but
    // rewrites the index location when "uri" is present.
    const withUri = run(snapOf(['uri', key]), ['uri', key])
    return Boolean(uriBaseline && withUri && withUri !== uriBaseline)
  })

  // One key at a time is the whole probe, so a normalizer has to expand each of
  // its keys independently to be seen. A fallback retried the leftovers together
  // for the two all-or-nothing MCScan normalizers and accepted every remaining
  // candidate when that fired, which put chromSizes, htsgetBase and nhUri in
  // those adapters' documented shorthand lists. Both expand per key now, the
  // fallback fired for nothing, and it is gone: a normalizer needing several keys
  // at once is a normalizer to narrow, not a case to accept broadly.
  checkShorthandConsumed(adapterType, normalize, snapOf(found))
  return coreTypeNames.adapter.includes(adapterType.name)
    ? found
    : [...new Set([...found, ...undeclaredKeysRead(adapterType, normalize)])]
}

// A plugin's normalizer is a minified bundle the source scan cannot read, and
// a probe value can miss a branch (\`format === 2\`). What it reads off the
// snapshot that no slot declares is the shorthand it takes.
function undeclaredKeysRead(adapterType, normalize) {
  const read = new Set()
  const recording = snap =>
    new Proxy(snap, {
      get(target, key) {
        if (typeof key === 'string') {
          read.add(key)
        }
        return target[key]
      },
      has(target, key) {
        if (typeof key === 'string') {
          read.add(key)
        }
        return key in target
      },
    })
  for (const snap of [
    { type: adapterType.name },
    { type: adapterType.name, uri: 'probe', baseUri: 'probe' },
  ]) {
    try {
      normalize(recording(snap))
    } catch {
      // a normalizer that throws on a bare probe still read what it read
    }
  }
  const declared = new Set(
    (slotsOf(adapterType.configSchema) ?? []).map(slot => slot.name),
  )
  return [...read].filter(key => key !== 'type' && !declared.has(key))
}

// The retired spellings whose lift reads no value and answers no member: the
// config loads and the setting goes nowhere, where every other retired key
// lands in a current slot.
function droppedKeysOf(configSchema) {
  const retired =
    getConfigurationSchemaMetadata(configSchema)?.options.retired ?? {}
  return Object.keys(retired).filter(key => dropsRetiredKey(retired[key]))
}

function liftedKeysOf(configSchema) {
  const retired =
    getConfigurationSchemaMetadata(configSchema)?.options.retired ?? {}
  return Object.keys(retired).filter(key => !dropsRetiredKey(retired[key]))
}

// A probe hands a schema keys it does not declare, each of which a closed one
// names on the console.
function unwarned(probe) {
  const { warn } = console
  console.warn = () => {}
  try {
    return probe()
  } finally {
    console.warn = warn
  }
}

// A closed schema names an undeclared key on the console, so a shorthand key
// its normalizer leaves on the snapshot warns in every config using the
// documented shorthand.
const adapterProblems = []
function checkShorthandConsumed(adapterType, normalize, snap) {
  const meta = getConfigurationSchemaMetadata(adapterType.configSchema)
  const left = meta?.options.closed
    ? Object.keys(normalize(snap) ?? {}).filter(
        key => key !== 'type' && key in snap && !(key in meta.definition),
      )
    : []
  if (left.length) {
    adapterProblems.push(
      \`\${adapterType.name}'s normalizer leaves \${left.join(', ')} on the snapshot\`,
    )
  }
}

// Keys that no current schema declares but that some schema's own
// preProcessSnapshot still lifts into current slots. Written with one of these,
// a config loads correctly — so the validator must not call it an error — but
// it is stale and worth saying so.
//
// Whether a given schema honours a given key cannot be assumed: "renderer" is
// migrated by LinearBasicDisplay and ChordVariantDisplay, and
// silently dropped by LinearWiggleDisplay. So this is only the candidate list;
// legacyKeysOf below asks each schema directly.
//
// The value matters — a migration keyed on a shape ("renderer" being an object
// with lift-able props inside) does nothing for a probe of the wrong type, and
// one landing in a color slot has to be a color, or the slot refuses it and
// the key reads as dropped.
// Extra settings a candidate needs present before its effect is observable at
// all. \`showDescriptions\` alone migrates to showLabels 'auto' — the slot's own
// default, so stripDefault removes it again and the probe sees an unchanged
// snapshot. Only alongside the legacy \`showLabels: false\` does it choose
// between 'none' and 'description'; probed alone it reads as unconsumed.
const LEGACY_COMPANIONS = {
  showDescriptions: { showLabels: false },
}

const PROBE_COLOR = '#123456'

const LEGACY_CANDIDATES = {
  renderer: {
    color1: PROBE_COLOR,
    color: PROBE_COLOR,
    strokeColor: PROBE_COLOR,
  },
  renderers: {
    XYPlotRenderer: { type: 'XYPlotRenderer', color: PROBE_COLOR },
  },
  pileupDisplay: { type: 'LinearPileupDisplay' },
  snpCoverageDisplay: { type: 'LinearSNPCoverageDisplay' },
  defaultRendering: 'probe',
  // above 0, since a 0 kept every variant and lifts to nothing
  minorAlleleFrequencyFilter: 0.05,
  showDescriptions: false,
  color1: PROBE_COLOR,
  color2: PROBE_COLOR,
  color3: PROBE_COLOR,
  outline: PROBE_COLOR,
}

// Asks a schema, by construction, which of the candidates above it actually
// consumes: build the config with and without the key and compare the resulting
// snapshots. Different means the key changed something — it was migrated.
// Identical means MST dropped it on the floor, which is the silent failure this
// whole tool exists to catch, so it stays an error.
//
// This is the same question the validator asks, answered by the real schema
// rather than by a list someone has to remember to update.
function legacyKeysOf(configSchema, declaredSlots) {
  const declared = new Set(declaredSlots.map(slot => slot.name))
  // A schema that DECLARES its retired spellings needs no probe for them: the
  // map is the answer, and a probe could not find a key whose lift the
  // candidate list never thought to try.
  const declaredRetired = Object.keys(
    getConfigurationSchemaMetadata(configSchema)?.options.retired ?? {},
  ).filter(key => !declared.has(key))
  // Most schemas have a required explicitIdentifier (displayId / trackId /
  // ...), and two things go wrong without pinning it:
  // create({}) throws outright, and a schema that DEFAULTS its identifier
  // generates a fresh random one per create — so baseline and probe differ
  // every time and every candidate reads as consumed. Pinning fixes both.
  const pinnedIds = Object.fromEntries(
    declaredSlots
      .filter(slot => /Id$/.test(slot.name))
      .map(slot => [slot.name, 'probe-id']),
  )
  let baseline
  try {
    baseline = JSON.stringify(getSnapshot(configSchema.create({ ...pinnedIds })))
  } catch {
    return declaredRetired
  }
  const candidates = Object.entries(LEGACY_CANDIDATES).filter(
    ([key]) => !declared.has(key) && !declaredRetired.includes(key),
  )
  const snapshotOf = snap => {
    try {
      return JSON.stringify(
        getSnapshot(configSchema.create({ ...pinnedIds, ...snap })),
      )
    } catch {
      // A throw means the key is rejected outright rather than ignored, which
      // is loud enough on its own — not a legacy key.
      return undefined
    }
  }
  const probed = candidates
    .filter(([key, value]) => {
      // Consumed on its own.
      const alone = snapshotOf({ [key]: value })
      if (alone !== undefined && alone !== baseline) {
        return true
      }
      // Otherwise it may only be observable ALONGSIDE another setting, the way
      // \`csi\` is on the shorthand probe above — except the companion here is a
      // declared slot at a legacy VALUE, not another legacy key, so no
      // combination of candidates finds it. LEGACY_COMPANIONS supplies it.
      const companions = LEGACY_COMPANIONS[key]
      if (!companions) {
        return false
      }
      const withKey = snapshotOf({ ...companions, [key]: value })
      const withoutKey = snapshotOf(companions)
      return (
        withKey !== undefined && withoutKey !== undefined && withKey !== withoutKey
      )
    })
    .map(([key]) => key)
  return [...declaredRetired, ...probed]
}

// Values an enum slot no longer spells but that the schema's preProcessSnapshot
// still rewrites — \`showLabels: false\` from before the unified enum, v4's
// \`aggregate: 'avg'\`. Asked of each schema by construction, like the
// keys above: a candidate the migration consumes builds and comes out as
// something else, one it does not throws.
const LEGACY_VALUE_CANDIDATES = [
  true,
  false,
  'reducedRepresentation',
  'collapse',
  'avg',
  'longest',
  'longestCoding',
]

function legacyValuesOf(configSchema, declaredSlots) {
  const definition = getConfigurationSchemaMetadata(configSchema)?.definition
  if (!definition) {
    return {}
  }
  const pinnedIds = Object.fromEntries(
    declaredSlots
      .filter(slot => /Id$/.test(slot.name))
      .map(slot => [slot.name, 'probe-id']),
  )
  const out = {}
  for (const [slot, entry] of Object.entries(definition)) {
    if (
      !entry ||
      typeof entry !== 'object' ||
      !/^(maybe)?[sS]tringEnum$/.test(String(entry.type))
    ) {
      continue
    }
    const accepted = LEGACY_VALUE_CANDIDATES.filter(value => {
      if (entry.model?.is(value)) {
        return false
      }
      try {
        const snap = getSnapshot(
          configSchema.create({ ...pinnedIds, [slot]: value }),
        )
        return snap[slot] !== value
      } catch {
        return false
      }
    })
    if (accepted.length) {
      out[slot] = accepted
    }
  }
  return out
}

// The display types, retired names included, that a track's own preprocessing
// removes from its \`displays\` (a reference sequence track's v4 GC content
// display), and the ones whose \`migrate\` keeps nothing (v4's LD heatmap of a
// variant track), so the entry and every setting in it are never read.
function droppedDisplaysOf(trackType) {
  const emptied = new Set(
    pm
      .getTrackType(trackType)
      .displayTypes.flatMap(d => d.retiredTypes)
      .filter(r => {
        const kept = unwarned(() => r.migrate?.({ type: r.type, height: 1 }))
        return kept && Object.keys(kept).length === 0
      })
      .map(r => r.type),
  )
  return pm
    .getDisplayElements()
    .flatMap(d => [d.name, ...(d.aliases ?? [])])
    .filter(type => {
      if (emptied.has(type)) {
        return true
      }
      try {
        const { displays } = unwarned(() =>
          preprocessTrackConfigSnapshot(pm, {
            type: trackType,
            trackId: 'probe',
            displays: [{ type, displayId: 'probe-display' }],
          }),
        )
        return !displays.some(d => d.displayId === 'probe-display')
      } catch {
        return false
      }
    })
}

// The slot values a display's retired types spelt, which their \`migrate\`
// rewrites and the schema probe above cannot reach. A value the slot still
// accepts is a current spelling, so it is left out.
function retiredTypeValuesOf(entry) {
  const definition =
    getConfigurationSchemaMetadata(entry.configSchema)?.definition ?? {}
  const out = {}
  for (const [slot, values] of (entry.retiredTypes ?? []).flatMap(r =>
    Object.entries(r.values ?? {}),
  )) {
    const model = definition[slot]?.model
    const legacy = values.filter(value => model && !model.is(value))
    if (legacy.length) {
      out[slot] = [...new Set([...(out[slot] ?? []), ...legacy])]
    }
  }
  return out
}

// The keys a retired type's \`migrate\` reads off an entry that the successor
// does not declare, \`renderer\` on the v4 arc displays say. Each is a legacy
// key of the successor; one whose value the result carries nowhere is dropped.
function retiredTypeKeysOf(entry, slots) {
  const declared = new Set(slots.map(slot => slot.name))
  const legacy = new Set()
  const dropped = new Set()
  for (const { type, migrate } of entry.retiredTypes ?? []) {
    if (!migrate) {
      continue
    }
    const read = new Set()
    const probe = new Proxy(
      { type },
      {
        get(target, key) {
          if (typeof key === 'string') {
            read.add(key)
          }
          return Reflect.get(target, key)
        },
      },
    )
    unwarned(() => migrate(probe))
    const consumed = [...read].filter(
      key => key !== 'type' && !declared.has(key),
    )
    for (const key of consumed) {
      const sentinel = { probe: key }
      const out = JSON.stringify(migrate({ type, [key]: sentinel }))
      legacy.add(key)
      if (!out.includes(JSON.stringify(sentinel))) {
        dropped.add(key)
      }
    }
  }
  return { legacy: [...legacy], dropped: [...dropped] }
}

// The words a reader writes in place of one of the entry's own slots, as
// plain data
function misnamedOf(configSchema) {
  const misnamed = getConfigurationSchemaMetadata(configSchema)?.options.misnamed
  return misnamed ? { misnamed: { ...misnamed } } : {}
}

function collect(group, getType) {
  const record = pm.getElementTypeRecord(group)
  const out = {}
  for (const name of Object.keys(record.registeredTypes)) {
    let entry
    try {
      entry = getType(name)
    } catch {
      continue
    }
    if (!entry?.configSchema) {
      continue
    }
    const slots = slotsOf(entry.configSchema)
    if (!slots) {
      continue
    }
    // core's own rule; a plugin's adapter may leave its schema open
    if (
      group === 'adapter' &&
      coreTypeNames.adapter.includes(name) &&
      !getConfigurationSchemaMetadata(entry.configSchema)?.options.closed
    ) {
      adapterProblems.push(\`\${name}'s config schema is not closed\`)
    }
    const retiredKeys =
      group === 'display'
        ? retiredTypeKeysOf(entry, slots)
        : { legacy: [], dropped: [] }
    const legacyKeys = [
      ...new Set([
        ...unwarned(() => legacyKeysOf(entry.configSchema, slots)),
        ...retiredKeys.legacy,
        // display state v4 also read off a config entry, which
        // migrateRetiredDisplays lifts
        ...(group === 'display' ? (entry.retiredState?.keys ?? []) : []).filter(
          key => !slots.some(slot => slot.name === key),
        ),
      ]),
    ]
    // a retired type dropping a key its successor lifts (LinearSNPCoverageDisplay's
    // bin-hover mouseover) leaves the successor's own spelling working
    const lifted = new Set(liftedKeysOf(entry.configSchema))
    const droppedKeys = [
      ...new Set([
        ...droppedKeysOf(entry.configSchema),
        ...retiredKeys.dropped.filter(key => !lifted.has(key)),
      ]),
    ]
    const probed = unwarned(() => legacyValuesOf(entry.configSchema, slots))
    const retiredValues = group === 'display' ? retiredTypeValuesOf(entry) : {}
    const droppedDisplays = group === 'track' ? droppedDisplaysOf(name) : []
    const legacyValues = Object.fromEntries(
      [...new Set([...Object.keys(probed), ...Object.keys(retiredValues)])].map(
        slot => [
          slot,
          [...new Set([...(probed[slot] ?? []), ...(retiredValues[slot] ?? [])])],
        ],
      ),
    )
    out[name] = {
      slots,
      ...(legacyKeys.length ? { legacyKeys } : {}),
      ...(droppedKeys.length ? { droppedKeys } : {}),
      ...(Object.keys(legacyValues).length ? { legacyValues } : {}),
      ...misnamedOf(entry.configSchema),
      ...(['adapter', 'text search adapter', 'connection'].includes(group)
        ? { shorthandKeys: shorthandKeysOf(entry) }
        : {}),
      // what an adapter declares it does, which a slot's capability asks of it
      ...(group === 'adapter' && entry.adapterCapabilities.length
        ? { capabilities: entry.adapterCapabilities }
        : {}),
      // Old type names a DisplayType still answers to, from its
      // retiredTypes, or an AdapterType, from its aliases. The config loads
      // one as its successor, so a config using one is fully supported, not
      // stale, and must not be flagged.
      ...(entry.aliases?.length ? { aliases: entry.aliases } : {}),
      // Which displays a track offers. The validator needs these to check the
      // keys inside a track's displayDefaults shorthand, which route to
      // whichever of these display types declares each slot.
      ...(group === 'track'
        ? { displayTypes: (entry.displayTypes ?? []).map(d => d.name) }
        : {}),
      ...(droppedDisplays.length ? { droppedDisplays } : {}),
      // What a display node in a saved session may carry.
      ...(group === 'display'
        ? { stateModelProps: stateModelPropsOf(entry.stateModel) }
        : {}),
    }
  }
  return out
}

const assemblyConfigSchema = assemblyConfigSchemaFactory(pm)
const configModel = JBrowseConfigF({ pluginManager: pm, assemblyConfigSchema })

const manifest = {
  adapters: collect('adapter', n => pm.getAdapterType(n)),
  tracks: collect('track', n => pm.getTrackType(n)),
  displays: collect('display', n => pm.getDisplayType(n)),
  textSearchAdapters: collect('text search adapter', n => pm.getTextSearchAdapterType(n)),
  connections: collect('connection', n => pm.getConnectionType(n)),
  internetAccounts: collect('internet account', n => pm.getInternetAccountType(n)),
  views: collectViews(),
  // The root \`configuration\`, which is one schema rather than a registry
  configuration: {
    RootConfiguration: {
      slots: slotsOf(configModel.properties.configuration),
      ...retiredKeysOf(
        getConfigurationSchemaMetadata(configModel.properties.configuration),
      ),
    },
  },
  // Legacy display-instance keys the session migration still lifts into the
  // config, keyed by display type ('*' = any), read off the DisplayTypes the
  // migration reads, so the two cannot disagree about what is stale versus dead.
  // The synteny displays' v4.3.0 color, opacity and length filter move onto
  // the view instead, read off the view's own lift.
  migratedDisplayKeys: (() => {
    const migrated = migratedDisplayInstanceKeys(pm)
    return Object.fromEntries(
      [
        ...new Set([
          ...Object.keys(migrated),
          ...Object.keys(LIFTED_DISPLAY_KEYS),
        ]),
      ].map(type => [
        type,
        [...(migrated[type] ?? []), ...(LIFTED_DISPLAY_KEYS[type] ?? [])].sort(),
      ]),
    )
  })(),
}

// Every registered element of a group whose type resolves, with the built
// state model where one exists (loadStateModel ran above).
function elements(group, getType) {
  return Object.keys(pm.getElementTypeRecord(group).registeredTypes).flatMap(
    name => {
      try {
        return [getType(name)]
      } catch {
        return []
      }
    },
  )
}

const viewTypes = elements('view', n => pm.getViewType(n))
const migration = migrationRows({
  groups: {
    adapters: elements('adapter', n => pm.getAdapterType(n)),
    tracks: elements('track', n => pm.getTrackType(n)),
    displays: elements('display', n => pm.getDisplayType(n)),
    textSearchAdapters: elements('text search adapter', n =>
      pm.getTextSearchAdapterType(n),
    ),
    connections: elements('connection', n => pm.getConnectionType(n)),
    internetAccounts: elements('internet account', n =>
      pm.getInternetAccountType(n),
    ),
    configuration: [
      {
        name: 'configuration',
        configSchema: configModel.properties.configuration,
      },
    ],
  },
  views: viewTypes,
  manifest,
  metadataOf: getConfigurationSchemaMetadata,
  liftRetiredSpellings,
  preProcessorOf: stateModel => {
    const model = modelOf(stateModel)
    return model && (snap => model.applySnapshotPreProcessor(snap))
  },
  syntenyDisplayKeys: LIFTED_DISPLAY_KEYS,
  syntenyViewKeys: LIFTED_VIEW_KEYS,
  migrateSession: session => migrateSessionSnapshot(session, pm),
  everyDisplaySessionKeys: manifest.migratedDisplayKeys['*'],
  candidates: LEGACY_CANDIDATES,
})

// Where each legacy key lands, for the config pages and \`jbrowse validate\`: a
// lift onto a slot the schema does not declare lands nowhere. A key only a
// retired display type wrote is its successor's, which \`on\` names.
for (const [group, types] of Object.entries(manifest)) {
  for (const [name, entry] of Object.entries(types)) {
    const moved = {}
    // a key of the display's old state lands where a session's does
    const stateKeys =
      group === 'displays'
        ? (pm.getDisplayType(name).retiredState?.keys ?? [])
        : []
    for (const key of entry.legacyKeys ?? []) {
      const rows = migration.rows.filter(
        r =>
          r.group === group &&
          r.key === key &&
          r.kind === 'key' &&
          (!r.session || stateKeys.includes(key)) &&
          (r.on ? r.on === name : r.owners.includes(name)),
      )
      const lands = [...new Set(rows.flatMap(r => r.lands))].sort()
      if (!entry.droppedKeys?.includes(key)) {
        if (lands.length) {
          moved[key] = lands
        } else if (rows.length) {
          entry.droppedKeys = [...(entry.droppedKeys ?? []), key]
        }
      }
    }
    if (Object.keys(moved).length) {
      entry.movedKeys = moved
    }
  }
}

const schema = buildConfigJsonSchema({
  schemaId: __SCHEMA_ID__,
  version: __VERSION__,
  elements: {
    adapters: elements('adapter', n => pm.getAdapterType(n)),
    tracks: elements('track', n => pm.getTrackType(n)),
    displays: elements('display', n => pm.getDisplayType(n)),
    textSearchAdapters: elements('text search adapter', n =>
      pm.getTextSearchAdapterType(n),
    ),
    connections: elements('connection', n => pm.getConnectionType(n)),
    internetAccounts: elements('internet account', n =>
      pm.getInternetAccountType(n),
    ),
    views: elements('view', n => pm.getViewType(n)),
  },
  metadataOf: getConfigurationSchemaMetadata,
  unionOf: getConfigurationSchemaUnion,
  shorthandTargetsOf: shorthandTargets,
  cssColorNames: CSS_COLOR_NAMES,
  expressionCharacters: EXPRESSION_CHARACTERS.source,
  pluginIntegrity: {
    checked: CHECKED_INTEGRITY.source,
    unchecked: UNCHECKED_INTEGRITY_MESSAGE,
    esm: ESM_INTEGRITY_MESSAGE,
  },
  isType,
  isArrayType,
  isMapType,
  isModelType,
  isLiteralType,
  isFrozenType,
  isIdentifierType,
  isReferenceType,
  fileLocation: FileLocation,
  assemblySchema: assemblyConfigSchema,
  rootConfigSchema: configModel.properties.configuration,
  configModel,
  sessionModel: sessionModelFactory({ pluginManager: pm, assemblyConfigSchema }),
  migratedDisplayKeys: manifest.migratedDisplayKeys,
  legacyKeysOf: (group, name) => groupOf(group)[name]?.legacyKeys ?? [],
  droppedKeysOf: (group, name) => groupOf(group)[name]?.droppedKeys ?? [],
  legacyValuesOf: (group, name) => groupOf(group)[name]?.legacyValues ?? {},
  shorthandKeysOf: (group, name) => groupOf(group)[name]?.shorthandKeys ?? [],
  droppedDisplaysOf: name => manifest.tracks[name]?.droppedDisplays ?? [],
})

function groupOf(group) {
  return {
    adapter: manifest.adapters,
    track: manifest.tracks,
    display: manifest.displays,
    'text search adapter': manifest.textSearchAdapters,
    connection: manifest.connections,
    'internet account': manifest.internetAccounts,
  }[group]
}

if (adapterProblems.length) {
  throw new Error(
    \`An adapter's schema is closed and its normalizer strips the shorthand keys it consumed:\\n  \${adapterProblems.join('\\n  ')}\`,
  )
}

// What "Edit plot..." edits on each display, which its user guide lists.
const plotSettings = elements('display', n => pm.getDisplayType(n)).flatMap(
  d => {
    const keys = plotKeysOf(d.configSchema)
    return keys.length
      ? [{ name: d.name, displayName: d.displayName ?? d.name, keys }]
      : []
  },
)

const viewNameOfModel = new Map(viewTypes.map(v => [modelOf(v.stateModel), v.name]))
const displayTable = {
  tracks: Object.fromEntries(
    elements('track', n => pm.getTrackType(n)).map(t => [
      t.name,
      t.displayTypes.map(d => ({
        name: d.name,
        adapterCapabilities: [...d.adapterCapabilities],
      })),
    ]),
  ),
  adapters: Object.fromEntries(
    elements('adapter', n => pm.getAdapterType(n)).map(a => [
      a.name,
      [...a.adapterCapabilities],
    ]),
  ),
  displayAliases: Object.fromEntries(
    pm
      .getDisplayElements()
      .flatMap(d =>
        (d.aliases ?? [])
          .filter(alias => !pm.displayTypes.has(alias))
          .map(alias => [alias, d.name]),
      ),
  ),
  views: Object.fromEntries(
    viewTypes.map(v => {
      const rows = modelOf(v.stateModel)?.properties?.views
      const rowType = rows ? viewNameOfModel.get(modelOf(rows)) : undefined
      return [
        v.name,
        {
          displays: v.displayTypes.map(d => ({ name: d.name, viewType: d.viewType })),
          ...(rowType ? { rowType } : {}),
        },
      ]
    }),
  ),
}

// The table answers without running the Core-preProcessTrackConfig handlers,
// so check it against the app's own answer for every track this repo serves.
const displayTableMismatches = []
for (const file of __LOCAL_CONFIGS__) {
  let config
  try {
    config = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    continue
  }
  const tracks = [
    ...(Array.isArray(config?.tracks) ? config.tracks : []),
    ...(Array.isArray(config?.assemblies) ? config.assemblies : []).map(
      a => a?.sequence,
    ),
  ]
  for (const track of tracks) {
    const type = track?.type
    const adapterType = track?.adapter?.type
    if (typeof type !== 'string' || typeof adapterType !== 'string') {
      continue
    }
    const info = {
      type,
      adapterType,
      declaredDisplayTypes: (Array.isArray(track.displays) ? track.displays : [])
        .map(d => d?.type)
        .filter(t => typeof t === 'string'),
    }
    for (const viewType of Object.keys(displayTable.views)) {
      const fromTable = defaultDisplayIn(displayTable, info, viewType)
      if (fromTable === undefined) {
        continue
      }
      let fromApp
      try {
        fromApp = unwarned(() =>
          trackDisplayType(
            pm,
            getSnapshot(
              pm
                .getTrackType(type)
                .configSchema.create(
                  { ...track, assemblyNames: track.assemblyNames ?? ['any'] },
                  { pluginManager: pm },
                ),
            ),
            viewType,
          ),
        )
      } catch {
        continue
      }
      if (fromApp !== fromTable) {
        displayTableMismatches.push(
          \`\${file} \${track.trackId} in \${viewType}: the app opens \${fromApp}, the table says \${fromTable}\`,
        )
      }
    }
  }
}
if (displayTableMismatches.length) {
  throw new Error(
    \`The display table disagrees with the app:\\n  \${displayTableMismatches.join('\\n  ')}\`,
  )
}

console.log(
  JSON.stringify({
    manifest,
    schema,
    plotSettings,
    displayTable,
    migration,
    coreTypeNames,
  }),
)
`

// Every key an ADAPTER's snapshot normalizer reads, which is the candidate set
// the probe inside the bundle tries against each adapter. Derived rather than
// hand-listed: the list used to be a literal with a comment telling the next
// person to re-run this grep, and it went stale exactly as the comment feared —
// `nhUri` (MafTabixAdapter's Newick sidecar, used by our own documented ce11
// example) was missing, so `jbrowse validate` called it an unknown slot.
//
// Scoped to what an ADAPTER config schema can reach, on two counts:
//   - `configSchema*.ts` plus the files it imports: its own `util/` helper (where
//     the maf adapters share their normalizer) and, through core's configuration
//     barrel, the shared shorthand it names. `csi` is read only in
//     `tabixShorthand.ts`, so only the barrel hop keeps `csi` a candidate at all
//     once BAM's index derivation moved there.
//   - `#config <Name>Adapter` only. Track, display and assembly schemas run
//     normalizers too, for legacy-key migrations (`color`, `labels`, `renderer`,
//     …) and their own shorthands (`trackId`, `sequence`), and those are not
//     adapter shorthands. Reachability excludes them: no adapter schema imports
//     `expandTrackConfigShorthand` or `expandAssemblyConfigShorthand`.
//
// Keep the trailing [a-zA-Z0-9]* in the patterns — without it the match stops at
// the first digit and bed1/bed2 read as a nonexistent "bed".
//
// Both spellings of a read, because a normalizer may use either and the
// difference is undetectable downstream: destructuring `{ uri, bed1, bed2 }`
// dropped bed1/bed2 from this list and had `jbrowse validate` call them unknown
// slots on the config the MCScan tutorial hands the reader.
function keysRead(source: string) {
  const keys: string[] = []
  for (const m of source.matchAll(/\bsnap\.([a-zA-Z][a-zA-Z0-9]*)/g)) {
    keys.push(m[1]!)
  }
  for (const m of source.matchAll(/\{([^{}]*)\}\s*=\s*snap\b/g)) {
    for (const part of m[1]!.split(',')) {
      // `a: b` renames and `...rest` gathers, so the snapshot's own key is the
      // part before any colon
      const name = part.split(':')[0]!.trim()
      if (/^[a-zA-Z][a-zA-Z0-9]*$/.test(name)) {
        keys.push(name)
      }
    }
  }
  return keys
}

const CORE_CONFIGURATION = path.join(
  REPO_ROOT,
  'packages/core/src/configuration/index.ts',
)

/**
 * The sources an adapter config schema's normalizer can be written across: the
 * schema itself, the files it imports by relative path, and the shared shorthand
 * modules behind core's configuration barrel. One hop each way, which is as far
 * as a normalizer has ever been split. A file carrying its own `#config` tag is
 * a sub-schema the adapter's holds, whose keys are its entries' and not the
 * adapter's, so it is left out.
 */
function reachableFrom(file: string, text: string) {
  const relative = (from: string, source: string) =>
    [...source.matchAll(/from '(\.[^']+\.ts)'/g)]
      .map(m => path.resolve(path.dirname(from), m[1]!))
      .filter(f => existsSync(f))
  const barrel = (source: string) => {
    const named = [
      ...source.matchAll(
        /import \{([^}]*)\} from '(?:@jbrowse\/core\/configuration|[^']*\/configuration\/index\.ts)'/g,
      ),
    ].flatMap(m => m[1]!.split(',').map(s => s.trim()))
    if (named.length === 0 || !existsSync(CORE_CONFIGURATION)) {
      return []
    }
    const index = readFileSync(CORE_CONFIGURATION, 'utf8')
    return [...index.matchAll(/export \{([^}]*)\} from '(\.[^']+\.ts)'/g)]
      .filter(m =>
        m[1]!
          .split(',')
          .map(s => s.trim())
          .some(name => named.includes(name)),
      )
      .map(m => path.resolve(path.dirname(CORE_CONFIGURATION), m[2]!))
      .filter(f => existsSync(f))
  }
  const isSubSchema = (source: string) => /^\s*\*\s*#config\s+\w/m.test(source)
  const seen = new Set([file])
  const sources = [text]
  for (const dep of [...relative(file, text), ...barrel(text)]) {
    if (!seen.has(dep)) {
      seen.add(dep)
      const depText = readFileSync(dep, 'utf8')
      if (!isSubSchema(depText)) {
        sources.push(depText)
        for (const inner of relative(dep, depText)) {
          if (!seen.has(inner)) {
            seen.add(inner)
            const innerText = readFileSync(inner, 'utf8')
            if (!isSubSchema(innerText)) {
              sources.push(innerText)
            }
          }
        }
      }
    }
  }
  return sources
}

function collectShorthandProbes() {
  const files: string[] = []
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name)
      if (e.isDirectory()) {
        if (!['node_modules', 'dist', 'esm', 'cjs', 'build'].includes(e.name)) {
          walk(full)
        }
      } else if (
        /^configSchema.*\.ts$/.test(e.name) &&
        !e.name.includes('.test.')
      ) {
        files.push(full)
      }
    }
  }
  for (const group of ['plugins', 'packages']) {
    walk(path.join(REPO_ROOT, group))
  }
  const keys = new Set<string>()
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    if (!/^\s*\*\s*#config\s+\w*Adapter\b/m.test(text)) {
      continue
    }
    for (const source of reachableFrom(file, text)) {
      for (const key of keysRead(source)) {
        keys.add(key)
      }
    }
  }
  // `type` is on every snapshot and is what the probe holds constant, so it is
  // never a shorthand; dropping it here keeps it out of the leftovers retry.
  keys.delete('type')
  // `index`, `indexType` and `location` are declared slots a helper READS to see
  // what the config already asked for, not keys it accepts. Probing one reports
  // it as a shorthand on the adapter that declares it: true, and noise in the
  // docs built off this.
  for (const declared of ['index', 'indexType', 'location']) {
    keys.delete(declared)
  }
  // One sentinel per source the scan has to reach: `uri` the adapter schemas,
  // `csi` the shared shorthand behind core's barrel, `bed1` a plugin-local
  // helper. Three keys have gone missing here — `nhUri` from the hand-listed
  // literal this scan replaced, `csi` when BAM's index derivation moved to a
  // shared helper, `bed1` when a normalizer destructured its snapshot — and each
  // time `jbrowse validate` called a documented key an unknown slot.
  for (const key of ['uri', 'csi', 'bed1']) {
    if (!keys.has(key)) {
      throw new Error(
        `collectShorthandProbes found no \`${key}\` — the scan is not reaching the adapter schemas or a normalizer they import`,
      )
    }
  }
  // `uri` and its `baseUri` companion first, the rest alphabetical. Probe order
  // is the order each adapter's `shorthandKeys` comes out in, so a stable one
  // that leads with the common pair keeps the manifest diff to real changes
  // rather than churning every adapter whenever a key is added.
  const lead = ['uri', 'baseUri'].filter(k => keys.has(k))
  for (const k of lead) {
    keys.delete(k)
  }
  return [...lead, ...[...keys].sort()]
}

// Every config the repo serves, which the display table is checked against.
function localConfigs() {
  return ['test_data', 'demos'].flatMap(top =>
    readdirSync(path.join(REPO_ROOT, top), { recursive: true })
      .map(rel => path.join(REPO_ROOT, top, String(rel)))
      .filter(file => {
        if (!file.endsWith('.json')) {
          return false
        }
        try {
          return (
            statSync(file).size < 5_000_000 &&
            readFileSync(file, 'utf8').includes('"tracks"')
          )
        } catch {
          return false
        }
      }),
  )
}

const dir = mkdtempSync(path.join(tmpdir(), 'jbrowse-schema-'))
// jbrowse-web's session model imports permanentPlugins.ts, which reads the page
// URL and localStorage at module load; the schema wants the model's properties
// only, so the bundle gets a stub in its place.
const permanentPluginsStub = path.join(dir, 'permanentPlugins.ts')
writeFileSync(
  permanentPluginsStub,
  [
    'readPermanentPlugins',
    'permanentPluginSafeMode',
    'permanentPluginSafeModeSuspects',
    'addPermanentPlugin',
    'removePermanentPlugin',
    'setPermanentPluginDisabled',
    'onPermanentPluginsChanged',
    'reloadWithPermanentPlugins',
    'reloadInSafeMode',
    'getPermanentPlugins',
    'markPermanentPluginLoadFinished',
  ]
    .map(name => `export const ${name} = () => []`)
    .join('\n'),
)

const built = await esbuild.build({
  plugins: [
    {
      name: 'stub-permanent-plugins',
      setup(build) {
        build.onResolve({ filter: /permanentPlugins\.ts$/ }, () => ({
          path: permanentPluginsStub,
        }))
      },
    },
  ],
  stdin: {
    contents: ENTRY.replace('__SHORTHAND_PROBES__', () =>
      JSON.stringify(collectShorthandProbes()),
    )
      .replace('__LOCAL_CONFIGS__', () =>
        JSON.stringify(pluginBundles.length > 0 ? [] : localConfigs()),
      )
      .replace('__PLUGIN_BUNDLES__', () => JSON.stringify(pluginBundles))
      .replace('__SCHEMA_ID__', JSON.stringify(SCHEMA_ID))
      .replace('__VERSION__', JSON.stringify(VERSION)),
    resolveDir: RESOLVE_DIR,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  logLevel: 'error',
  // Plugins import stylesheets for their React components; nothing we read
  // touches them, and node has no CSS loader.
  loader: { '.css': 'empty' },
})

const bundlePath = path.join(dir, 'introspect.mjs')
const bundle = built.outputFiles[0]
if (!bundle) {
  throw new Error('esbuild produced no output for the introspection bundle')
}
writeFileSync(bundlePath, bundle.text)

// The bundle prints one JSON line. Import it and capture that, rather than
// spawning: a child process would just add a serialization hop.
//
// The bundle is ~14MB (it carries every core plugin), so the temp dir has to go
// afterwards — this runs on every `pnpm autogen`, and leaving it behind put 21
// copies in /tmp over one afternoon of iterating. try/finally, so a bundle that
// throws on import doesn't leak one either.
const originalLog = console.log
let payload = ''
// jbrowse-web's session model imports permanentPlugins.ts, which reads the
// page URL at module load; nothing else in the bundle touches the window.
try {
  console.log = (...args: unknown[]) => {
    payload += args.join(' ')
  }
  await import(pathToFileURL(bundlePath).href)
} finally {
  console.log = originalLog
  rmSync(dir, { recursive: true, force: true })
}

const {
  manifest: schema,
  schema: jsonSchema,
  plotSettings,
  displayTable,
  migration,
  coreTypeNames,
} = JSON.parse(payload) as {
  manifest: Record<string, any>
  schema: Record<string, unknown>
  plotSettings: { name: string; displayName: string; keys: string[] }[]
  displayTable: Record<string, unknown>
  migration: Migration
  coreTypeNames: Record<string, string[]>
}

// Each manifest group beside the element group its names come from.
const PLUGIN_MANIFEST_GROUPS = {
  adapters: 'adapter',
  tracks: 'track',
  displays: 'display',
  textSearchAdapters: 'text search adapter',
  connections: 'connection',
  internetAccounts: 'internet account',
  views: 'view',
} as const

function entriesOf(value: unknown) {
  return typeof value === 'object' && value !== null
    ? Object.entries(value)
    : []
}

function writePluginManifest(out: string) {
  const groups = Object.entries(PLUGIN_MANIFEST_GROUPS).map(
    ([group, elementGroup]) => {
      const core = new Set(coreTypeNames[elementGroup])
      return [
        group,
        Object.fromEntries(
          Object.entries(schema[group] as Record<string, unknown>).filter(
            ([name]) => !core.has(name),
          ),
        ),
      ] as const
    },
  )
  // The definitions the plugin adds, or changes by joining a union core
  // declares: everything a validator needs beside core's own schema.
  const coreDefs = configJsonSchema.$defs as Record<string, unknown>
  const pluginDefs = Object.fromEntries(
    Object.entries(jsonSchema.$defs as Record<string, unknown>).filter(
      ([name, definition]) =>
        JSON.stringify(definition) !== JSON.stringify(coreDefs[name]),
    ),
  )
  const coreRootKeys = new Set(
    entriesOf(configJsonSchema.properties).map(([key]) => key),
  )
  const pluginProperties = Object.fromEntries(
    entriesOf(jsonSchema.properties).filter(([key]) => !coreRootKeys.has(key)),
  )
  writeFileSync(
    out,
    `${JSON.stringify(
      {
        plugins: pluginSpecs,
        jbrowse: VERSION,
        ...Object.fromEntries(groups),
        schema: { properties: pluginProperties, $defs: pluginDefs },
      },
      null,
      2,
    )}\n`,
  )
  const counts = groups
    .map(([group, types]) => `${Object.keys(types).length} ${group}`)
    .join(', ')
  console.log(`${out}: ${counts}`)
}

function writeCoreArtifacts() {
  const EDIT_PLOT_GUIDE = path.join(
    REPO_ROOT,
    'website/docs/user_guides/edit_plot.md',
  )
  const editPlotGuide = formatMarkdown(
    spliceMarkerBlocks({
      text: readFileSync(EDIT_PLOT_GUIDE, 'utf8'),
      file: EDIT_PLOT_GUIDE,
      name: 'PLOT_SETTINGS',
      render: () =>
        markdownTableLines(
          ['Display', 'Settings'],
          plotSettings
            .toSorted((a, b) =>
              a.displayName.localeCompare(b.displayName, 'en'),
            )
            .map(({ name, displayName, keys }) => [
              `${displayName} (\`${name}\`)`,
              keys.map(key => `\`${key}\``).join(', '),
            ]),
        ).join('\n'),
    }),
    EDIT_PLOT_GUIDE,
  )
  const MIGRATION_GUIDE = path.join(
    REPO_ROOT,
    'website/docs/config_guides/v4_config_migration.md',
  )
  const migrationGuide = formatMarkdown(
    spliceMarkerBlocks({
      text: readFileSync(MIGRATION_GUIDE, 'utf8'),
      file: MIGRATION_GUIDE,
      name: 'V4_CONFIG_MIGRATION',
      render: () =>
        [
          '<!-- prettier-ignore -->',
          ...markdownTableLines(
            ['Type', 'v4.3.0 key', 'v5'],
            migrationTableLines(migration),
          ),
        ].join('\n'),
    }),
    MIGRATION_GUIDE,
  )
  const manifest = [
    '// Generated by scripts/generateConfigManifest.ts — do not edit by hand.',
    '// Regenerate with `pnpm autogen` after changing any configSchema.ts.',
    "import type { ConfigManifest } from './types.ts'",
    '',
    `export const configManifest: ConfigManifest = ${JSON.stringify(schema, null, 2)}`,
    '',
  ].join('\n')

  checkOrWriteAll(
    [
      { path: OUT, content: manifest, label: path.relative(REPO_ROOT, OUT) },
      {
        path: SCHEMA_OUT,
        // A template literal rather than an object literal: the schema's `then`
        // keys read as thenables to the linter, and V8 parses JSON faster than
        // a literal of this size anyway.
        content: [
          '// Generated by scripts/generateConfigManifest.ts — do not edit by hand.',
          '// Regenerate with `pnpm autogen` after changing any configSchema.ts.',
          'export const configJsonSchema: Record<string, unknown> = JSON.parse(`',
          JSON.stringify(jsonSchema, null, 2)
            .replaceAll('\\', '\\\\')
            .replaceAll('`', '\\`')
            .replaceAll('${', '\\${'),
          '`)',
          '',
        ].join('\n'),
        label: path.relative(REPO_ROOT, SCHEMA_OUT),
      },
      {
        path: DISPLAY_TABLE_OUT,
        content: [
          '// Generated by scripts/generateConfigManifest.ts — do not edit by hand.',
          '// Regenerate with `pnpm autogen`.',
          "import type { DisplayTable } from './displays.ts'",
          '',
          `export const displayTable: DisplayTable = ${JSON.stringify(displayTable, null, 2)}`,
          '',
        ].join('\n'),
        label: path.relative(REPO_ROOT, DISPLAY_TABLE_OUT),
      },
      {
        path: EDIT_PLOT_GUIDE,
        content: editPlotGuide,
        label: path.relative(REPO_ROOT, EDIT_PLOT_GUIDE),
      },
      {
        path: MIGRATION_GUIDE,
        content: migrationGuide,
        label: path.relative(REPO_ROOT, MIGRATION_GUIDE),
      },
      {
        path: SCHEMA_SITE_OUT,
        content: formatMarkdown(
          JSON.stringify(jsonSchema, null, 2),
          SCHEMA_SITE_OUT,
        ),
        label: path.relative(REPO_ROOT, SCHEMA_SITE_OUT),
      },
    ],
    'run `pnpm autogen`',
  )

  // Type groups only — `migratedDisplayKeys` is a lookup table, not a set of
  // registered types, and counting its keys reads as "2 migrated display keys".
  const TYPE_GROUPS = new Set([
    'adapters',
    'tracks',
    'displays',
    'textSearchAdapters',
    'connections',
    'views',
  ])
  const counts = Object.entries(schema)
    .filter(([group]) => TYPE_GROUPS.has(group))
    .map(([group, types]) => `${Object.keys(types as object).length} ${group}`)
    .join(', ')
  console.log(`${path.relative(REPO_ROOT, OUT)}: ${counts}`)
}

if (args.out === undefined) {
  writeCoreArtifacts()
} else {
  writePluginManifest(args.out)
}
