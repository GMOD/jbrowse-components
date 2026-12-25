---
title: Authentication for data on another server
description:
  Configuring internetAccounts so JBrowse can read files that another server,
  Dropbox or Google Drive keeps behind a login, and reading private S3 objects
guide_category: Deployment
---

An entry in the top-level `internetAccounts` array lets JBrowse ask a user for a
login or a token, and send it with each request for a data file. It is for data
that JBrowse cannot be served beside. JBrowse forwards a credential the user
already has and grants no access on its own.

| Your data is                               | Use                                                                                                 |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| on a server that can hold JBrowse too      | [](/docs/config_guides/behind_a_login), which covers JBrowse and the data with no config entry      |
| on another server that asks for a password | [an HTTP Basic account](#internet-accounts)                                                         |
| behind an OAuth 2.0 login                  | [an OAuth account](#oauth)                                                                          |
| in Google Drive or Dropbox                 | [its OAuth account](#oauth), with an optional [file picker](#google-drive-and-dropbox-file-pickers) |
| behind a token or an API key               | [an external token account](#external-token)                                                        |
| in a private S3 bucket                     | [presigned URLs or a plugin](#private-files-in-s3)                                                  |
| on your own computer                       | [JBrowse Desktop](/docs/quickstart_desktop), which opens the files with nothing published           |

## Internet accounts

An account says how to obtain a token and which URLs to send it to. With this
one, opening a track served from `data.mylab.org` prompts for a username and
password once, then reuses them for the session. The track's config stays as it
is:

```json
{
  "internetAccounts": [
    {
      "type": "HTTPBasicInternetAccount",
      "internetAccountId": "myLab",
      "name": "My lab server",
      "domains": ["data.mylab.org"]
    }
  ]
}
```

| Type                                             | Use for                                                    |
| ------------------------------------------------ | ---------------------------------------------------------- |
| [](/docs/config/httpbasicinternetaccount)        | A server behind HTTP Basic auth (username + password)      |
| [](/docs/config/oauthinternetaccount)            | Any OAuth 2.0 provider, configured with your own endpoints |
| [](/docs/config/dropboxoauthinternetaccount)     | Dropbox, with the endpoints pre-filled                     |
| [](/docs/config/googledriveoauthinternetaccount) | Google Drive, with the endpoints pre-filled                |
| [](/docs/config/externaltokeninternetaccount)    | A token the user pastes in, or that your portal hands over |

Every type has the [](/docs/config/baseinternetaccount) slots:
`internetAccountId`, `name`, `description`, `domains`, and the
`authHeader`/`tokenType` pair naming the request header the token goes in. HTTP
Basic and external token accounts check the credentials with a HEAD request
before using them, unless
[`validateWithHEAD`](/docs/config/httpbasicinternetaccount/#slot-validatewithhead)
is `false`.

## CORS

A data server on another origin has to allow JBrowse to read it
([CORS setup](/docs/config_guides/serving_data#cors-errors-on-remote-files)). A
file behind a login needs two things more:

- **Allow the header the token goes in**: `Authorization`, or whatever
  `authHeader` names, listed by name in `Access-Control-Allow-Headers`. The
  token is in that header and not a cookie, so the server need not allow
  credentials, and `Access-Control-Allow-Origin: *` works.
- **Answer the browser's `OPTIONS` request without asking for the login.** The
  browser sends it first, and
  [never with credentials](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS#preflight_requests_and_credentials).

JBrowse can also prompt for a username and password with no account in the
config. For that, the server's `401` response itself has to have the CORS
headers, send `WWW-Authenticate: Basic`, and list `WWW-Authenticate` in
`Access-Control-Expose-Headers`. An nginx data folder that does all of this:

```nginx
# ^~ keeps a regex location in the same server, such as one for config.json or
# *.gz, from answering for this folder without the password
location ^~ /data/ {
  auth_basic "Lab data";
  auth_basic_user_file /etc/nginx/data.htpasswd;

  # "always" puts the headers on the 401 too
  add_header Access-Control-Allow-Origin "*" always;
  add_header Access-Control-Allow-Headers "Authorization, Range" always;
  add_header Access-Control-Expose-Headers "WWW-Authenticate, Content-Range" always;
  if ($request_method = OPTIONS) {
    return 204;
  }
}
```

## How an account is matched to a URL

JBrowse goes through `internetAccounts` in order and uses the **first** whose
`domains` covers the file's URL, so put the most specific accounts first. An
entry in `domains` is one of two things:

| Entry        | Example                                                    | Covers                                                                                          |
| ------------ | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A hostname   | `data.mylab.org`, or `localhost:8080` to pin a port        | that host and its subdomains: `dropbox.com` covers `www.dropbox.com` and not `evil-dropbox.com` |
| A URL prefix | `data.mylab.org/reads`, or `https://data.mylab.org/reads/` | the files under that path: `/reads` does not cover `/readsets`                                  |

- Write the whole hostname: `dropbox` does not match `dropbox.com`. A leading
  dot (`.mylab.org`) changes nothing.
- The query string and the fragment never count, so a URL that mentions one of
  your domains in a parameter does not match.
- An account with an empty `domains` list matches no URL by itself.

With prefixes, one server can use different credentials for different folders:

```json
{
  "internetAccounts": [
    {
      "type": "HTTPBasicInternetAccount",
      "internetAccountId": "publicData",
      "name": "Public data",
      "domains": ["data.mylab.org/public"]
    },
    {
      "type": "HTTPBasicInternetAccount",
      "internetAccountId": "privateData",
      "name": "Private data",
      "domains": ["data.mylab.org/private"]
    }
  ]
}
```

### Naming the account on a file

Where more than one account covers a URL, `internetAccountId` beside the file's
`uri` picks one ahead of the order above. The account picker in the Add Track
form writes it too, for every type but HTTP Basic:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "private_bam",
  "name": "Private alignments",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BamAdapter",
    "bamLocation": {
      "uri": "https://data.mylab.org/x.bam",
      "locationType": "UriLocation",
      "internetAccountId": "myLab"
    },
    "index": {
      "location": {
        "uri": "https://data.mylab.org/x.bam.bai",
        "locationType": "UriLocation",
        "internetAccountId": "myLab"
      }
    }
  }
}
```

- **The named account still has to cover the URL with its `domains`.** Where it
  does not, JBrowse logs the account and the URL to the console and goes through
  `domains` as above, so the file is read with whichever account covers it, or
  with none.
- **Files on JBrowse's own origin are the exception.** A config with relative
  paths (`"uri": "data/x.bam"`) has no host to list, so there a named account
  with an empty `domains` list is used. One that lists `domains` is used only
  for those. A relative path resolves against the config file's URL, so in a
  config loaded from another origin (`?config=https://other.org/config.json`)
  this exception does not apply.
- **An id no account declares is ignored**, apart from
  [the ids JBrowse makes itself](#account-ids-jbrowse-makes-itself).

:::caution

To authenticate a file on another host, list that host in `domains`. JBrowse Web
opens tracks from the `sessionTracks` in a link, so without this rule a crafted
link could send a user's token to a server of its choosing.

:::

### Account ids JBrowse makes itself

When a server answers `401` with `WWW-Authenticate: Basic` and no account covers
it, JBrowse makes one named for that origin,
`HTTPBasicInternetAccount-https://data.mylab.org`, which then covers the whole
origin: scheme, host and port. A saved session can name such an id, and JBrowse
makes the account again only when all of these hold:

- the part before the first `-` is an account type
- no account's `domains` cover the file
- the rest of the id is the file's own origin, or the file is on JBrowse's own
  origin and the rest names no http(s) origin
  (`HTTPBasicInternetAccount-myserver` on a relative path)

## OAuth

Dropbox and Google Drive have their endpoints built in and need only a
`clientId` registered with the provider. Any other provider uses the generic
`OAuthInternetAccount` with its endpoints supplied:

```json
{
  "internetAccounts": [
    {
      "type": "DropboxOAuthInternetAccount",
      "internetAccountId": "dropboxOAuth",
      "name": "Dropbox",
      "clientId": "your-dropbox-client-id"
    },
    {
      "type": "OAuthInternetAccount",
      "internetAccountId": "myOAuth",
      "name": "Institutional login",
      "domains": ["data.myinstitution.org"],
      "clientId": "your-client-id",
      "authEndpoint": "https://auth.myinstitution.org/oauth/authorize",
      "tokenEndpoint": "https://auth.myinstitution.org/oauth/token",
      "needsPKCE": true
    }
  ]
}
```

- **Use [`needsPKCE`](/docs/config/oauthinternetaccount/#slot-needspkce)** with
  the authorization-code flow, which is designed for apps like this one. JBrowse
  is a static app with nowhere to keep a client secret.
- **Register your JBrowse's URL as a redirect URI** with the provider: the
  page's address without its query, or `http://localhost/auth` for JBrowse
  Desktop.

[](/docs/config/oauthinternetaccount) lists `scopes`, `responseType` and the
rest.

### Google Drive and Dropbox file pickers

On the web, both accounts can add a button under the share-link box in the Add
Track form that opens the provider's own file picker. JBrowse Desktop shows
neither button. There, open the files from the folder the Google Drive or
Dropbox desktop app keeps in sync.

**Google Drive** shows **Browse Google Drive** once
[`apiKey`](/docs/config/googledriveoauthinternetaccount/#slot-apikey) and
[`appId`](/docs/config/googledriveoauthinternetaccount/#slot-appid) are set:

```json
{
  "internetAccounts": [
    {
      "type": "GoogleDriveOAuthInternetAccount",
      "internetAccountId": "googleDriveOAuth",
      "name": "Google Drive",
      "clientId": "your-client-id.apps.googleusercontent.com",
      "scopes": "https://www.googleapis.com/auth/drive.file",
      "apiKey": "your-browser-api-key",
      "appId": "your-cloud-project-number"
    }
  ]
}
```

The `drive.file` scope reads only the files a user picks, so a pasted share link
or a shared session opens a file only after that reader has picked it too.
Google classes the scope as non-sensitive, so the app needs none of the review
and security assessment required for the default, the restricted
`drive.readonly`.

In the Google Cloud project that owns the client:

- Enable the Google Picker API.
- Make the OAuth client a web application, and list as a redirect URI every page
  address JBrowse is opened at, origin and path: `https://example.org/jb/` and
  `https://example.org/jb/index.html` are two entries.
- Create a browser API key restricted to your site and to the Picker API. Google
  designs a browser key to sit in page source, so it is the one key that belongs
  in config.json.
- On the consent screen, add the `drive.file` scope and publish the app. While
  it is in testing, only listed test users can sign in, and their grants expire
  after seven days.
- `appId` is the project number, the digits that start the client ID.

Google deletes an OAuth client that has gone six months without a sign-in, and
emails the project owner 30 days before.

**Dropbox** shows **Browse Dropbox** once
[`chooser`](/docs/config/dropboxoauthinternetaccount/#slot-chooser) is `true`.
It opens the Dropbox Chooser with the account's `clientId` as its app key:

- List your site under "Chooser / Saver / Embedder domains" in the Dropbox app
  console, or the Chooser does not work.
- For a file with no shared link, the Chooser makes one with the user's default
  link settings.

## External token

When a portal already holds a token, or the user can paste one in,
[`ExternalTokenInternetAccount`](/docs/config/externaltokeninternetaccount) asks
for the token and runs no auth flow. `authHeader` names the request header it
goes in, which also covers plain API-key headers:

```json
{
  "type": "ExternalTokenInternetAccount",
  "internetAccountId": "externalToken",
  "name": "Access token",
  "domains": ["data.mylab.org"],
  "authHeader": "X-Api-Key"
}
```

## Where tokens are stored

- **An access token** is in the browser's `sessionStorage`, one per
  `internetAccountId`, so closing the tab discards it.
- **An OAuth refresh token** is in `localStorage`, so it outlives the tab, and a
  new tab renews the access token from it without a login window.
- **A saved or shared session holds neither.** Its recipient is prompted for
  their own credentials.

## Private files in S3

A private bucket takes no credential that JBrowse can send in a header, so none
of the account types above reach it.

### Presigned URLs

`aws s3 presign` turns a private object into a URL containing the signature,
which needs no `internetAccounts` entry. Sign the data file and its index
separately, since each is a separate object:

```bash
aws s3 presign s3://mybucket/sample.bam --expires-in 604800
aws s3 presign s3://mybucket/sample.bam.bai --expires-in 604800
```

Write both signed URLs in the track. The
[`uri` shorthand](/docs/config_guides/file_types#the-uri-shorthand) would look
for the index with the BAM's own signature, which covers the BAM alone, so the
bucket would reject it. (A token covering a whole container, such as an Azure
container SAS, opens both files and works in the shorthand.)

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "private_sample",
  "name": "Sample from a private bucket",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BamAdapter",
    "bamLocation": {
      "uri": "https://mybucket.s3.amazonaws.com/sample.bam?X-Amz-Algorithm=..."
    },
    "index": {
      "location": {
        "uri": "https://mybucket.s3.amazonaws.com/sample.bam.bai?X-Amz-Algorithm=..."
      }
    }
  }
}
```

Range requests work, because `Range` is not a header a presigned URL signs.

**Anyone who has the link can read the file** until it expires, so put signed
URLs only in a config that is itself behind a login.

**The link expires**, after seven days at most, and a URL signed with temporary
credentials expires with the session that signed it. Any saved session or share
link holding one stops working then.

### An internet account that signs at fetch time

For access that does not expire, keep the permanent unsigned URL in the config
and have a plugin's internet account sign each request, since no built-in type
covers S3. Its state model extends `BaseInternetAccountModel` and overrides
`getFetcher` to do one of two things:

- compute a SigV4 signature in the browser over the URL, method and `range`
  header
- ask your own backend to presign the URL, and fetch what comes back

Three rules either way:

- **Only a temporary credential reaches the browser**: a Cognito identity pool,
  `AssumeRoleWithWebIdentity`, or your app's own session token that authorizes
  the presign call. config.json is public, and a static app has nowhere to keep
  a long-lived key. `validateToken` renews the credential before it lapses.
- **Swap the URL inside the fetcher, never in the location.** The range cache
  keys on the URL the file was opened with. `GoogleDriveOAuthModel` in the
  JBrowse source does this. Cache presigned URLs per object with their expiry,
  so a chunk fetch never signs a URL.
- **Treat a `403` as a possibly-stale signature** and retry once after
  refreshing, since a credential can lapse between two chunk fetches.

JBrowse hands the credential to its worker threads as it does any account's
token, so neither way needs extra code for that. Bucket CORS has to allow the
headers the signature covers: `Authorization`, `Range`, `x-amz-date` and
`x-amz-content-sha256`.

### Other ways to reach private S3 files

- **CloudFront signed cookies** need no JBrowse code, since your app renews the
  cookie and the browser attaches it. They work only for data on the same origin
  as the app: JBrowse's data requests do not opt into sending credentials
  cross-origin.
- **An [embedded component](/docs/embedded_components)** can take signed URLs
  from the page: the host app asks its own backend for the URL pair and builds
  the track config from it. Make the URLs on each page load, never into a saved
  session, and sign them for longer than a viewing session lasts, since the
  component cannot renew one.

## See also

- [](/docs/config_guides/behind_a_login)
- [](/docs/config_guides/serving_data)
- [BaseInternetAccount config docs](/docs/config/baseinternetaccount)
