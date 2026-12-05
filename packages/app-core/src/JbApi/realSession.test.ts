import { readConfObject } from '@jbrowse/core/configuration'
import { getEnv } from '@jbrowse/core/util'
import { createTestSessionAsync } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import { createJbApi } from './jbApi.ts'
import { drainPageErrors, watchPageErrors } from './pageErrors.ts'

import type { JbApiOptions } from './jbApi.ts'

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
  const lgvOn = (assemblyName: string) => ({
    type: 'LinearGenomeView',
    displayedRegions: [{ refName: 'ctgA', start: 0, end: 1000, assemblyName }],
  })

  async function overTwoAssemblies() {
    const session = await createTestSessionAsync({
      sessionSnapshot: { views: [lgvOn('volvox')] },
      jbrowseConfig: {
        assemblies: [
          { name: 'volvox', aliases: ['vvx'], sequence: sequence('volvox') },
          { name: 'other', sequence: sequence('other') },
        ],
        tracks: [
          onAssemblies('here', ['volvox']),
          onAssemblies('aliased', ['vvx']),
          onAssemblies('elsewhere', ['other']),
          onAssemblies('both', ['other', 'volvox']),
          { ...track('nowhere'), assemblyNames: [] },
        ],
      },
    })
    const view = session.views[0] as unknown as {
      launchTrack: (
        trackId: string,
        initialSnapshot?: object,
        displayInitialSnapshot?: Record<string, unknown>,
        inlineConf?: Record<string, unknown>,
      ) => Promise<unknown>
      tracks: { configuration: { trackId: string } }[]
    }
    const shown = () => view.tracks.map(t => t.configuration.trackId)
    const errors = () =>
      session.snackbarMessages
        .filter(m => m.level === 'error')
        .map(m => m.message)
    return { session, view, shown, errors }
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

  it('refuses with an error notification a track on none of the assemblies the view shows', async () => {
    const { view, shown, errors } = await overTwoAssemblies()
    expect(await view.launchTrack('elsewhere')).toBeUndefined()
    expect(await view.launchTrack('other_refseq')).toBeUndefined()
    expect(shown()).toEqual([])
    expect(errors()).toEqual([
      expect.stringMatching(
        /Track "elsewhere" is on other, and the LinearGenomeView it was asked into shows volvox/,
      ),
      expect.stringMatching(/Track "other_refseq" is on other/),
    ])
  })

  it('shows a track on the view assembly, an alias of it, one of its assemblies, or none declared', async () => {
    const { view, shown, errors } = await overTwoAssemblies()
    for (const trackId of ['here', 'aliased', 'both', 'nowhere']) {
      await view.launchTrack(trackId)
    }
    expect(errors()).toEqual([])
    expect(shown()).toEqual(['here', 'aliased', 'both', 'nowhere'])
  })

  it('leaves a track the caller hands its config inline to the caller', async () => {
    const { view, shown, errors } = await overTwoAssemblies()
    await view.launchTrack(
      'inline',
      {},
      {},
      { ...track('inline'), assemblyNames: ['other'] },
    )
    expect(errors()).toEqual([])
    expect(shown()).toEqual(['inline'])
  })
})

