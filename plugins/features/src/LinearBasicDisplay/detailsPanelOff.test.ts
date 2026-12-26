import { setConf } from '@jbrowse/core/configuration'
import { getContainingTrack } from '@jbrowse/core/util'
import { waitFor } from '@testing-library/react'

import { makeFlatbushItem } from '../RenderFeatureDataRPC/testUtils.ts'
import { createLoadedDisplay } from './testEnv.ts'

const gene = makeFlatbushItem({
  featureId: 'EDEN',
  type: 'gene',
  name: 'EDEN',
  startBp: 1050,
  endBp: 9000,
})

function setup() {
  const { display, session, mockRpcCall } = createLoadedDisplay({
    regions: [{ data: { flatbushItems: [gene] } }],
  })
  mockRpcCall.mockImplementation((_s: string, method: string) =>
    method === 'GetBasicFeatureDetails'
      ? Promise.resolve({
          feature: {
            uniqueId: 'EDEN',
            refName: 'ctgA',
            start: 1050,
            end: 9000,
          },
        })
      : method === 'CoreGetMetadata'
        ? Promise.resolve({})
        : new Promise(() => {}),
  )
  return { display, session, track: getContainingTrack(display) }
}

test.each(['track', 'session'] as const)(
  'show: false on the %s selects the feature and opens no panel',
  async where => {
    const { display, session, track } = setup()
    const { configuration } = where === 'track' ? track : session
    setConf(configuration, 'formatDetails', { show: false })
    display.selectFeatureById('EDEN', undefined, 0)
    await waitFor(() => {
      expect(session.selection).toBeDefined()
    })
    expect(session.openedWidgets).toHaveLength(0)
  },
)

test('the panel opens where nothing turns it off', async () => {
  const { display, session } = setup()
  display.selectFeatureById('EDEN', undefined, 0)
  await waitFor(() => {
    expect(session.openedWidgets).toHaveLength(1)
  })
})
