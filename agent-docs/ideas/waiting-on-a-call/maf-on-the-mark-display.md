---
name: maf-on-the-mark-display
description: What the mark display lacks against the MAF display (a band stack, a coarse per-row tier, per-base text, insertion marks, SNP coverage), each built only when a declared track over a MafTrack needs it.
---

# The mark display over a MafTrack

[ADR-199](../../architecture-decision-records/adr-199-the-maf-display-stays-its-own-and-shares-the-grammars-kernels.md)
keeps the MAF display the MafTrack's own. Each gap below is built when a declared
track needs it. The `marks_maf*` tracks in `config_marks.json` are the working
examples.

- **Identity sampling**: sub-pixel sampling and the cross-block flank
  (`rowFlank.ts`); `bin: auto` is a 1-2-5 ladder against MAF's power of two.
- **Per-mark `minWidthPx` / `seamPx`**: `markList.ts` hands every `rect` the
  display's, so it cannot reproduce MAF cells. The row offset has two spellings,
  `scrollTop` and `rowOffsetPx`.
- **A band stack with its own axes** above the rows; SNP and interbase coverage
  in it.
- **A coarse tier per row** from `summaryAdapter`, which `CoarseTierMixin` reads
  for `LinearMafDisplay`.
- **Per-base `text`** gated by row height and colored against its cell.
- **An `insertion` mark** over alignments-core's `insertionMark`: `MARK_TYPES`,
  `MARK_SPECS` and the validator's copy, a lens from the `size` lane, a color
  scale, a hit rule for a zero-width interval, and `paintInsertionLabels` from
  the text layer. The inversion hatch and e-line double lines are the same kind.
- **A second-adapter join** for frames (codons, conservation, CDS strip).
- **Cross-region derived fields**: source-chromosome rank, inversion strand.

Already reachable: summary presence bars and the CDS frame strip as
FeatureTracks, and the identity-yields-at-base-level switch as `minBpPerPx` /
`maxBpPerPx`. Cost left: the `cells` walk is 133 of 220 ms at 470 species, a
kernel MAF's `buildMafChannels` also pays; then the aggregate's rows, ids and
hover JSON
([ADR-201](../../architecture-decision-records/adr-201-a-cells-step-bins-as-it-walks.md)).
