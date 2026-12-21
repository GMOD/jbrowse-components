---
name: route-as-a-launch-input
description: With the in-app allele picker gone (ADR-137), JBrowse has no way to draw a derived allele; a declarative `route` launch input would let SV callers, assemblers and karyotype tools show one through the synteny view.
---

# A route as a launch input

Agreed in principle with Colin 2026-09-02: "dedicated algorithms will likely
beat us any day of the week." JBrowse draws an allele a tool outside it built
([ADR-137](../../architecture-decision-records/adr-137-jbrowse-shows-sv-evidence-and-does-not-infer-alleles.md),
[ADR-140](../../architecture-decision-records/adr-140-sv-analysis-is-not-ours-to-ship.md)),
and today nothing can hand it one.

## The object

One key on a view in a session spec:

```json
{
  "type": "BreakpointSplitView",
  "route": {
    "segments": [
      { "loc": "chr3:25,326,821-25,359,568", "strand": 1 },
      { "loc": "chr10:58,717,463-58,717,662", "strand": 1 },
      { "loc": "chr3:25,352,683-25,359,111", "strand": -1 }
    ],
    "name": "der(3)",
    "source": "severus cluster_3",
    "evidence": { "reads": 28 }
  }
}
```

- `segments` is ordered along the derivative and oriented; an inverted segment
  is entered at its high coordinate.
- `name`, `source` and `evidence` are printed and never reasoned about. `source`
  says on screen who decided.
- On a `LinearSyntenyView` it is PAF rows (query along the derivative) over an
  axis the length of the summed segments, which the view already draws. On a
  `BreakpointSplitView` it is one panel per segment, an inverted one flipped.
  The deleted builders are in
  `git log --diff-filter=D -- 'plugins/linear-comparative-view/src/LinearDerivativeVsRef/*'`.
- `InitState.loc`'s doc comment names the derivative allele as its example; the
  typed key belongs beside it. `jb.help` names it when it lands, since `addView`
  with a panel list is all an agent has.

## Converters, none in core

VCF states no ordered, oriented segment list, so each producer is a table:

| Producer | What a route is there |
| --- | --- |
| a `<DEL>`, `<DUP:TANDEM>` or `<INV>` record | `A C`, `A B B C`, `A B′ C` |
| GATK-SV `<CPX>` | `CPX_INTERVALS` laid out by `CPX_TYPE`, which needs GATK-SV's published type table; the variant display reads both for a record's label, hover and menu alone |
| LINX | derivative chromosome tables (`*.linx.vis_segments.tsv`) |
| gGnome | a walk's ordered signed node list |
| hifiasm / Shasta / sawfish | one contig's PAF rows sorted by query offset |
| Severus | one cluster's breakends where the walk is unambiguous, `source` printing "walked from breakends" |

1KGP's `HGSV_2721` (`INVdup`) is the route `A C′ B′ C D` and its two junctions
are the LL and RR pairs the `sv_multisamples` figure shows. The variant reader
also ignores `SVCLAIM`, so a depth-only deletion draws like a junction-backed
one, and the breakend walk ignores `EVENTTYPE`.

A route with a sequence behind it takes
[sv-review-portal](../waiting-on-a-call/sv-review-portal.md)'s read-vs-ref launch instead. Nothing
here computes a route from reads: projecting reads onto the allele was reverted
(`e7b4f2b29b`).

## Order of work

- The `route` key and the two view types, with a spec and a PAF round trip.
- The VCF converter and its right-click entry, simple records first, then
  `<CPX>` with `HGSV_2721` as the test record.
- The PAF converter, then Severus and LINX when a hosted dataset carries their
  output (HG008-T).
