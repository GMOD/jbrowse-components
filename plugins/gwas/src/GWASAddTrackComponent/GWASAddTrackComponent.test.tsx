import { types } from '@jbrowse/mobx-state-tree'
import { fireEvent, render } from '@testing-library/react'

import GWASAddTrackComponent from './GWASAddTrackComponent.tsx'

// the add-track widget's slice the component reads and writes
const WidgetStub = types
  .model({
    mixinData: types.frozen<Record<string, unknown>>({}),
    mixinMissing: types.maybe(types.string),
    workflowForms: types.frozen<Record<string, object | undefined>>({}),
  })
  .views(() => ({
    get assembly() {
      return 'hg38'
    },
    get trackAdapterType() {
      return 'GWASAdapter'
    },
  }))
  .actions(self => ({
    setAssembly() {},
    setMixinData(data: Record<string, unknown>, missing?: string) {
      self.mixinData = data
      self.mixinMissing = missing
    },
    setWorkflowForm(key: string, form: object) {
      self.workflowForms = { ...self.workflowForms, [key]: form }
    },
  }))

test('the score fields reach the track config, take it back on unmount, and come back on remount', () => {
  const model = WidgetStub.create({}, { pluginManager: {} })
  const first = render(<GWASAddTrackComponent model={model} />)
  expect(model.mixinData).toEqual({ adapter: {} })

  fireEvent.change(first.getByLabelText('Score column'), {
    target: { value: 'pval' },
  })
  expect(model.mixinData).toEqual({ adapter: { scoreColumn: 'pval' } })

  first.unmount()
  expect(model.mixinData).toEqual({})

  const second = render(<GWASAddTrackComponent model={model} />)
  expect(model.mixinData).toEqual({ adapter: { scoreColumn: 'pval' } })
  expect(second.getByLabelText('Score column')).toHaveProperty('value', 'pval')
})

test('another LD file drops the index picked for the last one', () => {
  const model = WidgetStub.create({}, { pluginManager: {} })
  const { getAllByLabelText } = render(<GWASAddTrackComponent model={model} />)
  const typeUrl = (slot: number, value: string) => {
    fireEvent.change(getAllByLabelText('Enter URL')[slot]!, {
      target: { value },
    })
  }
  const indexUri = () =>
    (
      model.mixinData as {
        adapter: { ldAdapter: { index: { location: { uri: string } } } }
      }
    ).adapter.ldAdapter.index.location.uri

  typeUrl(0, 'http://host/a.ld.gz')
  typeUrl(1, 'http://host/elsewhere/a.tbi')
  expect(indexUri()).toBe('http://host/elsewhere/a.tbi')
  typeUrl(0, 'http://host/b.ld.gz')
  expect(indexUri()).toBe('http://host/b.ld.gz.tbi')
})

test('the score fields show each keystroke as it is typed', () => {
  const model = WidgetStub.create({}, { pluginManager: {} })
  const { getByLabelText } = render(<GWASAddTrackComponent model={model} />)
  const scoreColumn = getByLabelText('Score column')

  fireEvent.change(scoreColumn, { target: { value: 'p' } })
  expect(scoreColumn).toHaveProperty('value', 'p')
  fireEvent.change(scoreColumn, { target: { value: 'pv' } })
  expect(scoreColumn).toHaveProperty('value', 'pv')
  expect(model.mixinData).toEqual({ adapter: { scoreColumn: 'pv' } })
})
