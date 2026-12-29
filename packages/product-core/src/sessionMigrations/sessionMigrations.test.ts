import { ConfigurationSchema } from '@jbrowse/core/configuration'
import DisplayType from '@jbrowse/core/pluggableElementTypes/DisplayType'
import { types } from '@jbrowse/mobx-state-tree'

import { migrateSessionSnapshot, migratedDisplayInstanceKeys } from './index.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

type DisplayArgs = ConstructorParameters<typeof DisplayType>[0]

function display(
  name: string,
  extra: Partial<DisplayArgs> = {},
  retired?: Record<string, (value: unknown) => Record<string, unknown>>,
) {
  return new DisplayType({
    name,
    // the slots the lifts below land on, since a closed schema keeps a lifted
    // member only where a slot takes it
    configSchema: ConfigurationSchema(
      name,
      {
        color: { type: 'color', defaultValue: '#000' },
        height: { type: 'number', defaultValue: 100 },
        otherBand: { type: 'boolean', defaultValue: true },
        band: ConfigurationSchema(`${name}Band`, {
          show: { type: 'boolean', defaultValue: true },
          height: { type: 'number', defaultValue: 45 },
        }),
      },
      { retired, closed: true },
    ),
    stateModel: types.model(name, {}),
    trackType: 'FeatureTrack',
    viewType: 'LinearGenomeView',
    ReactComponent: () => null,
    ...extra,
  })
}

const pluginManager = {
  getDisplayElements: () => [
    display(
      'BandedDisplay',
      {
        retiredTypes: [
          {
            type: 'OneBandDisplay',
            migrate: e => ({ otherBand: false, ...e }),
          },
          {
            type: 'BandlessDisplay',
            migrate: e => ({ band: { show: false }, ...e }),
          },
        ],
        retiredState: {
          keys: ['colorSetting', 'subNode', 'bandSetting'],
          lift: i => ({
            ...(i.colorSetting === undefined
              ? {}
              : { legacyColor: i.colorSetting }),
            ...(i.bandSetting === undefined
              ? {}
              : { legacyBand: i.bandSetting }),
          }),
        },
      },
      {
        legacyColor: color => ({ color }),
        legacyBand: band => ({ band }),
      },
    ),
    display('PlainDisplay'),
    display('HeightlessDisplay', {
      configSchema: ConfigurationSchema('HeightlessDisplay', {}),
    }),
  ],
} as unknown as PluginManager

function lgv(tracks: unknown[], extra: Record<string, unknown> = {}) {
  return {
    name: 'test',
    views: [{ id: 'v', type: 'LinearGenomeView', tracks }],
    ...extra,
  }
}

function track(trackId: string, displays: Record<string, unknown>[]) {
  return {
    id: `${trackId}-view`,
    type: 'FeatureTrack',
    configuration: trackId,
    displays,
  }
}

const migrate = (snap: Record<string, unknown>) =>
  migrateSessionSnapshot(snap, pluginManager)

const firstInstance = (result: Record<string, unknown>) =>
  (result.views as any)[0].tracks[0].displays[0]

test('a session this build wrote comes back by identity', () => {
  const snap = lgv([
    track('t', [
      { id: 'd', type: 'BandedDisplay', configuration: 't-BandedDisplay' },
    ]),
  ])
  expect(migrate(snap)).toBe(snap)
  const noViews = { name: 'no views' }
  expect(migrate(noViews)).toBe(noViews)
})

test('a retired instance loads as its successor, under the id the successor mints', () => {
  const result = migrate(
    lgv([
      track('t', [
        { id: 'd', type: 'OneBandDisplay', configuration: 't-OneBandDisplay' },
      ]),
    ]),
  )
  expect(firstInstance(result)).toEqual({
    id: 'd',
    type: 'BandedDisplay',
    configuration: 't-BandedDisplay',
  })
  expect(result.trackConfigDeltas).toEqual({
    t: {
      trackId: 't',
      displays: [
        {
          type: 'BandedDisplay',
          displayId: 't-BandedDisplay',
          otherBand: false,
        },
      ],
    },
  })
})

