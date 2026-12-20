---
status: Rejected
summary: "Synteny displays draw without a byte gate; no comparative adapter implements getRegionByteSize"
---

# ADR-299: Synteny displays draw without a byte gate

## Status

Rejected

## Context

`LGVSyntenyDisplay` inherits the alignments display's byte gate, but no adapter
in `plugins/comparative-adapters` implements `getRegionByteSize`, so the gate
never fires. The proposal was to implement it on `PIFAdapter`, measure the tier
the fetch reads, and size a `fetchSizeLimit` from SYNTENY_LOD's cost model.

## Decision

Leave it unimplemented. A synteny view plots what it is asked for. The coarse
tier is what keeps whole-genome overviews cheap, not a banner.

## Rationale

The gate could only fire on a fine-tier read beyond the 10,000 bp/px flip: a
file built with `--no-coarse`, or "Level of detail" pinned to fine. Measured on
the hosted hg38ToMm39 and hs1ToMm39 liftOver PIFs (tabix index bytes,
2026-12-20):

| tier   | largest whole chromosome | worst 40 Mb window | worst 100 kb window |
| ------ | -----------------------: | -----------------: | ------------------: |
| fine   |                   5.9 MB |             4.4 MB |              3.0 MB |
| coarse |                  0.32 MB |            0.27 MB |             0.25 MB |

- Liftover chains are chromosome-length rows filed in high index bins, which
  every query on that chromosome reads. On the large chromosomes a 100 kb fine
  window costs 1.5–3 MB against 4–5.9 MB for the whole chromosome, and on the
  small ones (chr19, chr21, chr22) the whole chromosome is under 1 MB. No budget
  separates whole-chromosome reads from gene-sized ones by bytes.
- The only budget that does split them, 5 MB, banners chr1 and chr2 and draws
  the rest, which is a worse picture than either answer.
- The worst case, a whole-genome pass on a file without a coarse tier, is about
  64–91 MB. That is something to power through, not refuse.

Do not add `getRegionByteSize` to a comparative adapter: it would make the
inherited gate live.
