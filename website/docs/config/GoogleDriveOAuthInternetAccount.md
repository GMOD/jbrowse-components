---
id: googledriveoauthinternetaccount
title: GoogleDriveOAuthInternetAccount
description: "Signs requests for Google Drive files with an OAuth 2.0 token, with the Google endpoints, read-only Drive scope and domain filled in."
sidebar_label: Internet Account -> GoogleDriveOAuthInternetAccount
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `authentication` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/authentication/src/GoogleDriveOAuthModel/configSchema.ts).

Signs requests for Google Drive files with an OAuth 2.0 token, with the
Google endpoints, read-only Drive scope and domain filled in.

## Example usage

The Google endpoints are pre-filled. With the Picker's `apiKey` and `appId`
set, the `drive.file` scope reads the files a user picks and needs no
restricted-scope review from Google; see the authentication guide.

```js
{
  type: 'GoogleDriveOAuthInternetAccount',
  internetAccountId: 'googleDriveOAuth',
  name: 'Google Drive',
  clientId: 'your-client-id.apps.googleusercontent.com',
  scopes: 'https://www.googleapis.com/auth/drive.file',
  apiKey: 'your-browser-api-key',
  appId: 'your-cloud-project-number',
}
```

## Related links

- **State model:** [runtime API](../../models/googledriveoauthinternetaccount)
- **Base config:** [OAuthInternetAccount](../oauthinternetaccount)

## Config slots

Account slots are top-level fields of the account's entry in `internetAccounts`. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-authendpoint">**authEndpoint**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'https://accounts.google.com/o/oauth2/v2/auth'</code> | the authorization code endpoint of the internet account |
| <span id="slot-scopes">**scopes**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'https://www.googleapis.com/auth/drive.readonly'</code> | optional scopes for the authorization call |
| <span id="slot-domains">**domains**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>['drive.google.com']</code> | array of valid domains the url can contain to use this account |
| <span id="slot-responsetype">**responseType**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'token'</code> | the type of response from the authorization endpoint |
| <span id="slot-apikey">**apiKey**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | Browser API key of the Cloud project that owns `clientId`, with the Google Picker API enabled. Set it with `appId` to offer a "Browse Google Drive" button, which lets the account work with the non-restricted `https://www.googleapis.com/auth/drive.file` scope |
| <span id="slot-appid">**appId**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | The Cloud project number, which ties a picked file's `drive.file` grant to this app |
| <span class="slot-group">Inherited from [OAuthInternetAccount](../oauthinternetaccount)</span> | <span class="slot-group-count">4 slots</span> |
| <span id="slot-tokentype">**tokenType**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'Bearer'</code> | a custom name for a token to include in the header |
| <span id="slot-tokenendpoint">**tokenEndpoint**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | the token endpoint of the internet account |
| <span id="slot-needspkce">**needsPKCE**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | boolean to indicate if the endpoint needs a PKCE code |
| <span id="slot-clientid">**clientId**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | id for the OAuth application |
| <span class="slot-group">Inherited from [BaseInternetAccount](../baseinternetaccount)</span> | <span class="slot-group-count">3 slots</span> |
| <span id="slot-name">**name**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | descriptive name of the internet account |
| <span id="slot-description">**description**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | a description of the internet account |
| <span id="slot-authheader">**authHeader**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'Authorization'</code> | request header for credentials |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `state` | ignored |