describe('jb.addTrack reports the write its launch made', () => {
  const lgv = {
    type: 'LinearGenomeView',
    displayedRegions: [
      { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
    ],
  }
  beforeAll(async () => {
    await import('../../../../plugins/features/src/RenderFeatureDataRPC/executeRenderFeatureData.ts')
  })
  const heightOf = (jb: ReturnType<typeof createJbApi>) =>
    readConfObject(jb.trackModel('a').activeDisplay!.configuration, 'height')

  it('names what a first show wrote and what it did not', async () => {
    const jb = await jbOverVolvox([lgv])
    expect(
      await jb.addTrack({
        trackId: 'a',
        settings: { height: 333, nonsense: 1 },
        settleMs: 0,
      }),
    ).toMatchObject({
      settings: {
        applied: ['height'],
        unapplied: [{ key: 'nonsense', reason: 'no-slot' }],
        failed: [],
        skipped: [],
      },
    })
    expect(heightOf(jb)).toBe(333)
  })

  it('writes nothing past a display type the track cannot take, and says so', async () => {
    const jb = await jbOverVolvox([lgv])
    await jb.addTrack({ trackId: 'a', settleMs: 0 })
    const result = await jb.addTrack({
      trackId: 'a',
      settings: { type: 'LinearHicDisplay', height: 333 },
      settleMs: 0,
    })
    expect(result).toMatchObject({
      settings: {
        applied: [],
        unapplied: [],
        failed: [
          {
            key: 'type',
            error: expect.stringMatching(
              /cannot be shown as "LinearHicDisplay"/,
            ),
          },
        ],
        skipped: ['height'],
      },
    })
    expect(heightOf(jb)).toBe(100)
  })

  it('names why a first show failed rather than only that nothing is shown', async () => {
    const jb = await jbOverVolvox([lgv])
    await expect(
      jb.addTrack({
        trackId: 'a',
        settings: { type: 'LinearHicDisplay' },
        settleMs: 0,
      }),
    ).rejects.toThrow(
      /could not show "a": .*cannot be shown as "LinearHicDisplay"/,
    )
  })

  it('counts a display property applied only where a snapshot carried it', async () => {
    const jb = await jbOverVolvox([lgv])
    await jb.addTrack({ trackId: 'a', settleMs: 0 })
    expect(
      await jb.addTrack({
        trackId: 'a',
        settings: { parkedColors: { gene: 'red' } },
        settleMs: 0,
      }),
    ).toMatchObject({
      settings: {
        applied: [],
        unapplied: [{ key: 'parkedColors' }],
      },
    })
  })
})

describe('jb.addTrack into a real synteny view', () => {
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
        tracks: [paf('two_three', ['three', 'two'])],
      },
    })
    return createJbApi(getEnv(session).pluginManager)
  }

  async function jbOverStack() {
    const jb = await jbOverThree()
    const stack = {
      type: 'LinearSyntenyView',
      views: [{ assembly: 'one' }, { assembly: 'two' }, { assembly: 'three' }],
    }
    await jb.addView(stack, 0)
    const view = jb.session.views[0] as unknown as {
      id: string
      setWidth: (width: number) => void
      levels: { tracks: { configuration: { trackId: string } }[] }[]
    }
    view.setWidth(800)
    await when(() => view.levels.length === 2)
    return { jb, view }
  }

  it('shows a synteny track in a linear view on one of its assemblies', async () => {
    const jb = await jbOverThree()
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
    expect(
      jb.session.snackbarMessages.filter(m => m.level === 'error'),
    ).toEqual([])
    expect(view.tracks.map(t => t.configuration.trackId)).toEqual(['two_three'])
  })

  it('shows a pairwise track on its band, with no viewId', async () => {
    const { jb, view } = await jbOverStack()
    expect(
      await jb.addTrack({ trackId: 'two_three', settleMs: 0 }),
    ).toMatchObject({ shownInView: view.id })
    expect(
      view.levels.map(l => l.tracks.map(t => t.configuration.trackId)),
    ).toEqual([[], ['two_three']])
  })

  it('refuses a launchTrack level that is not a band, with an error notification', async () => {
    const { jb, view } = await jbOverStack()
    const stack = view as unknown as {
      launchTrack: (trackId: string, level?: unknown) => Promise<unknown>
    }
    expect(await stack.launchTrack('two_three', {})).toBeUndefined()
    expect(await stack.launchTrack('two_three', 2)).toBeUndefined()
    expect(
      view.levels.map(l => l.tracks.map(t => t.configuration.trackId)),
    ).toEqual([[], []])
    expect(
      jb.session.snackbarMessages
        .filter(m => m.level === 'error')
        .map(m => m.message),
    ).toEqual([
      expect.stringMatching(/level the index of one of its 2 bands, not \{\}/),
      expect.stringMatching(/level the index of one of its 2 bands, not 2/),
    ])
  })
})
