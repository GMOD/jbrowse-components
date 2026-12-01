---
name: a-back-splice-reads-its-splice-motif-outside-its-arc
description: A duplication-type split junction (a circRNA back-splice) reads no splice motif, so the non-canonical filter never drops one and the tooltip never says GT-AG. Its motif sits two bases past each arc end, and a sibling of `spliceMotifDinucleotides` reads it there.
---

# A back-splice reads its splice motif outside its arc

**Ruling**: a duplication-type split reads its motif outside the arc, a
deletion-type split inside, an inversion none. The tooltip gains the motif line
alone, with no "back-splice" name (ADR-231 keeps one class vocabulary), and
**Hide non-canonical** drops non-canonical duplication splits in DNA too.

A split junction ships `DINUCLEOTIDE_UNKNOWN` for both halves
(`features/junctions/compute.ts`), and `passesJunctionFilter` counts unknown as
canonical, so nothing separates a real circle from a template switch.
`spliceMotifDinucleotides` reads `[start, start + 2)` and `[end - 2, end)`,
inside the arc. A back-splice's arc spans the circle's exons, so its GT is at
`[end, end + 2)` and its AG at `[start - 2, start)`; circHIPK3
(`chr11:33286412-33287511`) reads that pair. `classifyEncodedSpliceMotif`, the
per-end merge and `junctionStrand` work unchanged. The change is a sibling that
reads past the ends and the tooltip lines.

Proof: a `compute.test.ts` case with GT and AG outside a `splitBack` junction,
and the circRNA demo's ZKSCAN1 and circHIPK3 hovering "GT-AG (canonical)". The
RN7SL2/RN7SL3 artifact at chr14:49.85 Mb is the non-canonical candidate.
