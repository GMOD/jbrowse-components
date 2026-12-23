import PluginManager from '@jbrowse/core/PluginManager'
import {
  SHOW_BOTH_BREAKENDS,
  launchBreakpointSplitView,
} from '@jbrowse/sv-core'
import { fireEvent, render } from '@testing-library/react'

import { stateModelFactory } from '../stateModelFactory.ts'
import LaunchSvPanel from './LaunchSvPanel.tsx'

jest.mock('@jbrowse/sv-core', () => ({
  SHOW_BOTH_BREAKENDS: 'Show both breakends',
  breakpointSplitViewId: (owner: string) => owner,
  getAssemblyName: () => 'volvox',
  hasBreakpointSplitView: () => true,
  launchBreakpointSplitView: jest.fn(),
  linearGenomeViewOf: () => undefined,
  navToLoc: jest.fn(),
}))
jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getSession: () => ({}),
}))

test("a deletion's split view launches from a feature named for the record, on its own track where no linear view has tracks to copy", () => {
  const pluginManager = new PluginManager([])
  const widget = stateModelFactory(pluginManager).create(
    { type: 'VariantFeatureWidget', trackId: 'calls' },
    { pluginManager },
  )
  const { getByText } = render(
    <LaunchSvPanel
      model={widget}
      feature={{
        uniqueId: 'del1',
        refName: 'ctgA',
        start: 1000,
        end: 50_000,
        name: 'DEL_42',
        type: 'deletion',
      }}
    />,
  )
  fireEvent.click(getByText(SHOW_BOTH_BREAKENDS))
  const args = jest.mocked(launchBreakpointSplitView).mock.calls[0]![0]
  expect(args.feature.get('name')).toBe('DEL_42')
  expect(args.defaultTrackIds).toEqual(['calls'])
  expect(args.stableViewId).toBe(`${widget.id}_calls`)
})