test('a custom config id is kept', () => {
  const result = migrate(
    lgv([
      track('t', [{ id: 'd', type: 'OneBandDisplay', configuration: 'mine' }]),
    ]),
  )
  expect(firstInstance(result).configuration).toBe('mine')
  expect((result.trackConfigDeltas as any).t.displays[0].displayId).toBe('mine')
})

test('a retired instance naming no config id still supplies its settings', () => {
  const result = migrate(
    lgv([track('t', [{ id: 'd', type: 'OneBandDisplay' }])]),
  )
  expect(firstInstance(result).configuration).toBe('t-BandedDisplay')
  expect((result.trackConfigDeltas as any).t.displays).toEqual([
    { type: 'BandedDisplay', displayId: 't-BandedDisplay', otherBand: false },
  ])
})

test('lifted state runs through the retired type and the display’s own rewrite', () => {
  const result = migrate(
    lgv([
      track('t', [
        {
          id: 'd',
          type: 'OneBandDisplay',
          configuration: 't-OneBandDisplay',
          colorSetting: 'red',
          subNode: { x: 1 },
          heightPreConfig: 333,
          live: true,
        },
      ]),
    ]),
  )
  expect(firstInstance(result)).toEqual({
    id: 'd',
    type: 'BandedDisplay',
    configuration: 't-BandedDisplay',
    live: true,
  })
  expect((result.trackConfigDeltas as any).t.displays[0]).toEqual({
    type: 'BandedDisplay',
    displayId: 't-BandedDisplay',
    otherBand: false,
    color: 'red',
    height: 333,
  })
})

test('heightPreConfig is shed where the display has no height slot', () => {
  const result = migrate(
    lgv([
      track('t', [
        {
          id: 'd',
          type: 'HeightlessDisplay',
          configuration: 't-HeightlessDisplay',
          heightPreConfig: 120,
        },
      ]),
    ]),
  )
  expect(firstInstance(result).heightPreConfig).toBeUndefined()
  expect(result.trackConfigDeltas).toBeUndefined()
})

test('heightPreConfig reaches the height slot of any display type', () => {
  const result = migrate(
    lgv([
      track('t', [
        {
          id: 'd',
          type: 'PlainDisplay',
          configuration: 't-PlainDisplay',
          heightPreConfig: 120,
        },
      ]),
    ]),
  )
  expect(firstInstance(result).heightPreConfig).toBeUndefined()
  expect((result.trackConfigDeltas as any).t.displays[0]).toEqual({
    type: 'PlainDisplay',
    displayId: 't-PlainDisplay',
    height: 120,
  })
})

test('merges into an existing delta entry for the display', () => {
  const result = migrate(
    lgv(
      [
        track('t', [
          {
            id: 'd',
            type: 'BandedDisplay',
            configuration: 't-BandedDisplay',
            colorSetting: 'red',
          },
        ]),
      ],
      {
        trackConfigDeltas: {
          t: {
            trackId: 't',
            displays: [{ displayId: 't-BandedDisplay', height: 321 }],
          },
        },
      },
    ),
  )
  expect((result.trackConfigDeltas as any).t.displays).toEqual([
    { displayId: 't-BandedDisplay', height: 321, color: 'red' },
  ])
})

test('a session track takes the settings in place, on the entry still spelling the retired type', () => {
  const result = migrate(
    lgv(
      [
        track('st', [
          {
            id: 'd',
            type: 'OneBandDisplay',
            configuration: 'st-OneBandDisplay',
            colorSetting: 'red',
          },
        ]),
      ],
      {
        sessionTracks: [
          {
            trackId: 'st',
            type: 'FeatureTrack',
            displays: [
              {
                type: 'OneBandDisplay',
                displayId: 'st-OneBandDisplay',
                height: 50,
              },
            ],
          },
        ],
      },
    ),
  )
  expect(result.trackConfigDeltas).toBeUndefined()
  expect((result.sessionTracks as any)[0].displays).toEqual([
    {
      type: 'OneBandDisplay',
      displayId: 'st-OneBandDisplay',
      height: 50,
      otherBand: false,
      color: 'red',
    },
  ])
})

