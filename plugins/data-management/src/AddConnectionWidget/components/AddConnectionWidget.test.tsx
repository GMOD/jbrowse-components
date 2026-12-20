import '@testing-library/jest-dom'

import { ThemeProvider } from '@emotion/react'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { createTestSession } from '@jbrowse/web/testUtils'
import { render, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import AddConnectionWidget2 from './AddConnectionWidget.tsx'

import type { Widget } from '@jbrowse/core/util'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

function AddConnectionWidget({ model }: { model: Widget }) {
  return (
    <ThemeProvider theme={createJBrowseTheme()}>
      <AddConnectionWidget2 model={model} />
    </ThemeProvider>
  )
}

function makeSession() {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'volMyt1',
    sequence: {
      trackId: 'ref0',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            refName: 'ctgA',
            uniqueId: 'firstId',
            start: 0,
            end: 1000,
            seq: 'cattgttgcggagttgaacaACGGCATTAGGAACACTTCCGTCTCtcacttttatacgattatgattggttctttagccttggtttagattggtagtagtagcggcgctaatgctacctgaattgagaactcgagcgggggctaggcaaattctgattcagcctgacttctcttggaaccctgcccataaatcaaagggttagtgcggccaaaacgttggacaacggtattagaagaccaacctgaccaccaaaccgtcaattaaccggtatcttctcggaaacggcggttctctcctagatagcgatctgtggtctcaccatgcaatttaaacaggtgagtaaagattgctacaaatacgagactagctgtcaccagatgctgttcatctgttggctccttggtcgctccgttgtacccaggctactttgaaagagcgcagaatacttagacggtatcgatcatggtagcatagcattctgataacatgtatggagttcgaacatccgtctggggccggacggtccgtttgaggttggttgatctgggtgatagtcagcaagatagacgttagataacaaattaaaggattttaccttagattgcgactagtacaacggtacatcggtgattcgcgctctactagatcacgctatgggtaccataaacaaacggtggaccttctcaagctggttgacgcctcagcaacataggcttcctcctccacgcatctcagcataaaaggcttataaactgcttctttgtgccagagcaactcaattaagcccttggtaccgtgggcacgcattctgtcacggtgaccaactgttcatcctgaatcgccgaatgggactatttggtacaggaatcaagcggatggcactactgcagcttatttacgacggtattcttaaagtttttaagacaatgtatttcatgggtagttcggtttgttttattgctacacaggctcttgtagacgacctacttagcactacgg',
          },
        ],
      },
    },
  })
  const model = session.addWidget('AddConnectionWidget', 'addConnectionWidget')
  return { model, session }
}

function renderWidget() {
  const user = userEvent.setup()
  const { model, session } = makeSession()
  const result = render(<AddConnectionWidget model={model} />)
  return { ...result, session, model, user }
}

test('renders', () => {
  const { container } = renderWidget()
  expect(container).toMatchSnapshot()
}, 20000)

test('can handle a custom UCSC trackHub URL', async () => {
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(async (url: string | Request | URL) => {
      const urlText = `${url}`
      if (urlText.endsWith('hub.txt')) {
        return new Response(`hub TestHub
shortLabel Test Hub
longLabel Test Genome Informatics Hub for human DNase and RNAseq data
genomesFile genomes.txt
email genome@test.com
descriptionUrl test.html
`)
      } else if (urlText.endsWith('genomes.txt')) {
        return new Response(`genome volMyt1
trackDb hg19/trackDb.txt
`)
      } else if (urlText.endsWith('trackDb.txt')) {
        return new Response(`track dnaseSignal
bigDataUrl dnaseSignal.bigWig
shortLabel DNAse Signal
longLabel Depth of alignments of DNAse reads
type bigWig
`)
      }
      throw new Error('unknown')
    })

  const {
    session,
    user,
    findByText,
    getAllByRole,
    findAllByText,
    findByLabelText,
  } = renderWidget()
  expect(session.connections.length).toBe(0)
  await user.click(getAllByRole('combobox')[0]!)
  const ucscTrackHubSelection = await findAllByText('UCSC Track Hub')
  await user.click(ucscTrackHubSelection.at(-1)!)
  await user.click(await findByText('Next'))
  await user.type(await findByLabelText('name'), 'Test UCSC connection name')
  await user.type(
    await findByLabelText('Enter URL'),
    'https://test.com/hub.txt',
  )
  await user.click(await findByText('Connect'))
  expect(session.sessionConnections.length).toBe(1)
}, 20000)

