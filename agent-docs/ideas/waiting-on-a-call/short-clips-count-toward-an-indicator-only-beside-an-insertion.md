---
name: short-clips-count-toward-an-indicator-only-beside-an-insertion
description: Counting a clip under 3 bp toward the interbase indicator only where an insertion shares its base halves an RNA-seq set's triangles with no insertion triangle lost, but it drops V(D)J and breakpoint sites, so it waits on a call.
---

# Short clips count toward an indicator only beside an insertion

Most RNA-seq indicator triangles are clip triangles, and many stand on 1–2 bp
clips: a 5′ untemplated base, or a short overhang an aligner clipped rather
than spliced (chr1:8,021,721 on the 51-mer chr1 set, 12 of 16 reads with a
1–2 bp G clip). Counting a clip shorter than 3 bp only where an insertion sits
at the same base keeps the insertion pool that
[DEEP_COVERAGE.md](../../reference/DEEP_COVERAGE.md) argues for, and on that set
takes 2009 triangles to 1051 with no insertion triangle lost.

It costs real events, which is why it is not the default:

- UHR chr22 IGL V–J joins at 22:22,906,588 (55 clips of 1–15 bp at 175x falls to
  28.6%, under the 0.3 share) and 22:22,900,974.
- An HG008-T breakpoint at the share's edge, chr19:11,189,604 (30 long clips and
  one 2 bp clip of 104 reads).
- A short clip is also how an aligner writes a short overhang into a splice
  junction, which is evidence of the junction, not noise.

The call is whether a clip-length field belongs in `coverage.interbase.filter`
beside `depth`, `count` and `fraction`, and at what default. The replay scripts
that measured it (`len.py`–`len3.py`) mimic the worker's interbase sweep over a
BAM; re-measure on the hosted RNA-seq and HG008-T slices before deciding.