test('settings pass over a session track entry of another type under their id', () => {
  const other = { type: 'PlainDisplay', displayId: 'd1', height: 50 }
  const result = migrate(
    lgv(
      [track('st', [{ id: 'd', type: 'OneBandDisplay', configuration: 'd1' }])],
      {
        sessionTracks: [
          { trackId: 'st', type: 'FeatureTrack', displays: [other] },
        ],
      },
    ),
  )
  expect((result.sessionTracks as any)[0].displays).toEqual([
    other,
    { type: 'BandedDisplay', displayId: 'st-BandedDisplay', otherBand: false },
  ])
})

test('reaches the panels of a view that holds views', () => {
  const result = migrate({
    name: 'test',
    views: [
      {
        type: 'LinearSyntenyView',
        views: [
          {
            type: 'LinearGenomeView',
            tracks: [
              track('t', [
                {
                  id: 'd',
                  type: 'OneBandDisplay',
                  configuration: 't-OneBandDisplay',
                },
              ]),
            ],
          },
        ],
      },
    ],
  })
  expect((result.views as any)[0].views[0].tracks[0].displays[0].type).toBe(
    'BandedDisplay',
  )
})

// a synteny view's panels share one display config
test('the last panel wins when two panels lift into one display config', () => {
  const panel = (height: number) => ({
    type: 'LinearGenomeView',
    tracks: [
      track('t', [
        {
          id: `d${height}`,
          type: 'PlainDisplay',
          configuration: 't-PlainDisplay',
          heightPreConfig: height,
        },
      ]),
    ],
  })
  const result = migrate({
    name: 'test',
    views: [{ type: 'LinearSyntenyView', views: [panel(100), panel(200)] }],
  })
  expect((result.trackConfigDeltas as any).t.displays).toEqual([
    { type: 'PlainDisplay', displayId: 't-PlainDisplay', height: 200 },
  ])
})

test('two panels lifting into one band object keep both members', () => {
  const panel = (bandSetting: Record<string, unknown>) => ({
    type: 'LinearGenomeView',
    tracks: [
      track('t', [
        {
          id: `d${Object.keys(bandSetting)[0]}`,
          type: 'BandedDisplay',
          configuration: 't-BandedDisplay',
          bandSetting,
        },
      ]),
    ],
  })
  const result = migrate({
    name: 'test',
    views: [
      {
        type: 'LinearSyntenyView',
        views: [panel({ show: false }), panel({ height: 80 })],
      },
    ],
  })
  expect((result.trackConfigDeltas as any).t.displays).toEqual([
    {
      type: 'BandedDisplay',
      displayId: 't-BandedDisplay',
      band: { show: false, height: 80 },
    },
  ])
})

test.each([
  ['OneBandDisplay', 'BandlessDisplay'],
  ['BandlessDisplay', 'OneBandDisplay'],
])('%s beside %s does not hide the band one of them drew', (a, b) => {
  const view = (type: string) => ({
    type: 'LinearGenomeView',
    tracks: [track('t', [{ id: type, type, configuration: `t-${type}` }])],
  })
  const result = migrate({ name: 'test', views: [view(a), view(b)] })
  expect((result.trackConfigDeltas as any).t.displays).toEqual([
    {
      type: 'BandedDisplay',
      displayId: 't-BandedDisplay',
      otherBand: false,
      band: {},
    },
  ])
})

test('an unknown display type is left for the prune', () => {
  const snap = lgv([
    track('t', [{ id: 'd', type: 'Gone', configuration: 't-Gone' }]),
  ])
  expect(migrate(snap)).toBe(snap)
})

test('the honoured instance keys come off the DisplayTypes', () => {
  expect(migratedDisplayInstanceKeys(pluginManager)).toEqual({
    '*': ['heightPreConfig'],
    BandedDisplay: ['colorSetting', 'subNode', 'bandSetting'],
  })
})