// the schema defaults are placeholders, so the form starts blank and Connect
// waits for a name and a hub url rather than submitting 'nameOfConnection'
test('Connect waits for a name and a location', async () => {
  const { user, findByText, getAllByRole, findAllByText, findByLabelText } =
    renderWidget()
  await user.click(getAllByRole('combobox')[0]!)
  await user.click((await findAllByText('UCSC Track Hub')).at(-1)!)
  await user.click(await findByText('Next'))
  const connect = (await findByText('Connect')).closest('button')!
  expect(await findByLabelText('name')).toHaveValue('')
  expect(await findByLabelText('Enter URL')).toHaveValue('')
  expect(connect).toBeDisabled()
  await user.type(await findByLabelText('name'), 'My hub')
  expect(connect).toBeDisabled()
  await user.type(
    await findByLabelText('Enter URL'),
    'https://test.com/hub.txt',
  )
  expect(connect).toBeEnabled()
}, 20000)

test('a hub that cannot be read is not kept', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(global, 'fetch').mockRejectedValue(new Error('hub is down'))

  const {
    session,
    user,
    findByText,
    getAllByRole,
    findAllByText,
    findByLabelText,
  } = renderWidget()
  await user.click(getAllByRole('combobox')[0]!)
  await user.click((await findAllByText('UCSC Track Hub')).at(-1)!)
  await user.click(await findByText('Next'))
  await user.type(await findByLabelText('name'), 'Down hub')
  await user.type(
    await findByLabelText('Enter URL'),
    'https://test.com/hub.txt',
  )
  await user.click(await findByText('Connect'))

  await waitFor(() => {
    expect(session.snackbarMessages.map(m => m.message)).toContainEqual(
      expect.stringContaining('hub is down'),
    )
  })
  expect(session.connections.length).toBe(0)
}, 20000)

test('UCSC multi-genome hub auto-adds a missing assembly and its tracks', async () => {
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(async (url: string | Request | URL) => {
      const urlText = `${url}`
      if (urlText.endsWith('hub.txt')) {
        return new Response(`hub TestHub
shortLabel Test Hub
longLabel Test multi-genome assembly hub
genomesFile genomes.txt
email genome@test.com
`)
      } else if (urlText.endsWith('genomes.txt')) {
        return new Response(`genome newAssembly
trackDb newAssembly/trackDb.txt
twoBitPath newAssembly/newAssembly.2bit
description New Assembly
defaultPos chr1:1-1000
`)
      } else if (urlText.endsWith('trackDb.txt')) {
        return new Response(`track dnaseSignal
bigDataUrl dnaseSignal.bigWig
shortLabel DNAse Signal
longLabel Depth of alignments of DNAse reads
type bigWig
`)
      }
      throw new Error('unknown')
    })

  const {
    session,
    user,
    findByText,
    getAllByRole,
    findAllByText,
    findByLabelText,
  } = renderWidget()
  expect(session.assemblyManager.get('newAssembly')).toBeUndefined()
  await user.click(getAllByRole('combobox')[0]!)
  const ucscTrackHubSelection = await findAllByText('UCSC Track Hub')
  await user.click(ucscTrackHubSelection.at(-1)!)
  await user.click(await findByText('Next'))
  await user.type(await findByLabelText('name'), 'Multi-genome connection')
  await user.type(
    await findByLabelText('Enter URL'),
    'https://test.com/hub.txt',
  )
  await user.click(await findByText('Connect'))

  // doConnect runs async after the connection instance is created; wait for the
  // hub's track to land, then assert the missing assembly was auto-added
  await waitFor(() => {
    expect(session.connectionInstances[0]?.tracks.length).toBe(1)
  })
  expect(session.sessionAssemblies.some(a => a.name === 'newAssembly')).toBe(
    true,
  )
}, 20000)

test('can handle a custom JBrowse 1 data directory URL', async () => {
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(async (url: RequestInfo | URL) => {
      const urlText = `${url}`
      let responseText = ''
      if (urlText.endsWith('trackList.json')) {
        responseText = '{}'
      } else if (urlText.endsWith('refSeqs.json')) {
        responseText = '[]'
      }
      return new Response(responseText)
    })

  const {
    findByTestId,
    getAllByRole,
    findByText,
    findByPlaceholderText,
    findByLabelText,
    user,
    session,
  } = renderWidget()
  expect(session.connections.length).toBe(0)
  await user.click(getAllByRole('combobox')[0]!)
  await user.click(await findByText('JBrowse 1 Data'))
  await user.click(await findByText('Next'))
  await user.type(await findByLabelText('name'), 'testing')
  await user.type(
    await findByLabelText('Enter URL'),
    'https://test.com/jbrowse/data/',
  )
  await user.type(await findByPlaceholderText('add new'), 'volMyt1')
  await user.click(await findByTestId('stringArrayAdd-assemblyNames'))
  await user.click(await findByText('Connect'))
  expect(session.sessionConnections.length).toBe(1)
}, 20000)
