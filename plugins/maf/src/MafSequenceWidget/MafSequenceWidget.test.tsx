import { render, screen } from '@testing-library/react'

import MafSequenceWidget from './MafSequenceWidget.tsx'
import { stateModelFactory } from './stateModelFactory.ts'

import type { WidgetRegion } from './stateModelFactory.ts'

jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getSession: () => ({
    rpcManager: {
      call: () => Promise.resolve({ regionTooLarge: true, bytes: 5_000_000 }),
    },
  }),
}))

function region(refName: string): WidgetRegion {
  return { refName, start: 0, end: 1000, assemblyName: 'hg38' }
}

async function refusal(regions: WidgetRegion[]) {
  render(
    <MafSequenceWidget
      model={stateModelFactory().create({
        id: 'mafSequence',
        type: 'MafSequenceWidget',
        adapterConfig: { type: 'MafTabixAdapter' },
        byteLimit: 1000,
        samples: [{ name: 'mm10', label: 'mm10' }],
        regions,
      })}
    />,
  )
  return (await screen.findByText(/Too much alignment/)).textContent
}

// The regions are budgeted together, so the track can draw every one of them
// and offer no Force load.
test('a refusal over several regions points at one region, not Force load', async () => {
  const text = await refusal([region('chr1'), region('chr2')])
  expect(text).toContain('over 2Kbp')
  expect(text).toContain('drag over one region')
  expect(text).not.toContain('Force load')
})

test('a refusal over one region points at Force load', async () => {
  expect(await refusal([region('chr1')])).toContain('Force load')
})
