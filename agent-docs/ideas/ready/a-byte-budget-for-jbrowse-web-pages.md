---
name: a-byte-budget-for-jbrowse-web-pages
description: "Nothing gates what a jbrowse-web page downloads: the examples site ratchets its pages, jbrowse-web's empty and four-track volvox pages are not. A ratchet on `measure-web-bundle --worker` would have caught a one-constant move that cost 31 KB gzipped on track pages."
---

# A byte budget for jbrowse-web pages

`eagerBundleSizes.json` ratchets the build-your-own site; jbrowse-web has no gate,
and moving `DEFAULT_MARK_COLOR` took 11 KB off the empty page and added 31 KB to
four tracks unseen ([lazy-rpc-method-bodies](lazy-rpc-method-bodies.md)). Nor
did anything show the page and the worker ceasing to share core, which took the
empty page from 765 to 943 KB by 2026-12-29, before `usedExports: 'global'` undid it. Bank
`measure-web-bundle --worker`'s emptyLGV and fourTracks totals (784 and 1503 KB
gzipped on 2026-12-29), fail on a rise past a few KB with a 1-2 KB hash band, and
print the packages that moved. It needs a production build, so beside the CI job
that makes one.
