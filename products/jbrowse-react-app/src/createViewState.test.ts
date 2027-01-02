import Plugin from '@jbrowse/core/Plugin'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import createViewState, { createViewStateAsync } from './createViewState.ts'

import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'

jest.mock('./makeWorkerInstance', () => () => {})

class TestPlugin extends Plugin {
  name = 'TestPlugin'
}

const definition: PluginDefinition = {
  name: 'TestPlugin',
  umdUrl: 'https://example.com/test-plugin.umd.js',
}

const assemblies = [sequenceAssembly('volvox', { ctgA: 'cattgttgcg' })]

// The host loads plugins and hands them in as `plugins`; the props-driven
// entry points (<JBrowse>, createApp) have no way to name them in the config at
// all. If they aren't recorded as the app's plugin set, onPluginsUpdated — whose
// whole job is to say what a rebuild has to load — answers with a set missing
// them, and the host remounts without the plugins it launched with.
test('the plugins the host loaded become the app plugin set', () => {
  const state = createViewState({
    config: { assemblies },
    plugins: [{ plugin: TestPlugin, definition }],
  })

  expect([...state.jbrowse.plugins]).toEqual([definition])
})

test('onPluginsUpdated hands back the launch plugins, not just the session ones', async () => {
  const onPluginsUpdated = jest.fn()
  const state = createViewState({
    config: { assemblies },
    plugins: [{ plugin: TestPlugin, definition }],
    onPluginsUpdated,
  })

  state.setPluginsUpdated()
  await Promise.resolve()

  expect(onPluginsUpdated).toHaveBeenCalledTimes(1)
  expect(onPluginsUpdated.mock.calls[0]![0].plugins).toEqual([definition])
})

// a definition the config names but the host never loaded is the failure the
// warning exists for: every track needing it fails on its own, far from here
test('warns about a named plugin that was not loaded, naming it', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

  createViewState({
    config: {
      assemblies,
      plugins: [definition, { name: 'Other', umdUrl: 'https://e.com/o.js' }],
    },
    plugins: [{ plugin: TestPlugin, definition }],
  })

  expect(warn).toHaveBeenCalledTimes(1)
  const [message] = warn.mock.calls[0]!
  expect(message).toContain('Other')
  expect(message).not.toContain('TestPlugin')

  warn.mockRestore()
})

// the File menu can open a connection interactively, so a config that ships one
// should be able to say so — `connections` was missing from the Config type
test('a config can declare connections', () => {
  const state = createViewState({
    config: {
      assemblies,
      connections: [
        {
          type: 'JBrowse1Connection',
          connectionId: 'jb1',
          dataDirLocation: { uri: 'https://example.com/data' },
        },
      ],
    },
  })

  expect(state.jbrowse.connections).toHaveLength(1)
  expect(state.jbrowse.connections[0]!.connectionId).toBe('jb1')
})

test('says nothing when every named plugin was loaded', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

  createViewState({
    config: { assemblies, plugins: [definition] },
    plugins: [{ plugin: TestPlugin, definition }],
  })

  expect(warn).not.toHaveBeenCalled()

  warn.mockRestore()
})

test('localFiles reach a loose { trackId, uri } track, index sibling and all', () => {
  const state = createViewState({
    config: {
      assemblies,
      tracks: [{ trackId: 'local_bam', uri: 'volvox-sorted.bam' }],
    },
    localFiles: {
      'volvox-sorted.bam': new Uint8Array([1]),
      'volvox-sorted.bam.bai': new Uint8Array([2]),
    },
  })

  const adapter = state.jbrowse.tracks[0]!.adapter as {
    bamLocation: { locationType: string }
    index: { location: { locationType: string } }
  }
  expect(adapter.bamLocation.locationType).toBe('BlobLocation')
  expect(adapter.index.location.locationType).toBe('BlobLocation')
})

test('a mount-time session from an older release opens, its retired display renamed and an unknown view held', async () => {
  const state = await createViewStateAsync({
    config: {
      assemblies,
      tracks: [
        {
          type: 'AlignmentsTrack',
          trackId: 'bam',
          name: 'bam',
          assemblyNames: ['volvox'],
          adapter: { type: 'BamAdapter', uri: 'a.bam' },
        },
      ],
    },
    session: {
      name: 'v4',
      views: [
        {
          id: 'lgv',
          type: 'LinearGenomeView',
          offsetPx: 0,
          bpPerPx: 1,
          displayedRegions: [
            { refName: 'ctgA', start: 0, end: 10, assemblyName: 'volvox' },
          ],
          tracks: [
            {
              id: 't1',
              type: 'AlignmentsTrack',
              configuration: 'bam',
              displays: [
                {
                  id: 'd1',
                  type: 'LinearPileupDisplay',
                  configuration: 'bam-LinearPileupDisplay',
                },
              ],
            },
          ],
        },
        { id: 'maf', type: 'SomeUnloadedPluginView' },
      ],
    },
  })

  expect(getSnapshot(state.session)).toMatchObject({
    views: [
      {
        id: 'lgv',
        tracks: [{ displays: [{ type: 'LinearAlignmentsDisplay' }] }],
      },
    ],
    heldForMissingPlugins: [
      { snapshot: { id: 'maf', type: 'SomeUnloadedPluginView' } },
    ],
  })
})

test('a session naming a view that loads on demand points at createViewStateAsync', () => {
  const session = {
    name: 'v4',
    views: [{ id: 'dotplot', type: 'DotplotView' }],
  }
  const message =
    /names DotplotView, which JBrowse loads on demand.*createViewStateAsync/
  expect(() => createViewState({ config: { assemblies }, session })).toThrow(
    message,
  )
  expect(() =>
    createViewState({ config: { assemblies, defaultSession: session } }),
  ).toThrow(message)
})
