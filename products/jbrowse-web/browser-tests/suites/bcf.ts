import { encodeSessionSpec } from '@jbrowse/browser-test-utils'

import {
  assertCanvasHasContent,
  findByTestId,
  findByText,
  navigateToUrl,
  waitForDataLoaded,
} from '../helpers.ts'

import type { TestSuite } from '../types.ts'

// Root-relative, since a spec's locations are not resolved against the config's
const uri = '/test_data/volvox/volvox.sv.bcf'
const trackId = 'volvox multi-sample sv bcf'

function open(spec: Parameters<typeof encodeSessionSpec>[0]) {
  return `config=test_data/volvox/config.json&session=${encodeSessionSpec(spec)}&sessionName=Test%20Session`
}

const suite: TestSuite = {
  name: 'BCF',
  tests: [
    {
      name: 'an indexed BCF draws its genotypes',
      fn: async page => {
        await navigateToUrl(
          page,
          open({
            sessionTracks: [
              {
                type: 'VariantTrack',
                trackId,
                name: trackId,
                assemblyNames: ['volvox'],
                adapter: { type: 'BcfAdapter', uri },
              },
            ],
            views: [
              {
                type: 'LinearGenomeView',
                assembly: 'volvox',
                loc: 'ctgA:1..50,001',
                tracks: [trackId],
              },
            ],
          }),
        )
        await findByTestId(page, 'variant-display', 60000)
        await waitForDataLoaded(page)
        await assertCanvasHasContent(page, '[data-testid="variant_canvas"]')
      },
    },
    {
      name: 'a BCF opens as a sheet',
      fn: async page => {
        await navigateToUrl(
          page,
          open({
            views: [{ type: 'SpreadsheetView', assembly: 'volvox', uri }],
          }),
        )
        await findByText(page, 'INFO.SVTYPE', 60000)
      },
    },
  ],
}

export default suite
