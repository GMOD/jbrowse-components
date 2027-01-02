import '@testing-library/jest-dom'

import { validateConfig } from '@jbrowse/config-validator'
import { createTestSession } from '@jbrowse/web/testUtils'
import { fireEvent, render, waitFor } from '@testing-library/react'

import PasteConfigWorkflow from './PasteConfigWorkflow.tsx'
import * as check from './checkPastedTracks.ts'

import type { AddTrackModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// the first check compiles the schema, which a loaded machine takes longer over
// than a test may
beforeAll(() => {
  validateConfig({})
}, 60_000)

afterEach(() => {
  jest.restoreAllMocks()
})

const track = {
  trackId: 'genes',
  name: 'genes',
  type: 'FeatureTrack',
  assemblyNames: ['volMyt1'],
  adapter: { type: 'FromConfigAdapter', features: [] },
}
const misspelled = {
  ...track,
  displays: [{ type: 'LinearBasicDisplay', heigth: 200 }],
}

function setup() {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'volMyt1',
    sequence: {
      trackId: 'sequenceConfigId',
      type: 'ReferenceSequenceTrack',
      adapter: { type: 'FromConfigSequenceAdapter', features: [] },
    },
  })
  const view = session.addView('LinearGenomeView', {})
  const model = session.addWidget('AddTrackWidget', 'addTrackWidget', {
    view: view.id,
  }) as AddTrackModel
  const form = render(<PasteConfigWorkflow model={model} />)
  const paste = (conf: unknown) => {
    fireEvent.change(form.getByPlaceholderText(/Paste track config/), {
      target: { value: JSON.stringify(conf) },
    })
  }
  return { ...form, session, paste }
}

test('a correct track is added with no list', async () => {
  const { session, paste, getByText, queryByRole } = setup()
  paste(track)
  fireEvent.click(getByText('Submit'))
  await waitFor(() => {
    expect(session.getTrackById('genes')).toBeTruthy()
  })
  expect(queryByRole('alert')).toBeNull()
})

test('a misspelled setting is listed, and "Add anyway" adds the track', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  const { session, paste, findByText, getByText, getByRole } = setup()
  paste(misspelled)
  fireEvent.click(getByText('Submit'))
  expect(getByText('Checking…')).toBeDisabled()
  const anyway = await findByText('Add anyway')
  expect(getByRole('alert')).toHaveTextContent(/heigth.*Did you mean "height"/)
  expect(session.getTrackById('genes')).toBeUndefined()
  fireEvent.click(anyway)
  await waitFor(() => {
    expect(session.getTrackById('genes')).toBeTruthy()
  })
})

test('editing the text clears the list, and the next submit checks again', async () => {
  const { paste, findByText, getByText, queryByRole } = setup()
  paste(misspelled)
  fireEvent.click(getByText('Submit'))
  await findByText('Add anyway')
  paste({ ...misspelled, name: 'renamed' })
  expect(queryByRole('alert')).toBeNull()
  fireEvent.click(getByText('Submit'))
  await findByText('Add anyway')
})

test('closing the form during the check adds nothing', async () => {
  const { promise, resolve } = Promise.withResolvers<[]>()
  jest.spyOn(check, 'checkPastedTracks').mockReturnValue(promise)
  const { session, paste, getByText, unmount } = setup()
  paste(track)
  fireEvent.click(getByText('Submit'))
  unmount()
  resolve([])
  await new Promise(r => setTimeout(r, 0))
  expect(session.getTrackById('genes')).toBeUndefined()
})

test('a check that cannot load adds the track', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  jest
    .spyOn(check, 'checkPastedTracks')
    .mockRejectedValue(new Error('Loading chunk 1 failed'))
  const { session, paste, getByText } = setup()
  paste(misspelled)
  fireEvent.click(getByText('Submit'))
  await waitFor(() => {
    expect(session.getTrackById('genes')).toBeTruthy()
  })
})
