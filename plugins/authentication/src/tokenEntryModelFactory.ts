import { ConfigurationReference } from '@jbrowse/core/configuration'
import { InternetAccount } from '@jbrowse/core/pluggableElementTypes/models'
import { types } from '@jbrowse/mobx-state-tree'

import { getAccountSession } from './util.ts'

import type { ExternalTokenInternetAccountConfigModel } from './ExternalTokenModel/configSchema.ts'
import type { HTTPBasicInternetAccountConfigModel } from './HTTPBasicModel/configSchema.ts'
import type React from 'react'

type TokenEntryForm = React.FC<{
  accountName: string
  domains: string[]
  handleClose: (token?: string) => void
}>

/**
 * #stateModel TokenEntryInternetAccount
 * Shared base for internet accounts whose token the user supplies through a
 * dialog (HTTP Basic, external token). Such accounts differ in their `type`,
 * which also names the model, and the dialog form that collects the token,
 * both passed here. The base is not registered itself; see HTTPBasicInternetAccount
 * and ExternalTokenInternetAccount.
 */
export function tokenEntryModelFactory<Type extends string>(
  typeName: Type,
  configSchema:
    | ExternalTokenInternetAccountConfigModel
    | HTTPBasicInternetAccountConfigModel,
  LoginForm: TokenEntryForm,
) {
  return InternetAccount.named(typeName)
    .props({
      /**
       * #property
       */
      type: types.literal(typeName),
      /**
       * #property
       */
      configuration: ConfigurationReference(configSchema),
    })
    .actions(self => ({
      /**
       * #action
       * Prompt the user for a token via the account's dialog form, resolving
       * with the entered token or rejecting if the user cancels.
       */
      getTokenFromUser(
        resolve: (token: string) => void,
        reject: (error: Error) => void,
      ) {
        const session = getAccountSession(self)
        if (!session) {
          throw new Error(
            `Internet account ${self.internetAccountId} has no session to ask for a credential in`,
          )
        }
        session.queueDialog((doneCallback: () => void) => [
          LoginForm,
          {
            accountName: self.name || self.internetAccountId,
            domains: self.domains,
            handleClose: (token?: string) => {
              if (token) {
                resolve(token)
              } else {
                reject(new Error('User cancelled entry'))
              }
              doneCallback()
            },
          },
        ])
      },
    }))
}
