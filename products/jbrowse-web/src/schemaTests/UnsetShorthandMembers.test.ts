import PluginManager from '@jbrowse/core/PluginManager'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import corePlugins from '../corePlugins.ts'

const pluginManager = new PluginManager(
  corePlugins.map(P => new P()),
).createPluggableElements()
pluginManager.configure()

const uri = 'https://x.org/file.gz'

const shorthands = pluginManager.getAdapterElements().flatMap(adapter => {
  const load = (snap: Record<string, unknown>) =>
    getSnapshot<Record<string, unknown>>(
      adapter.configSchema.create(
        { type: adapter.name, uri, ...snap },
        { pluginManager },
      ),
    )
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const members = Object.keys(load({})).filter(key => key !== 'type')
  warn.mockRestore()
  return members.length > 0 ? [{ name: adapter.name, load, members }] : []
})

test('most adapters take a uri', () => {
  expect(shorthands.length).toBeGreaterThan(30)
})

test.each(shorthands)(
  '$name fills a member its uri implies where the config leaves it null or undefined',
  ({ load, members }) => {
    for (const unset of [null, undefined]) {
      for (const member of members) {
        expect(load({ [member]: unset })).toEqual(load({}))
      }
      if (members.includes('index')) {
        expect(load({ index: { location: unset } })).toEqual(load({}))
        expect(load({ csi: true, index: { indexType: unset } })).toEqual(
          load({ csi: true }),
        )
      }
    }
  },
)
