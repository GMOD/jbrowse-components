import { act, fireEvent, render } from '@testing-library/react'
import { action, observable } from 'mobx'

import MultiMAFWidget from './AddTrackWorkflow.tsx'
import { MAF_WORKFLOW } from './workflowName.ts'

import type { AddTrackWorkflowModel, FileLocation } from '@jbrowse/core/util'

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

const model = observable(
  {
    assembly: 'hg38',
    setAssembly: () => {},
    workflowForms: {},
    setWorkflowForm(key: string, form: object) {
      this.workflowForms = { ...this.workflowForms, [key]: form }
    },
  },
  { setWorkflowForm: action },
) as unknown as AddTrackWorkflowModel

function typeUrl(input: HTMLElement, uri: string) {
  fireEvent.change(input, { target: { value: uri } })
}

function submittedAdapter() {
  const { conf } = mockAddTrackFromWidget.mock.lastCall![0] as {
    conf: { adapter: Record<string, unknown> }
  }
  return conf.adapter
}

test('a file-type change drops the index and summary picks', () => {
  const { getAllByTestId, getByLabelText, getByRole } = render(
    <MultiMAFWidget model={model} />,
  )
  fireEvent.click(getByLabelText('MAF (tabix-indexed)'))
  const [data, index, summary] = getAllByTestId('urlInput')
  typeUrl(data!, 'https://x.com/a.taf.gz')
  typeUrl(index!, 'https://x.com/a.maf.gz.tbi')
  typeUrl(summary!, 'https://x.com/summary.bed.gz')

  fireEvent.click(getByLabelText('TAF (Taffy, bgzip-compressed)'))
  fireEvent.click(getByRole('button', { name: 'Submit' }))
  const taf = submittedAdapter()
  expect(taf.taiLocation).toMatchObject({ uri: 'https://x.com/a.taf.gz.tai' })
  expect(taf.summaryAdapter).toBeUndefined()

  typeUrl(getAllByTestId('urlInput')[2]!, 'https://x.com/summary.bed.gz')
  fireEvent.click(getByLabelText('bigMaf'))
  fireEvent.click(getByRole('button', { name: 'Submit' }))
  expect(submittedAdapter().summaryAdapter).toBeUndefined()
})

const blob = (name: string): FileLocation => ({
  name,
  blobId: name,
  locationType: 'BlobLocation',
})

function fill(form: object) {
  act(() => {
    model.setWorkflowForm(MAF_WORKFLOW, {
      ...model.workflowForms[MAF_WORKFLOW],
      ...form,
    })
  })
}

test('a summary BED picked from this computer asks for its index', () => {
  const { getByRole, getByText, queryByText } = render(
    <MultiMAFWidget model={model} />,
  )
  const submit = () => {
    fireEvent.click(getByRole('button', { name: 'Submit' }))
  }
  fill({
    fileTypeChoice: 'MafTabixAdapter',
    loc: { uri: 'https://x.com/a.bed.gz', locationType: 'UriLocation' },
    indexLoc: undefined,
    summaryLoc: {
      uri: 'https://x.com/s.bed.gz',
      locationType: 'UriLocation',
    },
  })
  expect(queryByText('Summary BED index')).toBeNull()

  const summaryLoc = blob('s.bed.gz')
  fill({ summaryLoc })
  expect(getByText('Summary BED index')).toBeTruthy()
  mockAddTrackFromWidget.mockClear()
  submit()
  expect(mockAddTrackFromWidget).not.toHaveBeenCalled()
  expect(getByText(/supply the \.tbi index of s\.bed\.gz/)).toBeTruthy()

  const summaryIndexLoc = blob('s.bed.gz.tbi')
  fill({ summaryIndexLoc })
  submit()
  expect(submittedAdapter().summaryAdapter).toMatchObject({
    bedGzLocation: summaryLoc,
    index: { location: summaryIndexLoc },
  })
})

test.each([
  ['MafTabixAdapter', /the index next to the file is used/],
  ['BgzipTaffyAdapter', /the \.tai next to the file is used/],
  ['BgzipMafAdapter', /the \.tai next to the file is used/],
])('%s index picker opens on File for a local main file', (type, sibling) => {
  const { getAllByRole, getByText, queryByText } = render(
    <MultiMAFWidget model={model} />,
  )
  const indexToggle = () =>
    getAllByRole('button', { name: 'local file' })[1]!.getAttribute(
      'aria-pressed',
    )
  fill({
    fileTypeChoice: type,
    loc: { uri: 'https://x.com/a.gz', locationType: 'UriLocation' },
    indexLoc: undefined,
    summaryLoc: undefined,
    summaryIndexLoc: undefined,
  })
  expect(getByText(sibling)).toBeTruthy()
  expect(indexToggle()).toBe('false')

  fill({ loc: blob('a.gz') })
  expect(queryByText(sibling)).toBeNull()
  expect(getByText(/^Required\./)).toBeTruthy()
  expect(indexToggle()).toBe('true')
})
