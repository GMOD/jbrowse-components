---
status: Rejected
summary: "Synteny displays draw without a byte gate; no comparative adapter implements getRegionByteSize"
---

# ADR-299: Synteny displays draw without a byte gate

## Status

Rejected (2026-12-20). Declines `ideas/ready/synteny-byte-gate`. The gate's
settings came off the displays on 2026-12-24.

## Context

`LGVSyntenyDisplay` inherits the alignments display's byte gate, but no adapter
in `plugins/comparative-adapters` implements `getRegionByteSize`, so the gate
never fires. The proposal was to implement it on `PIFAdapter`, measure the tier
the fetch reads, and size a `fetchSizeLimit` from SYNTENY_LOD's cost model.

## Decision

Leave it unimplemented. A synteny view plots what it is asked for. The coarse
tier is what keeps whole-genome overviews cheap, not a banner.

`LGVSyntenyDisplay` answers `gateEnabled` false, and neither it nor
`MultiWaySyntenyDisplay` declares `fetchSizeLimit` or `forceLoad`, which set a
gate that never fired (2026-12-24).

## Rationale

Measured on the hosted hg38ToMm39 and hs1ToMm39 liftOver PIFs (tabix index
bytes, 2026-12-20):

| tier   | largest whole chromosome | worst 40 Mb window | worst 100 kb window |
| ------ | -----------------------: | -----------------: | ------------------: |
| fine   |                   5.9 MB |             4.4 MB |              3.1 MB |
| coarse |                  0.32 MB |            0.30 MB |             0.27 MB |

- Fine reads below the coarse threshold reach 4.4 MB, so any budget under that
  banners ordinary zooms. Above it, the gate could only fire on a
  whole-chromosome fine read: a file built with `--no-coarse`, Level of detail
  pinned to fine, or a raised `coarseBpPerPxThreshold`.
- Liftover chains are chromosome-length rows filed in high index bins, which
  every query on that chromosome reads. On the large chromosomes a 100 kb fine
  window costs 1.5–3.1 MB against 4–5.9 MB for the whole chromosome, and human
  chr19, chr21 and chr22 are under 1 MB whole. No budget separates
  whole-chromosome reads from gene-sized ones by bytes.
- A budget high enough to spare every sub-threshold read, say 5 MB, banners
  only the largest chromosomes (the chr1 and chr2 pairs) and draws the rest,
  which is a worse picture than either answer.
- The worst case, a whole-genome fine pass, is about 65–70 MB over the primary
  chromosomes (64 MB measured over the wire for hs1ToMm39). hg38's alt and
  unplaced contigs take the hg38ToMm39 index figure to 91 MB. That is something
  to power through, not refuse.

Do not add `getRegionByteSize` to a comparative adapter: nothing would read it.
`MultiWaySyntenyDisplay`'s lane tracks read other files, a BAM or a genome's own
sequence, and each entry has a gate of its own (ADR-180).
