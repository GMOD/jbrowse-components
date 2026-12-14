import { Suspense, createRef } from 'react'

import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { render, waitFor } from '@testing-library/react'

import CircularGenomeView from './CircularGenomeView.tsx'

import type { ViewModel } from '../createModel/createModel.ts'

const assembly = sequenceAssembly('volvox', {
  ctgA: 'cattgttgcggagttgaacaACGGCATTAGGAACACTTCCGTCTCtcacttttatacgattatgattggttctttagccttggtttagattggtagtagtagcggcgctaatgctacctg',
  ctgB: 'ACATGCTAGCTACGTGCATGCTCGACATGCATCATCAGCCTGATGCTGATACATGCTAGCTACGT',
})

beforeEach(() => jest.useFakeTimers())

test('<CircularGenomeView /> builds its own engine and shows regions via view', async () => {
  const ref = createRef<ViewModel>()
  // view omits the assembly name on purpose: it is filled in from the
  // `assembly` prop (volvox) by the component. `{}` just opens that assembly
  const { findAllByText } = render(
    <Suspense fallback={<div>Loading...</div>}>
      <CircularGenomeView ref={ref} assembly={assembly} tracks={[]} view={{}} />
    </Suspense>,
  )
  await waitFor(() => {
    expect(ref.current).toBeDefined()
  })
  ref.current!.session.view.setWidth(800)
  await findAllByText('ctgA', {}, { timeout: 10000 })

  // the launch drove the displayed regions, then cleared itself
  jest.runAllTimers()
  expect(ref.current!.session.view.pendingLaunch).toBeUndefined()
}, 10000)
