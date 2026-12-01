---
name: send-the-cram-wasm-to-its-pool-workers
description: "A CRAM track downloads @gmod/cram's htscodecs wasm twice, inlined and again inside the slice worker's source, about 55 KB gzipped of duplicate. The host can send the bytes in the pool's init message; bgzf-filehandle declined the same at 18 KB."
---

# Send the CRAM wasm to its pool workers

A CRAM page fetches `@gmod/cram` with htscodecs inlined (94 KB gzipped) and
`cram-worker-source.js` (87 KB), which carries decoder and wasm again: about 55 KB
of duplicate.

In cram-js: the host posts the wasm **bytes** in `init`, copied not transferred (a
Module that fails to clone throws inside `init` and the pool silently gives up);
the worker bundle imports only the glue; await the bytes before constructing a
worker and bail if the pool was destroyed, or workers leak.

Tests: boot, idle-reap, boot again (a detached buffer turns the pool off for
good); a `decompress` before `init` falls back; the shipped worker boots from the
shipped bundle's bytes, since a custom `workerUrl` from another build fails to
link. bgzf-filehandle declined the same at 18.5 KB. Unmeasured: whether the
worker source is on the path to first draw; `measure-web-bundle --worker` before
and after.
