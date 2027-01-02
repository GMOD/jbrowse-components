import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import TrackType from '@jbrowse/core/pluggableElementTypes/TrackType'
import { createBaseTrackConfig } from '@jbrowse/core/pluggableElementTypes/models'
import { types } from '@jbrowse/mobx-state-tree'
import {
  SHOW_BOTH_BREAKENDS,
  launchBreakpointSplitView,
  linearGenomeViewOf,
  makeFindJunctionsNear,
} from '@jbrowse/sv-core'
import { fireEvent, render } from '@testing-library/react'

import { stateModelFactory } from '../stateModelFactory.ts'
import LaunchBreakendPanel from './LaunchBreakendPanel.tsx'

jest.mock('@jbrowse/sv-core', () => ({
  SHOW_BOTH_BREAKENDS: 'Show both breakends',
  breakpointSplitViewId: (owner: string) => owner,
  hasBreakpointSplitView: () => true,
  launchBreakpointSplitView: jest.fn(),
  linearGenomeViewOf: jest.fn(),
  makeFindJunctionsNear: jest.fn(() => () => Promise.resolve([])),
  navToLoc: jest.fn(),
  placesBothEnds: jest.requireActual('@jbrowse/sv-core').placesBothEnds,
}))
jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getSession: () => ({
    assemblyManager: {
      get: () => ({
        initialized: true,
        isValidRefName: (refName: string) => refName.startsWith('ctg'),
      }),
    },
  }),
}))

function widgetOnTrack() {
  const pluginManager = new PluginManager()
  pluginManager.addTrackType(
    () =>
      new TrackType({
        name: 'VariantTrack',
        configSchema: ConfigurationSchema(
          'VariantTrack',
          {},
          {
            baseConfiguration: createBaseTrackConfig(pluginManager),
            explicitIdentifier: 'trackId',
          },
        ),
        stateModel: types
          .model('VariantTrack', {
            id: types.identifier,
            type: types.literal('VariantTrack'),
          })
          .volatile(() => ({ adapterConfig: { type: 'VcfTabixAdapter' } })),
      }),
  )
  pluginManager.createPluggableElements()
  pluginManager.configure()
  return types
    .model({
      tracks: types.array(
        pluginManager.pluggableMstType('track', 'stateModel'),
      ),
      widget: stateModelFactory(pluginManager).views(() => ({
        get viewAssemblyName() {
          return 'volvox'
        },
      })),
    })
    .actions(self => ({
      closeTrack() {
        self.tracks.clear()
      },
    }))
    .create(
      {
        tracks: [{ id: 'bnd_track', type: 'VariantTrack' }],
        widget: {
          type: 'VariantFeatureWidget',
          track: 'bnd_track',
          trackId: 'calls',
        },
      },
      { pluginManager },
    )
}

const record = {
  uniqueId: 'bnd1',
  refName: 'ctgA',
  start: 100,
  end: 101,
  type: 'breakend',
  ALT: ['N[ctgB:500['],
}

test('the split view follows a chain through the track the record came from, and not once it is closed', () => {
  const root = widgetOnTrack()
  const { getByText } = render(
    <LaunchBreakendPanel
      model={root.widget}
      feature={record}
      locStrings={['ctgB:500']}
    />,
  )
  fireEvent.click(getByText(SHOW_BOTH_BREAKENDS))
  expect(
    jest.mocked(launchBreakpointSplitView).mock.lastCall![0].findJunctionsNear,
  ).toBeDefined()

  root.closeTrack()
  fireEvent.click(getByText(SHOW_BOTH_BREAKENDS))
  expect(
    jest.mocked(launchBreakpointSplitView).mock.lastCall![0].findJunctionsNear,
  ).toBeUndefined()
})

test('the chain skips the records the track hides', () => {
  const filters = [{ field: 'QUAL', gte: 30 }]
  jest.mocked(linearGenomeViewOf).mockReturnValueOnce({
    getTrack: () => ({ displays: [{ filters }] }),
  } as unknown as ReturnType<typeof linearGenomeViewOf>)
  const { getByText } = render(
    <LaunchBreakendPanel
      model={widgetOnTrack().widget}
      feature={record}
      locStrings={['ctgB:500']}
    />,
  )
  fireEvent.click(getByText(SHOW_BOTH_BREAKENDS))
  expect(jest.mocked(makeFindJunctionsNear).mock.lastCall![2]).toBe(filters)
})

test('a record with no linear view to copy tracks from opens its own track', () => {
  const root = widgetOnTrack()
  const { getByText } = render(
    <LaunchBreakendPanel
      model={root.widget}
      feature={record}
      locStrings={['ctgB:500']}
    />,
  )
  fireEvent.click(getByText(SHOW_BOTH_BREAKENDS))
  const args = jest.mocked(launchBreakpointSplitView).mock.lastCall![0]
  expect(args.defaultTrackIds).toEqual(['calls'])
  expect(args.stableViewId).toBe(`${root.widget.id}_calls`)
})

test('a mate on a contig the assembly lacks offers no split view', () => {
  const root = widgetOnTrack()
  const { queryByText } = render(
    <LaunchBreakendPanel
      model={root.widget}
      feature={{ ...record, ALT: ['N[hs37d5:500['] }}
      locStrings={['hs37d5:500']}
    />,
  )
  expect(queryByText(SHOW_BOTH_BREAKENDS)).toBeNull()
})
