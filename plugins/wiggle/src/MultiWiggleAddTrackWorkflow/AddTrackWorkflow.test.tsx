import { fireEvent, render } from '@testing-library/react'
import { observable } from 'mobx'

import MultiRowAddTrackWorkflow from './AddTrackWorkflow.tsx'
import { MULTI_ROW_WORKFLOW } from './workflowName.ts'

import type { StackKind } from './util.ts'
import type { AddTrackWorkflowModel } from '@jbrowse/core/util'

const mockAddTrackFromWidget = jest.fn()

jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual<object>('@jbrowse/core/util'),
  getSession: () => ({}),
  getEnv: () => ({ pluginManager: {} }),
  addTrackFromWidget: (args: unknown) => {
    mockAddTrackFromWidget(args)
  },
}))

jest.mock('@jbrowse/core/ui', () => ({
  ...jest.requireActual<object>('@jbrowse/core/ui'),
  AssemblySelector: () => null,
}))

test.each<[StackKind, string]>([
  ['quantitative', 'MultiQuantitativeTrack'],
  ['feature', 'FeatureTrack'],
  ['gwas', 'GWASTrack'],
])('Submit adds a stack of %s files as a %s', (kind, type) => {
  mockAddTrackFromWidget.mockClear()
  const tracks = ['a', 'b'].map(name => ({
    id: name,
    name,
    member: { name, kind, conf: { type: 'SomeAdapter', source: name } },
  }))
  const form = {
    inputMode: 'paste',
    inputVal: '',
    tracks,
    refusals: [],
    trackName: 'Stack',
  }
  const model = observable({
    assembly: 'hg38',
    setAssembly: () => {},
    workflowForms: { [MULTI_ROW_WORKFLOW]: form },
    setWorkflowForm: () => {},
  }) as unknown as AddTrackWorkflowModel
  const { getByRole } = render(<MultiRowAddTrackWorkflow model={model} />)
  fireEvent.click(getByRole('button', { name: 'Submit' }))
  expect(mockAddTrackFromWidget.mock.lastCall?.[0]).toMatchObject({
    conf: {
      type,
      adapter: { subadapters: [{ source: 'a' }, { source: 'b' }] },
    },
  })
})
