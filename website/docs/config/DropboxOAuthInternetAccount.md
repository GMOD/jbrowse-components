---
id: dropboxoauthinternetaccount
title: DropboxOAuthInternetAccount
description: "Signs requests for Dropbox files with an OAuth 2.0 token, with the Dropbox endpoints and domains filled in."
sidebar_label: Internet Account -> DropboxOAuthInternetAccount
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `authentication` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/authentication/src/DropboxOAuthModel/configSchema.ts).

Signs requests for Dropbox files with an OAuth 2.0 token, with the Dropbox
endpoints and domains filled in.

## Example usage

The Dropbox endpoints are pre-filled, so an entry needs only your own OAuth
app's `clientId`. Leave `domains` off and the account is still selectable by
hand in the Add Track form.

```js
{
  type: 'DropboxOAuthInternetAccount',
  internetAccountId: 'dropboxOAuth',
  name: 'Dropbox',
  clientId: 'your-dropbox-app-key',
}
```

## Related links

- **State model:** [runtime API](../../models/dropboxoauthinternetaccount)
- **Base config:** [OAuthInternetAccount](../oauthinternetaccount)

## Config slots

Account slots are top-level fields of the account's entry in `internetAccounts`. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-authendpoint">**authEndpoint**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'https://www.dropbox.com/oauth2/authorize'</code> | the authorization code endpoint of the internet account |
| <span id="slot-tokenendpoint">**tokenEndpoint**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'https://api.dropbox.com/oauth2/token'</code> | the token endpoint of the internet account |
| <span id="slot-needspkce">**needsPKCE**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | boolean to indicate if the endpoint needs a PKCE code |
| <span id="slot-domains">**domains**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <span class="cell-more"><button type="button" class="cell-more-trigger"><code>[ 'addtodropbox.com', 'db.tt', 'dropbox.com', 'dropboxapi.com',…</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>[&#10;&#160;&#160;&#160;&#160;'addtodropbox.com',&#10;&#160;&#160;&#160;&#160;'db.tt',&#10;&#160;&#160;&#160;&#160;'dropbox.com',&#10;&#160;&#160;&#160;&#160;'dropboxapi.com',&#10;&#160;&#160;&#160;&#160;'dropboxbusiness.com',&#10;&#160;&#160;&#160;&#160;'dropbox.tech',&#10;&#160;&#160;&#160;&#160;'getdropbox.com'&#10;&#160;&#160;]</code></pre></dialog></span> | array of valid domains the url can contain to use this account |
| <span id="slot-chooser">**chooser**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | Offer a "Browse Dropbox" button that opens the Dropbox Chooser. Turn it on once the site's domain is listed under "Chooser / Saver / Embedder domains" in the Dropbox app console; until then the Chooser reports the app as misconfigured |
| <span class="slot-group">Inherited from [OAuthInternetAccount](../oauthinternetaccount)</span> | <span class="slot-group-count">4 slots</span> |
| <span id="slot-tokentype">**tokenType**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'Bearer'</code> | a custom name for a token to include in the header |
| <span id="slot-clientid">**clientId**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | id for the OAuth application |
| <span id="slot-scopes">**scopes**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | optional scopes for the authorization call |
| <span id="slot-responsetype">**responseType**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'code'</code> | the type of response from the authorization endpoint. can be 'token' or 'code' |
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
