---
title: Deploying JBrowse Web
description:
  Serving JBrowse Web as a static site, the server settings that make it load
  fast, and scripting its config in a CI/CD pipeline
guide_category: Deployment
search_tags: docker nginx apache s3 upload
---

JBrowse Web is a folder of static files (HTML, JavaScript, CSS and
`config.json`), so any static file host serves it: Nginx, Apache, S3, GitHub
Pages, or a Docker image behind an ingress. JBrowse reads your data files from
wherever they are with HTTP range requests, which
[the data host has to support](/docs/config_guides/serving_data). To keep a
deployment private, put the whole site
[behind a login](/docs/config_guides/behind_a_login).

[](/docs/quickstart_web) builds the folder step by step from files of your own.

## The minimal deployment

```bash
npx @jbrowse/cli@next create jbrowse-web
cd jbrowse-web
npx @jbrowse/cli@next add-assembly https://example.com/hg38.fa.gz --name hg38
npx @jbrowse/cli@next add-track https://example.com/sample.bam --trackId ngs-reads --name "NGS reads" --assemblyNames hg38
npx serve .         # or copy the folder into your Nginx image or bucket
```

## Serve a config apart from the app

The config and its data can be somewhere other than the JBrowse Web folder.
Serve them with CORS enabled, here from a folder on your own computer, and name
the config's URL in the address of any JBrowse Web:

```bash
npx serve --cors myproject
```

```text
https://your-jbrowse/?config=http://localhost:3000/config.json
```

