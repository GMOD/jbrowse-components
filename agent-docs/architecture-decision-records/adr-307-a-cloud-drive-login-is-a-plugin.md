---
status: Accepted
summary: "Google Drive and Dropbox logins left core; a plugin adds one over the OAuth account, and the file-picker hooks stay for it"
---

# ADR-307: A cloud drive's login is a plugin

## Status

Accepted (2026-12-25).

## Context

`GoogleDriveOAuthInternetAccount` and `DropboxOAuthInternetAccount` were 868
lines beside the generic OAuth account, each with a protocol of its own: a share
link that is not the file's URL, a picker script, a metadata probe. In v4.3.0
choosing either in the file selector showed no input, and no report of it was
found. Google caps an
unverified app's `drive.readonly` scope at 100 users, and `drive.file` needs a
picker that runs only on the web.

## Decision

- **Core ships OAuth, HTTP Basic and external token.** Desktop opens the folder
  the provider's own app syncs.
- **A provider is a plugin's account type** over
  `pluginManager.getInternetAccountType('OAuthInternetAccount')`.
  `browseLabel`, `chooseLocation`, `selectorLabel`, `toggleContents` and
  `authFlowParams` have no user in this repo and stay for that.
  `plugins/authentication/src/pluginAccount.test.ts` builds such an account from
  what core exports, and signs and reads a file through it. A provider whose
  token request needs more than the standard form overrides `postTokenGrant`,
  which every token request goes through.
- **A config naming either type opens without it** unless a plugin provides the
  type (`dropRetiredAccounts`). v4 Desktop saved both into every session, and an
  unregistered type stops the whole config from loading. Only these two names
  are dropped: Desktop saves its config back, so dropping any unknown type would
  erase every plugin's account whenever its plugin failed to load. A plugin that
  reuses one of the two names takes that risk; a new name avoids it.

## Revisit if

Someone needs one of them on the web. Write the plugin first; the deleted code
is in git at 32051a5ec4.
