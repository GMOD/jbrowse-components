---
name: one-libdeflate-wasm-for-bbi-bgzf-and-hic
description: "@gmod/bbi, bgzf-filehandle and inflate (hic) each inline their own libdeflater wasm, about 22 KB gzipped apiece, so a page with a BigWig and a BAM fetches two. One shared wasm saves one per extra format; waits on the merged module's size."
---

# One libdeflate wasm for bbi, bgzf and hic

`@gmod/bbi`, bgzf-filehandle and inflate each inline libdeflater, 21-24 KB gzipped,
differing only in exports. **The number**: one crate exporting all three sets; near
25 KB saves ~20 KB on a two-format page, larger makes a one-format page pay. Costs:
a shared package and releases of all three plus bam, tabix and indexedfasta; every
consumer resolving one copy (glue names carry build hashes); bytes that depend on
the machine's clang (`~/src/gmod/agent-docs/wasm-bundles.md`).
