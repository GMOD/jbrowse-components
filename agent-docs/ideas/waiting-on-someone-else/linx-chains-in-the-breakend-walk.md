---
name: linx-chains-in-the-breakend-walk
description: The GRIDSS/Esvee/LINX/PURPLE stack already records which breakends share a derivative chromosome, so the breakpoint split view's chain walk could take LINX's links.tsv as a chain and junction copy number as its tiebreak.
---

# LINX chains in the breakend walk

`walkBreakendChain` (`packages/sv-core`) refuses to choose between two junctions
at one locus unless one shares an assembly id (`BEID`, `ASMID`) with the junction
it arrived by. The Hartwig stack does choose. Parked until a real LINX or GRIDSS
run is in hand
([hartwig-colo829-outputs-feed-three-parked-items](hartwig-colo829-outputs-feed-three-parked-items.md));
the `assemblyIds` test is synthetic, so run the first real VCF through it before
a tutorial describes it.

- **`*.linx.links.tsv` as a chain source.** `navToMultiLevelBreak` takes
  caller-supplied `stops`: group by `chainId`, order by `chainIndex`, resolve
  breakend ids through the SV VCF or `*.linx.vis_sv_data.tsv`. "Open LINX chain"
  shows LINX's derivative beside the walk's. Cheapest, clearest reader.
- **Junction copy number as a tiebreak** takes on LINX's inference (its ranking:
  allele copy number, highest-JCN foldback, single feasible link, matching JCN,
  adjacency, higher JCN, shortest). If ever done, it is a reason printed on the
  stop, never a silent choice.
- **`ASMLNKS` / `LOCAL_LINKED_BY`** name the linked breakend and pin a hop with
  no tolerance search.

A LINX chain is also a
[route](../ready/route-as-a-launch-input.md) (ADR-137).
