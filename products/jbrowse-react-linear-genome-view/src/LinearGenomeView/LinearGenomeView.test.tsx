import { createRef } from 'react'

import { fetchHub } from '@jbrowse/core/util/fetchHub'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { isAlive } from '@jbrowse/mobx-state-tree'
import { render, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'

import LinearGenomeView from './LinearGenomeView.tsx'

import type { ViewModel } from '../createModel/createModel.ts'
import type { LinearGenomeViewProps } from './LinearGenomeView.tsx'

jest.mock('../makeWorkerInstance', () => () => {})

jest.mock('@jbrowse/core/util/fetchHub', () => ({ fetchHub: jest.fn() }))

const timeout = 30000

const assembly = sequenceAssembly('volvox', {
  ctgA: 'cattgttgcggagttgaacaACGGCATTAGGAACACTTCCGTCTCtcacttttatacgattatgattggttctttagccttggtttagattggtagtagtagcggcgctaatgctacctg',
})

test('<LinearGenomeView /> builds its own engine and navigates via view', async () => {
  const ref = createRef<ViewModel | undefined>()
  // view omits the assembly name on purpose: it is filled in from the
  // `assembly` prop (volvox) by the component
  const { getByPlaceholderText } = render(
    <LinearGenomeView
      ref={ref}
      assembly={assembly}
      tracks={[]}
      view={{ loc: 'ctgA:1-40' }}
    />,
  )
  const getInputValue = () =>
    (getByPlaceholderText('Search for location') as HTMLInputElement).value
  await waitFor(
    () => {
      expect(getInputValue()).toBe('ctgA:1..40')
    },
    { timeout },
  )

  // the ref exposed the live engine, and the launch cleared itself once applied
  expect(ref.current).toBeDefined()
  await waitFor(
    () => {
      expect(ref.current!.session.view.pendingLaunch).toBeUndefined()
    },
    { timeout },
  )
}, 40000)

test('a server render (Next.js prerender) builds no engine and renders the loading label', () => {
  expect(
    renderToString(<LinearGenomeView assembly={assembly} tracks={[]} />),
  ).toContain('Loading')
})

test('swapping <LinearGenomeView /> by key destroys the engine it replaces', async () => {
  const built: ViewModel[] = []
  const ref = (model: ViewModel | undefined | null) => {
    if (model) {
      built.push(model)
    }
  }
  const view = (key: string) => (
    <LinearGenomeView key={key} ref={ref} assembly={assembly} tracks={[]} />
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

interface HostProps extends LinearGenomeViewProps {
  title: string
}

test('<LinearGenomeView /> takes a jbrowseHub in place of an assembly', async () => {
  jest.mocked(fetchHub).mockResolvedValue({ assemblies: [assembly] })
  const ref = createRef<ViewModel | undefined>()
  const { title, ...props }: HostProps = { title: 'x', jbrowseHub: 'volvox' }
  render(<LinearGenomeView ref={ref} {...props} />)

  await waitFor(() => {
    expect(ref.current?.session.assemblyNames).toEqual(['volvox'])
  })
})
