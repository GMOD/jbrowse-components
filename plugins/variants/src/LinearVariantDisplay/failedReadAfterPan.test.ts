import { waitFor } from '@testing-library/react'

import { createTestEnvironment } from './testEnv.ts'

const SAMPLES = ['S0', 'S1'].map(name => ({ name }))

// The matrix waits on the sample list and on the genotypes `rows.sites` names.
// A pan clears the error either left, so one that did not read again left the
// track on a spinner over no request.
test.each([
  'MultiSampleVariantGetSources',
  'MultiSampleVariantGetSiteGenotypes',
])(
  '%s failing once is read again on the next pan',
  async failing => {
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {})
    const { createDisplay, mockRpcCall } = createTestEnvironment({
      displayConfig: {
        rows: { sites: [{ field: 'DEL1', locus: 'ctgA:5,000' }] },
      },
    })
    let down = true
    mockRpcCall.mockImplementation((_sid: string, method: string) =>
      method === failing && down
        ? Promise.reject(new Error('HTTP 503'))
        : method === 'MultiSampleVariantGetSources'
          ? Promise.resolve({ sources: SAMPLES, warnings: [] })
          : method === 'MultiSampleVariantGetSiteGenotypes'
            ? Promise.resolve({
                genotypes: { DEL1: { genotypes: {}, spanning: 0 } },
                warnings: [],
              })
            : new Promise(() => {}),
    )
    const { display, view } = createDisplay()
    await waitFor(() => {
      expect(`${display.error}`).toContain('HTTP 503')
    })
    down = false
    view.zoomTo(view.bpPerPx / 2)
    await waitFor(
      () => {
        expect(display.adapterSamples).toHaveLength(2)
      },
      { timeout: 5000 },
    )
    expect(display.error).toBeUndefined()
    logged.mockRestore()
  },
  10000,
)
