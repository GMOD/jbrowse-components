---
status: Accepted
summary: "The linear synteny and circular views hide an alignment under 0.1 px at both ends while the rest keep 90% of the span on both genomes, and say how many; chaining, fading and a fixed length each measured worse"
---

# ADR-311: The ribbon views hide the alignments too short to see

## Status

Accepted (2027-01-02).

## Context

A whole-genome pair drew as a tangle. hg38 against mm39's liftOver chains hold
71,026 alignments on the main chromosomes, and 391 of them span 98% of what all
of them span. Each of the others is far under a pixel and still paints a
hairline across the band: of 1,062 million crossings between ribbons, 0.02
million are between the long ones. The thin fade
([ADR-083](adr-083-the-auto-thin-fade-averages-capped-widths.md)) was already on
in that picture.

## Decision

- **An alignment is hidden where its wider end is under 0.1 px.** Both ends are
  asked: hg38 chr1:16.59 Mb is 1,454 bp against 1.06 Mb of chimp. Read on human
  alone, a floor hid alignments a pixel or wider on the other genome in 29 of 44
  10 Mb windows against opossum.
- **The rest must keep 90% of the span on each genome**, or the floor halves, to
  an eighth at least, and then there is none. Frog settles on half. Zebrafish's
  alignments are nearly all short, and it draws as before.
- **The span is a union, over what the reader's `filter` admits.** A sum of
  lengths counts nested chains twice and held opossum's floor at a fifteenth of
  the one it can afford. Measured over every alignment, a filter for short ones
  drew nothing.
- **Nothing is hidden where the floor would hide under half**, or where there are
  under 100 alignments. Seven of the 61 figures that open these views lost 3% to
  42% of their ribbons to it, most of them one per gene pair, and were no
  clearer. With this none of them changes (five did not load in the check).
- **A picked sequence draws whole where the floor would keep half or less of its
  summed alignment length**
  ([ADR-312](adr-312-a-chromosome-is-picked-out-over-grey-through-the-color-scale.md)).
  The floor is measured as if nothing were picked, and each pick is judged on its
  own. Over hg38 and mm39 at 1300 px, chr1 draws its 22 long ribbons and mm39
  chrM, all short, goes from none to 393. Drawing every pick whole gave chr1
  5,390, a tangle again, and one floor for the picks together hid chrM beside
  chr1.
- **The view says so**: "Showing 385 of 71,026 alignments · Show all".
  `render.declutter: false` is the setting behind it.
- **Where that leaves fewer ribbons than the band has pixels, nothing fades.** It
  is no tangle, and the thin ribbons in it are the rearrangements.

| hg38 against, at 1300 px | alignments | drawn |
| --- | --- | --- |
| mm39 | 71,026 | 385 |
| galGal6 | 55,931 | 992 |
| monDom5 | 126,951 | 1,158 |
| xenTro10 | 125,954 | 2,837 |
| danRer11 | 92,427 | 92,427 |

## Alternatives

- **Chaining at read time.** liftOver chains are chained. Joining neighbors
  within 100 kb before a 300 kb floor gave 379 blocks for 356 alignments and
  0.4% more span.
- **Fading the short ones.** At 6% of their alpha, 70,000 of them still sum to
  the tangle.
- **A length in the launch link.** It goes on hiding after a zoom-in, and each
  pair needs its own.
- **0.25 px.** Cleaner at whole genome (mouse 299, chicken 480, opossum 594), and
  it hides more at every zoom.
- **The exact union.** It sorts, which took over a second at a million
  alignments. Bins are within three points of it, except on a fragmented pair
  such as frog, where they read up to five low and so hide less.

## Consequences

- The Follow places rows by every alignment. The floor reads the zoom the Follow
  moves, so a row placed by it could chase itself.
- The dotplot and the multi-way display draw everything.
- A span counts past the window's edge. At 1 kb/px a 50 Mb chain ending just
  inside a 1 Mb window hides 80 bp blocks beside it that would stay if the chain
  were clipped.
- A distant pair stays a tangle until a chromosome is picked out
  ([ADR-312](adr-312-a-chromosome-is-picked-out-over-grey-through-the-color-scale.md)).
