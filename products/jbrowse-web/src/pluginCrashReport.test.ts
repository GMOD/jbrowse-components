/**
 * @jest-environment-options {"url": "https://example.org/jb2/"}
 */
import { recordCrash } from '@jbrowse/core/util/crashReports'

import { createPluginManager } from './createPluginManager.ts'
import { loadBoot } from './loadBoot.ts'

jest.mock('./makeWorkerInstance', () => () => {})

function crashIn(script: string) {
  recordCrash(
    'uncaught',
    Object.assign(new Error('x'), { stack: `Error: x\n at f (${script}:1:2)` }),
  )
}

/** Opens a config listing `plugin`, which fails to load in jest but is run */
async function openConfig(plugin: string, enabled: boolean) {
  const boot = await loadBoot(
    {
      configSnapshot: {
        plugins: [{ name: 'Mine', esmUrl: plugin }],
        configuration: {
          rpc: { defaultDriver: 'MainThreadRpcDriver' },
          analytics: { enabled },
        },
      },
      configIsLive: true,
      link: { type: 'default' },
    },
    async () => true,
  )
  await createPluginManager({ ...boot, initialTimestamp: 0 }, () => {})
}

function crashesSent() {
  return fetchMock.mock.calls.flatMap(([url, init]) =>
    String(url).endsWith('/crash')
      ? [(JSON.parse(String(init?.body)) as { stack: string }).stack]
      : [],
  )
}

test('a crash in a plugin is reported as one, under the permission of the config that loaded it', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  fetchMock.resetMocks()
  fetchMock.mockResponse('{}')
  await openConfig('https://example.org/mine.js', true)
  crashIn('https://example.org/mine.js')
  expect(crashesSent()).toEqual(['plugin script:1:2'])

  const opening = openConfig('https://example.org/other.js', false)
  crashIn('https://example.org/mine.js')
  await opening
  crashIn('https://example.org/other.js')
  expect(crashesSent()).toHaveLength(1)
})
