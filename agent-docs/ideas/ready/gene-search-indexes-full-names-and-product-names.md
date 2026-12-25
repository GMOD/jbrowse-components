---
name: gene-search-indexes-full-names-and-product-names
description: Gene search misses "dystrophin", "beta-galactosidase" and `nkx25` because `jbrowse text-index` skips a gene's description, its CDS's product and its name without punctuation. All three fit in trix; on 70 human queries the wanted gene is first for 58, up from 46. Read before changing what the indexer writes.
---

# Gene search indexes full names and product names

Three additions to what `packages/text-indexing-core` writes for a gene:

- **`description`**, which NCBI puts on human and mouse genes. It is one
  attribute more in the policy, so jb2hubs can add it alone
  (`hubtools/src/ncbiGff.ts` `INDEX_ATTRIBUTES`).
- **`product`, moved from the CDS or transcript to its gene.** _E. coli_,
  _B. subtilis_, _M. tuberculosis_, yeast and Arabidopsis have a `description`
  on none of their 57,991 genes and a `product` on nearly every CDS, a type the
  indexer skips. `ownedRecords` in `gff3Adapter.ts` already moves a value every
  child shares up to the parent, so it needs the CDS rows read for their
  product without being indexed themselves. A eukaryote's transcripts say
  "transcript variant X1", which differs per child and would stay behind.
- **Each name with its punctuation removed**, beside the tails `wordTails`
  writes. `TrixTextSearchAdapter` keeps only hits holding every word as typed,
  so its filter has to compare without punctuation in the same release.

Measured with a real `ixixx` index of hg38 and a ranker close to `rankResults`:
the wanted gene is first for 25 of one 30 queries and 33 of another 40, where
the same ranker over today's index has 20 and 26. The `.ix` grows from 65 to 116 MB. The median
query still reads 256 KB; a two-letter one reads 452 KB, up from 295.

## Before the hosted indexes are rebuilt

- **v4.3.0 readers get the new index with the old ranking**, where `p53` falls
  from 13th to 30th. The ranking shipped first for that reason; the hosted
  rebuild waits until most readers are on v5.
- jb2hubs stamps each index with the `text-indexing-core` version, so a release
  rebuilds all of them (`DERIVED_FILE_INTEGRITY.md` there).
- hg38 indexes `ncbiRefSeq` and `ncbiRefSeqGff`, 30 and 31 MB of largely the
  same genes. Indexing one pays for most of the growth.
