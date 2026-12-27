import '@testing-library/jest-dom'

import { render } from '@testing-library/react'

import GetSequenceDialog from './GetSequenceDialog.tsx'

const mockDelayOf: Record<string, number> = { chr1: 30, chr2: 0 }
const mockSequenceOf: Record<string, string> = { chr1: 'AAAA', chr2: 'CC' }

jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getSession: () => ({}),
}))
jest.mock('@jbrowse/core/util/fetchSeq', () => ({
  fetchSeq: async ({ refName }: { refName: string }) => {
    await new Promise(resolve => setTimeout(resolve, mockDelayOf[refName]))
    return mockSequenceOf[refName] ?? ''
  },
}))

function open(regions: [string, number, string?][]) {
  return render(
    <GetSequenceDialog
      model={{}}
      regions={regions.map(([refName, end, assemblyName = 'hg']) => ({
        assemblyName,
        refName,
        start: 0,
        end,
      }))}
      handleClose={() => {}}
    />,
  )
}

test('lists regions in selection order, whichever answers first', async () => {
  const { findByDisplayValue } = open([
    ['chr1', 4],
    ['chr2', 2],
  ])
  expect(await findByDisplayValue(/AAAA/)).toHaveValue(
    '>chr1:1-4\nAAAA\n>chr2:1-2\nCC',
  )
})

test('two genomes are told apart, and a region past the end stops at it', async () => {
  const { findByDisplayValue } = open([
    ['chr1', 10],
    ['chr1', 4, 'mm'],
  ])
  expect(await findByDisplayValue(/AAAA/)).toHaveValue(
    '>{hg}chr1:1-4\nAAAA\n>{mm}chr1:1-4\nAAAA',
  )
})

test('a region the sequence lacks is an error, not a silently shorter FASTA', async () => {
  const { findByText } = open([
    ['chr1', 4],
    ['chrUn', 5],
  ])
  expect(
    await findByText(/no sequence found for {hg}chrUn:1\.\.5/),
  ).toBeInTheDocument()
})
