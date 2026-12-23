import { readConfObject } from '@jbrowse/core/configuration'
import { getEnv } from '@jbrowse/core/util'
import {
  launchTrackGeneric,
  takeLaunchSettingsReport,
} from '@jbrowse/core/util/tracks'
import { createTestSessionAsync } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import { fitReport } from './fitReport.ts'
import { createJbApi, undeliveredNotifications } from './jbApi.ts'
import { drainPageErrors, watchPageErrors } from './pageErrors.ts'

import type { JbApiOptions } from './jbApi.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const track = (trackId: string) => ({
  type: 'FeatureTrack',
  trackId,
  assemblyNames: ['volvox'],
  adapter: { type: 'FromConfigAdapter', features: [] },
})

async function jbOverVolvox(
  views: Record<string, unknown>[] = [],
  options?: JbApiOptions,
) {
  const session = await createTestSessionAsync({
    sessionSnapshot: { views },
    jbrowseConfig: {
      assemblies: [
        {
          name: 'volvox',
          sequence: {
            type: 'ReferenceSequenceTrack',
            trackId: 'volvox_refseq',
            adapter: {
              type: 'FromConfigSequenceAdapter',
              features: [
                { refName: 'ctgA', uniqueId: 'ctgA', start: 0, end: 1000 },
              ],
            },
          },
        },
      ],
      tracks: [track('a'), track('b')],
    },
  })
  return createJbApi(getEnv(session).pluginManager, options)
}

test('a call that skips its settle leaves page errors for the batch waitReady', async () => {
  watchPageErrors()
  drainPageErrors()
  const jb = await jbOverVolvox([], { pageErrors: drainPageErrors })
  window.dispatchEvent(
    Object.assign(new Event('error'), { error: new Error('a reaction died') }),
  )
  expect(
    await jb.addView({ type: 'LinearGenomeView', assembly: 'volvox' }, 0),
  ).not.toHaveProperty('pageErrors')
  expect(drainPageErrors()).toMatchObject([
    { message: 'Error: a reaction died' },
  ])
})

test('a view spec whose id is already open says so, from jb.addView and from a session spec', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  const jb = await jbOverVolvox()
  const view = { type: 'LinearGenomeView', id: 'v1', assembly: 'volvox' }
  await jb.addView(view, 0)
  await expect(jb.addView(view, 0)).rejects.toThrow(
    'a LinearGenomeView with the id "v1" is already open',
  )

  await jb.loadSessionSpec({ views: [view, view] }, 0)
  expect(jb.session.views.map(v => v.id)).toEqual(['v1'])
  expect(undeliveredNotifications(jb.session)).toMatchObject([
    {
      level: 'error',
      message: expect.stringContaining('the id "v1" is already open'),
    },
  ])
  error.mockRestore()
})

