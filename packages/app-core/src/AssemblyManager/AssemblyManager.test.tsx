import '@testing-library/jest-dom'

import { fireEvent, render, waitFor } from '@testing-library/react'

import AssemblyManager from './AssemblyManager.tsx'

jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getEnv: () => ({
    pluginManager: {
      getWidgetType: (name: string) => ({
        ReactComponent: ({
          model,
        }: {
          model: { target: { name: string } }
        }) => <div>{`${name} on ${model.target.name}`}</div>,
      }),
    },
  }),
}))

const assemblies = [
  {
    name: 'testAssembly',
    aliases: [],
    sequence: {
      type: 'testSequenceTrack',
      trackId: '',
      adapter: {
        type: 'testSeqAdapter',
        twoBitLocation: {
          uri: 'test.2bit',
          locationType: 'UriLocation',
        },
      },
    },
  },
]
const mockRootModel = {
  jbrowse: {
    assemblies,
    addAssemblyConf: jest.fn(),
    removeAssemblyConf: jest.fn(),
  },
  session: {
    adminMode: true,
    canEditAssembly: () => true,
    sessionAssemblies: [],
    assemblies,
    notify: jest.fn(),
    takenAssemblyNames: ['testAssembly'],
    addAssembly: jest.fn(),
    publishTrackConf: jest.fn(),
    removeAssembly: jest.fn(),
  },
}

test('renders successfully', async () => {
  const { findByText } = render(
    <AssemblyManager
      // @ts-expect-error
      session={mockRootModel.session}
      rootModel={mockRootModel}
      onClose={() => {}}
    />,
  )
  expect(await findByText('Assembly manager')).toBeTruthy()
})

test('opens up the Add Assembly Form when clicked', async () => {
  const { findByText } = render(
    <AssemblyManager
      // @ts-expect-error
      session={mockRootModel.session}
      rootModel={mockRootModel}
      onClose={() => {}}
    />,
  )
  fireEvent.click(await findByText('Add new assembly'))
  expect(await findByText('Submit')).toBeTruthy()
})

test('adds an assembly from a pasted URL (auto-detected)', async () => {
  const { getByText, getByRole, getByTestId } = render(
    <AssemblyManager
      // @ts-expect-error
      session={mockRootModel.session}
      rootModel={mockRootModel}
      onClose={() => {}}
    />,
  )
  fireEvent.click(getByText('Add new assembly'))

  // paste a FASTA url; the pane auto-detects the format and assembly name
  fireEvent.click(getByText('Open from a URL'))
  fireEvent.change(getByRole('textbox'), {
    target: { value: 'https://example.com/ce11.fa' },
  })
  expect(getByTestId('assembly-name')).toHaveValue('ce11')

  fireEvent.click(getByText('Submit'))
  await waitFor(() => {
    expect(mockRootModel.session.addAssembly).toHaveBeenCalledTimes(1)
  })
})

function submitUrl(url: string) {
  const session = {
    ...mockRootModel.session,
    notify: jest.fn(),
    addAssembly: jest.fn(),
    publishTrackConf: jest.fn(),
  }
  const { getByText, getByRole } = render(
    <AssemblyManager
      // @ts-expect-error
      session={session}
      rootModel={mockRootModel}
      onClose={() => {}}
    />,
  )
  fireEvent.click(getByText('Add new assembly'))
  fireEvent.click(getByText('Open from a URL'))
  fireEvent.change(getByRole('textbox'), { target: { value: url } })
  fireEvent.click(getByText('Submit'))
  return session
}

test('a GenBank file adds its feature track with the assembly', async () => {
  const session = submitUrl('https://example.com/pUC19.gbk')
  await waitFor(() => {
    expect(session.publishTrackConf).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'FeatureTrack',
        name: 'pUC19.gbk',
        assemblyNames: ['pUC19'],
        adapter: {
          type: 'GenbankAdapter',
          genbankLocation: {
            uri: 'https://example.com/pUC19.gbk',
            locationType: 'UriLocation',
          },
        },
      }),
    )
  })
  expect(session.addAssembly).toHaveBeenCalledTimes(1)
})

test('a name already taken is refused, and nothing is added', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  const session = submitUrl('https://example.com/testAssembly.gbk')
  await waitFor(() => {
    expect(session.notify).toHaveBeenCalledWith(
      expect.stringContaining('"testAssembly" is already open'),
      'error',
    )
  })
  expect(session.addAssembly).not.toHaveBeenCalled()
  expect(session.publishTrackConf).not.toHaveBeenCalled()
  error.mockRestore()
})

test('Submit is disabled until a sequence is provided', () => {
  const { getByText, getByRole } = render(
    <AssemblyManager
      // @ts-expect-error
      session={mockRootModel.session}
      rootModel={mockRootModel}
      onClose={() => {}}
    />,
  )
  fireEvent.click(getByText('Add new assembly'))
  expect(getByRole('button', { name: 'Submit' })).toBeDisabled()
})

test('deletes an assembly once the delete is confirmed', () => {
  const { getByTestId, getByRole } = render(
    <AssemblyManager
      // @ts-expect-error
      session={mockRootModel.session}
      rootModel={mockRootModel}
      onClose={() => {}}
    />,
  )
  fireEvent.click(getByTestId('testAssembly-delete'))
  expect(mockRootModel.session.removeAssembly).not.toHaveBeenCalled()
  fireEvent.click(getByRole('button', { name: 'Delete' }))
  expect(mockRootModel.session.removeAssembly).toHaveBeenCalledWith(
    'testAssembly',
  )
})

test('an assembly the user cannot edit says it is built in and has no buttons', () => {
  const { getByText, queryByTestId } = render(
    <AssemblyManager
      // @ts-expect-error
      session={{ ...mockRootModel.session, canEditAssembly: () => false }}
      rootModel={mockRootModel}
      onClose={() => {}}
    />,
  )
  expect(getByText('Built-in')).toBeTruthy()
  expect(queryByTestId('testAssembly-edit')).toBeNull()
  expect(queryByTestId('testAssembly-delete')).toBeNull()
})

test('closes when the Close button is clicked', () => {
  const onClose = jest.fn()
  const { getByText } = render(
    <AssemblyManager
      // @ts-expect-error
      session={mockRootModel.session}
      rootModel={mockRootModel}
      onClose={onClose}
    />,
  )
  fireEvent.click(getByText('Close'))
  expect(onClose).toHaveBeenCalled()
})

test('edits an assembly in the registered configuration editor', async () => {
  const { getByTestId, findByText, getByText } = render(
    <AssemblyManager
      // @ts-expect-error
      session={mockRootModel.session}
      rootModel={mockRootModel}
      onClose={() => {}}
    />,
  )
  fireEvent.click(getByTestId('testAssembly-edit'))
  expect(
    await findByText('ConfigurationEditorWidget on testAssembly'),
  ).toBeTruthy()
  fireEvent.click(getByText('Back'))
  expect(await findByText('Add new assembly')).toBeTruthy()
})

test.each(['Submit', 'Cancel'])(
  'opened with files staged, %s closes the dialog rather than returning to the table',
  async button => {
    const onClose = jest.fn()
    const { getByText } = render(
      <AssemblyManager
        // @ts-expect-error
        session={mockRootModel.session}
        onClose={onClose}
        initialFiles={[
          { uri: 'https://example.com/hg38.2bit', locationType: 'UriLocation' },
        ]}
      />,
    )
    fireEvent.click(getByText(button))
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  },
)
