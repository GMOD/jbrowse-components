import PluginManager from '@jbrowse/core/PluginManager'
import { getConfigurationSchemaMetadata } from '@jbrowse/core/configuration'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import corePlugins from '../corePlugins.ts'

const pluginManager = new PluginManager(
  corePlugins.map(P => new P()),
).createPluggableElements()

const FILE = 'data/file.gz'

const locationsIn = (value: unknown): string[] =>
  typeof value === 'object' && value !== null
    ? Object.entries(value).flatMap(([key, v]) =>
        (key === 'uri' || key === 'localPath') && typeof v === 'string'
          ? [v]
          : locationsIn(v),
      )
    : []

const isFile = (value: unknown) => {
  const [first, ...rest] = locationsIn(value)
  return first === FILE && rest.length === 0
}

// Each adapter whose `uri` shorthand names a file and others beside it, with
// the slot the file goes in
const indexed = [
  ...pluginManager.getAdapterElements(),
  ...pluginManager.textSearchAdapterTypes.all(),
].flatMap(({ name, configSchema }) => {
  const expanded = getConfigurationSchemaMetadata(
    configSchema,
  )?.options.preProcessSnapshot?.({ type: name, uri: FILE })
  const slot = Object.entries(expanded ?? {}).find(([, v]) => isFile(v))?.[0]
  const files = locationsIn(expanded).sort()
  return slot && files.length > 1 ? [{ name, configSchema, slot, files }] : []
})

test('covers the indexed adapters', () => {
  expect(indexed.map(a => a.name)).toEqual(
    expect.arrayContaining([
      'BamAdapter',
      'CramAdapter',
      'VcfTabixAdapter',
      'BgzipFastaAdapter',
      'BgzipTaffyAdapter',
      'TrixTextSearchAdapter',
    ]),
  )
})

// Left unnamed, the index was read from the slot's `/path/to/my.bam.bai`
describe.each(indexed)('$name', ({ name, configSchema, slot, files }) => {
  test.each([
    { uri: FILE, locationType: 'UriLocation' },
    { localPath: FILE, locationType: 'LocalPathLocation' },
  ])('a $locationType with no index reads the one beside it', location => {
    const snap = getSnapshot(
      configSchema.create({ type: name, [slot]: location }, { pluginManager }),
    )
    expect(locationsIn(snap).sort()).toEqual(files)
  })
})
