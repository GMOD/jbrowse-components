import { render, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { createTestEnvironment, makeMultiWiggleData } from '../testEnv.ts'
import WiggleClusterDialog from './WiggleClusterDialog.tsx'

// The dialog is @jbrowse/tree-sidebar's shared ClusterDialog plus this display's
// spec, so these cover both: what the shell renders, and what the wiggle spec
// says a matrix and an applied order are.
function setup() {
  const env = createTestEnvironment()
  env.mockRpcCall.mockImplementation((_sid: string, method: string) => {
    return Promise.resolve(
      method === 'MultiWiggleClusterScoreMatrix'
        ? { order: [1, 0], tree: '(b,a);' }
        : makeMultiWiggleData('a', 'b'),
    )
  })
  return env
}

async function loadSources(display: { discoveredRows: unknown[] }) {
  await waitFor(() => {
    expect(display.discoveredRows.length).toBe(2)
  })
}

test('running the clustering orders the rows and closes', async () => {
  const { createDisplay } = setup()
  const { display } = createDisplay()
  await loadSources(display)

  const handleClose = jest.fn()
  const { getByText } = render(
    <WiggleClusterDialog model={display} handleClose={handleClose} />,
  )
  await userEvent.click(getByText('Run clustering'))

  await waitFor(() => {
    expect(handleClose).toHaveBeenCalled()
  })
  expect(display.rowSort).toEqual(['b', 'a'])
})

// the matrix places scores through the axis, so it waits as a declared run does
test('on a log axis the button waits for the domain', () => {
  const { createDisplay } = createTestEnvironment({
    displayConfig: { encoding: { y: { scale: { type: 'log' } } } },
  })
  const { display } = createDisplay()
  const scored = makeMultiWiggleData('a', 'b')[0]!
  scored.sources[0]!.numFeatures = 1
  display.setRpcData(0, scored, {
    refName: 'ctgA',
    start: 0,
    end: 1000,
    assemblyName: 'volvox',
  })
  expect(display.domain).toBeUndefined()
  const { getByText } = render(
    <WiggleClusterDialog model={display} handleClose={() => {}} />,
  )
  expect(getByText('Run clustering').closest('button')!.disabled).toBe(true)
})
