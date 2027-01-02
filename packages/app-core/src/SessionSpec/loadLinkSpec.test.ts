import { openLocation } from '@jbrowse/core/util/io'

import { loadLinkSpec, parseHubShortLabel } from './loadLinkSpec.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

jest.mock('./loadSessionSpec.ts', () => ({ loadSessionSpec: jest.fn() }))
jest.mock('@jbrowse/core/util/io', () => ({
  openLocation: jest.fn(() => ({ readFile: async () => '' })),
}))

// the hub's url alone has no base, and a rooted one then reads this computer
it("reads a hub's name from the location its connection reads", async () => {
  const hubUrl = '//example.com/hub.txt'
  const hubTxtLocation = { uri: hubUrl, baseUri: 'https://jbrowse.org/' }
  await loadLinkSpec(
    {
      spec: {
        views: [],
        sessionConnections: [{ connectionId: hubUrl, hubTxtLocation }],
      },
      hubUrl,
    },
    { rootModel: { session: {} } } as unknown as PluginManager,
  )
  expect(jest.mocked(openLocation).mock.calls[0]![0]).toEqual(hubTxtLocation)
})

// loadLinkSpec itself is driven against jbrowse-web's real session model in
// products/jbrowse-web/src/hubLinkSession.test.ts
describe('parseHubShortLabel', () => {
  it('extracts the shortLabel value', () => {
    expect(
      parseHubShortLabel('hub myHub\nshortLabel My Cool Hub\nlongLabel x'),
    ).toBe('My Cool Hub')
  })

  it('returns undefined when there is no shortLabel line', () => {
    expect(parseHubShortLabel('hub myHub\nlongLabel x')).toBeUndefined()
  })
})
