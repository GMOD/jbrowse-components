---
name: small-fixes-in-modification-and-split-read-parsing
description: "ChEBI and U spellings of an MM header lose fills and coverage, SA entries are decoded by two parsers that disagree on clips, a tooltip argument gives the wrong depth, an empty split range prints backwards, and two junctions share a tick."
---

# Small fixes in modification and split-read parsing

## Two legal MM spellings behave differently

`C+27551` (ChEBI for 5mC) gives the two-color methylation view nothing where
`C+m` works, and `U+17802` finds pileup positions but leaves the coverage bar
empty. Reproduced with a test; no common basecaller is known to write these
forms for 5mC or 5hmC. In `parseModHeader`
(`modifications-utils/src/consts.ts`), map the standard ChEBI codes to their
letters and `U` to `T`, then delete the `U` special case in `walkGroup`; a saved
filter naming a number would need the letter.

## SA entries have two decoders

For the entry `chr2,101,+,5H10S50M,60,0;`, `forEachSAEntry`
(`splitJunctions.ts`) reports a clip of 5 and `featurizeSA` (`cigar-utils`) 15,
and the arcs and junction bands match pieces by clip with different ones. The
disagreement was reproduced with a test; aligners rarely write H and S together,
so the risk is drift. Move `forEachSAEntry` into `cigar-utils` with the H plus S
rule, keep `featurizeSA` as an exported layer over it, and fold in the repeated
truncated-entry filter, `readGapBetween` and piece types. Speed is equal (about
400 ms each over 10,000 long entries).

## A tooltip argument gives the wrong interbase depth

`buildCoverageTooltipBin` (`alignments-core/src/coverageDownsampling.ts`) looks
up interbase depth at `position` instead of `interbasePosition`, so ten
insertions report over depth 1 from one side of a boundary and 20 from the
other. Reproduced with a test; the only caller, in MAF, passes the two as equal.
Use `interbasePosition` for the depth lookup, keeping the published signature,
and have the existing test check `interbaseDepth`.

## A split whose two ends share a base prints its range backwards

The junction and arc hovers read `chr1:2,001-2,000` for a split with no bases
between its ends. Reproduced with a test. `formatLocationRange`
(`alignments-core/src/locStrings.ts`) adds one to the start alone, so an empty
range inverts. The junctions and arc cases in `AlignmentsTooltip.tsx` could print
one position where `end` equals `start`.

## Two junctions on the same bases share a tick's count

A reciprocal translocation with both junctions at `chr1:1000` and `chr2:9000`, 3
reads on one and 2 on the other, draws two ticks that each say 5; the aggregate
arcs say 3 and 2. Reproduced with a test. Split clusters in
`features/arcs/arcClustering.ts` are not keyed by the side each end keeps. An arc
draws no feet, so it should then sum the clusters it covers.

## Ruled out

- Merging the CIGAR op loops across packages: they answer different questions
  and several cite benchmarks for their shape.
- `parseSvAlt` rejecting a VCF mate position below 1 is deliberate.
- N ops keeping their axis when a CIGAR is swapped is documented as deliberate.
- The `csToCigar`, cs mismatch walk and `flipCs` paths match minimap2's own `cg`
  output.