describe('the tree routes the agent docs name', () => {
  const sequence = (name: string) => ({
    type: 'ReferenceSequenceTrack',
    trackId: `${name}_refseq`,
    adapter: {
      type: 'FromConfigSequenceAdapter',
      features: [
        { refName: 'ctgA', uniqueId: `${name}-ctgA`, start: 0, end: 1000 },
      ],
    },
  })
  const onAssemblies = (trackId: string, assemblyNames: string[]) => ({
    ...track(trackId),
    name: `Track ${trackId}`,
    assemblyNames,
  })
  const lgvOn = (assemblyNames: string[]) => ({
    type: 'LinearGenomeView',
    displayedRegions: assemblyNames.map(assemblyName => ({
      refName: 'ctgA',
      start: 0,
      end: 1000,
      assemblyName,
    })),
  })

  async function overTwoAssemblies(viewAssemblies = ['volvox']) {
    const session = await createTestSessionAsync({
      sessionSnapshot: { views: [lgvOn(viewAssemblies)] },
      jbrowseConfig: {
        assemblies: [
          { name: 'volvox', aliases: ['vvx'], sequence: sequence('volvox') },
          { name: 'other', sequence: sequence('other') },
        ],
        tracks: [
          { ...onAssemblies('here', ['volvox']), aliases: ['here_alias'] },
          onAssemblies('aliased', ['vvx']),
          onAssemblies('elsewhere', ['other']),
          onAssemblies('both', ['other', 'volvox']),
          { ...track('nowhere'), assemblyNames: [] },
          {
            type: 'FeatureTrack',
            trackId: 'unwritten',
            adapter: { type: 'FromConfigAdapter', features: [] },
          },
          onAssemblies('unknown', ['notInTheSession']),
          onAssemblies('pair', ['other', 'ghost']),
        ],
      },
    })
    const jb = createJbApi(getEnv(session).pluginManager)
    const view = session.views[0] as unknown as {
      id: string
      launchTrack: (
        trackId: string,
        options?: {
          settings?: Record<string, unknown>
          trackSnapshot?: Record<string, unknown>
          inlineConf?: Record<string, unknown>
        },
      ) => Promise<unknown>
      getTrack: (trackId: string) =>
        | {
            minimized: boolean
            activeDisplay: { configuration: AnyConfigurationModel }
          }
        | undefined
      visibleRegions: unknown[]
      tracks: { configuration: { trackId: string } }[]
    }
    const shown = () => view.tracks.map(t => t.configuration.trackId)
    const errors = () =>
      session.snackbarMessages
        .filter(m => m.level === 'error')
        .map(m => m.message)
    const heightOf = (trackId: string) =>
      readConfObject(
        view.getTrack(trackId)!.activeDisplay.configuration,
        'height',
      )
    return { jb, session, view, shown, errors, heightOf }
  }

  beforeAll(async () => {
    await import('../../../../plugins/features/src/RenderFeatureDataRPC/executeRenderFeatureData.ts')
  })

  it('lists every track the session can show in session.trackCatalog, sequence tracks included', async () => {
    const { session } = await overTwoAssemblies()
    const catalog = session.trackCatalog
    expect(catalog).toContainEqual({
      trackId: 'here',
      name: 'Track here',
      type: 'FeatureTrack',
      assemblyNames: ['volvox'],
      category: [],
      description: '',
    })
    expect(catalog).toContainEqual(
      expect.objectContaining({
        trackId: 'other_refseq',
        type: 'ReferenceSequenceTrack',
        assemblyNames: ['other'],
      }),
    )
  })

  it("lists a temporary assembly's sequence track in session.trackCatalog on that assembly", async () => {
    const { session } = await overTwoAssemblies()
    session.addTemporaryAssembly({ name: 'temp', sequence: sequence('temp') })
    expect(session.trackCatalog).toContainEqual(
      expect.objectContaining({
        trackId: 'temp_refseq',
        name: 'Reference sequence (temp)',
        assemblyNames: ['temp'],
      }),
    )
  })

  it('finds a view by id, a shown track by trackId or alias, and the region on screen in whole bases', async () => {
    const { jb, view } = await overTwoAssemblies()
    expect(jb.session.views.find(v => v.id === view.id)).toBe(view)
    await view.launchTrack('here')
    expect(view.getTrack('here_alias')).toBe(view.getTrack('here'))
    expect(view.getTrack('both')).toBeUndefined()
    expect(view.visibleRegions).toEqual([
      { refName: 'ctgA', start: 0, end: 800, assemblyName: 'volvox' },
    ])
  })

  it("names a node's getters and actions through jb.mst.getMembers", async () => {
    const { jb, view } = await overTwoAssemblies()
    const { name, views, actions } = jb.mst.getMembers(view)
    expect(name).toBe('LinearGenomeView')
    expect(views).toEqual(
      expect.arrayContaining(['visibleRegions', 'getTrack']),
    )
    expect(actions).toEqual(expect.arrayContaining(['launchTrack']))
    expect(() => jb.mst.getMembers({})).toThrow()
  })

  it('reports what a first show wrote, and notifies what it did not', async () => {
    const { view, errors, heightOf } = await overTwoAssemblies()
    const settings = { height: 333, nonsense: 1 }
    await view.launchTrack('here', { settings })
    expect(takeLaunchSettingsReport(settings)).toMatchObject({
      applied: ['height'],
      unapplied: [{ key: 'nonsense', reason: 'no-slot' }],
      failed: [],
      skipped: [],
    })
    expect(heightOf('here')).toBe(333)
    expect(errors()).toEqual([expect.stringMatching(/nonsense/)])
  })

  it('writes nothing past a display type the track cannot take, and says so', async () => {
    const { view, errors, heightOf } = await overTwoAssemblies()
    await view.launchTrack('here')
    const settings = { type: 'LinearHicDisplay', height: 333 }
    await view.launchTrack('here', { settings })
    expect(takeLaunchSettingsReport(settings)).toMatchObject({
      applied: [],
      unapplied: [],
      failed: [
        {
          key: 'type',
          error: expect.stringMatching(/cannot be shown as "LinearHicDisplay"/),
        },
      ],
      skipped: ['height'],
    })
    expect(heightOf('here')).toBe(100)
    expect(errors()).toEqual([
      expect.stringMatching(/cannot be shown as "LinearHicDisplay"/),
    ])
  })

  it('shows nothing when a first show fails, and notifies why', async () => {
    const { view, shown, errors } = await overTwoAssemblies()
    expect(
      await view.launchTrack('here', {
        settings: { type: 'LinearHicDisplay' },
      }),
    ).toBeUndefined()
    expect(shown()).toEqual([])
    expect(errors()).toEqual([
      expect.stringMatching(/cannot be shown as "LinearHicDisplay"/),
    ])
  })

  it('counts a display property applied only where a snapshot carried it', async () => {
    const { view } = await overTwoAssemblies()
    await view.launchTrack('here')
    const settings = { parkedColors: { gene: 'red' } }
    await view.launchTrack('here', { settings })
    expect(takeLaunchSettingsReport(settings)).toMatchObject({
      applied: [],
      unapplied: [{ key: 'parkedColors' }],
    })
  })

  it('applies trackSnapshot to the track it launches', async () => {
    const { view } = await overTwoAssemblies()
    await view.launchTrack('here', { trackSnapshot: { minimized: true } })
    expect(view.getTrack('here')?.minimized).toBe(true)
  })

  it('rejects the positional form and a key outside the options record', async () => {
    const { view, shown } = await overTwoAssemblies()
    const form =
      'launchTrack takes (trackId, { settings, trackSnapshot, inlineConf }); display settings go under settings.'
    await expect(
      // @ts-expect-error the positional form an earlier beta took
      view.launchTrack('here', {}, { height: 333 }),
    ).rejects.toThrow(form)
    await expect(
      // @ts-expect-error the positional form an earlier beta took
      view.launchTrack('here', 'settings'),
    ).rejects.toThrow(form)
    await expect(
      // @ts-expect-error the positional form an earlier beta took
      launchTrackGeneric(view, 'here', {}, { height: 333 }),
    ).rejects.toThrow(form)
    await expect(
      // @ts-expect-error settings written outside settings
      view.launchTrack('here', { height: 333 }),
    ).rejects.toThrow(`${form} height is not an option`)
    await expect(
      // @ts-expect-error settings written outside settings
      view.launchTrack('here', { height: 333, color: 'red' }),
    ).rejects.toThrow(`${form} height, color are not options`)
    await expect(
      // @ts-expect-error beta.26 named the track snapshot snapshot
      view.launchTrack('here', { snapshot: {} }),
    ).rejects.toThrow(`${form} snapshot is not an option`)
    expect(shown()).toEqual([])
  })

  it('refuses with an error notification a track on none of the assemblies the view shows', async () => {
    const { view, shown, errors } = await overTwoAssemblies()
    expect(await view.launchTrack('elsewhere')).toBeUndefined()
    expect(await view.launchTrack('other_refseq')).toBeUndefined()
    expect(await view.launchTrack('unknown')).toBeUndefined()
    expect(shown()).toEqual([])
    expect(errors()).toEqual([
      expect.stringMatching(
        /Track "elsewhere" is on other, and the LinearGenomeView it was asked into shows volvox/,
      ),
      expect.stringMatching(/Track "other_refseq" is on other/),
      expect.stringMatching(/Track "unknown" is on notInTheSession/),
    ])
  })

  it('shows a track on the view assembly, an alias of it, one of its assemblies, or none declared', async () => {
    const { view, shown, errors } = await overTwoAssemblies()
    const trackIds = ['here', 'aliased', 'both', 'nowhere', 'unwritten']
    for (const trackId of trackIds) {
      await view.launchTrack(trackId)
    }
    expect(errors()).toEqual([])
    expect(shown()).toEqual(trackIds)
  })

  it('shows a two-assembly track naming one of the assemblies a linear view spans, and refuses one naming none', async () => {
    const { view, shown, errors } = await overTwoAssemblies(['volvox', 'other'])
    await view.launchTrack('pair')
    await view.launchTrack('unknown')
    expect(shown()).toEqual(['pair'])
    expect(errors()).toEqual([
      expect.stringMatching(
        /Track "unknown" is on notInTheSession, and the LinearGenomeView it was asked into shows volvox, other: open it in a view on its assembly/,
      ),
    ])
  })

  it('compares an assembly the session does not know yet by its name on both sides', async () => {
    const { view, shown, errors } = await overTwoAssemblies(['ghost'])
    await view.launchTrack('pair')
    expect(errors()).toEqual([])
    expect(shown()).toEqual(['pair'])
  })

  it('leaves a track the caller hands its config inline to the caller', async () => {
    const { view, shown, errors } = await overTwoAssemblies()
    await view.launchTrack('inline', {
      inlineConf: { ...track('inline'), assemblyNames: ['other'] },
    })
    expect(errors()).toEqual([])
    expect(shown()).toEqual(['inline'])
  })
})

