---
name: an-index-format-error-names-the-file-and-what-it-found
description: The gmod libraries throw a bare "Not a BAI file" or "invalid .crai index file" naming neither the file nor what they read, so JBrowse's `loadErrorHint` writes the sentence itself. Rewording the throws upstream lets every caller drop it.
---

# An index format error names the file and what it found

`@gmod/bam`, `@gmod/tabix` and `@gmod/cram` throw a bare "Not a BAI file",
"Not a CSI file" or "invalid .crai index file", so `loadErrorHint`
(`packages/core/src/ui/loadErrorHint.ts`) writes the sentence. Each reads through
a filehandle carrying `source`, and the first bytes say what it found: another
index magic, a gzip header (the data file given as its index), `<!DO` or `<htm`
(a login or 404 page), else four bytes in hex.

`loadErrorHint` matches `/Not a (BAI|TBI|CSI) file/` and
`invalid .crai index file`, so a reworded throw updates that match in the release
that bumps the library. Afterwards the sentence can leave and the Fix file
location button keys on the class.
