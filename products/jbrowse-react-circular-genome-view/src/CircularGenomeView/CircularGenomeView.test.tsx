import { Suspense, createRef } from 'react'

import { fetchHub } from '@jbrowse/core/util/fetchHub'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { isAlive } from '@jbrowse/mobx-state-tree'
import { render, waitFor } from '@testing-library/react'

import CircularGenomeView from './CircularGenomeView.tsx'

import type { ViewModel } from '../createModel/createModel.ts'

jest.mock('@jbrowse/core/util/fetchHub', () => ({ fetchHub: jest.fn() }))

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

test('swapping <CircularGenomeView /> by key destroys the engine it replaces', async () => {
  const built: ViewModel[] = []
  const ref = (model: ViewModel | undefined | null) => {
    if (model) {
      built.push(model)
    }
  }
  const view = (key: string) => (
    <CircularGenomeView key={key} ref={ref} assembly={assembly} tracks={[]} />
  )
  const { rerender } = render(view('first'), { reactStrictMode: true })
  await waitFor(() => {
    expect(built.length).toBeGreaterThan(0)
  })
  const first = built.at(-1)!
  expect(isAlive(first)).toBe(true)

  rerender(view('second'))
  await waitFor(() => {
    expect(built.at(-1)).not.toBe(first)
  })
  expect(isAlive(first)).toBe(false)
  expect(isAlive(built.at(-1)!)).toBe(true)
})

test('<CircularGenomeView /> takes a jbrowseHub in place of an assembly', async () => {
  jest.mocked(fetchHub).mockResolvedValue({ assemblies: [assembly] })
  const ref = createRef<ViewModel | undefined>()
  render(<CircularGenomeView ref={ref} jbrowseHub="volvox" />)

  await waitFor(() => {
    expect(ref.current?.session.assemblyNames).toEqual(['volvox'])
  })
})
