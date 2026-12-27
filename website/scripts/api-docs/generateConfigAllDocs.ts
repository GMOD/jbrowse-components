import fs from 'node:fs'

import { rewriteMarkerBlock } from '../markerDocs.ts'
import { schemaJsonPath } from './colorChannels.ts'
import { configManifestTables } from './configManifest.ts'

// The every-setting page: each registered type's setting paths, their types,
// defaults and allowed values, read off the config JSON schema, with the keys
// an older config wrote from the manifest `jbrowse validate` reads.
//
// An object setting one type holds is written out as dotted paths under that
// type; one that several hold gets its own section. The lines sit in fences so
// the formatter leaves each setting on one line for a text search.
interface Schema {
  $ref?: string
  description?: string
  $defs?: Record<string, Schema>
  type?: string | string[]
  const?: unknown
  enum?: unknown[]
  default?: unknown
  deprecated?: boolean
  properties?: Record<string, Schema>
  additionalProperties?: Schema | boolean
  items?: Schema
  anyOf?: Schema[]
  oneOf?: Schema[]
  allOf?: Schema[]
  if?: Schema
  then?: Schema
  else?: Schema
}

// WebFetch-style tools cut a page at 100,000 characters without saying so
const MAX_CHARS = 90_000

// How many places write a nested object out before it gets its own section
const MAX_REPEATS = 2

const TYPE_GROUPS: Record<string, string> = {
  displays: 'Displays',
  tracks: 'Tracks',
  adapters: 'Adapters',
  textSearchAdapters: 'Text search adapters',
  connections: 'Connections',
  internetAccounts: 'Internet accounts',
}

const SCALARS: Record<string, string> = {
  StringOrJexl: 'string|jexl',
  CssColorOrJexl: 'color|jexl',
  NumberOrJexl: 'number|jexl',
  IntegerOrJexl: 'integer|jexl',
  BooleanOrJexl: 'boolean|jexl',
  FileLocationOrJexl: 'file|jexl',
  StringArrayOrJexl: 'string[]|jexl',
  CssColorArrayOrJexl: 'color[]|jexl',
  JexlString: 'jexl',
  JexlExpression: 'jexl',
  PlainString: 'string',
  FeatureField: 'field',
  PredicateField: 'field',
  CssColor: 'color',
  CssColorEntry: 'color',
  SamTagField: 'SAM tag',
  FileLocation: 'file',
  Adapter: 'adapter',
  Assembly: 'Assembly',
  Display: 'display',
  Connection: 'connection',
  Track: 'track',
  View: 'view',
  InternetAccount: 'internet account',
  TextSearchAdapter: 'text search adapter',
  RootConfiguration: 'configuration object',
  Session: 'session',
}

const code = (text: string) => `\`${text}\``
const listOf = (item: string) =>
  `list of ${/ or /.test(item) ? `(${item})` : item}`
const refOf = (node: Schema) => node.$ref?.replace('#/$defs/', '')
const unique = (values: string[]) => [...new Set(values.filter(Boolean))]
const liveProperties = (node: Schema) =>
  Object.entries(node.properties ?? {}).filter(([, v]) => !v.deprecated)

// `null` resets a slot, which every slot takes, so the branch says nothing
const unwrap = (node: Schema): Schema =>
  node.if?.type === 'null' && node.else ? unwrap(node.else) : node

function children(node: Schema): Schema[] {
  return [
    ...liveProperties(node).map(([, v]) => v),
    ...(node.anyOf ?? []),
    ...(node.oneOf ?? []),
    ...(node.allOf ?? []),
    ...[node.items, node.then, node.else].filter(n => n !== undefined),
    ...(typeof node.additionalProperties === 'object'
      ? [node.additionalProperties]
      : []),
  ]
}

// The `type: X` members a union schema dispatches to
const unionMembers = (node: Schema) =>
  (node.allOf ?? []).flatMap(({ if: test, then }) => {
    const type = test?.properties?.type?.const
    return typeof type === 'string' && then ? [{ type, then }] : []
  })

