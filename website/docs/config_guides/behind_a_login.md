---
title: Putting JBrowse Web behind a login
description:
  How to password-protect JBrowse Web and its data, and which login method to
  pick
guide_category: Deployment
search_tags: password
---

JBrowse Web has no server and no user accounts, so the web server decides who
sees a dataset. To keep one private, serve the app, `config.json` and the data
from one site, and put that whole site behind a login.

Once a user signs in, the browser attaches the login (a session cookie or HTTP
Basic credentials) to every request on that site, range requests for BAM, CRAM
and other indexed files included. `config.json` stays an ordinary config with
the data's plain URLs in it.

If the data has to stay on another server, such as a collaborator's or a bucket
you cannot serve JBrowse from, read [](/docs/config_guides/authentication)
instead.

## Pick a method

| Method                                       | Suits                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [](/docs/config_guides/login_basic_auth)     | a few people, a server you run, a password per person                                            |
| [](/docs/config_guides/login_single_sign_on) | a server you run, with an institutional login, Duo, Google or GitHub accounts, and an allow-list |
| [](/docs/config_guides/login_aws_cognito)    | files in S3 or on AWS, accounts you create for particular people                                 |
| [](/docs/config_guides/login_google_cloud)   | files in Cloud Storage, Google accounts or Firebase Authentication                               |

Any other login the browser attaches to every request on the site works by the
same rule, such as
[Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/)
or the password protection Netlify and Vercel offer.

## Logins for particular people, with Duo

Two of the methods hand out logins to named people and can require Duo or
another second factor:

- **[Single sign-on](/docs/config_guides/login_single_sign_on)** sends sign-in
  through Duo, or through your institution's login when it already prompts for
  Duo, and lets in only the email addresses on a list you keep. Adding or
  removing a line takes effect at once.
- **[AWS Cognito](/docs/config_guides/login_aws_cognito)** with a pool where
  only you create accounts: each person gets an emailed temporary password, and
  the pool can send sign-in on to Duo or your institution's login, where you
  then have to limit who may use it.

## Rules that apply to every method

- **Protect the data folder too.** The browser downloads `config.json`, so every
  file URL in it is visible to anyone who can open the app. A login in front of
  the app alone protects nothing.
- **Leaving a track out of `config.json` protects nothing** either, while its
  file is still served.
- **Give a group that should see different tracks its own folder**, holding its
  own `config.json` and data behind its own access rule. Send its members to
  `?config=groupA/config.json`.
- **Never put a password, token or API key in `config.json`.**
- **Serve over HTTPS**, so the password or session cookie never crosses the
  network in the clear.
- **Keep the app and the data on one origin**, the same scheme, host and port.
  Browsers send a site's cookie only to that site:

| App at                        | Data at                    | Login sent           |
| ----------------------------- | -------------------------- | -------------------- |
| `https://mysite.org/jbrowse/` | `https://mysite.org/data/` | yes                  |
| `https://mysite.org/jbrowse/` | `https://data.mysite.org/` | no, different origin |
| `https://mysite.org/jbrowse/` | an S3 or other bucket URL  | no, different origin |

The method guides assume the folder `npx @jbrowse/cli@next create` makes, with
the data files in a `data/` folder beside `config.json` and the tracks pointing
at them by relative URL (`data/sample.bam`).

## Checking the login covers the data

Request a data file from a browser that is not signed in, or with `curl`:

```bash
curl -s -o /dev/null -D - -H 'Range: bytes=0-100' https://jbrowse.mylab.org/data/sample.bam
```

A `401`, a `403`, a redirect, or a `200` with `content-type: text/html` (the
sign-in page itself) means the file is protected. A `206 Partial Content` means
anyone can read it.

## When a login expires during a session

A data request arriving after the login expired gets the sign-in page's HTML
back instead of the file's bytes. JBrowse reports that as an error on the track,
often `fetch returned status 200, expected 206` or a parse error. A reload sends
the user through the sign-in again, and a longer session lifetime makes it
rarer.

## Signing in through your own web app

A web app that already has users (a Next.js or Astro site with Firebase
Authentication, Auth0, Clerk or Cognito through Amplify) can show JBrowse as an
[embedded component](/docs/embedded_components) on a page it renders only after
sign-in. The app's own login then covers JBrowse in one of two ways:

- **Serve the data from the app's own site**, behind the same session check as
  its other routes. The component's requests carry the app's session cookie like
  any other request from the page. A route that streams a data file has to pass
  the `Range` header through and answer `206 Partial Content`.
- **Hand the component signed URLs.** After sign-in, the app asks its backend
  for presigned URLs and builds the track config from them, as
  [Private files in S3](/docs/config_guides/authentication#private-files-in-s3)
  describes. Mint them on each page load, never into a saved session.

Since the app builds the config, it can also list for each user only the tracks
they may open. The data host still has to enforce the same rule.

## A sign-in button inside JBrowse Web

A plugin can add a **Sign in** item to a menu with
[`appendToMenu`](/docs/developer_guides/menus) and run a sign-in SDK such as
Firebase Authentication's. That fits per-user features over public data, such as
saving sessions to the user's account.

The sign-in itself protects nothing, since the files are still served to anyone
who asks. To protect data, the plugin also needs an internet account that
attaches the user's token to each request, and the data host has to check it
([how](/docs/config_guides/authentication#an-internet-account-that-signs-at-fetch-time)).
The method guides above take less code.

## See also

- [](/docs/config_guides/deploying)
- [](/docs/config_guides/serving_data)
- [](/docs/config_guides/authentication)
