import { getConf, readConfObject, setConf } from '@jbrowse/core/configuration'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import { getPluginManager, volvoxConfigWithTracks } from './util.tsx'

import type { AnyConfigurationModel } from '@jbrowse/core/configuration'

const trackId = 'volvox_filtered_vcf'
const type = 'LinearVariantDisplay'
const byDefaults = { displays: undefined, displayDefaults: { height: 321 } }

interface ShownTrack {
  configuration: { displays: AnyConfigurationModel[] }
  displays: { configuration: AnyConfigurationModel }[]
  persistConfigurationNow: () => void
}

// The session names its display by type alone
async function openTrack(
  styling: Record<string, unknown>,
  { inline = false, displays = [{ type }] as Record<string, unknown>[] } = {},
) {
  const config = volvoxConfigWithTracks([trackId])
  const track = { ...config.tracks[0]!, ...styling }
  const { pluginManager, rootModel } = await getPluginManager({
    ...config,
    tracks: inline ? [] : [track],
  })
  const snapshot = {
    name: 'by type',
    views: [
      {
        type: 'LinearGenomeView',
        displayedRegions: [
          { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
        ],
        tracks: [
          {
            type: 'VariantTrack',
            configuration: inline ? track : trackId,
            displays,
          },
        ],
      },
    ],
  }
  await pluginManager.preloadSessionTypes(snapshot)
  rootModel.setSession(snapshot)
  const session = rootModel.session!
  const view = session.views[0] as unknown as { tracks: ShownTrack[] }
  return { session, view, shown: view.tracks[0]! }
}

test.each([
  ['displayDefaults', byDefaults],
  [
    'displayDefaults naming a type',
    { displays: undefined, displayDefaults: { type, height: 321 } },
  ],
  [
    'displays with an id of its own',
    { displays: [{ type, displayId: 'mine', height: 321 }] },
  ],
  [
    'displayDefaults under displays',
    {
      displays: [{ type, displayId: 'mine' }],
      displayDefaults: { height: 321 },
    },
  ],
])('a track styled by %s', async (_name, styling) => {
  const { shown } = await openTrack(styling)
  const display = shown.displays[0]!
  expect(shown.configuration.displays).toContain(display.configuration)
  expect(getConf(display, 'height')).toBe(321)
})

test('a display whose id belongs to an entry of another type', async () => {
  const { session, shown } = await openTrack(
    {
      displays: [
        { type: 'LinearMarkDisplay', displayId: 'd1' },
        { type, displayId: 'd2', height: 321 },
      ],
    },
    { displays: [{ type, configuration: 'd1' }] },
  )
  expect(getConf(shown.displays[0]!, 'height')).toBe(321)
  expect(session.snackbarMessages).toHaveLength(0)
})

test('a height lifted off such a display leaves the other entry alone', async () => {
  const { shown } = await openTrack(
    { displays: [{ type: 'LinearMarkDisplay', displayId: 'd1', height: 77 }] },
    { displays: [{ type, configuration: 'd1', heightPreConfig: 200 }] },
  )
  expect(getConf(shown.displays[0]!, 'height')).toBe(200)
  const mark = shown.configuration.displays.find(
    d => d.type === 'LinearMarkDisplay',
  )
  expect(mark && readConfObject(mark, 'height')).toBe(77)
})

test('an inline track config styled by displayDefaults', async () => {
  const { shown } = await openTrack(byDefaults, { inline: true })
  expect(getConf(shown.displays[0]!, 'height')).toBe(321)
})

test('an edit over displayDefaults is kept in the session', async () => {
  const { session, shown } = await openTrack(byDefaults)
  setConf(shown.displays[0]!.configuration, 'height', 222)
  shown.persistConfigurationNow()
  expect(getSnapshot(session)).toMatchObject({
    trackConfigDeltas: {
      [trackId]: {
        displays: [{ displayId: `${trackId}-${type}`, height: 222 }],
      },
    },
  })
})

test.each([
  ['no display', []],
  ['a display its config lacks', [{ type: 'LinearBasicDisplay' }]],
  [
    'an unknown id on a display its config lacks',
    [{ type: 'LinearBasicDisplay', configuration: 'nope' }],
  ],
  [
    'a second display its config lacks',
    [{ type }, { type: 'LinearBasicDisplay' }],
  ],
])(
  'a track opened with %s is dropped with a notice',
  async (_name, displays) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const { session, view } = await openTrack(byDefaults, { displays })
    expect(view.tracks).toHaveLength(0)
    expect(session.snackbarMessages.map(m => m.message)).toEqual([
      `Removed 1 track that could not be loaded: ${trackId}`,
    ])
    error.mockRestore()
  },
)

test('a display carrying its config inline is kept', async () => {
  const inlineConf = { type: 'LinearBasicDisplay', displayId: 'placeholderId' }
  const { view } = await openTrack(byDefaults, {
    displays: [{ type: 'LinearBasicDisplay', configuration: inlineConf }],
  })
  expect(view.tracks).toHaveLength(1)
})
