---
name: gene-search-offers-similar-names-for-a-typo
description: A mistyped gene name (`brac1`) finds nothing. Trix can answer most typos with two or three more reads; a names file loaded whole answers all of them and takes the network out of typing. The call is whether typos are worth either. Holds why a new index format was declined. Read before proposing one.
---

# Gene search offers similar names for a typo

## The two routes

**On trix, when a query finds nothing**: read the words sharing its first two
letters, and those with the two swapped, and keep names one edit away. On hg38
that found 65% of random typos and 99% of those after the second letter, for a
median 768 KB. It reached 4.3 MB for a crowded prefix.

**A names file, one row per gene, loaded whole and searched in memory.** It
finds 99% wherever the typo is, matches the middle of a word, and needs no
network once loaded. hg38's is 1.6 MB gzipped, and about 99% of hosted genomes
come in under 1 MB. If built:

- Name it in an extra key on the Trix entry. v4.3.0 ignores a key it does not
  know, but a `type` it does not know in `aggregateTextSearchAdapters` stops the
  config opening ("No matching type for union"), and hosted configs serve v4.
- Load it on the first keystroke, up to about 2 MB. A view that opens at a
  location never needs it.
- Variant ids stay on range reads: ClinVar's names are about 31 MB gzipped.

## Rules for either

- List near misses apart from hits, as "similar names". Enter lands on a lone
  result, so a near miss must never be one.
- Offer none for a name with digits doing the work, such as a locus tag. Of 429
  well-formed tags that five genomes lack, one-edit matching offered wrong genes
  for 428.

## Declined

- **A new format in place of trix.** On 70 human queries, trix with better
  ranking and the words in
  [full names and product names](../ready/gene-search-indexes-full-names-and-product-names.md)
  put the wanted gene first for 58, and an in-memory prototype for 56.
- **bgzip for the `.ix` (#3019)**, 65 MB to 8.8 MB: v4.3.0 reads the compressed
  bytes as text.
- **Answering a longer word from the last whole scan in `@gmod/trix`.** Under the
  app's range cache a name typed into hg38 fetches 652 KB in place of 677 KB,
  the mean of 60 names. It is written and tested on that repo's
  `reuse-complete-scan` branch.
