import { waitFor } from '@testing-library/react'

import { createTestEnvironment } from './testEnv.ts'

import type { Region } from '@jbrowse/core/util'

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
  mockRpcCall.mockImplementation(() => new Promise(() => {}))
  return { createDisplay, mockRpcCall }
}

// A request naming both genomes is refused (`renameRegionsIfNeeded`), so the
// track showed that error in place of its triangle.
test('beside another genome, the triangle is fetched for its own genome', async () => {
  const { createDisplay, mockRpcCall } = setup()
  const { view } = createDisplay({
    displayedRegions: [region('other'), region('volvox')],
  })
  view.showAllRegions()
  const render = () => mockRpcCall.mock.calls.find(c => c[1] === 'RenderLDData')
  await waitFor(
    () => {
      expect(render()).toBeDefined()
    },
    { timeout: 5000 },
  )
  const args = render()![2] as { regions: Region[]; originBp: number }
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
