---
name: brand-the-out-of-request-refnames
description: the out-of-request refNames still typed plain `string` — VCF breakend partners, synteny's dictionary lanes, chord ends, split-read segments — and what each needs before `AdapterRefName` can reach it
---

# Brand the rest of the out-of-request refNames

`AdapterRefName` covers the alignments mates, SA records and synteny's span
answer ([REFNAME_NAMESPACES](../../reference/REFNAME_NAMESPACES.md)). These still
carry the file's spelling as `string`; each canonicalizes correctly, so branding
is type-only.

- **VCF breakend partners** (`junctionEnds`, `JunctionEnd`,
  `toCanonicalRefName` and the split view's readers). Check whether the own end is
  canonical first; if it is, `own.refName === mate.refName` already straddles.
- **Synteny's dictionary lanes**: `canonicalizeSyntenyDictLanes` is `T -> T`, so
  `generateSyntenyLanes.ts` must emit pre- and post-rename shapes.
- **Chord ends** (`BaseChordDisplay.placeEnd`).
- **Split-read segments** mix the read's own refName with its SA records' in one
  array; split them first.
- **`featurizeSA`**: cigar-utils does not depend on core, so the brand has to live
  somewhere it can import.
- **`offscreenMateNav`**, **`visibleSpanOnRefName`** canonicalize inline.

Not wanted: gwas `indexSnp` (user text) and the SAM export (compares neither).
