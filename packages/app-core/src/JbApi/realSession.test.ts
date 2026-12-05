import { readConfObject } from '@jbrowse/core/configuration'
import { getEnv } from '@jbrowse/core/util'
// eslint-disable-next-line no-restricted-imports -- the module whose applySnapshot is made to throw
import * as mst from '@jbrowse/mobx-state-tree'
import { createTestSessionAsync } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import { createJbApi } from './jbApi.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})
jest.mock('@jbrowse/mobx-state-tree', () => {
  const actual = jest.requireActual<typeof mst>('@jbrowse/mobx-state-tree')
  return { ...actual, applySnapshot: jest.fn(actual.applySnapshot) }
})

const track = (trackId: string) => ({
  type: 'FeatureTrack',
  trackId,
  assemblyNames: ['volvox'],
  adapter: { type: 'FromConfigAdapter', features: [] },
})

const shownTrack = (trackId: string) => ({
  type: 'FeatureTrack',
  configuration: trackId,
  displays: [
    {
      type: 'LinearBasicDisplay',
      configuration: `${trackId}-LinearBasicDisplay`,
    },
  ],
})

async function jbOverVolvox(views: Record<string, unknown>[] = []) {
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
  return createJbApi(getEnv(session).pluginManager)
}

interface Doc extends Record<string, unknown> {
  views: { id: string; tracks: { configuration: string }[] }[]
}

function documentOf(jb: ReturnType<typeof createJbApi>): Doc {
  return structuredClone(mst.getSnapshot(jb.session))
}

test('a document that fails inside the apply leaves every view open', async () => {
  const jb = await jbOverVolvox([
    { type: 'LinearGenomeView' },
    { type: 'LinearGenomeView' },
  ])
  const ids = jb.session.views.map(v => v.id)
  const dropped = jb.session.views[1]
  const { applySnapshot } = jest.requireActual<typeof mst>(
    '@jbrowse/mobx-state-tree',
  )
  jest.mocked(mst.applySnapshot).mockImplementationOnce((target, snapshot) => {
    applySnapshot(target, snapshot)
    throw new Error('a lifecycle hook threw')
  })
  const document = documentOf(jb)
  document.views.pop()
  await expect(jb.setSession(document, 0)).rejects.toThrow(
    "jb.setSession could not apply the document, so it restored the session's snapshot; a view the document dropped is back as a new node, so re-read jb.view(): a lifecycle hook threw",
  )
  expect(jb.session.views.map(v => v.id)).toEqual(ids)
  expect(jb.session.views[1]).not.toBe(dropped)
})

test('a restore that fails too names both failures', async () => {
  const jb = await jbOverVolvox([
    { type: 'LinearGenomeView' },
    { type: 'LinearGenomeView' },
  ])
  jest
    .mocked(mst.applySnapshot)
    .mockImplementationOnce(() => {
      throw new Error('the document threw')
    })
    .mockImplementationOnce(() => {
      throw new Error('the restore threw')
    })
  const document = documentOf(jb)
  document.views.pop()
  const refusal = await jb.setSession(document, 0).catch((e: unknown) => e)
  expect(refusal).toMatchObject({
    message:
      'jb.setSession could not apply the document, and putting the session back failed too: the restore threw (the document failed with: the document threw)',
    cause: new Error('the document threw'),
  })
})

test('a track entry the document drops is closed', async () => {
  const jb = await jbOverVolvox([
    { type: 'LinearGenomeView', tracks: [shownTrack('a'), shownTrack('b')] },
  ])
  const view = jb.view()
  const shown = () => view.ownTracks.map(t => t.configuration.trackId)
  expect(shown()).toEqual(['a', 'b'])
  const dropped = documentOf(jb)
  dropped.views[0]!.tracks = dropped.views[0]!.tracks.filter(
    t => t.configuration !== 'b',
  )
  await jb.setSession(dropped, 0)
  expect(shown()).toEqual(['a'])

  const emptied = documentOf(jb)
  emptied.views[0]!.tracks = []
  await jb.setSession(emptied, 0)
  expect(shown()).toEqual([])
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

  async function jbOverStack() {
    fetchMock.mockResponse('')
    const session = await createTestSessionAsync({
      sessionSnapshot: { views: [] },
      jbrowseConfig: {
        assemblies: [assembly('one'), assembly('two'), assembly('three')],
        tracks: [paf('two_three', ['three', 'two'])],
      },
    })
    const jb = createJbApi(getEnv(session).pluginManager)
    await jb.addView(
      {
        type: 'LinearSyntenyView',
        views: [
          { assembly: 'one' },
          { assembly: 'two' },
          { assembly: 'three' },
        ],
      },
      0,
    )
    const view = jb.session.views[0] as unknown as {
      id: string
      setWidth: (width: number) => void
      levels: { tracks: { configuration: { trackId: string } }[] }[]
    }
    view.setWidth(800)
    await when(() => view.levels.length === 2)
    return { jb, view }
  }

  it('shows a pairwise track on its band, with no viewId', async () => {
    const { jb, view } = await jbOverStack()
    expect(
      await jb.addTrack({ trackId: 'two_three', settleMs: 0 }),
    ).toMatchObject({ shownInView: view.id })
    expect(
      view.levels.map(l => l.tracks.map(t => t.configuration.trackId)),
    ).toEqual([[], ['two_three']])
  })
})
