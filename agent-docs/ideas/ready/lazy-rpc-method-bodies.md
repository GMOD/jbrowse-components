---
name: lazy-rpc-method-bodies
description: What is left of the eager RPC weight after the encoded-layer, plot-field and consensus bodies went behind preload(): `MafGetSequences`' body, `matedBy` inside featureTransforms, and wiggle's util pulling markEncoding for its constants.
---

# Lazy RPC method bodies

RPC classes register at plugin install, so a body named at module scope loads on
every page. Left, each measured on a fresh build first:

- Give `MafGetSequences` a `preload()` body (it names `processFeaturesToFasta`).
- Move `matedBy` out of `featureTransforms.ts` into its own module.
- Split `plugins/wiggle/src/util.ts` so its constants stop importing
  `markEncoding`.

Declined: moving `DEFAULT_MARK_COLOR` into `util/color`. It took 11 KB gzipped off
the empty volvox page and added 31 KB to four tracks, since the re-partitioned
chunks carried `@jbrowse/jexl` twice.