export function configAllMarkdown(
  schema: Schema,
  tables: ReturnType<typeof configManifestTables>,
) {
  const defs: Record<string, Schema> = {
    ...schema.$defs,
    ConfigFile: schema,
  }
  const opaque = (name: string) =>
    SCALARS[name] ??
    (/TrackEntry$/.test(name)
      ? 'trackId|track entry'
      : /TrackSnapshot$/.test(name)
        ? 'track'
        : name === 'DisplaySnapshot'
          ? 'display'
          : `${name}Slots` in defs || `${name}Keys` in defs || !(name in defs)
            ? name
            : undefined)

  const views = Object.keys(defs)
    .filter(name => `${name}Keys` in defs)
    .map(name => ({ name, root: `${name}Keys` }))
  const groups = Object.entries(TYPE_GROUPS).map(([group, title]) => ({
    title,
    types: Object.entries(tables[group] ?? {})
      .filter(([name]) => `${name}Slots` in defs)
      .map(([name, entry]) => {
        // the wrapping definition holds the identifier and the shorthands
        const { type, displayDefaults, ...own } = defs[name]?.properties ?? {}
        const root: Schema = {
          properties: {
            ...own,
            ...(displayDefaults ? { displayDefaults: { type: 'object' } } : {}),
            ...defs[`${name}Slots`]!.properties,
          },
        }
        const inEntry = defs[`${name}State`]
        return { name, entry, root, inEntry }
      }),
  }))
  const roots = [
    ...views.map(v => v.root),
    'Session',
    'RootConfiguration',
    'Assembly',
    'ConfigFile',
  ]

  // which named schemas hold each named schema
  const holders = new Map<string, Set<string>>()
  function visit(owner: string, node: Schema) {
    const name = refOf(node)
    if (name && opaque(name) === undefined) {
      const seen = holders.get(name)
      if (seen) {
        seen.add(owner)
      } else {
        holders.set(name, new Set([owner]))
        visit(name, defs[name]!)
      }
    }
    for (const child of children(node)) {
      visit(owner, child)
    }
  }
  for (const { name, root, inEntry } of groups.flatMap(g => g.types)) {
    visit(`${name}Slots`, root)
    if (inEntry) {
      visit(`${name}Slots`, inEntry)
    }
  }
  for (const root of roots) {
    if (!defs[root]) {
      throw new Error(`the config JSON schema has no $defs.${root}`)
    }
    visit(root, defs[root])
  }
  // one that holds itself, at any depth, cannot be written out
  function holdsItself(name: string) {
    const above = new Set<string>()
    const queue = [name]
    for (const next of queue) {
      for (const holder of holders.get(next) ?? []) {
        if (!above.has(holder)) {
          above.add(holder)
          queue.push(holder)
        }
      }
    }
    return above.has(name)
  }
  const shared = new Set(
    [...holders]
      .filter(([name, by]) => by.size > MAX_REPEATS || holdsItself(name))
      .map(([name]) => name),
  )
  const isShared = (name: string) => shared.has(name)

  function typeText(raw: Schema): string {
    const node = unwrap(raw)
    const name = refOf(node)
    if (name) {
      const text = opaque(name)
      return text ?? (isShared(name) ? name : typeText(defs[name]!))
    }
    if (node.const !== undefined) {
      return String(node.const)
    }
    if (node.enum) {
      return node.enum
        .filter(v => v !== null)
        .map(v => (v === '' ? '""' : String(v)))
        .join('|')
    }
    const branches = node.anyOf ?? node.oneOf
    if (branches) {
      return unique(branches.map(typeText)).join(' or ')
    }
    if (node.type === 'array') {
      return listOf(node.items ? typeText(node.items) : 'any')
    }
    if (node.properties || unionMembers(node).length > 0) {
      return 'object'
    }
    if (node.type === 'object') {
      return typeof node.additionalProperties === 'object'
        ? `map of ${typeText(node.additionalProperties)}`
        : 'object'
    }
    if (node.allOf) {
      return unique(node.allOf.map(typeText).filter(t => t !== 'any')).join(
        ' and ',
      )
    }
    return node.type === undefined ? 'any' : [node.type].flat().join('|')
  }

  function defaultText({ default: value }: Schema) {
    const placeholder =
      value === undefined ||
      value === null ||
      value === '' ||
      (typeof value === 'object' && 'uri' in value) ||
      (Array.isArray(value) && value[0] === 'assemblyName')
    return placeholder ? '' : ` = ${JSON.stringify(value)}`
  }

  // The member lines of whatever object `raw` admits, each path under `prefix`
  function memberLines(raw: Schema, prefix: string): string[] {
    const node = unwrap(raw)
    const name = refOf(node)
    if (name) {
      return opaque(name) !== undefined || isShared(name)
        ? []
        : memberLines(defs[name]!, prefix)
    }
    if (node.type === 'array') {
      return node.items ? memberLines(node.items, `${prefix}[]`) : []
    }
    if (typeof node.additionalProperties === 'object') {
      return memberLines(node.additionalProperties, `${prefix}{}`)
    }
    return unique([
      ...liveProperties(node).flatMap(([key, value]) => {
        const path = prefix ? `${prefix}.${key}` : key
        const own = `${typeText(value)}${defaultText(value)}`
        const members = memberLines(value, path)
        return own === 'object' && members.length > 0
          ? members
          : [`${path}: ${own}`, ...members]
      }),
      ...unionMembers(node).flatMap(({ type, then }) => {
        const ref = refOf(then)
        return ref && isShared(ref)
          ? [`${prefix}<${type}>: ${typeText(then)}`]
          : memberLines(then, `${prefix}<${type}>`)
      }),
      ...branchLines(node.anyOf ?? node.oneOf ?? [], prefix),
    ])
  }

  // Branches told apart by a `type` are each labelled with theirs
  function branchLines(branches: Schema[], prefix: string) {
    const types = branches.map(b => b.properties?.type?.const)
    const labelled = types.filter(t => t !== undefined).length > 1
    return branches.flatMap((branch, i) =>
      memberLines(
        branch,
        labelled && types[i] !== undefined
          ? `${prefix}<${String(types[i])}>`
          : prefix,
      ),
    )
  }

  // `hideX` became `x.show`, so its value flips on the way
  const flips = (key: string, targets: string[] = []) =>
    /^(hide|disable)/.test(key) && targets.some(t => /(show|enabled)$/.test(t))
      ? ' (inverted)'
      : ''

  function retiredLines({
    legacyKeys = [],
    droppedKeys = [],
    movedKeys = {},
  }: {
    legacyKeys?: string[]
    droppedKeys?: string[]
    movedKeys?: Record<string, string[]>
  }) {
    const dropped = new Set(droppedKeys)
    const moved = legacyKeys.filter(key => !dropped.has(key))
    const ignored = legacyKeys.filter(key => dropped.has(key))
    return [
      ...moved.map(
        key =>
          `retired ${key}: now ${movedKeys[key]?.join(', ') ?? 'a current setting'}${flips(key, movedKeys[key])}`,
      ),
      ...(ignored.length > 0
        ? [`retired and ignored: ${ignored.join(', ')}`]
        : []),
    ]
  }

  const fence = (lines: string[]) =>
    lines.length > 0 ? ['```text', ...lines, '```'].join('\n') : ''
  const section = (heading: string, ...blocks: string[]) =>
    [heading, ...blocks.filter(Boolean)].join('\n\n')

  function typeGroup({ title, types }: (typeof groups)[number]) {
    const lines = new Map(
      types.map(t => [
        t.name,
        [
          ...memberLines(t.root, ''),
          ...(t.inEntry
            ? memberLines(t.inEntry, '').map(l => `${l} (track entry only)`)
            : []),
        ],
      ]),
    )
    // a line all types take, or all but one, is stated once for the group
    const lacking = new Map<string, string[]>()
    if (types.length > 4) {
      for (const line of new Set([...lines.values()].flat())) {
        const without = types.filter(t => !lines.get(t.name)!.includes(line))
        if (without.length < 2) {
          const except = without[0]?.name ?? ''
          lacking.set(except, [...(lacking.get(except) ?? []), line])
        }
      }
    }
    const common = new Set([...lacking.values()].flat())
    return section(
      `## ${title}`,
      ...[...lacking]
        .sort(([a], [b]) => a.localeCompare(b, 'en'))
        .map(
          ([except, held]) =>
            `Every one ${except ? `but ${code(except)} ` : ''}takes:\n\n${fence(held)}`,
        ),
      ...types.map(({ name, entry }) =>
        section(
          `### ${name}`,
          [
            `[Details](/docs/config/${name.toLowerCase()})`,
            ...(entry.displayTypes?.length
              ? [`displays: ${entry.displayTypes.map(code).join(', ')}`]
              : []),
          ].join('; '),
          fence([
            ...lines.get(name)!.filter(line => !common.has(line)),
            ...retiredLines(entry),
          ]),
        ),
      ),
    )
  }

  function plain(heading: string, name: string) {
    const retired = Object.entries(defs[name]!.properties ?? {})
      .filter(([, value]) => value.deprecated)
      .map(([key, { description = '' }]) => {
        const target = /^Old spelling of `([^`]+)`/.exec(description)?.[1]
        return target
          ? `retired ${key}: now ${target}${/inverted/.test(description) ? ' (inverted)' : ''}`
          : /dropped/.test(description)
            ? `retired and ignored: ${key}`
            : `retired ${key}: converted on load`
      })
    return section(
      heading,
      fence([...memberLines(defs[name]!, ''), ...retired]),
    )
  }
  const [displays, ...otherGroups] = groups
  const text = [
    plain('## The config file', 'ConfigFile'),
    plain('## Assemblies', 'Assembly'),
    typeGroup(displays!),
    section(
      '## Views',
      'What a view in `defaultSession.views` or a session spec takes, described in [](/docs/urlparams). Synteny color, opacity and filter are set here, on the view.',
      ...views.map(v => plain(`### ${v.name}`, v.root)),
    ),
    plain('## Session', 'Session'),
    ...otherGroups.map(typeGroup),
    plain('## The `configuration` object', 'RootConfiguration'),
    section(
      '## Shared settings',
      'Objects that several of the types above hold.',
      plain('### file', 'FileLocation'),
      ...[...shared]
        .sort((a, b) => a.localeCompare(b, 'en'))
        .map(name => {
          const lines = memberLines(defs[name]!, '')
          const own = typeText(defs[name]!)
          return section(
            `### ${name}`,
            fence([...(own === 'object' ? [] : [own]), ...lines]),
          )
        }),
    ),
  ].join('\n\n')
  if (text.length > MAX_CHARS) {
    throw new Error(
      `the every-setting page is ${text.length} characters, over the ${MAX_CHARS} an agent's fetch tool reads whole`,
    )
  }
  return text
}

export function writeConfigAllDocs() {
  const schema: Schema = JSON.parse(fs.readFileSync(schemaJsonPath(), 'utf8'))
  return rewriteMarkerBlock(
    'CONFIG_ALL',
    configAllMarkdown(schema, configManifestTables()),
  )
}
