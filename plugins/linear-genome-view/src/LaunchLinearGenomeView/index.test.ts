import PluginManager from '@jbrowse/core/PluginManager'
import { getEnv } from '@jbrowse/core/util'
import { createTestSession } from '@jbrowse/web/testUtils'
import { waitFor } from '@testing-library/react'

import LinearGenomeViewPlugin from '../index.ts'
import LaunchLinearGenomeViewF from './index.ts'

import type { LaunchLinearGenomeViewArgs } from './index.ts'
import type { AbstractSessionModel } from '@jbrowse/core/util'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// The real extension point on a real plugin manager, against a session stubbed
// down to the one action a launch calls.
function setup() {
  const pluginManager = new PluginManager([new LinearGenomeViewPlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  LaunchLinearGenomeViewF(pluginManager)
  const addView = jest.fn()
  return {
    pluginManager,
    addView,
    session: { addView } as unknown as AbstractSessionModel,
  }
}

// The launcher sorts nothing: the view's own preProcessSnapshot partitions the
// snapshot, which is what makes a spec, a defaultSession view and an addView
// literal one shape. A launcher that partitioned here would decide it twice.
test('the spec reaches addView flat, id and all', async () => {
  const { pluginManager, session, addView } = setup()

  await pluginManager.evaluateAsyncExtensionPointStrict(
    'LaunchView-LinearGenomeView',
    {
      session,
      id: 'pinned-view',
      assembly: 'volvox',
      loc: 'ctgA:1-100',
      tracks: ['gff3tabix_genes'],
      translation: { frame: true },
    },
  )

  expect(addView).toHaveBeenCalledWith('LinearGenomeView', {
    id: 'pinned-view',
    assembly: 'volvox',
    loc: 'ctgA:1-100',
    tracks: ['gff3tabix_genes'],
    translation: { frame: true },
  })
})

test('a spec with no assembly throws instead of opening an empty view', async () => {
  const { pluginManager, session, addView } = setup()

  await expect(
    pluginManager.evaluateAsyncExtensionPointStrict(
      'LaunchView-LinearGenomeView',
      { session, loc: 'ctgA:1-100' },
    ),
  ).rejects.toThrow('No assembly provided')
  expect(addView).not.toHaveBeenCalled()
})

// A session whose config holds these assemblies, each one 1 kb contig
function sessionWith(assemblyNames: string[]) {
  const session = createTestSession({
    jbrowseConfig: {
      assemblies: assemblyNames.map(name => ({
        name,
        sequence: {
          trackId: `${name}-ref`,
          type: 'ReferenceSequenceTrack',
          adapter: {
            type: 'FromConfigSequenceAdapter',
            features: [
              { refName: 'chr5', uniqueId: 'chr5', start: 0, end: 1000 },
            ],
          },
        },
      })),
    },
  })
  const { pluginManager } = getEnv(session)
  return { session, pluginManager }
}

// `?config=…&loc=chr5:1-100` with no `&assembly=` on a one-assembly config
test('a spec with no assembly opens the one assembly the session has', async () => {
  const { session, pluginManager } = sessionWith(['rice'])

  await pluginManager.evaluateAsyncExtensionPointStrict(
    'LaunchView-LinearGenomeView',
    { session, loc: 'chr5:1-100' },
  )

  const [view] = session.views
  expect(view?.type).toBe('LinearGenomeView')
  view?.setWidth(800)
  await waitFor(() => {
    expect(
      view && 'assemblyNames' in view ? view.assemblyNames : undefined,
    ).toEqual(['rice'])
  })
}, 30000)

test('a spec with no assembly over several names the first five in its error', async () => {
  const { session, pluginManager } = sessionWith([
    'a1',
    'a2',
    'a3',
    'a4',
    'a5',
    'a6',
    'a7',
  ])

  await expect(
    pluginManager.evaluateAsyncExtensionPointStrict(
      'LaunchView-LinearGenomeView',
      { session, loc: 'chr5:1-100' },
    ),
  ).rejects.toThrow(
    'No assembly provided when launching linear genome view, and this session has 7 (a1, a2, a3, a4, a5, …): name one, as "assembly" in a session spec or &assembly= on a link',
  )
  expect(session.views).toHaveLength(0)
}, 30000)

// A typo is the view's to report, once, when it attaches — the launcher forwards
// it rather than warning here, which would say the same thing a second time.
test('a typo is forwarded rather than dropped or reported twice', async () => {
  const { pluginManager, session, addView } = setup()
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

  await pluginManager.evaluateAsyncExtensionPointStrict(
    'LaunchView-LinearGenomeView',
    // the args reaching this point come from a session spec URL, which can
    // carry any key, so the typo under test is one TypeScript would reject at
    // a typed call site and only the runtime guard can catch
    {
      session,
      assembly: 'volvox',
      tracksList: true,
    } as LaunchLinearGenomeViewArgs,
  )

  expect(addView).toHaveBeenCalledWith('LinearGenomeView', {
    assembly: 'volvox',
    tracksList: true,
  })
  expect(warn).not.toHaveBeenCalled()
  warn.mockRestore()
})
