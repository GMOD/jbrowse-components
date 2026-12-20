---
status: Accepted
summary: "Past one base per pixel a pileup mark draws opaque when at least 2 reads that are at least 25% of the depth carry it, else at the sub-pixel floor. The depth ramp, its lerp and `pileup.fadeLowFrequency` are gone; a synteny display takes 1 alignment"
---

# ADR-300: A read-count floor decides a sub-pixel mark

## Status

Accepted (2026-12-20). Amends the Rejected rows on the removed
`pileup.fadeLowFrequency` in
[ADR-238](adr-238-every-display-speaks-vega-lite.md) and
[ADR-240](adr-240-the-alignments-display-speaks-vega-lite.md).

## Context

- Past one base per pixel the worker zeroed a mismatch, insertion, clip or
  deletion whose share of the depth fell under a depth ramp: 80% under 10x,
  falling to 30% at 30x. A 50% allele cleared it only from 22x, so a diploid
  heterozygote below that drew at the sub-pixel floor. On a 17x Illumina BAM
  (canFam4 chr12:1.00–1.10 Mb, 661 called hets) most het columns faded.
- A mark that cleared it drew at `base + freq·(1 − base)`. The rows painting a
  column already are its read count, so column ink went as count²/depth: at
  40x a het drew a quarter of a hom's ink.
- `pileup.fadeLowFrequency` (v5 betas and rcs only, absent from v4.3.0)
  switched the fade off, drawing every mark opaque and clickable, sequencing
  errors included. No menu wrote it.

## Decision

- **A mark is signal when `count ≥ 2` and `count ≥ 0.25 × depth`**
  (`passesReadCountFloor`, `MIN_SUPPORTING_READS`, `MIN_DEPTH_SHARE`). The
  worker applies it inside its frequency walk, where the count is in hand: the
  packed byte rounds to 1/255 and cannot tell 1 read from 2 at depth. Depth is
  always a whole read count there.
- **A signal mark is opaque; the rest sit at the sub-pixel floor**
  (`frequencyFadeGate`, a step). The floor's alpha is unchanged, so the faint
  texture of sub-pixel noise stays. At 1 bp/px and closer nothing is floored.
- **No setting.** `pileup.fadeLowFrequency`, the ramp and the lerp are gone.
  Their only other value was the het-hiding answer this ADR rejects.
- **A display may lower the count, not the share**: `minSupportingReads`, a
  model getter sent with `rpcProps`. `LGVSyntenyDisplay` returns 1, since a row
  there is a genome alignment and depth 1 is the whole answer. Reads keep 2: a
  position one read covers is a stack edge, a quiet exon or a capture tail,
  where that read's errors are noise.
- **Why these numbers.** On a reads display every count/depth pair the ramp
  kept, the floor keeps, except 1 of 1 (enumerated to 300x); everything it
  newly keeps has 2 reads and 25%. The indicator triangles use the same shape at stricter numbers (4 reads,
  above 30%), since a triangle flags a position rather than inking a read.

| Reads at depth | Floor | Old ramp |
| --- | --- | --- |
| 1 at 4x | dropped (kept on synteny) | dropped |
| 2 at 8x | kept | dropped |
| 5 at 10x (het) | kept | dropped |
| 1 at 500x | dropped | dropped |
| 40 at 40x (hom) | kept | kept |
| 1 at 1x | dropped (kept on synteny) | kept |

## Consequences

- Hets at 10x to 22x appear zoomed out, kept marks draw solid rather than
  semi-transparent, and on deep data sites between 25% and 30% draw. Lone reads
  at 2x to 4x, and at 1x on a reads display, drop to the floor.
- **It is a diploid-germline rule.** By binomial sampling a diploid het draws
  96% of the time at 8x; a tetraploid simplex allele (25%) sits on the share
  and draws 54–63% of the time at any depth (the ramp: under 1% below 30x); a 10%
  tumor or pooled allele seldom draws. Those read off the coverage band, which
  colors every mismatch, or at 1 bp/px. A per-display floor written as a
  `filter` on `count` and `fraction`, in `coverage.interbase.filter`'s
  vocabulary, is the spelling if one is ever asked for; it would set emphasis,
  not remove marks.
- A synteny display draws a mark one of up to four overlapping alignments
  carries, which the ramp dropped below 80%.
- A mark under the floor takes no clicks past one base per pixel.
- `alignmentMarkAlpha` (@jbrowse/tables) no longer takes the removed slot's
  option; a mark's `fade` of 0 draws at the floor, any other opaque.

## Rejected

| Idea | Why |
| --- | --- |
| Keep the removed `pileup.fadeLowFrequency` to restore the ramp | A het fading below 22x is a wrong answer, not a look, and a camelCase mode switch is no grammar part |
| `count ≥ min(2, depth)` in place of the synteny minimum | Brings back every error on a lone read at a stack edge; depth 1 is a fact about a synteny track, not a position |
| Decide on the main thread from the byte | The byte rounds to 1/255; at 500x it cannot separate 1 read from 2 |
| Keep the lerp on top of the floor | Counts the reads twice, ink as count²/depth |
| Scale the share by ploidy | Nothing in the alignments path knows ploidy, and guessing one from data breaks stating genome facts in config |
