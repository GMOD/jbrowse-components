---
name: tables-callers-with-two-alias-tables-over-one-fasta
description: Two @jbrowse/tables-only bugs when one FASTA config is read under different alias tables, which the app never does — CRAM decoding against another request's spelling, and render-side reference reads skipping CRAM's spelling check. Read if a tables user reports a CRAM decoding wrong.
---

# Tables callers with two alias tables over one FASTA

Waits on a `@jbrowse/tables` user hitting it; in the app one CRAM instance has one
FASTA
([REFNAME_NAMESPACES](../../reference/REFNAME_NAMESPACES.md#the-reference-is-part-of-the-adapters-identity)).

- **CRAM decodes against another request's spelling**: `seqIdToOriginalRefName` is
  written per `getFeatures`, so a concurrent read under another spelling overwrites
  it, and a change clears the record cache. Keying the instance on the spelling
  contradicts REFNAME_NAMESPACES; passing the name into the fetch is not enough,
  since `@gmod/cram`'s record cache is shared. Serialize reads per refId when
  spellings differ, or key that cache.
- **Render-side reference reads** (`shared/fetchReferenceSequence.ts`) skip CRAM's
  `resolveSeqFetchRefName`, so they can miss a contig CRAM decodes.
