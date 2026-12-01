---
status: Accepted
summary: "The SV channels preset facets reads by `svKind`, the kind of SV their evidence points at, into six bands, so short and long reads of one event share a band; it replaces the `pairOrientation` facet"
---

# ADR-258: SV channels band reads by the SV their evidence points at

## Status

Accepted (2026-11-02). Built in `plugins/alignments/src/shared/svKind.ts`. The
action is Track menu → Presets.

## Context

The SV channels preset faceted by pair orientation, which an unpaired read has
none of, so a long-read track opened as one band; a pair with its mate on
another chromosome shared that band with mate-unmapped reads; and an inverted
supplementary filed apart from its primary. `svSignal`
([ADR-229](adr-229-sv-evidence-is-one-read-category.md)) says which reads are
evidence and not what kind.

## Decision

- **`svKind`, a facet-only read dimension** with six levels: `deletionType`,
  `duplicationType`, `inversion`, `elsewhere` (another chromosome or unmapped),
  `insertion`, `none`.
- **A split read files by its junctions**, classed as its arcs color them
  (`splitJoin`), so a read never splits across bands and its band agrees with
  its arc. A junction counts only between two read-adjacent placed pieces.
- **One ranking settles a read or chain naming several**
  (`SV_KIND_PRECEDENCE`): inversion, duplication, deletion, insertion,
  elsewhere, none. A local event outranks a partner elsewhere: on HG00151 ONT
  the other order pulled 4 of 83 inversion reads out for a stray supplementary.
- **A read with no split class** files by its other `svSignal` evidence: an
  SV-size indel, or a discordant pair by its orientation.
- **A discordant LR pair the insert-size band calls short is an insertion.**
  ADR-229 rejected that band as the test for whether a read is evidence; here it
  says only which kind, and a borderline pair can move when a refetch moves it.
- **A same-strand junction whose pieces overlap or miss by little is an
  insertion**: `refGap` 0, or `readGap` at least `SV_INDEL_MIN_BP` and
  `|refGap|` at most half of it (`splitJunctionSlot`). On HG002, 515 of 606
  moved Sequel junctions, 48 of 69 Revio and 487 of 932 ONT are size-matched
  Tier1 insertions, and no size-matched tandem duplication moved on HiFi.
- **`none` holds exactly what "Only SV evidence" hides**, concordant pairs
  included. A chain files where its highest-ranked record files, in read mode
  too.
- **The preset** facets by `svKind`, filters to evidence, shows the pileup, draws
  the arcs and turns the junctions band off, which draws the split junctions a
  second time (beside the deletions
  [ADR-288](adr-288-the-junctions-band-counts-a-deletion-the-reads-carry-as-a-gap.md)
  adds). It is an action with no checked state; session Undo is the way back.
- **Group by → SV evidence is cut.** Its levels repeat Split reads and Pair
  status.
- The keyer keys a whole fetch at once (`keyAll`): 1.33x the unfiltered render
  on 81,417 short reads.

## Consequences

- Both platforms draw CDKN2A's homozygous deletion as one arc in the
  deletion-type band.
- Illumina's "elsewhere" band stays busy: what remains after counting fragments
  and dropping unplaced mates is placed evidence, and telling an event from a
  library chimera is SV calling
  ([ADR-140](adr-140-sv-analysis-is-not-ours-to-ship.md)).
- A read whose inserted sequence aligned elsewhere as a middle piece has no
  junction between its flanks and stays in "elsewhere". These outnumber the
  moved ones.

## Rejected alternatives

- **Relabelling the LR band to admit concordant pairs.** Its coverage would be
  concordant depth, and no band would ever read empty.
- **Filing every pair by its orientation.** It kept concordant pairs in the LR
  band, beside a "No SV evidence" that read as if it held them.
- **Eight bands** (LL, RR and a read-through band apart). LL and RR are two ends
  of one inversion, and the arcs keep them apart by color.
- **A per-read "several classes" bucket.** The commonest long-read inversion has
  an LL and an RR junction.
- **Pair orientation before the split class.** Files an inverted supplementary
  apart from its primary.
- **A piece on another reference first.** Pulls local events' reads out for a
  stray supplementary.
- **A clause keeping a junction that skips SV-size reference as deletion-type.**
  It took 31, 15 and 316 junctions back out, most of them size-matched
  insertions.
- **Drawing every level, or only levels with reads in the window.** Height on
  nothing, or bands that come and go on a pan.
- **Bands and heights that follow the window after a zoom-in.** The bands move
  under the reader; a band's × gives its height back.
- **Hiding the pileup.** An arc's right-click then resolves to no read, and the
  noise was only the `none` band.
- **A checkbox.** It held only while every setting matched, and unticking unset
  rather than restored.
- **A second preset row keeping `pairOrientation`.** Nothing reads separate LL
  and RR bands, and Group by remains.
- **Named view presets (Default, SV, RNA-seq, Long-read).** Presets writing
  different members leave each other's residue, so a further preset goes in only
  if every preset writes the same members. An automatic pick is ADR-037's case.
- **Presets a lab configures.** A lab's own arrangement is `displayDefaults`. A
  `presets` list merged by label is the one to build when asked.
- **The preset writing `heightMode: 'grow'`.** At CDKN2A the elsewhere band runs
  to about 800 reads; a clipped band offers "Show all reads".
- **`svChannel`, `svClass` or `svType` as the name.** A channel is an encoding
  channel, `junction.class` uses the second for another level set, and the third
  reads as a typed call.
