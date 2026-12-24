import PluginManager from '@jbrowse/core/PluginManager'
import { assemblyConfigSchemaFactory } from '@jbrowse/core/assemblyManager'
import {
  getConfigurationSchemaMetadata,
  isSlotDefinitionEntry,
} from '@jbrowse/core/configuration'
import {
  asArrayType,
  asMapType,
  getUnionSubtypes,
  isType,
  isUnionType,
  unwrapType,
} from '@jbrowse/mobx-state-tree'

import corePlugins from '../corePlugins.ts'

import type { IAnyType } from '@jbrowse/mobx-state-tree'

function walk(type: IAnyType, at: string, seen: Set<IAnyType>, open: string[]) {
  const bare = unwrapType(type)
  const meta = getConfigurationSchemaMetadata(bare)
  const collection = asArrayType(bare) ?? asMapType(bare)
  if (!seen.has(bare)) {
    seen.add(bare)
    if (meta) {
      if (!meta.options.closed) {
        open.push(`${meta.name} at ${at}`)
      }
      for (const [key, entry] of Object.entries(meta.definition)) {
        const member = isSlotDefinitionEntry(entry) ? entry.model : entry
        if (isType(member)) {
          walk(member, `${at}.${key}`, seen, open)
        }
      }
    } else if (isUnionType(bare)) {
      for (const member of getUnionSubtypes(bare)) {
        walk(member, at, seen, open)
      }
    } else if (collection) {
      walk(collection.getChildType(), `${at}[]`, seen, open)
    }
  }
}

const pluginManager = new PluginManager(
  corePlugins.map(P => new P()),
).createPluggableElements()

test('every schema a registered display holds, at any depth, is closed', () => {
  const seen = new Set<IAnyType>()
  const open: string[] = []
  for (const display of pluginManager.getDisplayElements()) {
    walk(display.configSchema, display.name, seen, open)
  }
  expect(
    [...seen].filter(t => getConfigurationSchemaMetadata(t)).length,
  ).toBeGreaterThan(150)
  expect(open).toEqual([])
})

// A text search adapter stays open: v4's `jbrowse text-index` wrote keys no
// slot takes into every config it indexed (ADR-221).
test('every schema a registered track or adapter holds, at any depth, is closed', () => {
  const seen = new Set<IAnyType>()
  const open: string[] = []
  for (const {
    name,
    configSchema,
  } of pluginManager.textSearchAdapterTypes.all()) {
    walk(configSchema, name, seen, [])
  }
  for (const { name, configSchema } of [
    ...pluginManager.getTrackElements(),
    ...pluginManager.getAdapterElements(),
  ]) {
    walk(configSchema, name, seen, open)
  }
  const names = [...seen].map(s => getConfigurationSchemaMetadata(s)?.name)
  expect(names).toEqual(
    expect.arrayContaining(['TabixIndex', 'BamIndex', 'FormatDetails']),
  )
  expect(open).toEqual([])
})

test('every registered connection and internet account schema is closed', () => {
  const open: string[] = []
  const types = [
    ...pluginManager.connectionTypes.all(),
    ...pluginManager.internetAccountTypes.all(),
  ]
  for (const { name, configSchema } of types) {
    walk(configSchema, name, new Set(), open)
  }
  expect(types.length).toBeGreaterThan(7)
  expect(open).toEqual([])
})

test.each([
  'UCSCTrackHubConnection',
  'JB2TrackHubConnection',
  'JBrowse1Connection',
])(
  'a %s takes the uri shorthand with no notice, and a misspelt key is named',
  type => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const { configSchema } = pluginManager.getConnectionType(type)
    const entry = {
      type,
      connectionId: type,
      uri: 'https://example.com/hub',
      baseUri: 'https://example.com/config.json',
    }
    configSchema.create(entry, { pluginManager })
    expect(warn).not.toHaveBeenCalled()
    configSchema.create({ ...entry, asemblyNames: ['hg38'] }, { pluginManager })
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('asemblyNames'))
    warn.mockRestore()
  },
)

test('every schema an assembly holds, at any depth, is closed', () => {
  const seen = new Set<IAnyType>()
  const open: string[] = []
  walk(assemblyConfigSchemaFactory(pluginManager), 'assembly', seen, open)
  const names = [...seen].map(s => getConfigurationSchemaMetadata(s)?.name)
  expect(names).toEqual(
    expect.arrayContaining(['BaseAssembly', 'RefNameAliases', 'Cytoband']),
  )
  expect(open).toEqual([])
})