To make another path the default, so links need no `?config=`, put this script
at the top of the `<head>` in JBrowse's `index.html`. A
[`?config=`](/docs/urlparams#config) in the URL still wins over it:

```html
<script>
  window.__jbrowseConfigPath = '/configs/production.json'
</script>
```

## Generating config.json from a script

A track is an object in the `tracks` array, so any language that writes JSON can
generate the config from a samplesheet:

```js
// samplesheet rows: { sample, assembly, bigwig }
import { readFileSync, writeFileSync } from 'fs'

const rows = JSON.parse(readFileSync('samplesheet.json', 'utf8'))

const tracks = rows.map(row => ({
  type: 'QuantitativeTrack',
  // a stable, deterministic trackId is the important part, see below
  trackId: `rnaseq-${row.assembly}-${row.sample}`,
  name: `RNA-seq ${row.sample}`,
  assemblyNames: [row.assembly],
  adapter: { type: 'BigWigAdapter', uri: row.bigwig },
}))

const config = JSON.parse(readFileSync('config.base.json', 'utf8'))
writeFileSync('config.json', JSON.stringify({ ...config, tracks }, null, 2))
```

`config.base.json` holds everything that is not per-sample (`assemblies` and
global settings). Signals that belong together, such as a timecourse in
triplicate, become one
[MultiQuantitativeTrack](/docs/config_guides/quantitative_track#many-signals-in-one-track)
whose `subadapters` come from the same rows.

## Keep trackIds stable for reproducible links

Sessions and [share links](/docs/urlparams#are-share-links-reproducible) look
each track up by `trackId`, so a pipeline that gives tracks a different id each
build (a timestamp, a random suffix) breaks every link shared before. Derive
each `trackId` from stable inputs, as the script above does from the assembly
and sample name.

Where the config no longer has an id, JBrowse opens the session without that
track and says which tracks it removed.

To rename a track, list its old id in the track's `aliases`
(`"trackId": "genes_v2", "aliases": ["genes"]`). Saved sessions, share links,
`tracks=` URL parameters and text-search indexes that name the old id open the
renamed track, along with any edits a session saved to it.

## Server settings that make JBrowse load faster

JBrowse Web loads as dozens of small script files fetched in several rounds, and
most of the load time is waiting on the server between rounds. Two settings cut
most of those waits: letting browsers keep the scripts, and serving over HTTP/2.

### Let browsers keep the scripts

Every file under `static/` has a hash of its contents in its name
(`static/js/7889.f7e060b7.chunk.js`), so browsers can keep those files for a
year without asking again. `index.html` and `config.json` change in place, so
browsers should check them on every visit, and a new release or a config edit
then shows up at once:

| Path                        | `Cache-Control`                       |
| --------------------------- | ------------------------------------- |
| `static/*`                  | `public, max-age=31536000, immutable` |
| `index.html`, `config.json` | `no-cache`                            |

Without a `Cache-Control` header the browser guesses how long a file stays fresh
from its age. Right after a deploy the guess is short, so every visit asks the
server about every script again. `no-cache` costs one short request per visit,
which the server answers with `304 Not Modified`.

Nginx, for JBrowse at the site root:

```nginx
location /static/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
}
location ~ (^/$|index\.html$|config\.json$) {
    add_header Cache-Control "no-cache";
}
```

Two things to check when you add these to a server block that has other rules:

- **An `add_header` inside a `location` replaces every `add_header`** from the
  enclosing `server` block, so repeat any CORS headers there.
- **A login set inside another `location` does not cover these.** nginx picks
  one `location` per request, and the `config.json` rule wins over a plain
  `location /` or `location /groupA/`, so `config.json` would be served without
  the login. Set `auth_basic` or `auth_request` on the whole `server`, or write
  the folder as `location ^~ /groupA/`, as the
  [login recipes](/docs/config_guides/behind_a_login) do.

Apache 2.4 with `mod_headers`, in the virtual host or an `.htaccess` next to
`index.html`:

```apache
<If "%{REQUEST_URI} =~ m#/static/#">
    Header set Cache-Control "public, max-age=31536000, immutable"
</If>
<FilesMatch "^(index\.html|config\.json)$">
    Header set Cache-Control "no-cache"
</FilesMatch>
```

Caddy:

```text
@static path /static/*
header @static Cache-Control "public, max-age=31536000, immutable"
@entry path / /index.html /config.json
header @entry Cache-Control "no-cache"
```

S3, with or without CloudFront. Upload `index.html` last, so no visitor gets a
page naming scripts that are not there yet:

```bash
aws s3 sync static s3://my-bucket/jbrowse/static \
  --cache-control "public, max-age=31536000, immutable"
aws s3 sync . s3://my-bucket/jbrowse \
  --exclude "static/*" --exclude index.html --exclude config.json
aws s3 cp config.json s3://my-bucket/jbrowse/ --cache-control no-cache
aws s3 cp index.html s3://my-bucket/jbrowse/ --cache-control no-cache
```

Netlify and Cloudflare Pages read a `_headers` file at the site root:

```text
/static/*
  Cache-Control: public, max-age=31536000, immutable
/
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/config.json
  Cache-Control: no-cache
```

GitHub Pages sends `max-age=600` on everything and does not let a site change
it.

To check, reload the page with dev tools' Network tab open: the scripts should
show "(memory cache)" or "(disk cache)" and `index.html` a `304`.

### Serve over HTTP/2

Over HTTP/1.1 a browser opens at most six connections to a host, so dozens of
scripts wait in line. HTTP/2 sends them together over one connection. CDNs and
managed hosts use it already.

Browsers only speak HTTP/2 over HTTPS, so it needs a certificate. Nginx 1.25.1
and later:

```nginx
listen 443 ssl;
http2 on;
```

Older Nginx takes `listen 443 ssl http2;`. Apache needs `mod_http2`, the `event`
MPM (under `prefork` it
[answers one request at a time](https://httpd.apache.org/docs/2.4/howto/http2.html)
per connection) and:

```apache
Protocols h2 http/1.1
```

### Compress the app, never the data

- **gzip:** the
  [settings for text](/docs/config_guides/serving_data#configure-gzip-for-text-never-for-bgzf)
  apply to the app's scripts too.
- **Brotli** is smaller still where the server or CDN offers it: on jbrowse.org
  it made `main.js` and the hg38 hub's `config.json` roughly a tenth smaller
  than gzip did.
- **On CloudFront**, Brotli is a checkbox in the cache policy. A distribution on
  legacy cache settings has no policy and serves gzip only. Move it to a cache
  policy that keys on the same query strings and headers, and tick Brotli there.

Keep both
[off BGZF data files](/docs/config_guides/serving_data#indexed-binary-files-do-not-work-on-my-server),
which JBrowse cannot read once a server compresses them again.

## Content security policy

JBrowse Web runs under a `Content-Security-Policy` header that refuses inline
script. Its `script-src` needs:

- **`'self'`**, for JBrowse's own scripts.
- **`'wasm-unsafe-eval'`**, for the WebAssembly that unpacks compressed data
  files.
- **The origin of each plugin** that `config.json` loads from another site.
- **`'unsafe-eval'`**, for a UMD plugin with an `integrity` hash. A UMD build
  from the plugin store comes with one.

A `connect-src` in the policy, or a `default-src` without one, must also allow:

- **The origin of each plugin that has an `integrity` hash**, because the worker
  fetches that plugin.
- **`https://jbrowse.org`**, for a `storePlugin` entry, which JBrowse looks up
  in the plugin store there.

With no plugins:

```text
Content-Security-Policy: script-src 'self' 'wasm-unsafe-eval'
```

This policy blocks the short scripts inside JBrowse's own `index.html`, and the
browser console shows an error for each. JBrowse still opens, but it requests
`config.json` only after its main script has loaded, and the loading screen does
not use a saved theme or outline the tracks.

The policy also stops a script you add to `index.html`, such as the ones on this
page that set `window.__jbrowseConfigPath` or `window.__jbrowseCacheBuster`,
unless it lists the script's hash. It stops the
[Google Analytics script](/docs/config_guides/disable_analytics#what-is-sent)
that JBrowse Web adds to the page too.

Without `'unsafe-eval'`, **Add track from pasted JSON** adds a track without
checking it for mistakes. An
[embedded component](/docs/embedded_components#the-rpc-worker) that loads a UMD
plugin in its worker needs `'unsafe-eval'` as well.

## Cache-busting in index.html

On a host that caches `config.json` too long and cannot send `no-cache`, this
script adds a random query string to the `config.json` request, which gets past
the browser cache:

```html
<script>
  window.__jbrowseCacheBuster = true
</script>
```

- **Put it at the top of the `<head>`** in JBrowse's `index.html`. A script
  further down that same `<head>` requests `config.json`, and has no effect from
  a flag set after it.
- **Add it again after each `jbrowse upgrade`**, which replaces `index.html`.
- **It also adds a query string to every runtime plugin** loaded without an
  integrity hash, so each visit downloads those plugins again. `no-cache` on
  `config.json` avoids that.

## See also

- [Intro to the config.json format](/docs/config_guides/intro)
- [Configuring tracks](/docs/config_guides/tracks)
- [](/docs/config_guides/behind_a_login)
- [`@jbrowse/cli` command reference](/docs/cli)
- [URL query param API](/docs/urlparams)
