import {
  ConfigurationReference,
  readConfObject,
} from '@jbrowse/core/configuration'
import { isElectron } from '@jbrowse/core/util'
import { types } from '@jbrowse/mobx-state-tree'

import { configSchema as OAuthConfigSchema } from '../OAuthModel/index.ts'
import baseModel from '../OAuthModel/model.tsx'
import { GoogleDriveFile } from './GoogleDriveFilehandle.ts'
import GoogleDriveIcon from './GoogleDriveIcon.tsx'
import { pickDriveFile } from './picker.ts'
import { getDescriptiveErrorMessage } from './util.ts'

import type {
  GoogleDriveOAuthInternetAccountConfig,
  GoogleDriveOAuthInternetAccountConfigModel,
} from './configSchema.ts'
import type { UriLocation } from '@jbrowse/core/util/types'
import type { Instance } from '@jbrowse/mobx-state-tree'

// metadataOnly: GoogleDriveFile.stat() asks getFetcher for ?fields=size
// instead of ?alt=media
export interface RequestInitWithMetadata extends RequestInit {
  metadataOnly?: boolean
}

function getUri(str: string) {
  const urlId = /\/d\/([-\w]{25,})/.exec(str)
  if (!urlId) {
    throw new Error(`Could not extract Google Drive file ID from URL: ${str}`)
  }
  return `https://www.googleapis.com/drive/v3/files/${urlId[1]}`
}

/**
 * #stateModel GoogleDriveOAuthInternetAccount
 * Fetches a file from a Google Drive share link through the Drive API, with an
 * OAuth 2.0 token from the Google login.
 */
export default function stateModelFactory(
  configSchema: GoogleDriveOAuthInternetAccountConfigModel,
) {
  return baseModel(OAuthConfigSchema)
    .named('GoogleDriveOAuthInternetAccount')
    .props({
      /**
       * #property
       */
      type: types.literal('GoogleDriveOAuthInternetAccount'),
      /**
       * #property
       */
      configuration: ConfigurationReference(configSchema),
    })
    .views(self => ({
      /**
       * #getter
       */
      get googleDriveConf(): GoogleDriveOAuthInternetAccountConfig {
        return self.configuration
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get apiKey() {
        return readConfObject(self.googleDriveConf, 'apiKey')
      },
      /**
       * #getter
       */
      get appId() {
        return readConfObject(self.googleDriveConf, 'appId')
      },
    }))
    .views(self => ({
      /**
       * #getter
       * Offered on the web only, and only once the Picker's API key and project
       * number are configured
       */
      get browseLabel() {
        return !isElectron && self.apiKey && self.appId
          ? 'Browse Google Drive'
          : undefined
      },
      /**
       * #getter
       * The FileSelector icon for Google drive
       */
      get toggleContents() {
        return <GoogleDriveIcon />
      },
      /**
       * #getter
       */
      get selectorLabel() {
        return 'Enter Google Drive share link'
      },
    }))
    .actions(self => ({
      /**
       * #method
       */
      getFetcher(location?: UriLocation) {
        return async (input: RequestInfo, init?: RequestInitWithMetadata) => {
          const driveUrl = new URL(getUri(String(input)))
          const searchParams = new URLSearchParams()
          if (init?.metadataOnly) {
            searchParams.append('fields', 'size')
          } else {
            searchParams.append('alt', 'media')
          }
          driveUrl.search = searchParams.toString()
          const response = await self.fetchWithToken(location, authToken =>
            fetch(
              driveUrl,
              self.addAuthHeaderToInit({ ...init, method: 'GET' }, authToken),
            ),
          )
          if (!response.ok && response.status !== 416) {
            throw new Error(
              await getDescriptiveErrorMessage(
                response,
                response.status === 404 && self.browseLabel
                  ? `Google Drive only shares files with JBrowse once they are picked with "${self.browseLabel}"`
                  : undefined,
              ),
            )
          }
          return response
        }
      },
      /**
       * #action
       */
      async validateToken(token: string, location: UriLocation) {
        const uri = getUri(location.uri)
        return self.validateTokenWithProbe(
          token,
          authToken => fetch(uri, self.addAuthHeaderToInit({}, authToken)),
          getDescriptiveErrorMessage,
        )
      },
    }))
    .actions(self => ({
      /**
       * #action
       * The Drive link has the file's name as its last segment so the
       * add-track form can guess the adapter from the extension; the fetcher
       * reads only the id
       */
      async chooseLocation() {
        const doc = await pickDriveFile({
          token: await self.getToken(),
          apiKey: self.apiKey,
          appId: self.appId,
        })
        const location: UriLocation | undefined = doc
          ? {
              locationType: 'UriLocation',
              uri: `https://drive.google.com/file/d/${doc.id}/${encodeURIComponent(doc.name)}`,
            }
          : undefined
        return location
      },
      /**
       * #method
       */
      openLocation(location: UriLocation) {
        return new GoogleDriveFile(location.uri, {
          fetch: self.getFetcher(location),
        })
      },
    }))
}

export type GoogleDriveOAuthStateModel = ReturnType<typeof stateModelFactory>
export type GoogleDriveOAuthModel = Instance<GoogleDriveOAuthStateModel>
