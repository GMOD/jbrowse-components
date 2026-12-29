---
title: Serving data files
description:
  What a web server has to do for JBrowse to read BAM, CRAM and other indexed
  files over HTTP
guide_category: Deployment
search_tags: cors upload s3 bucket google drive dropbox
---

JBrowse reads small slices of your data files over HTTP, so the server has to
return the raw bytes of a range and never a whole re-encoded file. Two settings
break that most often:

- [`Content-Encoding: gzip` on BGZF files](#indexed-binary-files-do-not-work-on-my-server)
- [no CORS policy](#cors-errors-on-remote-files) on a data host apart from
  JBrowse

## What the server has to support

The server must honor the
[Range HTTP header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Range).
This prints `206` on a server that does, and `200` on one that sends the whole
file:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -r 0-99 https://your-server/data/sample.bam
```

Django's static resources folder serves the app but not the data files, which
need a separate server
([notes](https://github.com/cmdcolin/django-jbrowse2-nonworking-example)).

## Configure gzip for text, never for BGZF

gzip cuts the app's JavaScript to about a third and shrinks a large
`config.json` the same way. Cloud hosts (CloudFront, Amplify, Netlify) compress
text automatically. Apache and Nginx have to be told, and only for text types.

Nginx, which always includes `text/html`:

```nginx
gzip on;
gzip_types application/json text/plain text/css text/javascript application/javascript;
```

Apache, after `sudo a2enmod deflate`:

```apache
<IfModule mod_deflate.c>
    AddOutputFilterByType DEFLATE text/html text/plain text/xml text/css text/javascript application/javascript application/json
</IfModule>
```

## Indexed binary files do not work on my server

The symptom is truncated data, "invalid BGZF block", or random gaps. Almost
always the server is sending `Content-Encoding: gzip` on a BGZF file (BAM,
VCF.gz, GFF.gz, BED.gz, .fa.gz):

- BGZF looks like gzip, so content sniffers (Apache's `mod_mime_magic`, PHP's
  `mime_content_type`, some CDN auto-rules) add the header, and the browser
  decompresses the file before JBrowse sees it.
- JBrowse decompresses BGZF itself and seeks by offsets into the compressed file
  from its `.bai`, `.tbi`, `.csi` or `.gzi` index.

Serve these files as opaque binary with no `Content-Encoding`:

- **Apache:** put a `.htaccess` file in the data folder (the server needs
  `AllowOverride FileInfo` for that folder). The first line cancels an
  `AddEncoding` for `.gz` in the server config, and the second gives each
  extension a type, so `mod_mime_magic` does not guess one:

  ```apache
  RemoveEncoding .gz
  AddType application/octet-stream .bam .bai .cram .crai .gz .tbi .csi .gzi
  ```

- **Nginx:** keep `gzip_types` to text types; never add
  `application/octet-stream` or `application/gzip`, and never enable
  `gzip_static` for genomic files.
- **S3 / CloudFront:** don't upload with `--content-encoding gzip`. Fix a bad
  upload with `aws s3 cp --content-encoding "" ...`.
- **PHP / app servers:** disable auto-content-type middleware on these paths.

To check, request the file in dev tools' Network tab and confirm the response
has no `Content-Encoding: gzip`.

## CORS errors on remote files

A CORS error means JBrowse is served from a different origin than the data (a
separate S3 or MinIO bucket, say). JBrowse cannot work around it. The data
server must:

- return `Access-Control-Allow-Origin` matching your JBrowse origin (or `*`)
- allow the `Range` request header (`Access-Control-Allow-Headers: Range`)
- answer range requests with `206 Partial Content` and the requested bytes, not
  `200` with the whole file

Exposing `Content-Range` (`Access-Control-Expose-Headers`) is optional. With it,
JBrowse reports the true file size in places like the spreadsheet importer. Data
behind a login needs [two things more](/docs/config_guides/authentication#cors).

For local development only, Chrome's `--disable-web-security` flag is a
temporary workaround.

### Nginx CORS configuration

With your JBrowse host as the origin, or `"*"` for public data:

```nginx
location /data/ {
    # "always" puts the headers on error responses too
    add_header Access-Control-Allow-Origin "https://your-jbrowse-host.example.com" always;
    add_header Access-Control-Allow-Headers "Range" always;
    add_header Access-Control-Expose-Headers "Content-Range" always;
    if ($request_method = OPTIONS) {
        return 204;
    }
}
```

### S3 / MinIO CORS configuration

Apply this policy to the bucket (S3 console → bucket → Permissions →
Cross-origin resource sharing, or `aws s3api put-bucket-cors`), with your
JBrowse host as the origin or `["*"]` for public data:

```json
[
  {
    "AllowedOrigins": ["https://your-jbrowse-host.example.com"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["Range"],
    "ExposeHeaders": ["Content-Range", "Content-Length", "Accept-Ranges"]
  }
]
```

A working file request then shows `206 Partial Content` with an
`Access-Control-Allow-Origin` header in dev tools' Network tab.

Community **MinIO** has no per-bucket CORS (that is MinIO AIStor); it takes a
global origin list in `MINIO_API_CORS_ALLOW_ORIGIN`, which defaults to `*`:

```bash
export MINIO_API_CORS_ALLOW_ORIGIN="https://your-jbrowse-host.example.com"
```

## Replacing a file in place

Replace a data file and its index together. No cache headers are needed: JBrowse
asks the browser to check each cached copy with the server before using it (a
small `304` when nothing changed), using the `ETag` or `Last-Modified` header
most servers send.

A page that already has the old copy open may report that the file changed on
the server. Reloading it reads the new one.

## See also

- [](/docs/config_guides/deploying)
- [](/docs/config_guides/authentication)
- [](/docs/quickstart_web)
