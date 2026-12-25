import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import InternetAccountType from '@jbrowse/core/pluggableElementTypes/InternetAccountType'
import { InternetAccount } from '@jbrowse/core/pluggableElementTypes/models'

import { dropRetiredAccounts } from './dropRetiredAccounts.ts'

const dropbox = {
  type: 'DropboxOAuthInternetAccount',
  internetAccountId: 'dropboxOAuth',
}
const drive = {
  type: 'GoogleDriveOAuthInternetAccount',
  internetAccountId: 'googleOAuth',
}
const unknown = { type: 'ApolloInternetAccount', internetAccountId: 'apollo' }

function providing(...names: string[]) {
  const pluginManager = new PluginManager()
  for (const name of names) {
    pluginManager.addInternetAccountType(
      () =>
        new InternetAccountType({
          name,
          configSchema: ConfigurationSchema(
            name,
            {},
            { explicitlyTyped: true },
          ),
          stateModel: InternetAccount,
        }),
    )
  }
  return pluginManager.createPluggableElements()
}

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  jest.restoreAllMocks()
})

test('the two accounts v4 Desktop saved are dropped, and it says so', () => {
  const { internetAccounts } = dropRetiredAccounts(
    { internetAccounts: [dropbox, unknown, drive] },
    providing(),
  )
  expect(internetAccounts).toEqual([unknown])
  expect(console.warn).toHaveBeenCalledTimes(1)
})

test('one a plugin provides stays', () => {
  const { internetAccounts } = dropRetiredAccounts(
    { internetAccounts: [dropbox, drive] },
    providing('GoogleDriveOAuthInternetAccount'),
  )
  expect(internetAccounts).toEqual([drive])
})

test('a config without them is handed back as it is', () => {
  const snapshot = { internetAccounts: [unknown] }
  expect(dropRetiredAccounts(snapshot, providing())).toBe(snapshot)
  expect(console.warn).not.toHaveBeenCalled()
})
