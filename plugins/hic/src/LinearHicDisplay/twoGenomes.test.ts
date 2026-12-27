import { waitFor } from '@testing-library/react'

import { createTestEnvironment } from './testEnv.ts'

import type { RenderHicDataArgs } from '../RenderHicDataRPC/types.ts'

const region = (assemblyName: string) => ({
  assemblyName,
  refName: 'ctgA',
  start: 0,
  end: 5000,
})

function setup() {
  const { createDisplay, mockRpcCall } = createTestEnvironment({
    extraAssemblyNames: ['other'],
  })
  mockRpcCall.mockImplementation((_sid: string, method: string) =>
    method === 'CoreGetInfo'
      ? Promise.resolve({ norms: ['KR'], resolutions: [500, 1000, 5000] })
      : new Promise(() => {}),
  )
  return { createDisplay, mockRpcCall }
}

// A request naming both genomes is refused (`renameRegionsIfNeeded`), so the
// track showed that error in place of its matrix.
test('beside another genome, the matrix is fetched for its own genome', async () => {
  const { createDisplay, mockRpcCall } = setup()
  const { view } = createDisplay({
    displayedRegions: [region('other'), region('volvox')],
  })
  view.showAllRegions()
  const contacts = () =>
    mockRpcCall.mock.calls.find(c => c[1] === 'RenderHicData')
  await waitFor(
    () => {
      expect(contacts()).toBeDefined()
    },
    { timeout: 5000 },
  )
  const args = contacts()![2] as RenderHicDataArgs
  expect(args.regions.map(r => r.assemblyName)).toEqual(['volvox'])
  // placed past the other genome's region
  expect(args.originBp).toBe(5000)
}, 10_000)

test('a view of the other genome alone leaves nothing to wait for', () => {
  const { createDisplay } = setup()
  const { display } = createDisplay({ displayedRegions: [region('other')] })
  expect(display.viewportEmpty).toBe(true)
  expect(display.displayPhase).toBe('ready')
})
