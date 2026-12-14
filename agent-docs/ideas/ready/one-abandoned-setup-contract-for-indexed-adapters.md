---
name: one-abandoned-setup-contract-for-indexed-adapters
description: Eight adapter suites (BAM, CRAM, BED, BedGraph, GFF3, GTF, VCF tabix, MAF) carry the same copied "an abandoned setup aborts its index read" block with its own `hangReadsOf` and `until`. One shared contract test fed an adapter factory and an index extension would replace the copies.
---

# One abandoned-setup contract for indexed adapters

`describe('an abandoned setup')` appears in `BamAdapter.test.ts`,
`CramAdapter.test.ts`, `BedTabixAdapter.test.ts`,
`BedGraphTabixAdapter.test.ts`, `Gff3TabixAdapter.test.ts`,
`GtfTabixAdapter.test.ts`, `VcfTabixAdapter.test.ts` and
`plugins/maf/src/util/abandonedSetup.test.ts`. Each copies a `hangReadsOf(ext)`
spy, an `until` poll and the same body: start `getRefNames` with a signal, wait
for the index read, abort, and assert the reject and that every hung read saw
the abort.

A shared `describeAbandonedSetup(makeAdapter, indexExtension)` beside the other
adapter test helpers would leave each suite one call. Placement needs a package
the adapter plugins already depend on, or a new devDependency on
`@jbrowse/display-test-utils` for bed, gff3 and gtf.

Proof: each suite's run keeps its case count, and a sabotage that drops the
signal from one adapter's index fetch fails that adapter's call.
