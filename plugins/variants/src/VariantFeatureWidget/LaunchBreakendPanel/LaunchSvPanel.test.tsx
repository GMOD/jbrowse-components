import PluginManager from '@jbrowse/core/PluginManager'
import { junctionEnds } from '@jbrowse/core/util/svAlt'
import {
  SHOW_BOTH_BREAKENDS,
  launchBreakpointSplitView,
} from '@jbrowse/sv-core'
import { fireEvent, render } from '@testing-library/react'

import { stateModelFactory } from '../stateModelFactory.ts'
import LaunchSvPanel from './LaunchSvPanel.tsx'

import type { VCFFeatureSerialized } from '../types.ts'

jest.mock('@jbrowse/sv-core', () => ({
  SHOW_BOTH_BREAKENDS: 'Show both breakends',
  breakpointSplitViewId: (owner: string) => owner,
  hasBreakpointSplitView: () => true,
  launchBreakpointSplitView: jest.fn(),
  linearGenomeViewOf: () => undefined,
  navToLoc: jest.fn(),
}))
jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getSession: () => ({}),
}))

function launchedFrom(feature: VCFFeatureSerialized) {
  const pluginManager = new PluginManager([])
  const widget = stateModelFactory(pluginManager)
    .views(() => ({
      get viewAssemblyName() {
        return 'volvox'
      },
    }))
    .create(
      { type: 'VariantFeatureWidget', trackId: 'calls' },
      { pluginManager },
    )
  const { getByText } = render(
    <LaunchSvPanel model={widget} feature={feature} />,
  )
  fireEvent.click(getByText(SHOW_BOTH_BREAKENDS))
  return {
    widget,
    args: jest.mocked(launchBreakpointSplitView).mock.lastCall![0],
  }
}

test("a deletion's split view launches from a feature named for the record, on its own track where no linear view has tracks to copy", () => {
  const { widget, args } = launchedFrom({
    uniqueId: 'del1',
    refName: 'ctgA',
    start: 1000,
    end: 50_000,
    name: 'DEL_42',
    type: 'deletion',
  })
  expect(args.feature.get('name')).toBe('DEL_42')
  expect(args.defaultTrackIds).toEqual(['calls'])
  expect(args.stableViewId).toBe(`${widget.id}_calls`)
})

test("an inversion's split view turns by the strands its record states", () => {
  const { args } = launchedFrom({
    uniqueId: 'inv1',
    refName: 'ctgA',
    start: 1000,
    end: 50_000,
    type: 'inversion',
    ALT: ['<INV>'],
    INFO: { CHR2: ['ctgA'], END: [50_000], STRANDS: ['++'] },
  })
  expect(junctionEnds(args.feature)).toMatchObject({
    own: { keeps: -1 },
    mate: { keeps: -1 },
  })
})
