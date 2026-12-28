import Plugin from '@jbrowse/core/Plugin'
import PluginManager from '@jbrowse/core/PluginManager'
import {
  ConfigurationReference,
  ConfigurationSchema,
} from '@jbrowse/core/configuration'
import InternetAccountType from '@jbrowse/core/pluggableElementTypes/InternetAccountType'
import { types } from '@jbrowse/mobx-state-tree'

import AuthenticationPlugin from './index.ts'

import type { UriLocation } from '@jbrowse/core/util'

// A cloud drive's login as a plugin outside this repo writes it: over the
// registered OAuth account, with only what @jbrowse/core exports. Google Drive
// and Dropbox left the core plugins on the promise that this works.
const apiUrl = (shareLink: string) =>
  shareLink.replace(/share\/(\d+)\/.*/, 'api/$1')

class CloudDrivePlugin extends Plugin {
  name = 'CloudDrivePlugin'

  install(pluginManager: PluginManager) {
    pluginManager.addInternetAccountType(pm => {
      const oauth = pm.getInternetAccountType('OAuthInternetAccount')
      const configSchema = ConfigurationSchema(
        'CloudDriveInternetAccount',
        {
          authEndpoint: {
            type: 'string',
            defaultValue: 'https://login.drive.example/authorize',
          },
          domains: { type: 'stringArray', defaultValue: ['drive.example'] },
        },
        { baseConfiguration: oauth.configSchema, explicitlyTyped: true },
      )
      return new InternetAccountType({
        name: 'CloudDriveInternetAccount',
        configSchema,
        stateModel: oauth.stateModel
          .named('CloudDriveInternetAccount')
          .props({
            type: types.literal('CloudDriveInternetAccount'),
            configuration: ConfigurationReference(configSchema),
          })
          .views(() => ({
            get browseLabel() {
              return 'Browse Cloud Drive'
            },
            get selectorLabel() {
              return 'Enter Cloud Drive share link'
            },
            get authFlowParams() {
              return { access_type: 'offline' }
            },
          }))
          .actions(self => ({
            async chooseLocation() {
              return {
                locationType: 'UriLocation',
                uri: 'https://drive.example/share/42/reads.bam',
              }
            },
            getFetcher(location?: UriLocation) {
              return (input: RequestInfo, init?: RequestInit) =>
                self.fetchWithToken(location, (token: string) =>
                  fetch(
                    `${apiUrl(String(input))}?raw=1`,
                    self.addAuthHeaderToInit(init, token),
                  ),
                )
            },
          })),
      })
    })
  }
}

function makeAccount(session?: object) {
  const pluginManager = new PluginManager([
    new AuthenticationPlugin(),
    new CloudDrivePlugin(),
  ]).createPluggableElements()
  const { stateModel } = pluginManager.getInternetAccountType(
    'CloudDriveInternetAccount',
  )
  return types
    .model({ account: stateModel })
    .volatile(() => ({ session }))
    .create({
      account: {
        type: 'CloudDriveInternetAccount',
        configuration: {
          type: 'CloudDriveInternetAccount',
          internetAccountId: 'cloudDrive',
          clientId: 'id',
        },
      },
    }).account
}

beforeEach(() => {
  fetchMock.resetMocks()
  sessionStorage.clear()
})

test('a plugin adds a cloud drive over the OAuth account', async () => {
  const account = makeAccount()
  account.storeToken('T')
  const location = await account.chooseLocation()
  expect(account.browseLabel).toBe('Browse Cloud Drive')
  expect(account.handlesLocation(location)).toBe(true)

  fetchMock.mockResolvedValue(
    new Response('BAM!', {
      status: 206,
      headers: { 'content-range': 'bytes 0-3/4' },
    }),
  )
  const bytes = await account.openLocation(location).read(4, 0)

  expect(new TextDecoder().decode(bytes)).toBe('BAM!')
  const [url, init] = fetchMock.mock.calls[0]!
  expect(url).toBe('https://drive.example/api/42?raw=1')
  expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer T')
})

test('an expired token is renewed for the API request', async () => {
  const account = makeAccount()
  account.storeToken('old')
  account.storeRefreshToken('R')
  const location = await account.chooseLocation()
  fetchMock
    .mockResolvedValueOnce(new Response('', { status: 401 }))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: 'new' })),
    )
    .mockResolvedValueOnce(new Response('BAM!'))

  const response = await account.getFetcher(location)(location.uri)

  expect(await response.text()).toBe('BAM!')
  const [url, init] = fetchMock.mock.calls[2]!
  expect(url).toBe('https://drive.example/api/42?raw=1')
  expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer new')
})

test("its login asks for the plugin's own extras", async () => {
  Object.assign(globalThis, {
    BroadcastChannel: class {
      close() {}
    },
  })
  const opened: URL[] = []
  window.open = jest.fn((url: URL) => {
    opened.push(url)
    return null
  }) as unknown as typeof window.open
  const account = makeAccount({
    queueDialog: (
      callback: (
        done: () => void,
      ) => [
        unknown,
        { openLoginWindow: () => boolean; handleClose: () => void },
      ],
    ) => {
      const [, props] = callback(() => {})
      props.openLoginWindow()
      props.handleClose()
    },
  })
  await expect(account.getTokenViaAuthFlow()).rejects.toThrow('cancelled')
  expect(opened[0]!.host).toBe('login.drive.example')
  expect(opened[0]!.searchParams.get('access_type')).toBe('offline')
})
