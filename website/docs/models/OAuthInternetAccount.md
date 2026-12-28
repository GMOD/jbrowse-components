---
id: oauthinternetaccount
title: OAuthInternetAccount
description: "Gets an OAuth 2.0 access token from the provider's login window, and renews it with a refresh token kept in localStorage."
sidebar_label: Internet Account -> OAuthInternetAccount
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `authentication` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/authentication/src/OAuthModel/model.tsx).

Gets an OAuth 2.0 access token from the provider's login window, and renews
it with a refresh token kept in `localStorage`.

The configuration slots for this model are documented on its [config schema page](../../config/oauthinternetaccount).

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-type">**type**</span><br><code>"OAuthInternetAccount"</code> | Always `"OAuthInternetAccount"`, the name a snapshot selects this model by. |
| <span id="property-configuration">**configuration**</span><br><code><a href="../../config/oauthinternetaccount">OAuthInternetAccountConfig</a></code> | The config node this model reads its settings from, through `getConf`. Its slots are documented on its [config schema page](../../config/oauthinternetaccount). |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-conf">**conf**</span><br><code><a href="../../config/oauthinternetaccount">OAuthInternetAccountConfig</a></code> | The config typed off the concrete schema. `ConfigurationReference` erases `self.configuration` to `any` (the reference's MST instance brand doesn't include the schema's slot definitions), so reads go through this getter to recover per-slot types and slot-name validation. |
| <span id="getter-authendpoint">**authEndpoint**</span><br><code>string</code> |  |
| <span id="getter-tokenendpoint">**tokenEndpoint**</span><br><code>string</code> |  |
| <span id="getter-clientid">**clientId**</span><br><code>string</code> |  |
| <span id="getter-scopes">**scopes**</span><br><code>string</code> |  |
| <span id="getter-responsetype">**responseType**</span><br><code>string</code> |  |
| <span id="getter-refreshtokenkey">**refreshTokenKey**</span><br><code>string</code> |  |
| <span id="getter-authflowparams">**authFlowParams**</span><br><code>Record&lt;string, string&gt;</code> | Extra parameters to add to the authorization request. Empty here; a provider that needs extra parameters overrides this. |

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-retrieverefreshtoken">**retrieveRefreshToken**</span><br><code>() =&gt; string &#124; undefined</code> |  |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-storerefreshtoken">**storeRefreshToken**</span><br><code>(refreshToken: string) =&gt; void</code> |  |
| <span id="action-removerefreshtoken">**removeRefreshToken**</span><br><code>() =&gt; void</code> |  |
| <span id="action-posttokengrant">**postTokenGrant**</span><br><code>(grant: Record&lt;string, string&gt;) =&gt; Promise&lt;string&gt;</code> | Trades a grant for an access token, storing the refresh token that may come with it. Every token request goes through here, so a provider that needs more in one overrides this. |
| <span id="action-renewfromrefreshtoken">**renewFromRefreshToken**</span><br><code>() =&gt; Promise&lt;string &#124; undefined&gt;</code> | An access token from the stored refresh token, or undefined if there is none. |
| <span id="action-gettokenviaauthflow">**getTokenViaAuthFlow**</span><br><code>() =&gt; Promise&lt;string&gt;</code> | Shows the provider's login page and resolves to the resulting token: in a window of the main process on Desktop, and on the web in a popup opened from a dialog, since a browser blocks one no click asked for. |
| <span id="action-gettokenfromuser">**getTokenFromUser**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(resolve, reject) =&gt; Promise&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(resolve: (token: string) =&gt; void, reject: (error: Error) =&gt; void) =&gt; Promise&lt;void&gt;</code></pre></dialog></span> |  |