describe('a real synteny view', () => {
  const assembly = (name: string) => ({
    name,
    sequence: {
      type: 'ReferenceSequenceTrack',
      trackId: `${name}_refseq`,
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          { refName: 'ctgA', uniqueId: `${name}-ctgA`, start: 0, end: 1000 },
        ],
      },
    },
  })
  const paf = (trackId: string, assemblyNames: string[]) => ({
    type: 'SyntenyTrack',
    trackId,
    assemblyNames,
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri: 'empty.paf', locationType: 'UriLocation' },
      queryAssembly: assemblyNames[0],
      targetAssembly: assemblyNames[1],
    },
  })

  beforeAll(async () => {
    await import('../../../../plugins/alignments/src/RenderAlignmentDataRPC/executeRenderAlignmentData.ts')
    await import('../../../../plugins/linear-comparative-view/src/LinearSyntenyRPC/executeSyntenyFeaturesAndPositions.ts')
  })

  async function jbOverThree() {
    fetchMock.mockResponse('')
    const session = await createTestSessionAsync({
      sessionSnapshot: { views: [] },
      jbrowseConfig: {
        assemblies: [assembly('one'), assembly('two'), assembly('three')],
        tracks: [
          paf('two_three', ['three', 'two']),
          paf('two_two', ['two', 'two']),
        ],
      },
    })
    return { session, jb: createJbApi(getEnv(session).pluginManager) }
  }

  async function jbOverStack() {
    const { session, jb } = await jbOverThree()
    const stack = {
      type: 'LinearSyntenyView',
      views: [{ assembly: 'one' }, { assembly: 'two' }, { assembly: 'three' }],
    }
    await jb.addView(stack, 0)
    const view = jb.session.views[0] as unknown as {
      id: string
      setWidth: (width: number) => void
      levels: { tracks: { configuration: { trackId: string } }[] }[]
      trackContainers: { launchTrack: (trackId: string) => Promise<unknown> }[]
      launchTrack: (
        trackId: string,
        options?: { level?: number; settings?: object },
      ) => Promise<unknown>
    }
    view.setWidth(800)
    await when(() => view.levels.length === 2)
    return { session, jb, view }
  }

  it('shows a synteny track in a linear view on one of its assemblies', async () => {
    const { session, jb } = await jbOverThree()
    await jb.addView({ type: 'LinearGenomeView', assembly: 'two' }, 0)
    const view = jb.session.views[0] as unknown as {
      assemblyNames: string[]
      setWidth: (width: number) => void
      launchTrack: (trackId: string) => Promise<unknown>
      tracks: { configuration: { trackId: string } }[]
    }
    view.setWidth(800)
    await when(() => view.assemblyNames.length > 0)
    expect(view.assemblyNames).toEqual(['two'])
    await view.launchTrack('two_three')
    expect(session.snackbarMessages.filter(m => m.level === 'error')).toEqual(
      [],
    )
    expect(view.tracks.map(t => t.configuration.trackId)).toEqual(['two_three'])
  })

  it('shows a pairwise track on the band a caller names', async () => {
    const { view } = await jbOverStack()
    await view.trackContainers[1]!.launchTrack('two_three')
    expect(
      view.levels.map(l => l.tracks.map(t => t.configuration.trackId)),
    ).toEqual([[], ['two_three']])
  })

  it('refuses a pairwise track on a band between other assemblies, with an error notification', async () => {
    const { session, view } = await jbOverStack()
    const stack = view as unknown as {
      launchTrack: (trackId: string) => Promise<unknown>
    }
    expect(await stack.launchTrack('two_three')).toBeUndefined()
    expect(await view.trackContainers[0]!.launchTrack('two_three')).toBe(
      undefined,
    )
    expect(
      view.levels.map(l => l.tracks.map(t => t.configuration.trackId)),
    ).toEqual([[], []])
    expect(
      session.snackbarMessages
        .filter(m => m.level === 'error')
        .map(m => m.message),
    ).toEqual([
      expect.stringMatching(
        /Track "two_three" is on three, two, .* shows one, two/,
      ),
    ])
  })

  it('shows a pairwise track in a dotplot on its two assemblies, and a self-synteny track in a dotplot on one', async () => {
    const { session, jb } = await jbOverThree()
    for (const [assemblyNames, trackId] of [
      [['two', 'three'], 'two_three'],
      [['two', 'two'], 'two_two'],
    ] as const) {
      const dotplot = {
        type: 'DotplotView',
        views: assemblyNames.map(assembly => ({ assembly })),
      }
      await jb.addView(dotplot, 0)
      const view = jb.session.views.at(-1) as unknown as {
        launchTrack: (trackId: string) => Promise<unknown>
        tracks: { configuration: { trackId: string } }[]
      }
      await view.launchTrack(trackId)
      expect(view.tracks.map(t => t.configuration.trackId)).toEqual([trackId])
    }
    expect(session.snackbarMessages.filter(m => m.level === 'error')).toEqual(
      [],
    )
  })

  it('shows a track with its settings on the band its level names', async () => {
    const { session, view } = await jbOverStack()
    const settings = { hiddenFeatureKeys: [] }
    await view.launchTrack('two_three', { level: 1, settings })
    expect(takeLaunchSettingsReport(settings)).toMatchObject({
      applied: ['hiddenFeatureKeys'],
    })
    expect(
      view.levels.map(l => l.tracks.map(t => t.configuration.trackId)),
    ).toEqual([[], ['two_three']])
    expect(session.snackbarMessages.filter(m => m.level === 'error')).toEqual(
      [],
    )
  })

  it('refuses a launchTrack level that is not a band with an error notification, and rejects the positional form', async () => {
    const { session, view } = await jbOverStack()
    const form =
      'launchTrack takes (trackId, { level, settings, trackSnapshot, inlineConf }); display settings go under settings.'
    expect(await view.launchTrack('two_three', { level: 2 })).toBeUndefined()
    // @ts-expect-error the positional form an earlier beta took
    await expect(view.launchTrack('two_three', 1)).rejects.toThrow(form)
    await expect(
      // @ts-expect-error the positional form an earlier beta took
      view.launchTrack('two_three', { level: 1 }, {}),
    ).rejects.toThrow(form)
    expect(
      view.levels.map(l => l.tracks.map(t => t.configuration.trackId)),
    ).toEqual([[], []])
    expect(
      session.snackbarMessages
        .filter(m => m.level === 'error')
        .map(m => m.message),
    ).toEqual([
      expect.stringMatching(/level the index of one of its 2 bands, not 2/),
    ])
  })
})

// The fit report runs every family's getters on a live display without
// throwing, and tells a feature display by its own getter
test('the fit report reads a real display', async () => {
  const jb = await jbOverVolvox([
    {
      type: 'LinearGenomeView',
      displayedRegions: [
        { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
      ],
      tracks: [
        {
          type: 'FeatureTrack',
          configuration: 'a',
          displays: [
            {
              type: 'LinearBasicDisplay',
              configuration: 'a-LinearBasicDisplay',
            },
          ],
        },
      ],
    },
  ])
  const view = jb.session.views[0] as unknown as {
    getTrack: (id: string) => {
      activeDisplay: { configuration: object; setHeight: (px: number) => void }
    }
  }
  const display = view.getTrack('a').activeDisplay
  expect(fitReport(jb.session.views, { clipped: [], scrollBoxes: [] })).toBe(
    undefined,
  )
  // the getter the features rule tells a feature display by
  expect('truncatedFeatureCount' in display).toBe(true)
})
