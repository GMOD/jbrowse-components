---
name: brotli-11-from-the-deploy
description: Pre-compressing jbrowse-web at Brotli quality 11 in the S3 deploy would beat the lower-quality Brotli CloudFront applies, but needs a CloudFront Function and distribution update, which is production config wanting a call.
---

# Brotli-11 from the deploy

CloudFront (`E13LGELJOT4GQO`) serves Brotli at about quality 5; 11 takes `main.js`
121.0 to 108.5 KB (2026-10-08). It needs a compress step in `push.yml` and
`release.yml`, `.br` objects with `Content-Encoding` and the immutable header
(`aws s3 sync` sets none per file), and a CloudFront Function rewriting to `.br`.
The call is the production config. Test on the per-branch path with `curl` under
`br`, `gzip` and none.
