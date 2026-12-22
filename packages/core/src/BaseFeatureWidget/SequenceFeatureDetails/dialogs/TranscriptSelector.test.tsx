import { fireEvent, render, screen, within } from '@testing-library/react'

import TranscriptSelector from './TranscriptSelector.tsx'

import type { SimpleFeatureSerialized } from '../../../util/index.ts'

function openedLabels(transcripts: SimpleFeatureSerialized[]) {
  const { container } = render(
    <TranscriptSelector
      pick={{
        transcripts,
        ranked: transcripts.map((transcript, index) => ({ transcript, index })),
        index: 0,
        setIndex: () => {},
      }}
    />,
  )
  fireEvent.mouseDown(within(container).getByRole('combobox'))
  return [
    ...document.body.querySelectorAll<HTMLElement>(
      '[data-testid^="transcript_"]',
    ),
  ].map(el => el.textContent)
}

const base = { refName: 'chr1', start: 0, end: 100, type: 'mRNA' }

test('names each transcript', () => {
  expect(
    openedLabels([
      { ...base, uniqueId: 'a', name: 'ENST1' },
      { ...base, uniqueId: 'b', id: 'ENST2' },
    ]),
  ).toEqual(['ENST1', 'ENST2'])
})

// getTranscripts pulls these off a gene's subfeatures, which carry neither a
// name nor an id often enough that both a literal "undefined" row and a blank
// one were reachable
test('numbers a transcript that carries no name or id', () => {
  expect(
    openedLabels([
      { ...base, uniqueId: 'a', name: '' },
      { ...base, uniqueId: 'b' },
    ]),
  ).toEqual(['Transcript 1', 'Transcript 2'])
})

test('names a transcript by the label rule its card title uses', () => {
  expect(
    openedLabels([
      {
        ...base,
        uniqueId: 'a',
        type: 'transcript',
        id: 'ENST00000413465.6',
        transcript_id: 'ENST00000413465.6',
        transcript_name: 'TP53-203',
      },
      { ...base, uniqueId: 'b', id: 'rna-NM_000518.5', name: 'NM_000518.5' },
    ]),
  ).toEqual(['TP53-203 · ENST00000413465.6', 'NM_000518.5'])
})

test('calls the proteins of a gene proteins', () => {
  const protein = { ...base, type: 'CDS' }
  expect(
    openedLabels([
      { ...protein, uniqueId: 'a' },
      { ...protein, uniqueId: 'b' },
    ]),
  ).toEqual(['Protein 1', 'Protein 2'])
  expect(screen.getAllByLabelText('Protein (1 of 2)').length).toBeGreaterThan(0)
})
