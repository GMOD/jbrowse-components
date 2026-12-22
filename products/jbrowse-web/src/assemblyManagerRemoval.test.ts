import PluginManager from '@jbrowse/core/PluginManager'
import AssemblyManager, {
  assemblyConfigSchemaFactory,
} from '@jbrowse/core/assemblyManager'
import { types } from '@jbrowse/mobx-state-tree'

import corePlugins from './corePlugins.ts'

import type RpcManager from '@jbrowse/core/rpc/RpcManager'

function setup() {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
    .createPluggableElements()
    .configure()
  const assemblyConfigSchema = assemblyConfigSchemaFactory(pluginManager)

  const Root = types
    .model('Root', {
      jbrowse: types.model('JBrowse', {
        assemblies: types.array(assemblyConfigSchema),
      }),
      session: types.model('Session', {
        sessionAssemblies: types.array(assemblyConfigSchema),
        temporaryAssemblies: types.array(assemblyConfigSchema),
      }),
    })
    .actions(self => ({
      removeAssemblies(names: string[]) {
        self.jbrowse.assemblies.replace(
          self.jbrowse.assemblies.filter(a => !names.includes(a.name)),
        )
      },
    }))

  const root = Root.create({
    jbrowse: {
      assemblies: ['a1', 'a2', 'a3', 'a4'].map(name => ({ name })),
    },
    session: {},
  })
  return {
    removeAssemblies: root.removeAssemblies,
    assemblyManager: new AssemblyManager(
      {
        jbrowse: root.jbrowse,
        session: root.session,
        rpcManager: undefined as unknown as RpcManager,
      },
      pluginManager,
    ),
  }
}

test('assemblies whose configs go in one action all go', () => {
  const root = setup()
  expect(root.assemblyManager.assemblyNamesList).toEqual([
    'a1',
    'a2',
    'a3',
    'a4',
  ])

  root.removeAssemblies(['a2', 'a3'])

  expect(root.assemblyManager.assemblies.map(a => a.name)).toEqual(['a1', 'a4'])
})
